import assert from 'node:assert/strict';
import {build} from 'vite';import {createServer} from 'node:http';import {createRequire}from'node:module';import {spawn}from'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,mkdirSync,realpathSync,rmSync}from'node:fs';import {tmpdir}from'node:os';import {join,resolve,sep,extname}from'node:path';
const carpeta=mkdtempSync(join(tmpdir(),'reportes-exportacion-')),evidencia=resolve('build/reportes-auditoria-20261213');mkdirSync(evidencia,{recursive:true});
let servidor:ReturnType<typeof createServer>|undefined;
try{
 const {cargarFuentesReporte}=await import('../services/fuentesReporteService');writeFileSync(join(carpeta,'fuentes.json'),JSON.stringify(cargarFuentesReporte()));
 const ruta=(p:string)=>JSON.stringify(resolve(p).replaceAll('\\','/'));
 writeFileSync(join(carpeta,'entrada.ts'),`
 import {configurarFuentesReporte} from ${ruta('src/services/reports/documentoReporte.ts')};
 import {crearTrabajoExportacion} from ${ruta('src/services/reports/exportacionAsincrona.ts')};
 const fuentes=await fetch('/fuentes.json').then(r=>r.json());configurarFuentesReporte(fuentes);
 globalThis.retraso=0;let ultimo=performance.now();setInterval(()=>{const ahora=performance.now();globalThis.retraso=Math.max(globalThis.retraso,ahora-ultimo);ultimo=ahora;},10);
 const def={titulo:'Reporte de carga',orientacion:'landscape',moneda:'SOLES',empresa:{razonSocial:'EMPRESA DE PRUEBA',ruc:'20991213001',direccion:'',periodo:'2026-12'},columnas:[{id:'concepto',label:'Concepto'},...Array.from({length:7},(_,i)=>({id:'m'+i,label:'Importe '+i,isNumeric:true,sumar:true}))],grupos:[{grupoId:'G',tituloGrupo:'',filas:Array.from({length:4000},(_,i)=>({concepto:'Documento '+(i+1),...Object.fromEntries(Array.from({length:7},(_,j)=>['m'+j,1]))})),totalesGrupo:{m0:4000}}],totalesGenerales:{m0:4000}};
 let trabajo;
 const generar=async(formato)=>{globalThis.retraso=0;trabajo=crearTrabajoExportacion({tipo:'reporte',formato,definicion:def as any});try{const r=await trabajo.promesa;const b64=await new Promise(r2=>{const fr=new FileReader();fr.onload=()=>r2(String(fr.result).split(',')[1]);fr.readAsDataURL(new Blob([r.buffer]));});await new Promise(r2=>setTimeout(r2,50));globalThis['resultado'+formato]={bytes:r.buffer.byteLength,retraso:globalThis.retraso,firma:String.fromCharCode(...new Uint8Array(r.buffer).slice(0,5)),duracionMs:r.duracionMs,b64};}catch(e){globalThis.cancelacion=e.name;}};
 document.querySelector('#pdf').addEventListener('click',()=>generar('pdf'));
 document.querySelector('#xlsx').addEventListener('click',()=>generar('xlsx'));
 document.querySelector('#cancelar').addEventListener('click',()=>trabajo?.cancelar());
 document.querySelector('#estado').textContent='LISTO';
 `);
 writeFileSync(join(carpeta,'index.html'),'<!doctype html><meta charset="utf-8"><button id="pdf">PDF</button><button id="xlsx">Excel</button><button id="cancelar">Cancelar</button><p id="estado">Cargando</p><script type="module" src="/entrada.ts"></script>');
 await build({configFile:false,root:carpeta,logLevel:'silent',worker:{format:'es'},build:{target:'esnext',outDir:join(carpeta,'dist'),emptyOutDir:true}});
 servidor=createServer((req,res)=>{const nombre=req.url==='/fuentes.json'?join(carpeta,'fuentes.json'):resolve(carpeta,'dist','.'+(req.url==='/'?'/index.html':req.url||'/index.html'));if(!nombre.startsWith(carpeta+sep)){res.writeHead(400).end();return;}try{res.setHeader('Content-Type',extname(nombre)==='.js'?'application/javascript':extname(nombre)==='.json'?'application/json':'text/html');res.end(readFileSync(nombre));}catch{res.writeHead(404).end();}});
 await new Promise<void>(r=>servidor!.listen(0,'127.0.0.1',r));const puerto=(servidor.address()as any).port;
 const electron=createRequire(import.meta.url)('electron')as string,env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const hijo=spawn(electron,[resolve('server/tests/fixtures/exportacionReportesElectron.cjs'),carpeta,evidencia,String(puerto)],{env,windowsHide:true,stdio:'pipe'});let errores='';hijo.stderr.on('data',b=>errores+=String(b));
 const codigo=await new Promise<number|null>((r,j)=>{hijo.once('error',j);hijo.once('exit',r);});
 const resultado=JSON.parse(readFileSync(join(carpeta,'resultado.json'),'utf8'));assert.equal(codigo,0,errores);assert.equal(resultado.pdf.firma,'%PDF-');assert(resultado.pdf.bytes>1000);assert(resultado.pdf.retraso<500,'La generación no debe bloquear la interfaz: '+resultado.pdf.retraso+' ms');assert(resultado.xlsx.retraso<500);assert.equal(resultado.cancelacion,'AbortError');const {default:ExcelJS}=await import('exceljs');const libro=new ExcelJS.Workbook();await libro.xlsx.readFile(join(evidencia,'exportacion-worker.xlsx'));const filas=libro.worksheets[0].getRows(1,libro.worksheets[0].rowCount)!;const documentos = filas.map(f => f.getCell(1).value).filter(v => typeof v === 'string' && v.startsWith('Documento '));
 assert.deepEqual(documentos, Array.from({length:4000}, (_,i) => 'Documento ' + (i+1)));
 assert.equal(filas.find(f=>f.getCell(1).value==='TOTAL GENERAL:')!.getCell(2).value,4000);console.log('Exportación nativa: interfaz disponible durante la generación, PDF válido y trabajo cancelable.');
}finally{if(servidor)await new Promise<void>(r=>servidor!.close(()=>r()));const real=realpathSync(carpeta);assert(real.startsWith(realpathSync(tmpdir())+sep));rmSync(real,{recursive:true,force:true,maxRetries:20,retryDelay:200});}
