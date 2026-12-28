package main

import (
	"archive/zip"
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestOriginalesTR(t *testing.T) {
	var b bytes.Buffer
	z := zip.NewWriter(&b)
	f, _ := z.Create("original.txt")
	f.Write([]byte("datos de prueba"))
	z.Close()
	if len(codigosTR) != 10 {
		t.Fatal("catálogo")
	}
	for tipo, alias := range codigosTR {
		dir := t.TempDir()
		for _, codigo := range []string{alias, tipo} {
			path := filepath.Join(dir, "20123456789_"+codigo+"_28122026.zip")
			if err := os.WriteFile(path, b.Bytes(), 0600); err != nil {
				t.Fatal(err)
			}
			for _, par := range [][2]string{{"20123456789", "27122026"}, {"20987654321", "28122026"}} {
				if v, _ := leerOriginal(dir, par[0], par[1], tipo); v.Nombre != "" {
					t.Fatal("fuera de alcance")
				}
			}
			if v, e := leerOriginal(dir, "20123456789", "28122026", tipo); e != nil || !bytes.Equal(v.Bytes, b.Bytes()) {
				t.Fatal(codigo, e)
			}
			os.WriteFile(path, []byte("PK"), 0600)
			if _, e := leerOriginal(dir, "20123456789", "28122026", tipo); e == nil {
				t.Fatal("ZIP roto")
			}
			os.Remove(path)
		}
	}
}
