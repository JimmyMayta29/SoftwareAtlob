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
   const etiqueta=norm(p.previousElementSibling?.textContent);
   if (etiqueta.length<160 && /^registro de trabaj/.test(etiqueta)) return !etiqueta.includes('del hogar');
   if (etiqueta.length<160 && /^registro (?:de (?:derechohabientes|pensionistas)|del empleador)/.test(etiqueta)) return false;
   const contexto=norm(p.textContent);
   if (contexto.length<2500 && (/^registro de trabaj/.test(contexto) && !contexto.includes('del hogar'))) return true;
  }
  return false;
 });
 if (!target) return false;
 target.click(); return true;
})()`;

const buscarReportesListos = `const norm=s=>(s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/\\s+/g,' ').trim();
 const tipo=s=>{s=norm(s);if(/tr0?3\\b|\\bide\\b|datos de identificacion/.test(s))return 'TR3';if(/tr0?5\\b|\\btra\\b|datos laborales del trabajador/.test(s))return 'TR5';if(/tr0?6\\b|\\bssa\\b|datos de seguridad social/.test(s))return 'TR6';return '';};
 const controles=Array.from(doc.querySelectorAll('a,button,input[type="button"],input[type="submit"]'));
 const ticket=f=>{const n=(f.querySelector('td')?.textContent || '').trim();return /^\\d+$/.test(n)?Number(n):0;};
 const ultimos=new Map();
 for(const fila of Array.from(doc.querySelectorAll('tr')).sort((a,b)=>ticket(b)-ticket(a))){const t=tipo(fila.textContent);if(ticket(fila)>0&&t&&!ultimos.has(t))ultimos.set(t,fila);}
 const pendiente=f=>/pendiente|en proceso|procesando|registrado/.test(norm(f?.cells?.[2]?.textContent || f?.textContent));
 const terminado=f=>/terminado|atendido|generado|disponible|procesado|concluido/.test(norm(f?.textContent));
 const enlace=f=>controles.find(el=>el.closest('tr')===f && !/cancelar/.test(norm(el.textContent)) && (el.closest('td')?.cellIndex===3 || /descarg|\\.zip|\\.txt|\\.ide|\\.tra|\\.ssa/.test(norm((el.getAttribute('href') || '')+' '+(el.getAttribute('onclick') || '')+' '+el.textContent+' '+(el.value || '')))));
 const listos=['TR3','TR5','TR6'].map(t=>{const fila=ultimos.get(t);return fila&&terminado(fila)?enlace(fila):null;});`;

export const solicitarReportesTRegistro = `(() => {
 const doc=document, renovar=__RENOVAR__, reporte='__REPORTE__';
 ${buscarReportesListos}
 const existente=ultimos.get(reporte);
 if(existente && (pendiente(existente) || (!renovar && terminado(existente))))return 'EXISTENTE';
 // SOL solo admite un pedido activo, incluso cuando el botón sigue habilitado.
 if(Array.from(doc.querySelectorAll('tr')).some(f=>ticket(f)>0 && pendiente(f)))return 'ESPERANDO';
 const registrar=controles.find(el=>el.getClientRects().length && /^registrar pedido$/.test(norm(el.textContent || el.value).trim()));
 if(!registrar)return 'SIN_CONTROLES';
 if(registrar.disabled)return 'ESPERANDO';
 const selector=Array.from(doc.querySelectorAll('select')).find(el=>el.getClientRects().length && Array.from(el.options).some(o=>tipo(o.textContent)===reporte));
 if(!selector)return 'SIN_CONTROLES';
 const opcion=Array.from(selector.options).find(o=>tipo(o.textContent)===reporte);
 if(selector.disabled || opcion.disabled)return 'ESPERANDO';
 selector.value=opcion.value;
 selector.dispatchEvent(new Event('input',{bubbles:true}));
 selector.dispatchEvent(new Event('change',{bubbles:true}));
 if(selector.value!==opcion.value || registrar.disabled)return 'ESPERANDO';
 registrar.click();return 'SOLICITADO';
})()`;

export const abrirPanelReportesTRegistro = `(() => {
 const norm=s=>(s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/\\s+/g,' ').trim();
 const selects=Array.from(document.querySelectorAll('select'));
 if(selects.some(s=>s.getClientRects().length && Array.from(s.options).some(o=>/tr0?3\\b|datos de identificacion/.test(norm(o.textContent)))))return 'PANEL';
 const tab=Array.from(document.querySelectorAll('a,button,[role="tab"]')).find(e=>e.getClientRects().length && /^descarga de informacion del prestador de servicios$/.test(norm(e.textContent || e.value)));
 if(tab){tab.click();return 'ABRIENDO';}return 'SIN_CONTROLES';
})()`;

export const consultarReportesTRegistro = `(() => {
 const doc=document;
 ${buscarReportesListos}
 if(listos.every(Boolean)){listos.forEach(el=>el.click());return 'DESCARGANDO';}
 const actualizar=controles.find(el=>el.getClientRects().length && /^actualizar$/.test(norm(el.textContent || el.value).trim()));
 if(actualizar){actualizar.click();return 'ESPERANDO';}return 'SIN_CONTROLES';
})()`;

export function adaptarClienteTRegistro(fuente: string): string {
  const inicio=fuente.indexOf('\t// 3. Localizar y abrir');
  const fin=fuente.indexOf('\t// Intentar registrar pedido TR3/TR5/TR6');
  const login='strings.Contains(strings.ToLower(curURL), "e-menu.sunat.gob.pe") && strings.Contains(strings.ToLower(curURL), "menuinternet")';
  if(inicio<0 || fin<=inicio || !fuente.includes(login)) throw new Error('El cliente T-Registro de referencia cambió. Revise el ajuste antes de compilar.');
  const bloque=`	// Abrir la opción autorizada dentro de Menú SOL.
	openedByMenu := false
	for intento := 0; intento < 16 && !openedByMenu; intento++ {
	 openedByMenu, _ = chromedp.Run(timeoutCtx, chromedp.Evaluate[bool](\`${seleccionarDescargaTRegistro}\`))
	 if !openedByMenu { time.Sleep(500*time.Millisecond) }
	}
	if !openedByMenu { return nil, errors.New("TREGISTRO_OPCION_NO_DISPONIBLE") }
	time.Sleep(3500*time.Millisecond)
	// Conservar el marco y su sesión: SUNAT puede cargar el programa mediante POST.
	evaluarReporte := func(script string) (string,error) {
	 contextosMu.Lock()
	 ids := make([]string,0,len(contextos))
	 for id := range contextos { ids=append(ids,id) }
	 contextosMu.Unlock()
	 for _, id := range ids {
	  valor, err := chromedp.Run(timeoutCtx,chromedp.Evaluate[string](script,func(p *cdpruntime.EvaluateParams){p.UniqueContextID=id}))
	  if err==nil && valor!="SIN_CONTROLES" { return valor,nil }
	 }
	 return "SIN_CONTROLES",nil
	}

`;
  const escucha=`var contextosMu sync.Mutex
 contextos := map[string]bool{}
 escuchar := func(ev any) {
  switch e:=ev.(type) {
  case *cdpruntime.EventExecutionContextCreated:
   if !EsContextoReporteTRegistro(e.Context) { return }
   contextosMu.Lock();contextos[e.Context.UniqueID]=true;contextosMu.Unlock()
  case *cdpruntime.EventExecutionContextDestroyed:
   contextosMu.Lock();delete(contextos,e.ExecutionContextUniqueID);contextosMu.Unlock()
  case *cdpruntime.EventExecutionContextsCleared:
   contextosMu.Lock();clear(contextos);contextosMu.Unlock()
  }
 }
 runCtx, cancelRun := chromedp.NewContext(allocCtx,chromedp.WithListener(escuchar))`;
  let adaptado=(fuente.slice(0,inicio)+bloque+fuente.slice(fin)).replace(login,'strings.HasPrefix(strings.ToLower(curURL), "https://e-menu.sunat.gob.pe/cl-ti-itmenu/") && strings.Contains(strings.ToLower(curURL), "menuinternet")');
  if(!adaptado.includes('runCtx, cancelRun := chromedp.NewContext(allocCtx)')) throw new Error('Cambió el inicio del navegador T-Registro.');
  adaptado=adaptado.replace('"context"','"context"\n "encoding/json"\n "net/url"\n cdpruntime "github.com/chromedp/cdproto/runtime"').replace('runCtx, cancelRun := chromedp.NewContext(allocCtx)',escucha);
  if(!['if len(collectedFiles) > 0 {','if len(collectedFiles) == 0 {','!strings.HasSuffix(lower, ".ide") {'].every(t=>adaptado.includes(t))) throw new Error('Cambió la lectura de reportes T-Registro.');
  adaptado=adaptado.replace('if len(collectedFiles) > 0 {','if ReportesTRegistroCompletos(collectedFiles) {').replace('if len(collectedFiles) == 0 {','if !ReportesTRegistroCompletos(collectedFiles) {').replace('!strings.HasSuffix(lower, ".ide") {','!strings.HasSuffix(lower, ".ide") && !strings.HasSuffix(lower, ".ssa") && !strings.HasSuffix(lower, ".per") {');
  const pedidoInicio=adaptado.indexOf('\t// Intentar registrar pedido TR3/TR5/TR6');
  const pedidoFin=adaptado.indexOf('\t// Esperar descargas',pedidoInicio);
  const consultaInicio=adaptado.indexOf('\t\t// Pulsar "Actualizar"');
  const consultaFin=adaptado.indexOf('\t\ttime.Sleep(3 * time.Second)',consultaInicio);
  if(pedidoInicio<0 || pedidoFin<0 || consultaInicio<0 || consultaFin<0) throw new Error('Cambió el flujo de pedidos de T-Registro.');
  adaptado=adaptado.slice(0,consultaInicio)+`\t\t_, _ = evaluarReporte(\`${consultarReportesTRegistro}\`)\n\n`+adaptado.slice(consultaFin);
  const pedido=`	// Abrir la pestaña de descarga en el contexto real del programa, sin cambiar sus permisos.
 panelListo := false
 for intento:=0;intento<12;intento++ {
  accion,_:=evaluarReporte(\`${abrirPanelReportesTRegistro}\`)
  if accion=="PANEL" { panelListo=true;break }
  time.Sleep(750*time.Millisecond)
 }
 if !panelListo { return nil,errors.New("TREGISTRO_CONTROLES_NO_DISPONIBLES") }
 renovar := "false"
 if os.Getenv("SUNAT_TREGISTRO_RENOVAR") == "true" { renovar = "true" }
 for _, reporte := range []string{"TR3","TR5","TR6"} {
  script := strings.ReplaceAll(strings.ReplaceAll(\`${solicitarReportesTRegistro}\`,"__RENOVAR__",renovar),"__REPORTE__",reporte)
  accion, err := evaluarReporte(script)
  if err != nil { return nil,err }
  if accion == "SIN_CONTROLES" { return nil,errors.New("TREGISTRO_CONTROLES_NO_DISPONIBLES") }
  if accion == "ESPERANDO" { break }
  if accion == "SOLICITADO" { time.Sleep(1200*time.Millisecond); break }
 }

`;
  return adaptado.slice(0,pedidoInicio)+pedido+adaptado.slice(pedidoFin)+`
func EsContextoReporteTRegistro(c *cdpruntime.ExecutionContextDescription) bool {
 if c==nil || c.UniqueID=="" || !OrigenTRegistroValido(c.Origin) { return false }
 raw,err:=json.Marshal(c)
 var datos struct{ AuxData struct{ IsDefault bool } }
 return err==nil && json.Unmarshal(raw,&datos)==nil && datos.AuxData.IsDefault
}
func OrigenTRegistroValido(origen string) bool {
 u,err:=url.Parse(origen)
 return err==nil && u.Scheme=="https" && u.User==nil && strings.HasSuffix(strings.ToLower(u.Hostname()),".sunat.gob.pe")
}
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
