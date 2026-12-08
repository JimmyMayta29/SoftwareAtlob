import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

// Se compila una corrección acotada sobre el cliente de referencia sin modificar sus archivos.
export const seleccionarDescargaTRegistro = `(() => {
 const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/\\s+/g, ' ').trim();
 const items = Array.from(document.querySelectorAll('li, a, span')).sort((a,b) => norm(a.textContent).length - norm(b.textContent).length);
 const target = items.find(el => {
  const t=norm(el.textContent);
  return t.includes('descarga de informacion del prestador') || t.includes('descarga de informacion de prestadores') || /descarga de archivo personalizado t.?registro/.test(t);
 });
 if (!target) return false;
 target.click(); return true;
})()`;

export function adaptarClienteTRegistro(fuente: string): string {
  const inicio=fuente.indexOf('\t// 3. Localizar y abrir');
  const fin=fuente.indexOf('\t// Intentar registrar pedido TR3/TR5/TR6');
  const login='strings.Contains(strings.ToLower(curURL), "e-menu.sunat.gob.pe") && strings.Contains(strings.ToLower(curURL), "menuinternet")';
  if(inicio<0 || fin<=inicio || !fuente.includes(login)) throw new Error('El cliente T-Registro de referencia cambió. Revise el ajuste antes de compilar.');
  const bloque=`	// Abrir la opción autorizada, incluyendo su denominación actual en SOL.
	openedByMenu := false
	for intento := 0; intento < 16 && !openedByMenu; intento++ {
	 openedByMenu, _ = chromedp.Run(timeoutCtx, chromedp.Evaluate[bool](\`${seleccionarDescargaTRegistro}\`))
	 if !openedByMenu { time.Sleep(500*time.Millisecond) }
	}
	if !openedByMenu { return nil, errors.New("TREGISTRO_OPCION_NO_DISPONIBLE") }
	time.Sleep(3500*time.Millisecond)
	// Abrir el programa en su propio origen: el DOM de un iframe de otro host no es accesible desde Menú SOL.
	for nivel := 0; nivel < 3; nivel++ {
	 moduloURL, _ := chromedp.Run(timeoutCtx, chromedp.Evaluate[string](\`(() => {
	  const f=document.getElementById('iframeApplication') || document.querySelector('iframe');
	  return f ? f.src : '';
	 })()\`))
	 if moduloURL == "" || moduloURL == "about:blank" { break }
	 partes := strings.SplitN(moduloURL,"/",4)
	 if !strings.HasPrefix(moduloURL,"https://") || len(partes)<3 || !strings.HasSuffix(strings.ToLower(partes[2]),".sunat.gob.pe") {
	  return nil, errors.New("TREGISTRO_ORIGEN_NO_VALIDO")
	 }
	 if err := chromedp.Do(timeoutCtx,chromedp.Navigate(moduloURL)); err != nil { return nil,err }
	 time.Sleep(2000*time.Millisecond)
	}

`;
  return (fuente.slice(0,inicio)+bloque+fuente.slice(fin)).replace(login,'strings.HasPrefix(strings.ToLower(curURL), "https://e-menu.sunat.gob.pe/cl-ti-itmenu/") && strings.Contains(strings.ToLower(curURL), "menuinternet")');
}

export async function prepararOverlayLaboral(root: string) {
  const origen=resolve(root,'../Estudio DM/services/sire-go/internal/tregistro/sol_client.go');
  const temporal=join(root,'build','laboral-overlay');
  await mkdir(temporal,{recursive:true});
  const destino=join(temporal,'sol_client.go');
  await writeFile(destino,adaptarClienteTRegistro(await readFile(origen,'utf8')));
  const overlay=join(temporal,'overlay.json');
  await writeFile(overlay,JSON.stringify({Replace:{[origen]:destino}}));
  return overlay;
}
