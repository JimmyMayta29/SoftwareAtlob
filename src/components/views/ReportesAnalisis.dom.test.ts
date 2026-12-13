import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync,readFileSync,writeFileSync,readdirSync,mkdirSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
const carpeta=mkdtempSync(join(tmpdir(),'reportes-analisis-'));
const evidencia=resolve('build/reportes-analisis-20261213');mkdirSync(evidencia,{recursive:true});
try{
 const compilacion=spawnSync(process.execPath,[resolve('node_modules/vite/bin/vite.js'),'build'],{encoding:'utf8',windowsHide:true,timeout:120000});
 assert.equal(compilacion.status,0,compilacion.stderr);
 writeFileSync(join(carpeta,'contexto.tsx'),`import React from 'react';export const Contexto=React.createContext<any>({});export const useEmpresaPeriodo=()=>React.useContext(Contexto);`);
 writeFileSync(join(carpeta,'avisos.ts'),`export const useToast=()=>Object.fromEntries(['success','error','warning','info'].map(k=>[k,(m:any)=>(globalThis as any).avisos.push(String(m))]));`);
 await build({stdin:{contents:`
 import React from 'react';import {createRoot} from 'react-dom/client';import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
 import {Contexto} from '__contexto_prueba__';import {apiClient} from './src/api/client';import {ReportStyleProvider} from './src/context/ReportStyleContext';
 import {DeclaracionRentaAnualView} from './src/components/views/DeclaracionRentaAnualView';import {CambiosPatrimonioView} from './src/components/views/CambiosPatrimonioView';import {COMPONENTES_PATRIMONIO} from './src/types/patrimonio';
 import {AnalisisCuentasView} from './src/components/views/AnalisisCuentasView';import {CarteraTesoreriaView} from './src/components/views/CarteraTesoreriaView';import {NotasEstadosFinancierosView} from './src/components/views/NotasEstadosFinancierosView';
 globalThis.avisos=[];globalThis.llamadas=[];globalThis.errores=[];window.addEventListener('error',e=>errores.push(e.message));
 const ids={A:'11111111-1111-4111-8111-111111111111',B:'22222222-2222-4222-8222-222222222222'};
 const movimiento=(n,saldo,documento,glosa)=>({lineaId:n,asientoId:n,voucherNumero:n,fechaContable:'2026-09-15',glosaAsiento:glosa,glosaLinea:glosa,codigoCuenta:'1212',denominacionCuenta:'Clientes',linea:1,debePen:50,haberPen:0,saldoPen:saldo,saldoDocumentoPen:documento,debeUsd:0,haberUsd:0,saldoUsd:0,docTipo:'01',docSerie:'F001',docNumero:n,anexoNumeroDoc:'20991213010',anexoRazonSocial:'Cliente A'});
 const movA=[movimiento('1',900,0,'DOCUMENTO CANCELADO'),movimiento('2',0,50,'DOCUMENTO PENDIENTE')],movB=[movimiento('3',70,70,'MOVIMIENTO EMPRESA B')];
 let anual=null;globalThis.fallarAnual=false;const estadosAnuales={empresaId:ids.A,anio:2026,situacion:[{casilla:'359',concepto:'Efectivo',seccion:'ACTIVO',importeContable:1000,importeDeclaracion:1000},{casilla:'414',concepto:'Capital',seccion:'PATRIMONIO',importeContable:1000,importeDeclaracion:1000}],resultados:[{casilla:'492',concepto:'Resultado del ejercicio',seccion:'RESULTADOS',importeContable:0,importeDeclaracion:0}],utilidadAntesImpuestos:0,controles:{diferenciaBalance:0,cuentasSinClasificar:[],gastosPorRevisar:0}};
 let notas=[{id:'33333333-3333-4333-8333-333333333333',version:1,periodo:'2026-09',numero:1,titulo:'Cuentas por cobrar',contenido:'Contenido inicial de prueba.',cuentas:['12'],naturaleza:'DEUDORA',importeActual:41.3,importeAnterior:0,detalle:[{codigoCuenta:'1212',nombreCuenta:'Facturas por cobrar',anexoDocumento:'20991213010',anexoNombre:'Cliente A',documento:'01-F001-1',fecha:'2026-09-01',importeActual:20.1,importeAnterior:0},{codigoCuenta:'1212',nombreCuenta:'Facturas por cobrar',anexoDocumento:'20991213010',anexoNombre:'Cliente A',documento:'01-F001-2',fecha:'2026-09-02',importeActual:21.2,importeAnterior:0}]}];
 const documentos=[{id:'p1',anexoId:'a',anexoRuc:'20991213010',anexoNombre:'Cliente A',serie:'F001',numero:'1',moneda:'PEN',fechaEmision:'2026-08-01',fechaVencimiento:'2026-08-31',importeOriginal:100,saldo:19.3},{id:'p2',anexoId:'b',anexoRuc:'20991213011',anexoNombre:'Cliente B',serie:'F001',numero:'2',moneda:'PEN',fechaEmision:'2026-09-01',fechaVencimiento:'2026-10-01',importeOriginal:22,saldo:22}];
 apiClient.defaults.adapter=async c=>{llamadas.push({url:c.url,params:c.params,method:c.method});let data;const b=c.url.includes(ids.B);
  if(c.url.includes('/renta-anual')){if(globalThis.fallarAnual)throw Object.assign(Error('Fallo anual'),{config:c,response:{status:500,data:{error:'No se pudo leer el Diario anual.'}}});if(c.method==='post'){const p=JSON.parse(c.data);anual={anio:2026,updatedAt:'2026-12-13T12:00:00Z',regimenTributario:'MYPE_TRIBUTARIO',utilidadContableAntesImpuestos:0,sistemaCompensacionPerdidas:p.sistemaCompensacionPerdidas,perdidaArrastrableDeclarada:0,creditosDetalle:{pagosACuentaMensuales:0,saldoAFavorAnterior:0,itanPagado:0},adicionesDetalle:p.adicionesManuales,deduccionesDetalle:p.deduccionesManuales};data=anual;}else data={estados:estadosAnuales,declaracion:anual};}
  else if(c.url.includes('cambios-patrimonio')){const valores=Object.fromEntries([...COMPONENTES_PATRIMONIO.map(v=>v.id),'total'].map(k=>[k,k==='capital'||k==='total'?1000:0]));data={empresaId:ids.A,periodo:'2026-09',saldoInicial:valores,movimientos:[],resultadoDelEjercicio:0,saldoFinal:valores,totalSegunDiario:1000,diferenciaConciliacion:0,asientosConsultados:1};}
  else if(c.url.includes('analisis-cuentas/movimientos')){if(c.params?.anexo==='LENTO')await new Promise(r=>setTimeout(r,1000));if(c.params?.anexo==='ERROR')throw Object.assign(Error('Fallo controlado'),{config:c,response:{status:500,data:{error:'No se pudo cargar el análisis de prueba.'}}});data={periodo:'2026-09',saldoInicialPen:0,totalDebePen:100,totalHaberPen:0,saldoFinalPen:100,saldoInicialUsd:0,totalDebeUsd:0,totalHaberUsd:0,saldoFinalUsd:0,movimientos:b?movB:movA};}
  else if(c.url.includes('notas-estados-financieros')){if(c.method==='post'){const n=typeof c.data==='string'?JSON.parse(c.data):c.data;notas=[{...notas[0],...n,version:(notas[0]?.version||0)+1}];data=notas[0];}else data=b?[]:notas;}
  else if(c.url.includes('cuentas-por-cobrar')||c.url.includes('cuentas-por-pagar'))data=documentos;
  else if(c.url.includes('cuentas-financieras'))data=[{id:'banco',tipo:'BANCO',banco:'PRUEBA',numero:'01',moneda:'PEN',activa:true,saldoActual:100}];
  else if(c.url.includes('/asientos/')){await new Promise(r=>setTimeout(r,700));data={id:'viejo',glosa:'ASIENTO EMPRESA ANTERIOR',detalles:[],totalDebe:0,totalHaber:0};}
  else throw Error('RUTA_DE_PRUEBA_NO_PREVISTA: '+c.url);
  return {status:200,statusText:'OK',headers:{},config:c,data:{success:true,data}};
 };
 const cliente=new QueryClient({defaultOptions:{queries:{retry:false,refetchOnWindowFocus:false}}});
 function Prueba(){const [cfg,cambiar]=React.useState({vista:'analisis',empresa:'A',rol:'ADMINISTRADOR'});globalThis.cambiarVista=(vista,empresa='A',rol='ADMINISTRADOR')=>cambiar({vista,empresa,rol});const empresa={id:ids[cfg.empresa],ruc:cfg.empresa==='A'?'20991213001':'20991213002',razonSocial:'EMPRESA '+cfg.empresa+' DE PRUEBA',regimenTributario:'MYPE_TRIBUTARIO'};return <QueryClientProvider client={cliente}><ReportStyleProvider><Contexto.Provider value={{empresaId:empresa.id,empresaActiva:empresa,periodo:'2026-09',rolEnEmpresa:cfg.rol,isPeriodoCerrado:false,setIsFormDirty:()=>{}}}><div style={{height:'100vh'}}>{cfg.vista==='anual'?<DeclaracionRentaAnualView/>:cfg.vista==='patrimonio'?<CambiosPatrimonioView/>:cfg.vista==='analisis'?<AnalisisCuentasView empresaId={empresa.id} empresa={empresa as any} periodo="2026-09"/>:cfg.vista==='cartera'?<CarteraTesoreriaView tipo="CXC"/>:<NotasEstadosFinancierosView/>}</div></Contexto.Provider></ReportStyleProvider></QueryClientProvider>}
 createRoot(document.getElementById('root')).render(<Prueba/>);
 `,loader:'tsx',resolveDir:process.cwd()},bundle:true,platform:'browser',format:'iife',outfile:join(carpeta,'renderer.js'),nodePaths:[resolve('node_modules')],plugins:[{name:'contexto-aislado',setup(b){b.onResolve({filter:/EmpresaPeriodoContext$|__contexto_prueba__/},()=>({path:join(carpeta,'contexto.tsx')}));b.onResolve({filter:/ToastContext$/},()=>({path:join(carpeta,'avisos.ts')}));}}]});
 const css=readdirSync('dist/assets').find(n=>n.endsWith('.css'));assert(css,'Ejecute npm run build para comprobar los estilos reales.');
 writeFileSync(join(carpeta,'index.html'),`<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="${pathToFileURL(resolve('dist/assets',css)).href}"><body><div id="root"></div><script src="renderer.js"></script></body></html>`);
 const electron=createRequire(import.meta.url)('electron') as string;const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const args=[resolve('server/tests/fixtures/reportesAnalisisElectron.cjs'),carpeta,evidencia],sinPantalla=process.platform==='linux'&&!env.DISPLAY;
 const r=spawnSync(sinPantalla?'xvfb-run':electron,sinPantalla?['-a',electron,...args]:args,{env,encoding:'utf8',windowsHide:true,timeout:90000});if(r.error)throw r.error;
 const resultado=JSON.parse(readFileSync(join(carpeta,'resultado.json'),'utf8'));
 for(const caso of resultado.casos)assert(caso.ok,caso.nombre+': '+JSON.stringify(caso.observado));assert.equal(r.status,0,r.stderr);console.log('Reportes y análisis: '+resultado.casos.length+' comprobaciones de interfaz en Chromium real.');
}finally{const real=realpathSync(carpeta);assert(real.startsWith(realpathSync(tmpdir())+sep));rmSync(real,{recursive:true,force:true,maxRetries:20,retryDelay:200});}
