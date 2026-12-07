package main

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	sunat "github.com/atlob/sunat-connector"
)

type solicitud struct {
	Tipo         string            `json:"tipo"`
	Periodo      string            `json:"periodo"`
	Credenciales sunat.Credentials `json:"credenciales"`
}

type respuesta struct {
	RUC           string `json:"ruc,omitempty"`
	Tipo          string `json:"tipo,omitempty"`
	Periodo       string `json:"periodo,omitempty"`
	NombreArchivo string `json:"nombreArchivo,omitempty"`
	Archivo       []byte `json:"archivoBase64,omitempty"`
	CodigoError   string `json:"codigoError,omitempty"`
}

type propuestas interface {
	DescargarPropuestaRCE(context.Context, string, ...sunat.PropuestaOption) (*sunat.PropuestaResult, error)
	DescargarPropuestaRVIE(context.Context, string, ...sunat.PropuestaOption) (*sunat.PropuestaResult, error)
}

func descargar(ctx context.Context, conector propuestas, entrada solicitud) respuesta {
	if !regexp.MustCompile(`^\d{4}(0[1-9]|1[0-2])$`).MatchString(entrada.Periodo) {
		return respuesta{CodigoError: "respuesta_inesperada"}
	}
	opciones := []sunat.PropuestaOption{sunat.WithPropuestaCredentials(entrada.Credenciales), sunat.WithInMemoryOnly(), sunat.WithSkipTXTParse()}
	var resultado *sunat.PropuestaResult
	var err error
	switch entrada.Tipo {
	case "COMPRAS":
		resultado, err = conector.DescargarPropuestaRCE(ctx, entrada.Periodo, opciones...)
	case "VENTAS":
		resultado, err = conector.DescargarPropuestaRVIE(ctx, entrada.Periodo, opciones...)
	default:
		return respuesta{CodigoError: "respuesta_inesperada"}
	}
	if err != nil {
		// Solo cruza el código de error; el mensaje remoto podría contener secretos.
		return respuesta{CodigoError: sunat.ClassifyError(err).Tipo}
	}
	if resultado == nil {
		return respuesta{CodigoError: "respuesta_inesperada"}
	}
	if resultado.SinRegistros {
		return respuesta{CodigoError: "sin_registros"}
	}
	if resultado.RUC != entrada.Credenciales.RUC || string(resultado.Libro) != entrada.Tipo || resultado.Periodo != entrada.Periodo || len(resultado.RawBytes) == 0 || len(resultado.RawBytes) > 50*1024*1024 {
		return respuesta{CodigoError: "respuesta_inesperada"}
	}
	nombre := filepath.Base(resultado.NombreArchivo)
	archivo := resultado.RawBytes
	if strings.HasSuffix(strings.ToLower(nombre), ".txt") {
		// Solo cambia el contenedor: el TXT lo interpreta el importador existente.
		var buffer bytes.Buffer
		paquete := zip.NewWriter(&buffer)
		contenido, err := paquete.Create(nombre)
		if err != nil {
			return respuesta{CodigoError: "respuesta_inesperada"}
		}
		if _, err = contenido.Write(archivo); err != nil {
			return respuesta{CodigoError: "respuesta_inesperada"}
		}
		if err = paquete.Close(); err != nil {
			return respuesta{CodigoError: "respuesta_inesperada"}
		}
		archivo = buffer.Bytes()
		nombre = strings.TrimSuffix(nombre, filepath.Ext(nombre)) + ".zip"
	} else if !strings.HasSuffix(strings.ToLower(nombre), ".zip") {
		return respuesta{CodigoError: "respuesta_inesperada"}
	}
	return respuesta{RUC: resultado.RUC, Tipo: entrada.Tipo, Periodo: resultado.Periodo, NombreArchivo: nombre, Archivo: archivo}
}

func ejecutar(lector io.Reader, escritor io.Writer) {
	var entrada solicitud
	decoder := json.NewDecoder(io.LimitReader(lector, 64*1024))
	decoder.DisallowUnknownFields()
	var extra any
	if decoder.Decode(&entrada) != nil || decoder.Decode(&extra) != io.EOF {
		_ = json.NewEncoder(escritor).Encode(respuesta{CodigoError: "respuesta_inesperada"})
		return
	}
	ctx, cancelar := context.WithTimeout(context.Background(), 15*time.Minute)
	defer cancelar()
	conector := sunat.New(sunat.Config{})
	_ = json.NewEncoder(escritor).Encode(descargar(ctx, conector, entrada))
}

func main() {
	ejecutar(os.Stdin, os.Stdout)
}
