const {app,BrowserWindow}=require('electron');const fs=require('node:fs'),path=require('node:path');
const base=path.resolve(process.argv[2]),evidencia=path.resolve(process.argv[3]);app.setPath('userData',path.join(base,'perfil'));app.disableHardwareAcceleration();
const casos=[];const comprobar=(nombre,observado,esperado=true)=>casos.push({nombre,observado,esperado,ok:JSON.stringify(observado)===JSON.stringify(esperado)});
app.whenReady().then(async()=>{
 const ventana=new BrowserWindow({show:false,width:1280,height:900,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,offscreen:true}});
 const js=s=>ventana.webContents.executeJavaScript(s);const pausa=ms=>new Promise(r=>setTimeout(r,ms));
 const esperar=async(s)=>{for(let i=0;i<100;i++){if(await js(s))return;await pausa(50);}throw Error('ESPERA: '+s);};
 const texto=()=>js('document.body.innerText');
 const captura=async n=>{await pausa(200);fs.writeFileSync(path.join(evidencia,n+'.png'),(await ventana.webContents.capturePage()).toPNG());};
 try{
  await ventana.loadFile(path.join(base,'index.html'));await esperar(`document.body.innerText.includes('DOCUMENTO PENDIENTE')`);
  await js(`globalThis.cambiarControl=(e,v)=>{const p=e instanceof HTMLSelectElement?HTMLSelectElement.prototype:e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));};globalThis.boton=t=>Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()===t);undefined;`);
  await js(`cambiarControl(Array.from(document.querySelectorAll('select')).find(s=>s.querySelector('option[value="PENDIENTES"]')),'PENDIENTES')`);await pausa(80);
  comprobar('Pendientes usa el saldo del documento',!(await texto()).includes('DOCUMENTO CANCELADO')&&(await texto()).includes('DOCUMENTO PENDIENTE'));
  await js(`cambiarControl(document.querySelector('input[placeholder="RUC o Razón..."]'),'LENTO')`);await esperar(`llamadas.some(l=>l.params?.anexo==='LENTO')`);
  await js(`cambiarVista('analisis','B')`);await esperar(`document.body.innerText.includes('MOVIMIENTO EMPRESA B')`);await pausa(1200);
  comprobar('La respuesta tardía de otra empresa se descarta',(await texto()).includes('MOVIMIENTO EMPRESA B')&&!(await texto()).includes('DOCUMENTO PENDIENTE'));
  await js(`cambiarControl(document.querySelector('input[placeholder="RUC o Razón..."]'),'ERROR')`);await esperar(`document.body.innerText.includes('No se pudo cargar el análisis de prueba.')`);
  comprobar('El fallo se muestra sin conservar filas anteriores',!(await texto()).includes('MOVIMIENTO EMPRESA B'));
  await js(`cambiarVista('cartera')`);await esperar(`document.body.innerText.includes('Cliente A')`);
  await js(`cambiarControl(Array.from(document.querySelectorAll('select')).find(s=>s.querySelector('option[value="PARCIALES"]')),'PARCIALES')`);await pausa(100);
  comprobar('Cartera parcial excluye el documento sin aplicaciones',(await texto()).includes('Cliente A')&&!(await texto()).includes('Cliente B'));
  await js(`document.querySelector('details').open=true;cambiarControl(Array.from(document.querySelectorAll('select')).find(s=>s.querySelector('option[value="TERCEROS"]')),'TERCEROS')`);await pausa(100);
  comprobar('Resumen por tercero conserva el saldo',(await texto()).includes('19.30'));
  await js(`boton('Reporte').click()`);await esperar(`!!document.querySelector('.reporte-documento')`);
  comprobar('Reporte respeta la selección de cartera',await js(`document.querySelector('.reporte-documento').innerText.includes('Cliente A')&&!document.querySelector('.reporte-documento').innerText.includes('Cliente B')`));
  comprobar('Vista previa con bordes de encabezado y cabecera centrada',await js(`Array.from(document.querySelectorAll('.reporte-documento th')).every(e=>parseFloat(getComputedStyle(e).borderTopWidth)>0&&getComputedStyle(e).textAlign==='center')`));await captura('cartera-reporte');
  await js(`(Array.from(document.querySelectorAll('button')).find(b=>(b.getAttribute('aria-label')||'').includes('Cerrar')||b.textContent.trim()==='Cerrar')).click()`);await pausa(80);
  await js(`cambiarVista('notas')`);await esperar(`document.body.innerText.includes('Contenido inicial de prueba.')`);
  await js(`document.querySelector('summary').click()`);await esperar(`document.body.innerText.includes('1212 · Facturas por cobrar')`);
  await js(`Array.from(document.querySelectorAll('summary')).find(s=>s.textContent.includes('1212 ·')).click()`);await esperar(`document.body.innerText.includes('20991213010 · Cliente A')`);
  await js(`Array.from(document.querySelectorAll('summary')).find(s=>s.textContent.includes('20991213010 · Cliente A')).click()`);await esperar(`document.body.innerText.includes('01-F001-2')`);
  comprobar('Una nota mantiene subcuenta, tercero y documentos bajo la cuenta principal',(await texto()).includes('01-F001-1')&&(await texto()).includes('41.30'));
  await js(`boton('Editar').click()`);await esperar(`!!document.querySelector('textarea')`);await js(`cambiarControl(document.querySelector('textarea'),'Contenido actualizado mediante la interfaz.');boton('Guardar nota').click()`);await esperar(`!document.querySelector('textarea')&&document.body.innerText.includes('Contenido actualizado mediante la interfaz.')`);
  comprobar('Guardar nota llama al servicio',await js(`llamadas.some(l=>l.url.includes('notas-estados-financieros')&&l.method==='post')`));
  await js(`cambiarVista('cartera')`);await pausa(100);await js(`cambiarVista('notas')`);await esperar(`document.body.innerText.includes('Contenido actualizado mediante la interfaz.')`);
  comprobar('Volver al módulo recupera la nota guardada',(await texto()).includes('Contenido actualizado mediante la interfaz.'));await captura('notas-amplio');
  ventana.setContentSize(390,844);await pausa(100);comprobar('Notas se adapta al ancho estrecho',await js(`document.documentElement.scrollWidth<=document.documentElement.clientWidth+1`));await captura('notas-estrecho');
  await js(`cambiarVista('notas','A','AUDITOR')`);await pausa(100);comprobar('Auditor consulta sin editar notas',await js(`!boton('Nueva nota')&&!boton('Editar')&&!boton('Eliminar')`));
  comprobar('Interfaz sin errores de ejecución',await js('globalThis.errores'),[]);
 }catch(e){casos.push({nombre:'Ejecución de la interfaz',ok:false,observado:{mensaje:e.message,texto:await texto(),errores:await js('globalThis.errores')},esperado:'sin errores'});await captura('interfaz-fallo');}
 finally{const resultado={casos};fs.writeFileSync(path.join(base,'resultado.json'),JSON.stringify(resultado,null,2));fs.writeFileSync(path.join(evidencia,'interfaz-resultado.json'),JSON.stringify(resultado,null,2));ventana.destroy();app.exit(casos.every(c=>c.ok)?0:1);}
});
