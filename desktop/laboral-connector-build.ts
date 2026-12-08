import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

// Se compila una corrección acotada sobre el cliente de referencia sin modificar sus archivos.
export const seleccionarDescargaTRegistro = `(() => {
 const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/\\s+/g, ' ').trim();
 const items = Array.from(document.querySelectorAll('li, a, span')).sort((a,b) => norm(a.textContent).length - norm(b.textContent).length);
 const target = items.find(el => {
  const t=norm(el.textContent);
  if (t.includes('descarga de informacion del prestador') || t.includes('descarga de informacion de prestadores')) return true;
  if (!/^consultas(?:,| y)? reportes(?: y descargas)?$/.test(t)) return false;
  for (let p=el.parentElement;p && p!==document.body;p=p.parentElement) {
   const contexto=norm(p.textContent);
   if (contexto.length<2500 && (/^t.?registro\\b/.test(contexto) || contexto.includes('registro de trabaj'))) return true;
  }
  return false;
 });
 if (!target) return false;
 target.click(); return true;
})()`;

const buscarReportesListos = `const norm=s=>(s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase();
 const tipo=s=>{s=norm(s);if(/tr3\\b|\\bide\\b|datos de identificacion/.test(s))return 'TR3';if(/tr5\\b|\\btra\\b|datos laborales del trabajador/.test(s))return 'TR5';if(/tr6\\b|\\bssa\\b|datos de seguridad social/.test(s))return 'TR6';return '';};
 const controles=Array.from(doc.querySelectorAll('a,button,input[type="button"],input[type="submit"]'));
 const ticket=f=>{const n=(f.querySelector('td')?.textContent || '').trim();return /^\\d+$/.test(n)?Number(n):0;};
 const ultimos=new Map();
 for(const fila of Array.from(doc.querySelectorAll('tr')).sort((a,b)=>ticket(b)-ticket(a))){const t=tipo(fila.textContent);if(ticket(fila)>0&&t&&!ultimos.has(t))ultimos.set(t,fila);}
 const terminado=f=>/terminado|atendido|generado|disponible|procesado|concluido/.test(norm(f?.textContent));
 const enlace=f=>controles.find(el=>el.closest('tr')===f && /descarg|\\.zip|\\.txt|\\.ide|\\.tra|\\.ssa/.test(norm((el.getAttribute('href') || '')+' '+(el.getAttribute('onclick') || '')+' '+el.textContent+' '+(el.value || ''))));
 const listos=['TR3','TR5','TR6'].map(t=>{const fila=ultimos.get(t);return fila&&terminado(fila)?enlace(fila):null;});`;

export const solicitarReportesTRegistro = `(() => {
 const doc=document, renovar=__RENOVAR__, reporte='__REPORTE__';
 ${buscarReportesListos}
 const existente=ultimos.get(reporte);
 if(existente && (/pendiente|en proceso|procesando|registrado/.test(norm(existente.textContent)) || (!renovar && terminado(existente))))return 'EXISTENTE';
 const registrar=controles.find(el=>el.getClientRects().length && /^registrar pedido$/.test(norm(el.textContent || el.value).trim()));
 if(!registrar)return 'SIN_CONTROLES';
 const selector=Array.from(doc.querySelectorAll('select')).find(el=>el.getClientRects().length && Array.from(el.options).some(o=>tipo(o.textContent)===reporte));
 if(!selector)return 'SIN_CONTROLES';
 const opcion=Array.from(selector.options).find(o=>tipo(o.textContent)===reporte);
 selector.value=opcion.value;selector.dispatchEvent(new Event('change',{bubbles:true}));registrar.click();return 'SOLICITADO';
})()`;

