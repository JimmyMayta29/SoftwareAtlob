import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, lstatSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { extractFile } from '@electron/asar';
import { provisional, validar } from './identidad.mjs';

const raiz = resolve(import.meta.dirname, '../..');
const leer = ruta => readFileSync(ruta, 'utf8');
const version = JSON.parse(leer(join(raiz,'package.json'))).version;
const xml = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function manifiesto(datos, v) {
  if (!/^\d+\.\d+\.\d+$/.test(v) || v.split('.').some(n => Number(n)>65535) || Number(v.split('.')[0])===0)
    throw Error('Versión no admitida en la tienda');
  return String.raw`<?xml version="1.0" encoding="utf-8"?>
<Package xmlns="http://schemas.microsoft.com/appx/manifest/foundation/windows10"
 xmlns:uap="http://schemas.microsoft.com/appx/manifest/uap/windows10"
 xmlns:rescap="http://schemas.microsoft.com/appx/manifest/foundation/windows10/restrictedcapabilities"
 IgnorableNamespaces="uap rescap">
 <Identity Name="${xml(datos.Name)}" Publisher="${xml(datos.Publisher)}" Version="${v}.0" ProcessorArchitecture="x64"/>
 <Properties>
  <DisplayName>ATLOB ERP</DisplayName>
  <PublisherDisplayName>${xml(datos.PublisherDisplayName)}</PublisherDisplayName>
  <Logo>Assets\StoreLogo.png</Logo>
 </Properties>
 <Dependencies><TargetDeviceFamily Name="Windows.Desktop" MinVersion="10.0.19041.0" MaxVersionTested="10.0.26100.0"/></Dependencies>
 <Resources><Resource Language="es-PE"/></Resources>
 <Applications>
  <Application Id="AtlobERP" Executable="Cliente\ATLOB ERP.exe" EntryPoint="Windows.FullTrustApplication">
   <uap:VisualElements DisplayName="ATLOB ERP" Description="Contabilidad y reportes para estudios y empresas del Perú"
    BackgroundColor="#101930" Square44x44Logo="Assets\Square44.png" Square150x150Logo="Assets\Square150.png"/>
  </Application>
 </Applications>
 <Capabilities><rescap:Capability Name="runFullTrust"/></Capabilities>
</Package>`;
}

export function incluir(ruta) {
  return /^(ATLOB ERP\.exe|chrome_(100|200)_percent\.pak|resources\.pak|icudtl\.dat|snapshot_blob\.bin|v8_context_snapshot\.bin|vk_swiftshader_icd\.json|LICENSES\.chromium\.html|LICENSE\.electron\.txt|(?:d3dcompiler_47|dxcompiler|dxil|electron_wer|ffmpeg|libEGL|libGLESv2|vk_swiftshader|vulkan-1)\.dll|locales\/[\w-]+\.pak|resources\/app\.asar)$/.test(ruta)
    || /^resources\/app\.asar\.unpacked\/desktop\/(?:build\/icon\.(?:png|ico)|generated\/dist\/[^\\]+)$/.test(ruta) && !ruta.includes('..');
}

function empaquetar(id, prueba, out) {
  const base = join(raiz,'build/entrega-administrada/win-unpacked');
  const archivo = join(base,'resources/app.asar');
  const pkg = JSON.parse(extractFile(archivo,'package.json').toString());
  if (pkg.servidor !== 'https://erp.atlobconsultores.com' || pkg.version !== version || pkg.main !== 'desktop/main.cjs')
    throw Error('Primero genera la versión administrada del cliente para producción.');
  const ejecutar = (cmd,args) => execFileSync(cmd,args,{cwd:raiz,stdio:'inherit',windowsHide:true});
  ejecutar(process.execPath,['--import','tsx','desktop/verify-package.ts',archivo]);
  const sdk = join(process.env['ProgramFiles(x86)'],'Windows Kits/10/bin');
  const kit = readdirSync(sdk).filter(n=>/^10\.0\.\d+\.0$/.test(n) && existsSync(join(sdk,n,'x64/makeappx.exe')))
    .sort((a,b)=>a.localeCompare(b,'en',{numeric:true})).pop();
  if (!kit) throw Error('Falta MakeAppx de Windows SDK.');
  ejecutar('powershell.exe',['-NoProfile','-NonInteractive','-File','desktop/store/logos.ps1',out]);
  const mapa = ['[Files]'];
  const agregar = (src,dest) => mapa.push('"' + src + '" "' + dest + '"');
  writeFileSync(join(out,'AppxManifest.xml'),manifiesto(id,version));
  agregar(join(out,'AppxManifest.xml'),'AppxManifest.xml');
  for (const logo of ['StoreLogo','Square44','Square150']) agregar(join(out,logo+'.png'),'Assets\\'+logo+'.png');
  for (const f of readdirSync(base,{recursive:true})) {
    if (!incluir(f.replaceAll('\\','/'))) continue;
    const src=join(base,f);
    const tipo = lstatSync(src);
    if (tipo.isDirectory()) continue;
    if (!tipo.isFile()) throw Error('Elemento inesperado: '+f);
    agregar(src,'Cliente\\'+f);
  }
  for (const f of ['ATLOB ERP.exe','resources/app.asar.unpacked/desktop/generated/dist/index.html','locales/es.pak','resources/app.asar'])
    if (!existsSync(join(base,f))) throw Error('Falta '+f);
  const mapping=join(out,'mapa.txt');
  writeFileSync(mapping,'\ufeff'+mapa.join('\r\n')+'\r\n','utf16le');
  const msix = join(out,'ATLOB-ERP-'+version+'-x64'+(prueba?'-PRUEBA-LOCAL':'')+'.msix');
  ejecutar(join(sdk,kit,'x64/makeappx.exe'),['pack','/o','/f',mapping,'/p',msix]);
  const sha = createHash('sha256').update(readFileSync(msix)).digest('hex');
  writeFileSync(msix+'.sha256',sha+'  '+relative(out,msix)+'\n');
  console.log(prueba?'Solo validación local. No publicar.':'Para Partner Center. Microsoft firma tras certificar.',msix,sha);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const [modo, fichero] = process.argv.slice(2);
  const prueba = modo === 'prueba' || modo === 'espera';
  if (!prueba && !['paquete','web'].includes(modo)) throw Error('Usa prueba, paquete, espera o web');
  if (!prueba && !fichero) throw Error('Indica la ruta del JSON de identidad de Partner Center.');
  const id = prueba ? provisional : validar(JSON.parse(leer(fichero).replace(/^\uFEFF/,'')));
  const out = join(raiz,'build/store',prueba?'prueba':'publicacion');
  mkdirSync(out,{recursive:true});
  if (modo === 'web' || modo === 'espera') {
    const { generarWeb } = await import('./web.mjs');
    await generarWeb(prueba ? null : id, out);
  } else empaquetar(id, prueba, out);
}
