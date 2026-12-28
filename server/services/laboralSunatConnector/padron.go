package main

import (
	"context"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/chromedp/cdproto/browser"
	"github.com/chromedp/chromedp"
)

const tRegistroReportURL = "https://e-menu.sunat.gob.pe/cl-ti-itmenu/MenuInternet.htm?action=execute&code=10.5.3.1.3&s=ww1"
const tramitesYConsultasURL = "https://e-menu.sunat.gob.pe/cl-ti-itmenucabina/MenuInternet.htm"
const maxPadronBytes = 10 * 1024 * 1024

type archivoSOL struct {
	Nombre string `json:"name"`
	Bytes  []byte `json:"base64"`
}

func consultarPadron(ctx context.Context, ruc, usuario, clave string) ([]archivoSOL, error) {
	return consultarPadronSOL(ctx, ruc, usuario, clave, "")
}

func consultarPadronSOL(ctx context.Context, ruc, usuario, clave, reporte string) ([]archivoSOL, error) {
	var archivos []archivoSOL
	err := sesionPadron(ctx, ruc, usuario, clave, func(ctx context.Context, profile string) error {
		downloads := filepath.Join(profile, "padron")
		if err := os.Mkdir(downloads, 0700); err != nil {
			return err
		}
		if _, err := chromedp.CallBrowser(ctx, browser.SetDownloadBehavior, browser.SetDownloadBehaviorParams{
			Behavior: browser.SetDownloadBehaviorBehaviorAllow, DownloadPath: downloads,
		}); err != nil {
			return err
		}
		if err := chromedp.Do(ctx, chromedp.Navigate(tRegistroReportURL)); err != nil {
			return errors.New("No se pudo abrir Consultas y reportes de T-Registro en SUNAT.")
		}

		page, closePage := buscarFormularioPadron(ctx)
		defer closePage()
		if page == nil {
			return errors.New("SUNAT no mostró Descarga de Información del Prestador. Revise el permiso de T-Registro del usuario SOL.")
		}
		if reporte != "" {
			archivo, err := reporteOriginal(page, downloads, ruc, reporte)
			if err != nil {
				return err
			}
			archivos = []archivoSOL{archivo}
			return nil
		}
		// Consultas inicializa la sesión de prestadores. El registro individual
		// ofrece las constancias de baja que no figuran en el TRA de hoy.
		if err := chromedp.Do(ctx, chromedp.Navigate(individualURL)); err != nil {
			return errIncompleto
		}
		var readErr error
		archivos, readErr = recogerFichas(ctx, downloads)
		return readErr
	})
	if err != nil {
		return nil, err
	}
	return archivos, nil
}

func portalSUNAT(raw string) bool {
	address, err := url.Parse(raw)
	if err != nil || address.Scheme != "https" {
		return false
	}
	host := strings.ToLower(address.Hostname())
	return host == "sunat.gob.pe" || strings.HasSuffix(host, ".sunat.gob.pe")
}