export const consultarReportesTRegistro = `(() => {
 const doc=document;
 ${buscarReportesListos}
 if(listos.every(Boolean)){listos.forEach(el=>el.click());return true;}
 const actualizar=controles.find(el=>el.getClientRects().length && /^actualizar$/.test(norm(el.textContent || el.value).trim()));
 if(actualizar)actualizar.click();return false;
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
  let adaptado=(fuente.slice(0,inicio)+bloque+fuente.slice(fin)).replace(login,'strings.HasPrefix(strings.ToLower(curURL), "https://e-menu.sunat.gob.pe/cl-ti-itmenu/") && strings.Contains(strings.ToLower(curURL), "menuinternet")');
  if(!['if len(collectedFiles) > 0 {','if len(collectedFiles) == 0 {','!strings.HasSuffix(lower, ".ide") {'].every(t=>adaptado.includes(t))) throw new Error('Cambió la lectura de reportes T-Registro.');
  adaptado=adaptado.replace('if len(collectedFiles) > 0 {','if ReportesTRegistroCompletos(collectedFiles) {').replace('if len(collectedFiles) == 0 {','if !ReportesTRegistroCompletos(collectedFiles) {').replace('!strings.HasSuffix(lower, ".ide") {','!strings.HasSuffix(lower, ".ide") && !strings.HasSuffix(lower, ".ssa") && !strings.HasSuffix(lower, ".per") {');
  const pedidoInicio=adaptado.indexOf('\t// Intentar registrar pedido TR3/TR5/TR6');
  const pedidoFin=adaptado.indexOf('\t// Esperar descargas',pedidoInicio);
  const consultaInicio=adaptado.indexOf('\t\t// Pulsar "Actualizar"');
  const consultaFin=adaptado.indexOf('\t\ttime.Sleep(3 * time.Second)',consultaInicio);
  if(pedidoInicio<0 || pedidoFin<0 || consultaInicio<0 || consultaFin<0) throw new Error('Cambió el flujo de pedidos de T-Registro.');
  adaptado=adaptado.slice(0,consultaInicio)+`\t\t_, _ = chromedp.Run(timeoutCtx,chromedp.Evaluate[bool](\`${consultarReportesTRegistro}\`))\n\n`+adaptado.slice(consultaFin);
  const pedido=`\t// Abrir la sección de reportes; el archivo personalizado ENC no corresponde a TR3/TR5/TR6.
 _, _ = chromedp.Run(timeoutCtx,chromedp.Evaluate[bool](\`(() => {
  const el=Array.from(document.querySelectorAll('a,button,span')).sort((a,b)=>(a.textContent || '').length-(b.textContent || '').length).find(e=>(e.textContent || '').toLowerCase().includes('descarga de información del prestador') || (e.textContent || '').toLowerCase().includes('descarga de informacion del prestador'));
  if(el)el.click();return !!el;
 })()\`))
 time.Sleep(900*time.Millisecond)
 renovar := "false"
 if os.Getenv("SUNAT_TREGISTRO_RENOVAR") == "true" { renovar = "true" }
 for _, reporte := range []string{"TR3","TR5","TR6"} {
  script := strings.ReplaceAll(strings.ReplaceAll(\`${solicitarReportesTRegistro}\`,"__RENOVAR__",renovar),"__REPORTE__",reporte)
  accion, err := chromedp.Run(timeoutCtx,chromedp.Evaluate[string](script))
  if err != nil { return nil,err }
  if accion == "SIN_CONTROLES" { return nil,errors.New("TREGISTRO_CONTROLES_NO_DISPONIBLES") }
  if accion == "SOLICITADO" { time.Sleep(1200*time.Millisecond) }
 }

`;
  return adaptado.slice(0,pedidoInicio)+pedido+adaptado.slice(pedidoFin)+`
func ReportesTRegistroCompletos(files map[string][]byte) bool {
 _, nombres := ParseZipOrTxtBundle(files)
 tipos := map[string]bool{}
 for _, nombre := range nombres {
  n := strings.ToUpper(nombre)
  if strings.Contains(n,"TR3") || strings.HasSuffix(n,".IDE") { tipos["TR3"]=true }
  if strings.Contains(n,"TR5") || strings.HasSuffix(n,".TRA") { tipos["TR5"]=true }
  if strings.Contains(n,"TR6") || strings.HasSuffix(n,".SSA") { tipos["TR6"]=true }
 }
 return len(tipos)==3
}
`;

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
