// Archivo web: sustituye al proceso principal de Electron (archivos, carpetas, ventana)
// por datos de ejemplo incrustados, almacenamiento del navegador y selección de archivos.
(function () {
  const DATA = window.__BOXSHELF_WEB__;
  const store = {
    get() { try { return JSON.parse(localStorage.getItem('boxshelf-config')) || null; } catch (e) { return null; } },
    set(c) { try { localStorage.setItem('boxshelf-config', JSON.stringify(c)); } catch (e) {} },
  };
  const DEFAULT = { theme: 'cine', music: { folder: '', volume: 0.5, shuffle: true, enabled: true }, ambient: { sound: 'bosque', volume: 0.35 }, fullscreen: false };
  let picked = [];
  function pickFiles() {
    return new Promise((res) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.multiple = true; inp.accept = 'audio/*';
      inp.onchange = () => {
        picked = [...inp.files].map((f) => ({ title: f.name.replace(/\.[^.]+$/, ''), url: URL.createObjectURL(f) }));
        res(picked.length ? `${picked.length} canciones de tu móvil` : '');
      };
      inp.click();
    });
  }
  window.boxshelf = {
    getState: async () => {
      const c = store.get() || {};
      return { config: { ...DEFAULT, ...c, music: { ...DEFAULT.music, ...(c.music || {}), folder: '' }, ambient: { ...DEFAULT.ambient, ...(c.ambient || {}) } },
               library: JSON.parse(JSON.stringify(DATA.library)), themes: Object.keys(DATA.themes), dataDir: '' };
    },
    loadTheme: async (name) => (DATA.themes[name] ? { name, ...DATA.themes[name], base: '' } : null),
    saveConfig: async (c) => { store.set({ ...c, music: { ...c.music, folder: '' } }); return true; },
    scanMusic: async () => picked,
    pickFolder: pickFiles,
    openManual: async () => false,
    openDataDir: async () => false,
    toggleFullscreen: async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen();
      } catch (e) {}
      return !!document.fullscreenElement;
    },
    quit: async () => {},
    onThemeChanged: () => {},
    listUserFiles: async () => [],
    detector: async () => null,
    storeGet: async (name) => { try { return JSON.parse(localStorage.getItem('boxshelf-store-' + name)); } catch (e) { return null; } },
    storeSet: async (name, data) => { try { localStorage.setItem('boxshelf-store-' + name, JSON.stringify(data)); } catch (e) {} return true; },
    listExt: async () => { if (window.__BOXSHELF_EXT__) window.__BOXSHELF_EXT__(); return []; },
    scanAmbient: async () => [],
    saveScreenshot: async () => '',
    openTrailer: async (url) => { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); return true; },
  };

  // --- Táctil: deslizar en la fila o el visor, botones de volver y ajustes ---
  document.addEventListener('DOMContentLoaded', () => {
    const bar = document.getElementById('topbar');
    const back = document.createElement('button');
    back.id = 'web-back'; back.type = 'button'; back.setAttribute('aria-label', 'Volver'); back.textContent = '‹';
    back.onclick = () => Input.emit('back');
    const gear = document.createElement('button');
    gear.id = 'web-menu'; gear.type = 'button'; gear.setAttribute('aria-label', 'Ajustes'); gear.textContent = '⚙';
    gear.onclick = () => Input.emit('menu');
    bar.prepend(back); bar.append(gear);
    let sx = 0, sy = 0, t0 = 0;
    document.addEventListener('touchstart', (e) => { const t = e.touches[0]; sx = t.clientX; sy = t.clientY; t0 = Date.now(); }, { passive: true });
    document.addEventListener('touchend', (e) => {
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.3 || Date.now() - t0 > 800) return;
      const scr = document.body.dataset.screen;
      if (scr === 'detail') { Input.emit(dx < 0 ? 'next' : 'prev'); return; }
      if (scr === 'viewer' || e.target.closest('.rail') || !['platforms', 'games', 'settings'].includes(scr)) {
        const n = Math.min(6, Math.max(1, Math.round(Math.abs(dx) / 90)));
        for (let i = 0; i < n; i++) Input.emit(dx < 0 ? 'right' : 'left');
      }
    }, { passive: true });
    window.addEventListener('gamepadconnected', () => document.body.classList.add('has-gamepad'));
    document.body.classList.add('web');
  });
})();
