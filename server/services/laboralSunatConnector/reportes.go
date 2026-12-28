package main

import (
	"archive/zip"
	"bytes"
	"context"
	"errors"
	"github.com/chromedp/chromedp"
	"os"
	"path/filepath"
	"regexp"
	"time"
)

var codigosTR = map[string]string{
	"IDE": "TR3", "DIR": "TR4", "TRA": "TR5", "SSA": "TR6", "PEN": "TR7",
	"PFL": "TR8", "TER": "TR9", "SEP": "TR10", "SET": "TR11", "RPI": "TR12",
}

// Entrega el ZIP original de la empresa, sin extraer ni reescribir sus documentos.
func leerOriginal(dir, ruc, dia, tipo string) (archivoSOL, error) {
	tr, ok := codigosTR[tipo]
	if !ok {
		return archivoSOL{}, errors.New("TREGISTRO_OPCION_NO_DISPONIBLE")
	}
	nombre := regexp.MustCompile("(?i)^" + regexp.QuoteMeta(ruc) + "_(" + tipo + "|" + tr + ")_" + regexp.QuoteMeta(dia) + "(_[0-9]{6})?[.]zip$")
	files, err := os.ReadDir(dir)
	if err != nil {
		return archivoSOL{}, err
	}
	for _, f := range files {
		if !nombre.MatchString(f.Name()) || !f.Type().IsRegular() {
			continue
		}
		info, err := f.Info()
		if err != nil || info.Size() > maxPadronBytes {
			return archivoSOL{}, errIncompleto
		}
		raw, err := os.ReadFile(filepath.Join(dir, f.Name()))
		if err != nil {
			return archivoSOL{}, err
		}
		z, err := zip.NewReader(bytes.NewReader(raw), int64(len(raw)))
		if err != nil || len(z.File) == 0 {
			return archivoSOL{}, errIncompleto
		}
		return archivoSOL{Nombre: f.Name(), Bytes: raw}, nil
	}
	return archivoSOL{}, nil
}

func reporteOriginal(ctx context.Context, dir, ruc, tipo string) (archivoSOL, error) {
	dia := time.Now().In(time.FixedZone("Lima", -5*3600)).Format("02012006")
	pedido, descargando := false, false
	for i := 0; i < 32 && ctx.Err() == nil; i++ {
		if !descargando {
			estado, err := accionPadron(ctx, "descargar", tipo, ruc, dia)
			if err != nil {
				return archivoSOL{}, err
			}
			descargando = estado == "downloaded"
			if !descargando && !pedido {
				if estado != "waiting" {
					return archivoSOL{}, errors.New("TREGISTRO_CONTROLES_NO_DISPONIBLES")
				}
				estado, err = accionPadron(ctx, "solicitar", tipo, ruc, dia)
				if err != nil {
					return archivoSOL{}, err
				}
				if estado == "no-form" {
					return archivoSOL{}, errors.New("TREGISTRO_OPCION_NO_DISPONIBLE")
				}
				if estado != "registered" && estado != "pending" {
					break
				}
				pedido = true
			}
		}
		if chromedp.Do(ctx, chromedp.Sleep(2*time.Second)) != nil {
			break
		}
		if descargando {
			archivo, err := leerOriginal(dir, ruc, dia, tipo)
			if err != nil || archivo.Nombre != "" {
				return archivo, err
			}
		} else if _, err := accionPadron(ctx, "actualizar", tipo, ruc, dia); err != nil {
			return archivoSOL{}, err
		}
	}
	return archivoSOL{}, errors.New("SUNAT no entregó aún el archivo ZIP de T-Registro")
}
