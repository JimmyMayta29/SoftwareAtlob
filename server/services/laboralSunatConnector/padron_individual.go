package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/chromedp/chromedp"
)

const individualURL = "https://e-menu.sunat.gob.pe/cl-ti-itmenu/MenuInternet.htm?action=execute&code=10.5.3.1.1&s=ww1"

var errIncompleto = errors.New("SUNAT no entregó todas las fichas del padrón y su histórico. No se importó un padrón parcial.")

type paginaRegistro struct {
	Desde int
	Hasta int
	Total int
	Docs  []string
}

// El histórico se actualiza al marcar el control. Buscar con el número vacío
// limpia la tabla. Solo se abre el enlace de categoría TRA, nunca Modificar.
const tablaRegistro = `(() => {
 const grid=document.getElementById('gridConsulta'), check=document.getElementById('chkHistorico');
 if(!grid || !check || check.checked!==hist) return null;
 const norm=v=>(v||'').toUpperCase().replace(/\s+/g,' ').trim();
 const rows=[...grid.querySelectorAll('tr')].filter(row=>row.cells.length===8 && row.cells[0].tagName==='TD');
 const next=grid.querySelector('[title="Next Page"],[title="Página siguiente"]');
 const range=norm(next?.closest('table')?.innerText || grid.innerText).match(/(\d+)\s*[-–]\s*(\d+)\s*(?:DE|OF|\/)?\s*(\d+)/);
 if (!range) return null;
 const [desde,hasta,total]=range.slice(1).map(Number);
 if (!total && !rows.length) return {desde:0,hasta:0,total:0,docs:[]};
 if (!desde || rows.length!==hasta-desde+1 || hasta>total) return null;
 const docs=[];
 for (const r of rows) {
   const link = [...r.cells[0].querySelectorAll('a')].find(a=>norm(a.innerText)==='TRA');
   if(!link) {
     if(/\bTRA\b/.test(norm(r.cells[0].innerText))) return null;
     continue;
   }
   const state=norm(r.cells[5].innerText);
   if (hist ? state!=='BAJA' : !/^ACTIVO/.test(state)) return null;
   const number=norm(r.cells[1].innerText).match(/([A-Z0-9]{5,15})$/)?.[1];
   if (!number) return null;
   docs.push(number);
   if (doc && number===doc) {
     grid.querySelectorAll('[data-ficha-sol]').forEach(el=>el.removeAttribute('data-ficha-sol'));
     link.setAttribute('data-ficha-sol','tra');
     return true; }
 }
 if (doc==='next') {
   if(!next || hasta>=total) return false;
   next.click();return true;
 }
 if(doc) return false;
 return {desde,hasta,total,docs};
})()`

func registroJS(hist bool, doc string) string {
	return fmt.Sprintf("((hist,doc)=>%s)(%t,%q)", tablaRegistro, hist, doc)
}

func paginaSOL(ctx context.Context, hist bool, first int) (*paginaRegistro, error) {
	step, cancel := context.WithTimeout(ctx, 9*time.Second)
	defer cancel()
	for step.Err() == nil {
		p, err := chromedp.Run(step, chromedp.Evaluate[*paginaRegistro](registroJS(hist, "")))
		if err == nil && p != nil && (p.Desde == first || (first == 1 && p.Total == 0)) {
			return p, nil
		}
		if chromedp.Do(step, chromedp.Sleep(180*time.Millisecond)) != nil {
			break
		}
	}
	return nil, errIncompleto
}

func recogerFichas(ctx context.Context, dir string) ([]archivoSOL, error) {
	var files []archivoSOL
	remaining := maxPadronBytes
	for _, hist := range []bool{false, true} {
		state := "ACTIVO"
		if hist {
			state = "BAJA"
			ok, err := chromedp.Run(ctx, chromedp.Evaluate[bool](`(()=>{const c=document.getElementById('chkHistorico');if(!c||c.checked)return false;c.click();return c.checked})()`))
			if err != nil || !ok {
				return nil, errIncompleto
			}
		}
		seen := map[string]bool{}
		total := -1
		for first := 1; ; {
			p, err := paginaSOL(ctx, hist, first)
			if err != nil || (total >= 0 && p.Total != total) {
				return nil, errIncompleto
			}
			total = p.Total
			for _, doc := range p.Docs {
				if seen[doc] {
					return nil, errIncompleto
				}
				seen[doc] = true
				ok, err := chromedp.Run(ctx, chromedp.Evaluate[bool](registroJS(hist, doc)))
				if err != nil || !ok {
					return nil, errIncompleto
				}
				// Un único clic por trabajador. Un reintento de clic puede
				// dejar una segunda descarga pendiente para la fila siguiente.
				click, done := context.WithTimeout(ctx, 5*time.Second)
				err = chromedp.Do(click, chromedp.Click(chromedp.CSS("a[data-ficha-sol=tra]")))
				done()
				if err != nil {
					return nil, errIncompleto
				}
				b, err := esperarFicha(ctx, dir, remaining)
				if err != nil {
					return nil, err
				}
				files = append(files, archivoSOL{Nombre: state + "_" + doc + ".pdf", Bytes: b})
				remaining -= len(b)
				if err := chromedp.Do(ctx, chromedp.Sleep(380*time.Millisecond)); err != nil {
					return nil, err
				}
			}
			if p.Hasta == p.Total {
				break
			}
			if p.Hasta < first {
				return nil, errIncompleto
			}
			ok, err := chromedp.Run(ctx, chromedp.Evaluate[bool](registroJS(hist, "next")))
			if err != nil || !ok {
				return nil, errIncompleto
			}
			first = p.Hasta + 1
		}
	}
	if len(files) == 0 {
		return nil, errIncompleto
	}
	return files, nil
}

func esperarFicha(ctx context.Context, dir string, remaining int) ([]byte, error) {
	return esperarPDF(ctx, dir, remaining, 35*time.Second)
}

func esperarPDF(ctx context.Context, dir string, remaining int, plazo time.Duration) ([]byte, error) {
	limit := min(remaining, 1<<20)
	step, cancel := context.WithTimeout(ctx, plazo)
	defer cancel()
	for step.Err() == nil {
		entries, err := os.ReadDir(dir)
		if err != nil {
			return nil, errIncompleto
		}
		finales := 0
		for _, e := range entries {
			if strings.EqualFold(filepath.Ext(e.Name()), ".pdf") {
				finales++
			}
		}
		if finales > 1 {
			// No asociar por orden archivos simultáneos o atrasados.
			return nil, errIncompleto
		}
		for _, entry := range entries {
			if !entry.Type().IsRegular() || !strings.EqualFold(filepath.Ext(entry.Name()), ".pdf") {
				continue
			}
			path := filepath.Join(dir, entry.Name())
			f, err := os.Open(path)
			if err != nil {
				return nil, errIncompleto
			}
			data, err := io.ReadAll(io.LimitReader(f, int64(limit)+1))
			f.Close()
			if err == nil && len(data) == 0 {
				continue
			}
			if err != nil || len(data) > limit || len(data) < 5 || string(data[:5]) != "%PDF-" {
				return nil, errIncompleto
			}
			// En Windows Chromium puede mantener la ficha abierta después del cambio de nombre.
			if os.Remove(path) != nil {
				continue
			}
			return data, nil
		}
		select {
		case <-step.Done():
			return nil, errIncompleto
		case <-time.After(110 * time.Millisecond):
		}
	}
	return nil, errIncompleto
}
