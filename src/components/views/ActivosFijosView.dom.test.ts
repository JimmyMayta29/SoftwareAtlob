import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const carpeta=mkdtempSync(join(tmpdir(),'activos-interfaz-'));
try {
  await build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
    import React from 'react';import {createRoot} from 'react-dom/client';
    import {QueryClient,QueryClientProvider} from '@tanstack/react-query';
    import {ActivosFijosView} from './src/components/views/ActivosFijosView';
    import {apiClient} from './src/api/client';import {Contexto} from '__contexto_activos__';
    globalThis.errores=[];globalThis.llamadas=[];globalThis.fichas=[];globalThis.fallar=false;
    globalThis.process={env:{NODE_ENV:'test'}};
    const ids={A:'11111111-1111-4111-8111-111111111111',B:'22222222-2222-4222-8222-222222222222'};
    const cuenta=(codigo,nombre,saldo)=>({codigo,nombre,saldo,primeraFecha:'2026-01-01'});
    apiClient.defaults.adapter=async c=>{
      llamadas.push({url:c.url,method:c.method});if(globalThis.fallar)throw Error('Lectura de activos interrumpida');
      const empresaId=c.url.includes(ids.B)?ids.B:ids.A;let data;
      if(c.method==='post'){
        const d=JSON.parse(c.data);data={...d,id:'33333333-3333-4333-8333-333333333333',empresaId,version:1,
          valorAdquisicionSoles:d.valorAdquisicion,depreciacionAcumuladaFinanciera:d.depreciacionInicialFinanciera,
          depreciacionAcumuladaTributaria:d.depreciacionInicialTributaria,valorNetoEnLibrosFinanciero:d.valorAdquisicion-d.depreciacionInicialFinanciera,
          valorNetoEnLibrosTributario:d.valorAdquisicion-d.depreciacionInicialTributaria,estado:'ACTIVO',tieneDepreciaciones:false,modelo:null};fichas.push(data);
      }else if(c.method==='put'){
        const d=JSON.parse(c.data),i=fichas.findIndex(f=>c.url.endsWith(f.id));
        if(['marca','modelo','seriePlaca'].some(k=>d[k]!==undefined&&typeof d[k]!=='string'))throw Error('Los detalles opcionales deben ser texto');
        data={...fichas[i],...d,marca:d.marca||null,modelo:d.modelo||null,seriePlaca:d.seriePlaca||null,version:fichas[i].version+1};fichas[i]=data;
      }else if(c.url.includes('registro-contable')){
        const b=empresaId===ids.B, costo=b?10000:18000,dep=b?0:3000,grupo=b?'334':'333';
        const ff=fichas.filter(f=>f.empresaId===empresaId), configurado=ff.reduce((s,f)=>s+f.valorAdquisicionSoles,0);
        data={empresaId,periodo:'2026-03',cuentas:[{grupo,nombre:b?'Unidades de transporte':'Maquinaria y equipo',
          cuentasActivo:[cuenta(grupo+'11','Costo',costo)],cuentasDepreciacion:b?[]:[cuenta('39513','Depreciación maquinaria',dep)],
          costoContable:costo,depreciacionContable:dep,netoContable:costo-dep,costoEnFichas:configurado,
          depreciacionEnFichas:ff.reduce((s,f)=>s+f.depreciacionAcumuladaFinanciera,0),cantidadFichas:ff.length,diferenciaCosto:costo-configurado,depreciacionCompartida:false}],
          cuentasDisponibles:[cuenta('33311','Costo maquinaria',0),cuenta('33411','Costo transporte',0),cuenta('39513','Depreciación maquinaria',0),cuenta('39514','Depreciación transporte',0)],depreciacionesSinAsignar:[],totales:{costo,depreciacion:dep,neto:costo-dep}};
      }else data=fichas.filter(f=>f.empresaId===empresaId);
      return {data,status:200,statusText:'OK',config:c,headers:{}};
    };
    const qc=new QueryClient({defaultOptions:{queries:{retry:false},mutations:{retry:false}}});
    globalThis.refrescar=()=>qc.invalidateQueries();
    function Prueba(){const [actual,setActual]=React.useState('A'),[rol,setRol]=React.useState('ADMINISTRADOR');
      globalThis.cambiarEmpresa=setActual;globalThis.cambiarRol=setRol;
      return <QueryClientProvider client={qc}><Contexto.Provider value={{rolEnEmpresa:rol}}><ActivosFijosView empresa={{id:ids[actual],ruc:'20991225001',razonSocial:'Empresa '+actual}} periodo="2026-03"/></Contexto.Provider></QueryClientProvider>;
    }
    createRoot(document.getElementById('root')).render(<Prueba/>);
  `},bundle:true,platform:'browser',format:'iife',outfile:join(carpeta,'renderer.js'),plugins:[{name:'contexto-activos',setup(b){
    b.onResolve({filter:/EmpresaPeriodoContext$|^__contexto_activos__$/},()=>({path:'contexto',namespace:'fixture'}));
    b.onResolve({filter:/ToastContext$/},()=>({path:'avisos',namespace:'fixture'}));
    b.onLoad({filter:/.*/,namespace:'fixture'},a=>({loader:'tsx',resolveDir:process.cwd(),contents:a.path==='contexto'
      ? "import React from 'react';export const Contexto=React.createContext({});export const useEmpresaPeriodo=()=>React.useContext(Contexto);"
      : "export const useToast=()=>({error:m=>globalThis.errores.push(m)});"}));
  }}]});
  writeFileSync(join(carpeta,'index.html'),'<!doctype html><html lang="es"><meta charset="utf-8"><div id="root"></div><script src="renderer.js"></script></html>');
  const electron=createRequire(import.meta.url)('electron') as string;
  const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
  const args=[resolve('server/tests/fixtures/activosFijosElectron.cjs'),carpeta];
  const sinPantalla=process.platform==='linux'&&!env.DISPLAY;
  const r=spawnSync(sinPantalla?'xvfb-run':electron,sinPantalla?['-a',electron,...args]:args,{env,encoding:'utf8',windowsHide:true,timeout:90000});
  assert.ifError(r.error);
  const resultado=JSON.parse(readFileSync(join(carpeta,'resultado.json'),'utf8'));
  assert.equal(r.status,0,JSON.stringify(resultado));
  for (const caso of resultado.casos) assert(caso.ok,caso.nombre);
  console.log(`Activos desde el Diario: ${resultado.casos.length} comprobaciones en Chromium real.`);
} finally {
  const comprobado=realpathSync(carpeta);assert(comprobado.startsWith(realpathSync(tmpdir())+sep));
  rmSync(comprobado,{recursive:true,force:true,maxRetries:20,retryDelay:200});
}
