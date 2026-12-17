const { app, BrowserWindow, dialog } = require('electron');
const origen = 'https://erp.atlobconsultores.com';
app.enableSandbox();
app.on('select-client-certificate', (event, contents, url, certificados, seleccionar) => {
  event.preventDefault();
  if (new URL(url).origin !== origen || certificados.length !== 1) {
    seleccionar();
    return;
  }
  seleccionar(certificados[0]);
});
app.whenReady().then(async () => {
  const ventana = new BrowserWindow({ width: 1360, height: 840, autoHideMenuBar: true,
    webPreferences: { partition: 'portal', nodeIntegration: false, contextIsolation: true,
      sandbox: true, webSecurity: true, devTools: false, webviewTag: false } });
  const web = ventana.webContents;
  web.setWindowOpenHandler(() => ({ action: 'deny' }));
  web.session.setPermissionRequestHandler((_w, _p, responder) => responder(false));
  web.session.setPermissionCheckHandler(() => false);
  web.session.webRequest.onBeforeRequest((detalles, resolver) => {
    const url = new URL(detalles.url);
    resolver({ cancel: url.origin !== origen && url.protocol !== 'data:' });
  });
  for (const evento of ['will-navigate', 'will-redirect']) {
    web.on(evento, (e, url) => { if (new URL(url).origin !== origen) e.preventDefault(); });
  }
  try { await ventana.loadURL(origen); }
  catch {
    dialog.showErrorBox('ATLOB ERP', 'No se pudo validar el servidor o el certificado de este equipo. Comunícate con el administrador.');
    app.quit();
  }
});
app.on('window-all-closed', () => app.quit());
