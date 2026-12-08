//go:build laboral_overlay

package main

import (
	"encoding/json"
	"github.com/SwodLore/sire-api/internal/tregistro"
	cdpruntime "github.com/chromedp/cdproto/runtime"
	"testing"
)

func TestRequiereLosTresReportesDistintos(t *testing.T) {
	completos := map[string][]byte{"padron.IDE": {}, "padron.TRA": {}, "padron.SSA": {}}
	if !tregistro.ReportesTRegistroCompletos(completos) {
		t.Fatal("faltó reconocer los tres reportes")
	}
	delete(completos, "padron.SSA")
	if tregistro.ReportesTRegistroCompletos(completos) {
		t.Fatal("no debe publicar un padrón parcial")
	}
	if tregistro.ReportesTRegistroCompletos(map[string][]byte{"uno.IDE": {}, "dos.IDE": {}, "tres.IDE": {}}) {
		t.Fatal("tres copias no equivalen a tres reportes")
	}
}

func TestOrigenesDeReporteTRegistro(t *testing.T) {
	for _, origen := range []string{"https://e-menu.sunat.gob.pe", "https://ww1.sunat.gob.pe"} {
		if !tregistro.OrigenTRegistroValido(origen) {
			t.Fatal("origen autorizado rechazado")
		}
	}
	for _, origen := range []string{"http://ww1.sunat.gob.pe", "https://sunat.gob.pe.ejemplo.test", "https://usuario@ww1.sunat.gob.pe", "https://ejemplo.test"} {
		if tregistro.OrigenTRegistroValido(origen) {
			t.Fatal("origen ajeno autorizado")
		}
	}
}

func TestContextoPredeterminadoDelMarco(t *testing.T) {
	var c cdpruntime.ExecutionContextDescription
	if err := json.Unmarshal([]byte(`{"id":17,"origin":"https://ww1.sunat.gob.pe","name":"","uniqueId":"prueba-contexto","auxData":{"isDefault":true,"frameId":"prueba-marco"}}`), &c); err != nil {
		t.Fatal(err)
	}
	if !tregistro.EsContextoReporteTRegistro(&c) {
		t.Fatal("No reconoce el contexto nativo de un marco autorizado")
	}
	if tregistro.EsContextoReporteTRegistro(nil) {
		t.Fatal("Contexto inexistente")
	}
	c.Origin = "https://otro.ejemplo.test"
	if tregistro.EsContextoReporteTRegistro(&c) {
		t.Fatal("Contexto ajeno")
	}
}
