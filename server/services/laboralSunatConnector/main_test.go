package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"github.com/SwodLore/sire-api/internal/rhe"
	"github.com/SwodLore/sire-api/internal/tregistro"
	"strings"
	"testing"
)

func TestRechazaEntradaSinExponerSecretos(t *testing.T) {
	for _, s := range []string{`{`, `{"clave":"secreto-prueba","campoInesperado":true}`, `{} {}`} {
		var out bytes.Buffer
		ejecutar(strings.NewReader(s), &out)
		if !strings.Contains(out.String(), "SOLICITUD_INVALIDA") || strings.Contains(out.String(), "secreto-prueba") {
			t.Fatal("respuesta inválida o exposición de datos")
		}
	}
	r := consultar(context.Background(), solicitud{Tipo: "OTRO", RUC: "20123456789", Usuario: "fixture", Clave: "fixture"})
	if r.CodigoError != "SOLICITUD_INVALIDA" {
		t.Fatal(r.CodigoError)
	}
}
func TestClasificacionSegura(t *testing.T) {
	if clasificar(rhe.ErrSolAuthRejected) != "CREDENCIALES_RECHAZADAS" || clasificar(tregistro.ErrSolCaptchaRequired) != "CAPTCHA_REQUERIDO" {
		t.Fatal("clasificación incorrecta")
	}
	if clasificar(errors.New("no entregó aún el archivo ZIP de T-Registro: dato-privado")) != "REPORTE_TREGISTRO_NO_DISPONIBLE" {
		t.Fatal("el diagnóstico no debe devolver mensajes remotos")
	}
	if clasificar(errors.New("TREGISTRO_OPCION_NO_DISPONIBLE")) != "TREGISTRO_OPCION_NO_DISPONIBLE" {
		t.Fatal("opción no disponible")
	}
}
func TestPeriodoVacioFormaParteDelContrato(t *testing.T) {
	raw, err := json.Marshal(respuesta{RUC: "20123456789", Tipo: "TREGISTRO", Periodo: "", Registros: []any{}})
	if err != nil {
		t.Fatal(err)
	}
	var r map[string]any
	if json.Unmarshal(raw, &r) != nil || r["periodo"] != "" {
		t.Fatal("El padrón sin período debe conservar la clave del contrato JSON")
	}
	if _, ok := r["registros"].([]any); !ok {
		t.Fatal("Una descarga vacía debe ser una lista, no null")
	}
}
