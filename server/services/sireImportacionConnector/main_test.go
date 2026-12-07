package main

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	sunat "github.com/atlob/sunat-connector"
)

type conectorPrueba struct {
	libro     string
	resultado *sunat.PropuestaResult
	err       error
}

func (c *conectorPrueba) DescargarPropuestaRCE(context.Context, string, ...sunat.PropuestaOption) (*sunat.PropuestaResult, error) {
	c.libro = "COMPRAS"
	return c.resultado, c.err
}

func (c *conectorPrueba) DescargarPropuestaRVIE(context.Context, string, ...sunat.PropuestaOption) (*sunat.PropuestaResult, error) {
	c.libro = "VENTAS"
	return c.resultado, c.err
}

func TestDescargaConservaZIPYSeleccionaLibro(t *testing.T) {
	for _, tipo := range []string{"COMPRAS", "VENTAS"} {
		t.Run(tipo, func(t *testing.T) {
			entrada := solicitud{Tipo: tipo, Periodo: "202611", Credenciales: sunat.Credentials{RUC: "20000000001"}}
			original := []byte("ZIP original sin transformar")
			conector := &conectorPrueba{resultado: &sunat.PropuestaResult{
				RUC: entrada.Credenciales.RUC, Libro: sunat.LibroSIRE(tipo), Periodo: entrada.Periodo,
				NombreArchivo: "propuesta.zip", RawBytes: original,
			}}
			res := descargar(context.Background(), conector, entrada)
			if res.CodigoError != "" || conector.libro != tipo || !bytes.Equal(res.Archivo, original) {
				t.Fatalf("No se conservó el archivo del libro solicitado: %+v", res)
			}
			serializado, _ := json.Marshal(res)
			var recibido struct {
				Archivo []byte `json:"archivoBase64"`
			}
			if json.Unmarshal(serializado, &recibido) != nil || !bytes.Equal(recibido.Archivo, original) {
				t.Fatal("El protocolo JSON no conservó los bytes")
			}
		})
	}
}

func TestTXTSeEmpaquetaSinInterpretarlo(t *testing.T) {
	original := []byte("cabecera|importe\r\ntexto original|118.00\r\n")
	conector := &conectorPrueba{resultado: &sunat.PropuestaResult{
		RUC: "20000000001", Libro: sunat.LibroCompras, Periodo: "202611", NombreArchivo: "propuesta.TXT", RawBytes: original,
	}}
	res := descargar(context.Background(), conector, solicitud{Tipo: "COMPRAS", Periodo: "202611", Credenciales: sunat.Credentials{RUC: "20000000001"}})
	paquete, err := zip.NewReader(bytes.NewReader(res.Archivo), int64(len(res.Archivo)))
	if err != nil || len(paquete.File) != 1 || res.NombreArchivo != "propuesta.zip" {
		t.Fatal("No se generó un ZIP con un único TXT")
	}
	contenido, _ := paquete.File[0].Open()
	defer contenido.Close()
	texto, _ := io.ReadAll(contenido)
	if !bytes.Equal(texto, original) {
		t.Fatal("Se alteró el TXT antes de entregarlo al importador")
	}
}

func TestRechazosNoExponenSecretos(t *testing.T) {
	entrada := solicitud{Tipo: "COMPRAS", Periodo: "202611", Credenciales: sunat.Credentials{RUC: "20000000001", ClaveSOL: "secreto-fixture"}}
	conector := &conectorPrueba{err: errors.New("password=secreto-fixture cuerpo remoto")}
	res := descargar(context.Background(), conector, entrada)
	serializado, _ := json.Marshal(res)
	if res.CodigoError == "" || strings.Contains(string(serializado), "secreto-fixture") || len(res.Archivo) != 0 {
		t.Fatal("El error expone información del proveedor")
	}
	conector.err = nil
	conector.resultado = &sunat.PropuestaResult{SinRegistros: true}
	if descargar(context.Background(), conector, entrada).CodigoError != "sin_registros" {
		t.Fatal("No se identificó una propuesta sin registros")
	}
	conector.resultado = &sunat.PropuestaResult{RUC: "20000000002", Libro: sunat.LibroCompras, Periodo: "202611", NombreArchivo: "propuesta.zip", RawBytes: []byte("ZIP")}
	if descargar(context.Background(), conector, entrada).CodigoError == "" {
		t.Fatal("Se aceptó un archivo de otra empresa")
	}
	conector.libro = ""
	entrada.Periodo = "202613"
	if descargar(context.Background(), conector, entrada).CodigoError == "" || conector.libro != "" {
		t.Fatal("Se llamó al proveedor con un período inválido")
	}
}

