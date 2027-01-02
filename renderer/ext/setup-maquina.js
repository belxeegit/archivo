// relicario 5.23.0 — Eligiendo juego en la recreativa de tu cuarto: en su pantalla, la portada del juego y, en cuanto carga, su vídeo.
//  · Por ahora solo los de Neo Geo, que son los que tienen ficha (por el nombre corto de la ROM). Con los demás, la pantalla en negro.
//  · El vídeo va sin sonido: sigue sonando lo que tengas puesto. Al jugar se queda quieto hasta que llega la imagen del emulador.
(() => {
  const B = window.Boxshelf; if (!B) return;
  const W = 1024, H = Math.round((W * 233) / 300), FUNDE = 0.35, vale = (g) => !!(g && g.video && !/youtu\.?be/.test(g.video)); // la forma de la pantalla (setup/recreativa.js)
  const portada = (g) => g.cover || ((g.art || []).find((a) => /^(box_front|flyer|title_screen|screenshot)$/.test(a.type)) || {}).src || (g.screenshots || [])[0] || '';
  const ficha = (j) => (j && j.ficha && (B.library.games || []).find((x) => x.id === j.ficha)) || null;
  const lienzo = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { alpha: false }); x.imageSmoothingQuality = 'high'; x.fillStyle = '#000'; x.fillRect(0, 0, W, H); return [c, x]; };
  const pinta = (x, i, w, h, k) => x.drawImage(i, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k);
  // La portada entera, sobre ella misma desenfocada.
  function cartela(i) { const [c, x] = lienzo(), w = i.naturalWidth, h = i.naturalHeight; x.filter = 'blur(26px) brightness(.45)'; pinta(x, i, w, h, Math.max(W / w, H / h) * 1.12); x.filter = 'none'; pinta(x, i, w, h, Math.min(W / w, H / h) * 0.94); return c; }
  function crea(T) {
    const [cv, x] = lienzo(), [antes, xa] = lienzo(); let tx = null, maq = null, puesta = false, pide, capa = null, t = 1, sale = false, para = false, espera = 0, visto = 0, guarda = 0; // capa: { g, im, v, kv } lo que hay ahora
    const apaga = (c) => { if (!c) return; c.fuera = true; clearTimeout(c.t); const v = c.v; if (v) { v.onplaying = v.onerror = null; v.pause(); v.removeAttribute('src'); v.load(); c.v = null; } };
    const quita = () => { if (maq && puesta && maq.M && maq.M.imagen) maq.M.imagen(null); puesta = false; };
    function cambia(c) { xa.drawImage(cv, 0, 0); apaga(capa); capa = c; t = 0; }
    // c: la máquina; g: la ficha del juego, o null para la pantalla en negro.
    function pon(c, g) {
      clearInterval(guarda); guarda = setInterval(() => { if (performance.now() - visto > 3000) { clearInterval(guarda); guarda = 0; if (capa && capa.v) capa.v.pause(); } }, 1500); visto = performance.now(); // si se sale del cuarto de golpe, el vídeo no sigue por detrás
      if (maq !== c) { quita(); maq = c; x.fillRect(0, 0, W, H); apaga(capa); capa = null; pide = undefined; t = 1; } sale = para = false;
      if (!tx) { tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = T.LinearFilter; } c.M.imagen(tx, W / H); puesta = true;
      if (pide === g) return; pide = g; clearTimeout(espera); if (!g) return cambia(null); espera = setTimeout(() => carga(g), capa ? 120 : 0); // pasando rápido, solo el último
    }
    function carga(g) {
      const c = { g, im: null, v: null, kv: 0 }, src = portada(g), sigue = () => pide === g && !c.fuera, ya = () => { if (sigue() && capa !== c) cambia(c); };
      const video = () => {
        if (!sigue() || !vale(g)) return; const v = (c.v = document.createElement('video')); Object.assign(v, { crossOrigin: 'anonymous', muted: true, loop: true, playsInline: true, preload: 'auto' });
        v.onplaying = () => { if (!v.videoWidth) return v.onerror(); c.listo = true; ya(); }; v.onerror = () => { v.onplaying = v.onerror = null; c.v = null; c.listo = false; if (sigue() && !c.im) cambia(null); }; v.src = g.video; v.play().catch(() => {});
      };
      if (!src) { if (vale(g)) video(); else cambia(null); return; }
      const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => { if (!sigue()) return; c.im = cartela(i); ya(); c.t = setTimeout(video, 400); }; i.onerror = () => { if (!sigue()) return; if (vale(g)) video(); else cambia(null); }; i.src = src;
    }
    // Un fotograma. Solo se repinta si algo ha cambiado.
    function cada(dt, quieto) {
      visto = performance.now(); if (!puesta) return; const c = capa, v = c && c.listo && c.v; if (v && v.paused !== para) { if (para) v.pause(); else v.play().catch(() => {}); } if (para) return;
      const mueve = t < 1 || (v && (c.kv < 1 || v.currentTime !== c.seg)); if (sale && t >= 1) return quita(); if (!mueve) return;
      t = quieto ? 1 : Math.min(1, t + dt / FUNDE); if (v) { c.kv = quieto ? 1 : Math.min(1, c.kv + dt / 0.6); c.seg = v.currentTime; }
      x.globalAlpha = 1; if (t < 1) x.drawImage(antes, 0, 0); x.globalAlpha = t; if (!v || c.kv < 1) { if (c && c.im) x.drawImage(c.im, 0, 0); else x.fillRect(0, 0, W, H); }
      if (v) { x.globalAlpha = t * c.kv; x.fillRect(0, 0, W, H); pinta(x, v, v.videoWidth, v.videoHeight, Math.min(W / v.videoWidth, H / v.videoHeight)); } x.globalAlpha = 1; tx.needsUpdate = true;
    }
    return { pon, cada, pausa() { para = true; }, deja() { if (!maq) return; clearTimeout(espera); pide = undefined; para = false; sale = true; cambia(null); }, _t: () => ({ puesta, t, capa, cv }) };
  }
  window.RelicarioMaquina = { ficha, crea };
})();
