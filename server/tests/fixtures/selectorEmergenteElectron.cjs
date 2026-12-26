const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const base = path.resolve(process.argv[2]);
app.setPath('userData', path.join(base, 'perfil'));
app.disableHardwareAcceleration();
const casos = [];
const comprobar = (nombre, observado, esperado) =>
  casos.push({ nombre, observado, esperado, ok: JSON.stringify(observado) === JSON.stringify(esperado) });
app.whenReady().then(async () => {
  const ventana = new BrowserWindow({
    show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
  });
  const js = (codigo) => ventana.webContents.executeJavaScript(codigo);
  // La ventana de prueba está oculta; esperar tareas evita depender de cuadros de animación suspendidos.
  const cuadro = () => js('new Promise(r=>setTimeout(()=>r(true),30))');
  const tecla = async (key) => {
    await js(
      `document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},bubbles:true,cancelable:true}));true`,
    );
    await cuadro();
  };
  const click = async (sel) => {
    await js(`document.querySelector(${JSON.stringify(sel)}).click()`);
    await cuadro();
  };
  try {
    await ventana.loadFile(path.join(base, 'index.html'));
    await cuadro();
    comprobar(
      'Controles nativos ocultos',
      await js("[...document.querySelectorAll('select')].every(s=>s.getClientRects().length===0)"),
      true,
    );
    comprobar('Deshabilitado', await js("document.querySelector('#bloqueado').disabled"), true);
    await js("document.querySelector('#tipo').focus()");
    await click('#tipo');
    comprobar('Diálogo modal', await js("!!document.querySelector('dialog:modal')"), true);
    comprobar('Catálogo completo', await js("document.querySelectorAll('[role=option]').length"), 36);
    await js(
      "const b=document.activeElement; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(b,'liquidacion');b.dispatchEvent(new Event('input',{bubbles:true}));true",
    );
    await cuadro();
    await tecla('Enter');
    comprobar(
      'Búsqueda sin tilde y cambio de formulario',
      await js("new FormData(document.querySelector('form')).get('tipo')"),
      '04',
    );
    comprobar('Regresa al campo', await js('document.activeElement.id'), 'tipo');
    await click('#tipo');
    await tecla('ArrowDown');
    await tecla('Escape');
    comprobar(
      'Cancelar conserva valor',
      await js("new FormData(document.querySelector('form')).get('tipo')"),
      '04',
    );
    for (const ancho of [360, 768, 1024, 1440]) {
      ventana.setContentSize(ancho, 720);
      await click('#bien');
      comprobar(
        'Lista sin recorte horizontal ' + ancho,
        await js(
          "(()=>{const d=document.querySelector('dialog');return d.scrollWidth<=d.clientWidth && d.getBoundingClientRect().width<=innerWidth})()",
        ),
        true,
      );
      await tecla('End');
      await tecla('Enter');
    }
    comprobar(
      'Cambio de campo no controlado',
      await js("!!new FormData(document.querySelector('form')).get('bien')"),
      true,
    );
    await click('input[type=checkbox]');
    await js("document.querySelectorAll('input[type=checkbox]')[1].click()");
    await cuadro();
    comprobar('IGV excluyente', await js("document.querySelectorAll('input:checked').length"), 1);
    comprobar('Tasa especial', await js("document.querySelector('output').textContent"), '04 0.105');
    const primera = () => js("document.querySelector('tbody td')?.textContent");
    comprobar('Tabla 6 PLE', await primera(), '4A');
    await click('section button[aria-label="Página siguiente"]');
    comprobar('Página final de unidades', await js("document.querySelectorAll('tbody tr').length"), 12);
    await click('section button[aria-pressed="false"]');
    comprobar('Cambio de anexo reinicia página', await primera(), '01');
    await js("(()=>{const el=document.querySelector('input[type=search]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'litros');el.dispatchEvent(new Event('input',{bubbles:true}))})()");
    await cuadro();
    comprobar('Litros en la R. S. 234', await primera(), '08');
    await click('section button[aria-pressed="false"]');
    await click('section button.selector-erp');
    comprobar('Selector de tablas del PLE',await js("document.querySelectorAll('[role=option]').length"),28);
    await tecla('End');
    await tecla('Enter');
    comprobar('Tabla 35 PLE',await primera(),'9001');
  } catch (error) {
    casos.push({
      nombre: 'Ejecución del navegador',
      ok: false,
      observado: error.message,
      esperado: 'sin errores',
    });
  } finally {
    fs.writeFileSync(path.join(base, 'resultado.json'), JSON.stringify({ casos }, null, 2));
    ventana.destroy();
    app.exit(casos.every((c) => c.ok) ? 0 : 1);
  }
});
