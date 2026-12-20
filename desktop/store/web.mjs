import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { validar } from './identidad.mjs';

export function pagina(id) {
  const enlace = id ? `https://apps.microsoft.com/detail/${validar(id).StoreId}?hl=es-PE&gl=PE` : null;
  const accion = enlace ? `
    <iframe title="Descargar ATLOB ERP desde Microsoft Store" src="./microsoft.html"
      sandbox="allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation" width="230" height="74"></iframe>
    <p><a href="${enlace}">Ver la ficha en Microsoft Store</a></p>
    <p>Abre el instalador de Microsoft y mantén la conexión a Internet durante la instalación.</p>`
    : '<p>La descarga para Windows estará disponible cuando Microsoft apruebe la publicación. Mientras tanto, puedes probar el ERP en tu navegador.</p>';
  return readFileSync(new URL('./descargar.html', import.meta.url),'utf8').replace('<!-- tienda -->',accion);
}

export function insignia(id) {
  return `<!doctype html><html lang="es-PE"><meta charset="utf-8">
<title>Descargar ATLOB ERP</title>
<style>body { margin: 0 }</style>
<script type="module" src="https://get.microsoft.com/badge/ms-store-badge.bundled.js"></script>
<ms-store-badge productid="${validar(id).StoreId}" productname="ATLOB ERP" window-mode="direct" language="es" theme="dark" size="small"></ms-store-badge></html>`;
}

export async function generarWeb(id,out) {
  if (id) {
    const url = 'https://apps.microsoft.com/detail/'+validar(id).StoreId+'?hl=es-PE&gl=PE';
    const r = await fetch(url,{ signal: AbortSignal.timeout(20000) });
    if (!r.ok || new URL(r.url).hostname !== 'apps.microsoft.com' ||
        !/<title[^>]*>\s*ATLOB ERP\s*(?:[-–|<])/i.test(await r.text()))
      throw Error('No se pudo confirmar la ficha pública de ATLOB ERP en Microsoft Store. La descarga sigue desactivada.');
  }
  const carpeta = join(out,'descargar');
  mkdirSync(carpeta,{recursive:true});
  for (const file of ['privacidad.html','estilo.css']) copyFileSync(new URL('./'+file, import.meta.url),join(carpeta,file));
  copyFileSync(new URL('../assets/atlob_isotipo.png',import.meta.url),join(carpeta,'atlob.png'));
  if (id) writeFileSync(join(carpeta,'microsoft.html'),insignia(id));
  writeFileSync(join(carpeta,'index.html'),pagina(id));
  console.log('Página para el portal ERP:',carpeta);
}
