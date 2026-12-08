//go:build laboral_overlay

package main

import (
	"github.com/SwodLore/sire-api/internal/tregistro"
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
