const {app,BrowserWindow}=require('electron');
const fs=require('node:fs');
const path=require('node:path');
const base=path.resolve(process.argv[2]);
app.setPath('userData',path.join(base,'perfil'));
app.disableHardwareAcceleration();
const casos=[];
const comprobar=(nombre,observado,esperado)=>casos.push({nombre,observado,esperado,ok:JSON.stringify(observado)===JSON.stringify(esperado)});
app.whenReady().then(async()=>{
 const ventana=new BrowserWindow({show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
 const js=codigo=>ventana.webContents.executeJavaScript(codigo);
 // La ventana de prueba está oculta; esperar tareas evita depender de cuadros de animación suspendidos.
 const cuadro=()=>js('new Promise(r=>setTimeout(()=>r(true),30))');
 const foco=()=>js('document.activeElement?.textContent');
 const abierto=()=>js('Boolean(document.querySelector("[role=menu]"))');
 const enfocarBoton=()=>js('document.querySelector("button[aria-haspopup=menu]").focus()');
 const tecla=async(keyCode,modifiers=[])=>{
   ventana.webContents.sendInputEvent({type:'keyDown',keyCode,modifiers});
   if(keyCode==='Return'||keyCode==='Space')ventana.webContents.sendInputEvent({type:'char',keyCode:keyCode==='Return'?'\r':' ',modifiers});
   ventana.webContents.sendInputEvent({type:'keyUp',keyCode,modifiers});
   await cuadro();
 };
 try {
  await ventana.loadFile(path.join(base,'index.html'));await cuadro();
  await enfocarBoton();await tecla('Down');
  comprobar('Flecha abajo abre y enfoca primera opción',await foco(),'Consultar');
  await tecla('Down');comprobar('Flecha abajo salta la opción deshabilitada',await foco(),'Parámetros');
  await tecla('Down');comprobar('Flecha abajo vuelve al inicio',await foco(),'Consultar');
  await tecla('Up');comprobar('Flecha arriba vuelve al final',await foco(),'Parámetros');
  await tecla('Home');comprobar('Home selecciona el inicio',await foco(),'Consultar');
  await tecla('End');comprobar('End selecciona el final',await foco(),'Parámetros');
  await tecla('Escape');comprobar('Escape cierra',await abierto(),false);comprobar('Escape devuelve foco al botón',await foco(),'Más acciones');
  comprobar('Escape del menú no alcanza el contenedor exterior',await js('globalThis.escapesExternos'),0);
  await tecla('Up');comprobar('Flecha arriba abre en la última opción',await foco(),'Parámetros');
  await tecla('Home');await tecla('Tab');
  comprobar('Tab sale del menú y alcanza el siguiente control',await foco(),'Siguiente');
  comprobar('Tab cierra el menú',await abierto(),false);
  await enfocarBoton();await tecla('Down');await tecla('Tab',['shift']);
  comprobar('Shift+Tab devuelve foco al botón',await foco(),'Más acciones');
  comprobar('Shift+Tab cierra el menú',await abierto(),false);
  await tecla('Return');comprobar('Enter abre',await abierto(),true);comprobar('Enter enfoca la primera opción',await foco(),'Consultar');
  await tecla('End');await tecla('Return');comprobar('Enter ejecuta una sola vez',await js('globalThis.activaciones'),['parametros']);
  comprobar('Ejecutar devuelve foco al botón',await foco(),'Más acciones');comprobar('Ejecutar cierra',await abierto(),false);
  await tecla('Space');comprobar('Espacio abre',await abierto(),true);comprobar('Espacio enfoca primera opción',await foco(),'Consultar');await tecla('Escape');
  await js('cambiarOpciones([{id:"deshabilitada",label:"No disponible",disabled:true,onClick:()=>activaciones.push("bloqueada")}])');await cuadro();
  await enfocarBoton();await tecla('Down');
  comprobar('Sin opciones habilitadas se enfoca el menú',await js('document.activeElement?.getAttribute("role")'),'menu');
  await tecla('Escape');comprobar('Sin opciones habilitadas Escape devuelve el foco',await foco(),'Más acciones');
 }catch(error){casos.push({nombre:'Ejecución del navegador',ok:false,observado:error.message,esperado:'sin errores'});}
 finally{
  fs.writeFileSync(path.join(base,'resultado.json'),JSON.stringify({casos},null,2));
  ventana.destroy();app.exit(casos.every(c=>c.ok)?0:1);
 }
});
