package main

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestFichaDemorada(t *testing.T) {
	dir := t.TempDir()
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()
	parcial := filepath.Join(dir, "pendiente.crdownload")
	pdf := filepath.Join(dir, "ficha.pdf")
	if err := os.WriteFile(parcial, []byte("%PDF-1.5"), 0600); err != nil {
		t.Fatal(err)
	}
	go func() { time.Sleep(230 * time.Millisecond); _ = os.Rename(parcial, pdf) }()
	data, err := esperarPDF(ctx, dir, 1024, time.Second)
	if err != nil || string(data) != "%PDF-1.5" {
		t.Fatal("No se esperó la descarga completa")
	}
	if _, err = os.Stat(pdf); !os.IsNotExist(err) {
		t.Fatal("La ficha procesada quedó en la cola")
	}
}
func TestNoMezclaDescargas(t *testing.T) {
	dir := t.TempDir()
	for _, name := range []string{"una.pdf", "otra.pdf"} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte("%PDF-1.5"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := esperarPDF(context.Background(), dir, 1024, time.Second); err != errIncompleto {
		t.Fatal("No asociar fichas por orden de llegada")
	}
}
func TestNoSeRecibeFicha(t *testing.T) {
	if _, err := esperarPDF(context.Background(), t.TempDir(), 1024, 20*time.Millisecond); err != errIncompleto {
		t.Fatal("rechazar descarga incompleta")
	}
}
