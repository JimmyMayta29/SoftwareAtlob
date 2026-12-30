package main

import (
	"bytes"
	"context"
	"os"
	"path/filepath"
	"testing"
)

func TestAnexosPlameConElMismoNombre(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "anexos.ZIP")
	for _, orden := range []byte{1, 2} {
		datos := append([]byte("PK"), bytes.Repeat([]byte{orden}, 20)...)
		if err := os.WriteFile(path, datos, 0600); err != nil {
			t.Fatal(err)
		}
		anexo, err := esperarAnexo(context.Background(), dir, len(datos))
		if err != nil || !bytes.Equal(anexo, datos) {
			t.Fatal("Se leyó un anexo incorrecto")
		}
		if _, err := os.Stat(path); !os.IsNotExist(err) {
			t.Fatal("La siguiente descarga podría sobrescribir el anexo")
		}
	}
}

func TestLimitesDeDescargaPlame(t *testing.T) {
	for _, datos := range [][]byte{[]byte("PK"), bytes.Repeat([]byte("x"), 22), bytes.Repeat([]byte("PK"), 12)} {
		dir := t.TempDir()
		if err := os.WriteFile(filepath.Join(dir, "anexos.zip"), datos, 0600); err != nil {
			t.Fatal(err)
		}
		if _, err := esperarAnexo(context.Background(), dir, 22); err == nil {
			t.Fatal("Se aceptó una descarga inválida o de tamaño excesivo")
		}
	}
}

func TestSeleccionMetodoSOL(t *testing.T) {
	valida := "https://api-seguridad.sunat.gob.pe/v1/clientessol/59d39217-c025-4de5-b342-393b0f4630ab/oauth2/proceso-seguridad?originalUrl=https://e-menu.sunat.gob.pe/cl-ti-itmenu2/AutenticaMenuInternetPlataforma.htm"
	if !esSeleccionMetodoSOL(valida) {
		t.Fatal("No se reconoció la URL oficial de selección de método SOL")
	}
	for _, mala := range []string{
		"http://api-seguridad.sunat.gob.pe/v1/clientessol/x/oauth2/proceso-seguridad",
		"https://api-seguridad.sunat.gob.pe/v1/clientessol/x/oauth2/loginMenuSol",
		"https://ejemplo.com/v1/clientessol/x/oauth2/proceso-seguridad",
		"https://api-seguridad.sunat.gob.pe:8443/v1/clientessol/x/oauth2/proceso-seguridad",
	} {
		if esSeleccionMetodoSOL(mala) {
			t.Fatalf("Se aceptó una URL inválida de selección de método SOL: %s", mala)
		}
	}
}
