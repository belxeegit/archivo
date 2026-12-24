// Archivo — actualizaciones. La versión instalada (NSIS) se actualiza sola desde GitHub Releases con electron-updater:
// baja la nueva en segundo plano y la instala al cerrar (o al pulsar «Instalar ahora»). La portable no puede
// cambiarse a sí misma: solo avisa de que hay una versión nueva.
const { creaTiempo, dura } = require('./renderer/tiempo'); // 3.4.4
const { app, net } = require('electron');
const REPO = 'belxeegit/archivo';

function setup({ send, log }) {
  const portable = !!process.env.PORTABLE_EXECUTABLE_DIR;
  const state = { status: 'idle', version: '', portable, error: '' };
  const emit = () => send('update-state', { ...state, current: app.getVersion() });
  let au = null, tiempo = creaTiempo();
  if (app.isPackaged && !portable) {
    try {
      au = require('electron-updater').autoUpdater;
      au.autoDownload = true;
      au.autoInstallOnAppQuit = true;
      au.logger = { info: () => {}, warn: (m) => log('Actualizador:', m), error: (m) => log('Actualizador:', m), debug: () => {} };
      au.on('checking-for-update', () => { state.status = 'checking'; emit(); });
      au.on('update-not-available', () => { state.status = 'latest'; emit(); });
      au.on('update-available', (i) => { state.status = 'downloading'; state.version = i.version; tiempo = creaTiempo(); emit(); });
      au.on('download-progress', (p) => { state.status = 'downloading'; state.percent = Math.round(p.percent); state.falta = dura(tiempo.queda(p.transferred, p.total)); emit(); });
      au.on('update-downloaded', (i) => { state.status = 'ready'; state.version = i.version; emit(); });
      au.on('error', (e) => { state.status = 'error'; state.error = String(e && e.message || e).slice(0, 200); emit(); });
    } catch (e) { log('Sin actualizador:', e.message); }
  }
  const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
  async function check() {
    if (au) { try { await au.checkForUpdates(); } catch (e) { state.status = 'error'; state.error = e.message; emit(); } return state; }
    // Portable (o sin empaquetar): mirar la última versión publicada.
    try {
      state.status = 'checking'; emit();
      const r = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Relicario' } });
      if (!r.ok) throw new Error('GitHub respondió ' + r.status);
      const j = await r.json();
      const v = String(j.tag_name || '').replace(/^v/, '');
      state.version = v;
      state.url = j.html_url;
      state.status = v && newer(v, app.getVersion()) ? 'available' : 'latest';
    } catch (e) { state.status = 'error'; state.error = e.message; }
    emit();
    return state;
  }
  return {
    check, state: () => ({ ...state, current: app.getVersion() }),
    install: () => { if (au && state.status === 'ready') { au.quitAndInstall(false, true); return true; } return false; },
  };
}
module.exports = { setup, REPO };
