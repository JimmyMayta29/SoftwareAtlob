import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';
import { createRequire } from 'node:module';

const correcta = { data: {}, isSuccess: true, isFetching: false, isLoading: false, isError: false, error: null, refetch: async () => {} };
const empresa = { id: '11111111-1111-4111-8111-111111111111', ruc: '20000000001', razonSocial: 'EMPRESA DE PRUEBA' };
for (const nombre of ['BalanceGeneralView', 'EstadoResultadosView', 'FlujoEfectivoView']) {
  const compilado = await build({ entryPoints: [`src/components/views/${nombre}.tsx`], bundle: true, write: false,
    platform: 'node', format: 'cjs', packages: 'external', plugins: [{ name: 'contexto-controlado', setup(b) {
      b.onResolve({ filter: /^@tanstack\/react-query$/ }, () => ({ path: 'consultas', namespace: 'prueba' }));
      b.onLoad({ filter: /.*/, namespace: 'prueba' }, () => ({ contents: 'export const useQuery=()=>globalThis.consultas.shift();', loader: 'js' }));
      b.onLoad({ filter: /[\\/]context[\\/](AppContext|EmpresaPeriodoContext)\.tsx$/ }, () => ({ contents:
        `export const useAppContext=()=>({state:{}});export const useEmpresaPeriodo=()=>({empresaActiva:${JSON.stringify(empresa)},periodo:'2026-09'});`, loader: 'js' }));
    } }] });
  const modulo = { exports: {} as any };
  new Function('module', 'exports', 'require', compilado.outputFiles[0].text)(modulo, modulo.exports, createRequire(import.meta.url));
  for (const [caso, actual, anterior] of [
    ['carga actual', { ...correcta, data: undefined, isSuccess: false, isLoading: true, isFetching: true }, correcta],
    ['comparativo cargando', correcta, { ...correcta, data: undefined, isSuccess: false, isFetching: true }],
    ['fallo actual', { ...correcta, isError: true, error: Error('FALLO_ACTUAL') }, correcta],
    ['fallo comparativo', correcta, { ...correcta, isError: true, error: Error('FALLO_COMPARATIVO') }],
    ['actualización con cifras previas', { ...correcta, isFetching: true }, correcta],
  ] as const) {
    (globalThis as any).consultas = [actual, anterior];
    const html = renderToStaticMarkup(React.createElement(modulo.exports[nombre], { empresa, periodo: '2026-09' }));
    assert(/<button[^>]*disabled=""[^>]*>[\s\S]*?Reporte/.test(html), `${nombre}: reporte bloqueado ante ${caso}`);
    assert(!html.includes('<table'), `${nombre}: no muestra cifras previas o ceros ante ${caso}`);
    if (caso === 'fallo comparativo') assert(html.includes('comparativo') && html.includes('role="alert"') && !html.includes('FALLO_COMPARATIVO'));
  }
}
delete (globalThis as any).consultas;
console.log('Estados financieros: quince casos de carga, actualización y error bloquean reportes y cifras incompletas.');
