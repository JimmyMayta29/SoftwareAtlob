package main

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"log"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/SwodLore/sire-api/internal/rhe"
	"github.com/SwodLore/sire-api/internal/tregistro"
)

type solicitud struct {
	RenovarReportes bool   `json:"renovarReportes,omitempty"`
	Tipo            string `json:"tipo"`
	Periodo         string `json:"periodo"`
	RUC             string `json:"ruc"`
	Usuario         string `json:"usuario"`
	Clave           string `json:"clave"`
}
type respuesta struct {
	RUC         string `json:"ruc,omitempty"`
	Tipo        string `json:"tipo,omitempty"`
	Periodo     string `json:"periodo"`
	Registros   any    `json:"registros,omitempty"`
	CodigoError string `json:"codigoError,omitempty"`
}

func clasificar(err error) string {
	switch {
	case errors.Is(err, rhe.ErrSolCaptchaRequired), errors.Is(err, tregistro.ErrSolCaptchaRequired):
		return "CAPTCHA_REQUERIDO"
	case errors.Is(err, rhe.ErrSolAuthRejected), errors.Is(err, tregistro.ErrSolAuthRejected):
		return "CREDENCIALES_RECHAZADAS"
	case errors.Is(err, rhe.ErrSolBrowserMissing), errors.Is(err, tregistro.ErrSolBrowserMissing):
		return "NAVEGADOR_NO_ENCONTRADO"
	case errors.Is(err, context.DeadlineExceeded):
		return "TIEMPO_AGOTADO"
	case strings.Contains(err.Error(), "no entregó aún el archivo ZIP de T-Registro"):
		return "REPORTE_TREGISTRO_NO_DISPONIBLE"
	case err.Error() == "TREGISTRO_CONTROLES_NO_DISPONIBLES":
		return "TREGISTRO_CONTROLES_NO_DISPONIBLES"
	case err.Error() == "TREGISTRO_OPCION_NO_DISPONIBLE":
		return "TREGISTRO_OPCION_NO_DISPONIBLE"
	case err.Error() == "TREGISTRO_ORIGEN_NO_VALIDO":
		return "RESPUESTA_INVALIDA"
	case strings.Contains(err.Error(), "no se alcanzó el Menú SOL"):
		return "MENU_SOL_NO_CONFIRMADO"
	case strings.Contains(err.Error(), "no se pudo cargar el login SOL"), strings.Contains(err.Error(), "no se pudo cargar el formulario de login"):
		return "LOGIN_SOL_NO_DISPONIBLE"
	default:
		return "CONSULTA_FALLIDA"
	}
}
func consultar(ctx context.Context, s solicitud) respuesta {
	r := respuesta{RUC: s.RUC, Tipo: s.Tipo, Periodo: s.Periodo}
	if !regexp.MustCompile(`^\d{11}$`).MatchString(s.RUC) || s.Usuario == "" || s.Clave == "" {
		return respuesta{CodigoError: "SOLICITUD_INVALIDA"}
	}
	switch s.Tipo {
	case "TREGISTRO":
		if s.RenovarReportes {
			_ = os.Setenv("SUNAT_TREGISTRO_RENOVAR", "true")
		} else {
			_ = os.Setenv("SUNAT_TREGISTRO_RENOVAR", "false")
		}
		datos, err := tregistro.NewLocalSOLTRegistroClient().SincronizarPadron(ctx, s.RUC, s.Usuario, s.Clave)
		if err != nil {
			return respuesta{CodigoError: clasificar(err)}
		}
		if datos == nil || datos.EmpresaRUC != s.RUC || datos.TotalEncontrados != len(datos.Trabajadores) {
			return respuesta{CodigoError: "RESPUESTA_INVALIDA"}
		}
		if datos.Trabajadores == nil {
			datos.Trabajadores = []tregistro.TrabajadorTRegistro{}
		}
		r.Registros = datos.Trabajadores
	case "HONORARIOS":
		if _, _, err := rhe.ValidatePeriodo(s.Periodo); err != nil {
			return respuesta{CodigoError: "SOLICITUD_INVALIDA"}
		}
		datos, err := rhe.NewLocalSOLReceptorClient().ConsultarPeriodo(ctx, s.RUC, s.Usuario, s.Clave, s.Periodo)
		if err != nil {
			return respuesta{CodigoError: clasificar(err)}
		}
		if datos == nil || (len(datos.RawTXT) == 0 && !datos.Empty) {
			return respuesta{CodigoError: "RESPUESTA_INVALIDA"}
		}
		filas, err := rhe.ParseReceptorTXT(datos.RawTXT, s.RUC, s.Periodo)
		if err != nil {
			return respuesta{CodigoError: "RESPUESTA_INVALIDA"}
		}
		r.Registros = filas
	default:
		return respuesta{CodigoError: "SOLICITUD_INVALIDA"}
	}
	return r
}
func ejecutar(in io.Reader, out io.Writer) {
	var s solicitud
	d := json.NewDecoder(io.LimitReader(in, 64*1024))
	d.DisallowUnknownFields()
	var extra any
	if d.Decode(&s) != nil || d.Decode(&extra) != io.EOF {
		_ = json.NewEncoder(out).Encode(respuesta{CodigoError: "SOLICITUD_INVALIDA"})
		return
	}
	ctx, cancel := context.WithTimeout(context.Background(), 150*time.Second)
	defer cancel()
	_ = json.NewEncoder(out).Encode(consultar(ctx, s))
}
func main() {
	// Los mensajes remotos pueden contener datos personales o credenciales.
	log.SetOutput(io.Discard)
	ejecutar(os.Stdin, os.Stdout)
}
