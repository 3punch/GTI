// Starts the real Electron window, clicks "start", saves a screenshot and prints what
// the page loaded. Run with: electron --no-sandbox electron/smoke.cjs
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { createWindow, registerAppProtocol } = require('./main.cjs');

const outPath = process.env.GTI_SMOKE_OUT || path.join(__dirname, '..', 'smoke-electron.png');
const logs = [];

app.whenReady().then(async () => {
  registerAppProtocol();
  const win = createWindow();
  win.webContents.on('console-message', (event, level, message) => {
    const text = message ?? event?.message ?? '';
    logs.push(String(text).slice(0, 200));
  });
  win.webContents.on('did-fail-load', (event, code, desc, url) => logs.push(`FAIL-LOAD ${code} ${desc} ${url}`));
  win.webContents.on('render-process-gone', (event, details) => logs.push(`RENDER-GONE ${details?.reason}`));

  await new Promise(resolve => win.webContents.once('did-finish-load', resolve));
  await new Promise(r => setTimeout(r, 2000));
  const menuShot = await win.webContents.capturePage();
  fs.writeFileSync(outPath.replace(/\.png$/i, '') + '-menu.png', menuShot.toPNG());
  await win.webContents.executeJavaScript(`document.getElementById('start-btn')?.click(); true`);
  await new Promise(r => setTimeout(r, 5000));

  const state = await win.webContents.executeJavaScript(`(() => {
    const canvas = document.querySelector('#canvas canvas');
    let renderer = null;
    if (canvas) {
      const gl = canvas.getContext('webgl2');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      renderer = gl ? (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'webgl2') : null;
    }
    return {
      url: location.href,
      title: document.title,
      gti: !!window.GTI,
      startScreen: getComputedStyle(document.getElementById('start-screen')).display,
      canvas: canvas ? [canvas.width, canvas.height] : null,
      fps: document.getElementById('fps')?.textContent,
      mission: document.getElementById('mission')?.textContent,
      renderer,
      health: window.GTI ? window.GTI.health : null,
    };
  })()`);

  const image = await win.webContents.capturePage();
  fs.writeFileSync(outPath, image.toPNG());
  console.log('SMOKE_STATE ' + JSON.stringify(state));
  console.log('SMOKE_LOGS ' + JSON.stringify(logs.slice(0, 12)));
  app.exit(0);
});
