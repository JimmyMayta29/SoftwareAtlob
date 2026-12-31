const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path');
const base=path.resolve(process.argv[2]);
app.setPath('userData',path.join(base,'perfil'));app.disableHardwareAcceleration();
const casos=[];
app.whenReady().then(async()=>{
  const ventana=new BrowserWindow({show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
  const js=c=>ventana.webContents.executeJavaScript(c);
  const esperar=async c=>{for(let i=0;i<250;i++){if(await js(c))return;await new Promise(r=>setTimeout(r,30));}throw Error('Espera: '+c);};
  const comprobar=async(nombre,c)=>{const ok=await js(c);casos.push({nombre,ok});if(!ok)throw Error(nombre);};
  const pulsar=t=>js(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()===${JSON.stringify(t)}).click()`);
  const escribir=async(nombre,valor)=>js(`(()=>{const e=document.querySelector('input[name="${nombre}"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(valor)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  try {
    await ventana.loadFile(path.join(base,'index.html'));
    await esperar(`document.body.innerText.includes('Maquinaria y equipo')`);
    await comprobar('Carga las cuentas y su depreciación sin crear fichas',`document.body.innerText.includes('33311')&&document.body.innerText.includes('39513')&&document.body.innerText.includes('18,000.00')&&fichas.length===0&&!llamadas.some(c=>c.method==='post')`);
    await pulsar('Configurar');await esperar(`!!document.querySelector('input[name="codigoActivo"]')`);
    await comprobar('Propone costo y depreciación inicial con su corte',`document.querySelector('input[name="valorAdquisicion"]').value==='18000'&&document.querySelector('input[name="depreciacionInicialFinanciera"]').value==='3000'&&document.querySelector('input[name="fechaCorteDepreciacionInicial"]').value==='2026-03-31'`);
    await comprobar('Solicita las fechas físicas en vez de inventarlas',`document.querySelector('input[name="fechaAdquisicion"]').value===''&&document.querySelector('input[name="fechaInicioUso"]').value===''`);
    for(const [n,v]of Object.entries({codigoActivo:'AF-001',descripcion:'Torno de prueba',fechaAdquisicion:'2025-01-01',fechaInicioUso:'2025-01-01',depreciacionInicialTributaria:'2500',marca:'Marca inicial',seriePlaca:'SN-001'}))await escribir(n,v);
    await pulsar('Guardar ficha');await esperar(`!document.querySelector('input[name="codigoActivo"]')&&fichas.length===1`);
    await comprobar('Guarda una ficha vinculada a la cuenta real',`fichas[0].cuentaActivoPCGE==='33311'&&fichas[0].cuentaDepreciacionPCGE==='39513'&&fichas[0].seriePlaca==='SN-001'`);
    await pulsar('Configurar');await esperar(`!!document.querySelector('input[name="codigoActivo"]')`);
    await comprobar('Reabre la ficha guardada con sus detalles',`document.querySelector('input[name="descripcion"]').value==='Torno de prueba'&&document.querySelector('input[name="marca"]').value==='Marca inicial'`);
    await comprobar('Admite detalles opcionales nulos devueltos por PostgreSQL',`fichas[0].modelo===null&&document.querySelector('input[name="modelo"]').value===''`);
    await escribir('marca','Marca revisada');await pulsar('Guardar ficha');await esperar(`!document.querySelector('input[name="codigoActivo"]')`);
    await js('refrescar()');await esperar(`Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Configurar')`);
    await pulsar('Configurar');await esperar(`!!document.querySelector('input[name="marca"]')`);
    await comprobar('La edición permanece al guardar y recargar',`document.querySelector('input[name="marca"]').value==='Marca revisada'&&fichas.length===1`);
    await pulsar('Cancelar');await js("cambiarEmpresa('B')");await esperar(`document.body.innerText.includes('Unidades de transporte')`);
    await comprobar('El cambio de empresa retira las cuentas anteriores',`!document.body.innerText.includes('33311')&&!document.body.innerText.includes('Torno de prueba')&&document.body.innerText.includes('33411')`);
    await js('globalThis.fallar=true;refrescar()');await esperar(`document.body.innerText.includes('Lectura de activos interrumpida')`);
    await comprobar('El error retira cifras y bloquea el reporte',`!document.querySelector('.tabla-densa')&&Array.from(document.querySelectorAll('button')).some(b=>b.textContent.includes('Formato 7.1')&&b.disabled)`);
    await js('globalThis.fallar=false;refrescar()');await esperar(`!!document.querySelector('.tabla-densa')`);
    await js("cambiarRol('AUDITOR')");await new Promise(r=>setTimeout(r,60));
    await comprobar('El auditor conserva la consulta sin acciones de escritura',`!Array.from(document.querySelectorAll('button')).some(b=>['Configurar','Registrar activo'].includes(b.textContent.trim()))`);
    await comprobar('La interfaz no registra errores adicionales',`errores.length===0`);
  } catch(error) {casos.push({nombre:error.message,ok:false,texto:await js('document.body.innerText').catch(()=>'' )});}
  finally {fs.writeFileSync(path.join(base,'resultado.json'),JSON.stringify({casos},null,2));ventana.destroy();app.exit(casos.every(c=>c.ok)?0:1);}
});