func TestProtocoloRechazaSolicitudesInvalidas(t *testing.T) {
	for _, entrada := range []string{"{", `{"tipo":"OTRO","periodo":"202611"}`, `{"tipo":"COMPRAS","campoNoPermitido":"secreto-fixture"}`, `{} {}`} {
		var salida bytes.Buffer
		ejecutar(strings.NewReader(entrada), &salida)
		var res respuesta
		if json.Unmarshal(salida.Bytes(), &res) != nil || res.CodigoError == "" || strings.Contains(salida.String(), "secreto-fixture") {
			t.Fatal("Respuesta insegura ante una solicitud inválida")
		}
	}
}

func TestBibliotecaExternaContraServicioLocal(t *testing.T) {
	var buffer bytes.Buffer
	paquete := zip.NewWriter(&buffer)
	contenido, _ := paquete.Create("propuesta.txt")
	_, _ = contenido.Write([]byte("TXT que interpretará el ERP"))
	_ = paquete.Close()
	var exportaciones []string
	servidor := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case strings.Contains(r.URL.Path, "/oauth2/token/"):
			_ = json.NewEncoder(w).Encode(map[string]any{"access_token": "token-fixture", "expires_in": 3600})
		case strings.Contains(r.URL.Path, "/consultaestadotickets"):
			_ = json.NewEncoder(w).Encode(map[string]any{"registros": []map[string]any{{
				"numTicket": "ticket-fixture", "perTributario": "202611", "codProceso": "10", "codEstadoProceso": "06",
				"archivoReporte": []map[string]string{{"nomArchivoReporte": "propuesta.zip", "codTipoArchivoReporte": "01"}},
			}}})
		case strings.Contains(r.URL.Path, "/archivoreporte"):
			_, _ = w.Write(buffer.Bytes())
		case strings.Contains(r.URL.Path, "/propuesta/202611/"):
			exportaciones = append(exportaciones, r.URL.Path)
			if r.Header.Get("Authorization") != "Bearer token-fixture" {
				t.Error("La biblioteca no autenticó la exportación")
			}
			_ = json.NewEncoder(w).Encode(map[string]string{"numTicket": "ticket-fixture"})
		default:
			t.Errorf("Ruta inesperada: %s", r.URL.Path)
			http.NotFound(w, r)
		}
	}))
	defer servidor.Close()
	directorio := t.TempDir()
	conector := sunat.New(sunat.Config{AuthBaseURL: servidor.URL, SireBaseURL: servidor.URL, DownloadDir: directorio, HTTPTimeout: 2 * time.Second, PollMaxAttempts: 2, PollDelays: []time.Duration{time.Millisecond}})
	for _, tipo := range []string{"COMPRAS", "VENTAS"} {
		res := descargar(context.Background(), conector, solicitud{Tipo: tipo, Periodo: "202611", Credenciales: sunat.Credentials{
			RUC: "20000000001", UsuarioSOL: "usuario-fixture", ClaveSOL: "clave-fixture", ClientID: "id-fixture", ClientSecret: "secreto-fixture",
		}})
		if res.CodigoError != "" || !bytes.Equal(res.Archivo, buffer.Bytes()) {
			t.Fatalf("La biblioteca externa no entregó el ZIP de %s: %s", tipo, res.CodigoError)
		}
	}
	if len(exportaciones) != 2 || !strings.Contains(exportaciones[0], "/rce/") || !strings.Contains(exportaciones[1], "/rvie/") {
		t.Fatal("No se usaron ambas funciones de la biblioteca externa")
	}
	archivos, _ := os.ReadDir(directorio)
	if len(archivos) != 0 {
		t.Fatal("El puente escribió archivos de la empresa en disco")
	}
}
