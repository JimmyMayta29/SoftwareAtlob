package main

import (
	"context"
	_ "embed"
	"github.com/chromedp/cdproto/browser"
	"github.com/chromedp/cdproto/runtime"
	"github.com/chromedp/chromedp"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

//go:embed plame.js
var consultaDeclaraciones string

var nombreDeclaracion = regexp.MustCompile(`^20\d{2}(0[1-9]|1[0-2])\|\d{7,16}\|\d{2}/\d{2}/\d{4}$`)

func consultarPlame(ctx context.Context, ruc, usuario, clave, anio string) ([]archivoSOL, error) {
	archivos := []archivoSOL{}
	err := sesionLaboral(ctx, ruc, usuario, clave, true, func(ctx context.Context, perfil string) error {
		base := filepath.Join(perfil, "anexos")
		if err := os.Mkdir(base, 0700); err != nil {
			return err
		}
		_, err := chromedp.CallBrowser(ctx, browser.SetDownloadBehavior, browser.SetDownloadBehaviorParams{Behavior: browser.SetDownloadBehaviorBehaviorAllow, DownloadPath: base})
		if err != nil {
			return err
		}
		var mu sync.Mutex
		frames := map[string]bool{}
		if err := chromedp.Listen(ctx, func(event any) {
			mu.Lock()
			defer mu.Unlock()
			switch v := event.(type) {
			case *runtime.EventExecutionContextCreated:
				c := v.Context
				if c != nil && c.Name == "" && strings.TrimSuffix(c.Origin, "/") == "https://e-plataformaunica.sunat.gob.pe" {
					frames[c.UniqueID] = true
				}
			case *runtime.EventExecutionContextDestroyed:
				delete(frames, v.ExecutionContextUniqueID)
			case *runtime.EventExecutionContextsCleared:
				clear(frames)
			}
		}); err != nil {
			return err
		}
		ahora := time.Now().In(time.FixedZone("Lima", -5*3600))
		ultimo := 12
		if anio == ahora.Format("2006") {
			ultimo = int(ahora.Month())
		}
		js := "(" + consultaDeclaraciones + ")('" + ruc + "','" + anio + "'," + strconv.Itoa(ultimo) + ")"
		remaining := maxPadronBytes
		for ctx.Err() == nil {
			mu.Lock()
			ids := []string{""}
			for id := range frames {
				ids = append(ids, id)
			}
			mu.Unlock()
			for _, id := range ids {
				step, cancel := context.WithTimeout(ctx, 2*time.Second)
				res, e := chromedp.Run(step, chromedp.Evaluate[string](js, func(p *runtime.EvaluateParams) {
					if id != "" {
						p.UniqueContextID = id
					}
				}))
				cancel()
				if e != nil || res == "" {
					continue
				}
				if res == "FIN" {
					return nil
				}
				if !nombreDeclaracion.MatchString(res) || !strings.HasPrefix(res, anio) || len(archivos) >= 60 {
					return errIncompleto
				}
				b, e := esperarAnexo(ctx, base, remaining)
				if e != nil {
					return e
				}
				archivos = append(archivos, archivoSOL{Nombre: res, Bytes: b})
				remaining -= len(b)
			}
			if err := chromedp.Do(ctx, chromedp.Sleep(850*time.Millisecond)); err != nil {
				return err
			}
		}
		return ctx.Err()
	})
	if err != nil {
		return nil, err
	}
	return archivos, nil
}

// SOL reutiliza el nombre del ZIP. Retirarlo antes de pedir otra orden.
func esperarAnexo(ctx context.Context, dir string, remaining int) ([]byte, error) {
	step, cancel := context.WithTimeout(ctx, 25*time.Second)
	defer cancel()
	for step.Err() == nil {
		fs, e := os.ReadDir(dir)
		if e != nil {
			return nil, errIncompleto
		}
		if len(fs) == 1 && fs[0].Type().IsRegular() && strings.EqualFold(filepath.Ext(fs[0].Name()), ".zip") {
			f, e := fs[0].Info()
			if e != nil || f.Size() < 22 || f.Size() > int64(remaining) {
				return nil, errIncompleto
			}
			path := filepath.Join(dir, f.Name())
			b, e := os.ReadFile(path)
			if e != nil || len(b) > remaining || len(b) < 22 || string(b[:2]) != "PK" {
				return nil, errIncompleto
			}
			if os.Remove(path) == nil {
				return b, nil
			}
		}
		select {
		case <-step.Done():
			return nil, errIncompleto
		case <-time.After(130 * time.Millisecond):
		}
	}
	return nil, errIncompleto
}