// Opera los controles visibles de Consultas y reportes. Nunca usa las opciones de alta o baja.
const pantallaPadron = `(() => {
	const normalize = value => (value || '').normalize('NFD').replace(/\p{M}/gu,'').toUpperCase().trim();
	const visible = element => Boolean(element && element.getClientRects().length && getComputedStyle(element).visibility !== 'hidden');
	const caption = element => normalize(element.innerText || element.textContent || element.value || element.title);
	const kinds = {
		IDE: /\bTR3\b|DATOS DE IDENTIFICACION/,
		TRA: /\bTR5\b|DATOS LABORALES DEL TRABAJADOR/,
		SSA: /\bTR6\b|DATOS DE SEGURIDAD SOCIAL/,
	};
	const extra = {
		DIR:/\bTR4\b|DIRECCION/, PEN:/\bTR7\b|^PENSIONISTAS?$/, PFL:/\bTR8\b|PERSONAL EN FORMACION/,
		TER:/\bTR9\b|PERSONAL DE TERCEROS/, SEP:/\bTR10\b|EDUCATIVA.*PENDIENTE/,
		SET:/\bTR11\b|EDUCATIVA.*TODOS/, RPI:/\bTR12\b|INCONSISTENCIAS.*PENSION/
	};
	const findCriteria = doc => [...doc.querySelectorAll('select')].find(element =>
		visible(element) && [kinds.IDE,kinds.TRA,kinds.SSA].every(kind => [...element.options].some(option => kind.test(caption(option)))));
	Object.assign(kinds,extra);
	const bind = doc => ({doc, criteria:findCriteria(doc)});
	const screens = [bind(document)];
	for (const frame of document.querySelectorAll('iframe,frame')) {
		try { if (frame.contentDocument) screens.push(bind(frame.contentDocument)); } catch {}
	}
	const active = screens.find(screen => screen.criteria);
	if (!active) {
		if (options.accion === 'ready') {
			for (const {doc} of screens) {
				const tab = doc.querySelector('a#adescarga');
				if (tab && visible(tab) && /^DESCARGA DE INFORMACION DEL PRESTADOR/.test(caption(tab)) &&
					!tab.closest('li.active') && !tab.dataset.atlobAbierta) {
					tab.dataset.atlobAbierta = '1';
					tab.click();
					return 'opening';
				}
			}
		}
		return 'no-form';
	}
	const {doc,criteria} = active;
	const controls = [...doc.querySelectorAll('a,button,input[type=button],input[type=submit]')].filter(visible);
	const button = text => controls.find(element => caption(element) === text);
	const tipo = options.tipo;
	if (options.accion === 'ready') return button('REGISTRAR PEDIDO') ? 'ready' : 'no-form';
	const notice = [...doc.querySelectorAll('.modal')].find(visible);
	if (notice) {
		const acknowledge = [...notice.querySelectorAll('button')].filter(e => visible(e) && caption(e) !== '' && caption(e) !== '×');
		if (acknowledge.length !== 1 || caption(acknowledge[0]) !== 'ACEPTAR' ||
			!/REGISTR/.test(caption(notice)) || !/PEDIDO|SOLICITUD|DESCARGA/.test(caption(notice)) ||
			/ERROR|CONFIRMA|DESEA|¿/.test(caption(notice))) return 'notice';
		acknowledge[0].click();
	}
	if (options.accion === 'actualizar') {
		const update = button('ACTUALIZAR');
		if (update) update.click();
		return update ? 'updated' : 'no-update';
	}
	if (options.accion === 'descargar') {
		const namePattern = new RegExp('^' + options.ruc + '_' + options.codigo + '_' + options.dia + '(?:_\\d{6})?\\.ZIP$', 'i');
		const link = controls.find(element => [element.innerText, element.title, element.textContent].some(value => namePattern.test((value || '').trim())));
		if (!link) {
			// En SOL el ticket puede mostrar solo el icono de descarga, sin nombre de archivo.
			const ticket = row => Number((row.cells[0]?.textContent || '').trim());
			const rows = [...doc.querySelectorAll('tr')].filter(row=>ticket(row)>0 && kinds[tipo]?.test(caption(row.cells[1]||row)));
			const last = rows.sort((a,b)=>ticket(b)-ticket(a))[0];
			if (!last || !/^(TERMINADO|ATENDIDO|GENERADO|DISPONIBLE|PROCESADO|CONCLUIDO)$/.test(caption(last.cells[2]||last))) return 'waiting';
			const target = controls.find(el=>el.closest('tr')===last && el.closest('td')?.cellIndex===3 && !/CANCELAR/.test(caption(el)));
			if (!target || target.disabled) return 'waiting';
			target.click();
			return 'downloaded';
		}
		link.click();
		return 'downloaded';
	}
	const tickets = doc.querySelector('#table-lista-masivo') || doc;
	const pending = [...tickets.querySelectorAll('tr')].map(row => normalize(row.innerText))
		.filter(text => /\b(PENDIENTE|EN PROCESO|REGISTRAD[OA])\b/.test(text) && !/\.ZIP\b/.test(text));
	if (pending.length) return pending.some(text => kinds[tipo].test(text)) ? 'pending' : 'other-pending';
	const selected = [...criteria.options].find(option => kinds[tipo].test(caption(option)));
	const register = button('REGISTRAR PEDIDO');
	if (!selected || !register) return 'no-form';
	if (criteria.disabled || selected.disabled || register.disabled) return 'other-pending';
	criteria.value = selected.value;
	criteria.dispatchEvent(new Event('input', {bubbles:true}));
	criteria.dispatchEvent(new Event('change', {bubbles:true}));
	register.click();
	return 'registered';
})()`

func accionPadron(ctx context.Context, accion, tipo, ruc, dia string) (string, error) {
	var script = fmt.Sprintf(`((options) => %s)({accion:%q,tipo:%q,ruc:%q,dia:%q,tr:%q,codigo:%q})`,
		pantallaPadron, accion, tipo, ruc, dia, codigosTR[tipo], "(?:"+tipo+"|"+codigosTR[tipo]+")")
	return chromedp.Run(ctx, chromedp.Evaluate[string](script))
}

func buscarFormularioPadron(ctx context.Context) (context.Context, context.CancelFunc) {
	deadline, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()
	for deadline.Err() == nil {
		if ready, _ := accionPadron(deadline, "ready", "", "", ""); ready == "ready" {
			return ctx, func() {}
		}
		targets, _ := chromedp.Targets(deadline)
		for _, target := range targets {
			if target.Type != "iframe" || !portalSUNAT(target.URL) {
				continue
			}
			frame, closeFrame := chromedp.NewContext(ctx, chromedp.WithTargetID(target.TargetID))
			probe, stopProbe := context.WithTimeout(frame, 1200*time.Millisecond)
			ready, _ := accionPadron(probe, "ready", "", "", "")
			stopProbe()
			if ready == "ready" {
				return frame, closeFrame
			}
			closeFrame()
		}
		if chromedp.Do(deadline, chromedp.Sleep(600*time.Millisecond)) != nil {
			break
		}
	}
	return nil, func() {}
}
