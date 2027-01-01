// relicario 1.3.1 — Fondo animado de la pantalla Música: un visualizador que se mueve con la canción y coge los colores
// de la carátula del juego que suena. Tres estilos (Editor de tema → Animaciones → «Música: fondo animado»):
// Barras, Aura y Luces; o No. Solo funciona mientras ves Música o Ahora suena.
// Para no tocar cómo suena tu música, escucha una copia muda de la canción (otro <audio> sin volumen, en sincronía)
// y la analiza aparte. Si algo falla, el fondo se queda quieto con la carátula desenfocada, como antes.
(() => {
  const B = window.Boxshelf, M = window.Music;
  if (!B || !M || !M.time) return;
  const STYLES = ['barras', 'aura', 'luces'];
  const style = () => { const v = (window.Theme && Theme.json && Theme.json.musicViz) || 'barras'; return v === 'no' ? null : STYLES.includes(v) ? v : 'barras'; };
  const reduce = () => document.documentElement.classList.contains('reduce-motion');

  // ---------- Análisis (copia muda) ----------
  let ctx = null, an = null, mirror = null, data = null, mirrorUrl = '';
  function ensureAudio() {
    if (ctx) return true;
    try {
      ctx = new AudioContext();
      mirror = new Audio(); mirror.crossOrigin = 'anonymous'; mirror.preload = 'auto';
      const src = ctx.createMediaElementSource(mirror);
      an = ctx.createAnalyser(); an.fftSize = 256; an.smoothingTimeConstant = 0.78;
      const mute = ctx.createGain(); mute.gain.value = 0;
      src.connect(an); an.connect(mute); mute.connect(ctx.destination);
      data = new Uint8Array(an.frequencyBinCount);
      return true;
    } catch (e) { ctx = null; return false; }
  }
  function syncMirror() {
    const c = M.current(), url = c && c.url && /^boxshelf:/.test(c.url) ? c.url : '';
    if (!url || !c.playing) { if (mirror && !mirror.paused) mirror.pause(); return; }
    if (!ensureAudio()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (url !== mirrorUrl) { mirrorUrl = url; mirror.src = url; }
    const t = M.time().t;
    if (Math.abs((mirror.currentTime || 0) - t) > 0.35 && mirror.readyState >= 1) { try { mirror.currentTime = t; } catch (e) { /* aún no */ } }
    if (mirror.paused) mirror.play().catch(() => {});
  }
  function stopMirror() { if (mirror && !mirror.paused) mirror.pause(); }

  // ---------- Colores de la carátula ----------
  let colors = [[124, 196, 255], [180, 120, 255], [255, 140, 170]], colorSrc = '';
  function pickColors(src) {
    if (!src || src === colorSrc) return; colorSrc = src;
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const cv = document.createElement('canvas'); cv.width = cv.height = 40;
        const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 40, 40);
        const px = g.getImageData(0, 0, 40, 40).data, buckets = new Map();
        for (let i = 0; i < px.length; i += 4) {
          const [r, gg, b] = [px[i], px[i + 1], px[i + 2]];
          const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx ? (mx - mn) / mx : 0;
          if (mx < 50 || sat < 0.25) continue; // ni negros ni grises
          const k = (r >> 5) * 64 + (gg >> 5) * 8 + (b >> 5);
          const e = buckets.get(k) || { n: 0, r: 0, g: 0, b: 0, s: 0 }; e.n++; e.r += r; e.g += gg; e.b += b; e.s += sat; buckets.set(k, e);
        }
        const top = [...buckets.values()].sort((a, b) => b.n * (1 + b.s / b.n) - a.n * (1 + a.s / a.n)).slice(0, 6)
          .map((e) => lift([e.r / e.n, e.g / e.n, e.b / e.n]));
        const out = [];
        for (const c of top) if (out.every((o) => dist(o, c) > 70)) out.push(c);
        if (out.length) { while (out.length < 3) out.push(rot(out[0])); colors = out.slice(0, 3); }
      } catch (e) { /* imagen de otro sitio: colores de serie */ }
    };
    img.src = src;
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const lift = (c) => { const mx = Math.max(...c) || 1, k = Math.max(1, 200 / mx); return c.map((v) => Math.min(255, Math.round(v * k))); };
  // Vecino del mismo color (tono ±28°), para que un juego verde siga siendo verde.
  const rot = (c) => {
    const [r, gg, b] = c.map((v) => v / 255), mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0; const sa = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
    if (d) h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
    h = (h * 60 + 28 * (rotN++ % 2 ? -1 : 1) + 360) % 360;
    const C = (1 - Math.abs(2 * Math.min(.62, l + .06) - 1)) * sa, X = C * (1 - Math.abs((h / 60) % 2 - 1)), m = Math.min(.62, l + .06) - C / 2;
    const [a, bb, cc] = h < 60 ? [C, X, 0] : h < 120 ? [X, C, 0] : h < 180 ? [0, C, X] : h < 240 ? [0, X, C] : h < 300 ? [X, 0, C] : [C, 0, X];
    return [a + m, bb + m, cc + m].map((v) => Math.round(v * 255));
  };
  let rotN = 0;
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  // ---------- Dibujo ----------
  let cv = null, g = null, raf = 0, t0 = performance.now(), level = 0, bass = 0;
  const blobs = Array.from({ length: 7 }, (_, i) => ({ x: Math.random(), y: Math.random(), vx: (Math.random() - .5) * .00006, vy: (Math.random() - .5) * .00006, r: .28 + Math.random() * .22, c: i % 3 }));
  function attach() {
    const scr = document.querySelector(`.screen[data-screen="${B.screen}"]`);
    if (!scr) return false;
    if (!cv || cv.parentNode !== scr) {
      if (!cv) { cv = document.createElement('canvas'); cv.className = 'mu-viz'; g = cv.getContext('2d'); }
      scr.prepend(cv);
    }
    const w = Math.round(innerWidth * 0.6), h = Math.round(innerHeight * 0.6); // a 60 %: suave y ligero
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    return true;
  }
  function bins() {
    if (an && mirror && !mirror.paused) { an.getByteFrequencyData(data); return data; }
    // Sin análisis (pausa o formato de consola): un vaivén suave para que no se quede muerto.
    const fake = new Uint8Array(128), t = (performance.now() - t0) / 1000, on = M.current() && M.current().playing;
    for (let i = 0; i < 128; i++) fake[i] = on ? 60 + 40 * Math.sin(t * 2 + i * .3) * Math.cos(t * .7 + i * .11) : 0;
    return fake;
  }
  // ---------- Vídeo del juego (idea de Juanjo) ----------
  // Si el juego de la canción que suena tiene vídeo (el de Skraper), sale de fondo, mudo y desenfocado como en la
  // ficha, y se pausa con la música. Si no tiene, el fondo animado de siempre. Se quita en Editor de tema →
  // Animaciones → «Música: vídeo del juego» (theme.json musicVideo: false).
  let vid = null;
  const videoOn = () => !(window.Theme && Theme.json && Theme.json.musicVideo === false);
  function videoSrc() {
    if (!videoOn()) return '';
    const g = window.MusicaPantalla && window.MusicaPantalla.nowGame && window.MusicaPantalla.nowGame();
    const u = g && g.video;
    return u && !/youtu\.?be/.test(u) ? u : '';
  }
  function showVideo(src, scr) {
    if (vid && vid.dataset.src === src) {
      if (vid.parentNode !== scr) scr.prepend(vid);
    } else {
      hideVideo();
      vid = document.createElement('video');
      Object.assign(vid, { src, muted: true, loop: true, autoplay: true, playsInline: true });
      vid.className = 'mu-video'; vid.dataset.src = src;
      vid.addEventListener('playing', (e) => { if (vid !== e.target) return; vid.classList.add('act'); B.fondoConVideo(true); }, { once: true });
      vid.addEventListener('error', (e) => { if (vid === e.target) vid.dataset.bad = '1'; });
      scr.prepend(vid);
    }
    const on = M.current() && M.current().playing;
    if (on && vid.paused) vid.play().catch(() => {});
    else if (!on && !vid.paused) vid.pause();
  }
  function hideVideo(ya) { // ya: se sale de Música; si no, el fondo espera a la portada de la canción siguiente
    if (!vid) return;
    const v = vid; vid = null;
    if (v.classList.contains('act')) B.fondoConVideo(false, ya);
    v.classList.remove('act');
    setTimeout(() => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }, 900);
  }
  function frame() {
    raf = 0;
    const st = style(), src = videoSrc();
    if ((!st && !src) || !(B.screen === 'musica' || B.screen === 'musica-ahora') || document.hidden) { stop(); return; }
    if (!attach()) return;
    if (src && !(vid && vid.dataset.src === src && vid.dataset.bad)) {
      showVideo(src, cv.parentNode);
      stopMirror(); g.clearRect(0, 0, cv.width, cv.height);
      raf = requestAnimationFrame(frame); return;
    }
    hideVideo();
    if (!st) { g.clearRect(0, 0, cv.width, cv.height); raf = requestAnimationFrame(frame); return; }
    syncMirror();
    const d = bins(), W = cv.width, H = cv.height;
    let sum = 0; for (let i = 0; i < 64; i++) sum += d[i];
    const b = (d[1] + d[2] + d[3] + d[4]) / 4 / 255;
    level += (sum / 64 / 255 - level) * 0.2; bass += (b - bass) * 0.25;
    g.clearRect(0, 0, W, H);
    if (st === 'barras') drawBars(d, W, H);
    else if (st === 'aura') drawAura(d, W, H);
    else drawLights(W, H);
    raf = requestAnimationFrame(frame);
  }
  function drawBars(d, W, H) {
    const n = 48, gap = W * 0.004, bw = (W - gap * (n + 1)) / n, base = H * 0.86;
    const grad = g.createLinearGradient(0, base - H * .55, 0, base);
    grad.addColorStop(0, rgba(colors[2], .9)); grad.addColorStop(.55, rgba(colors[1], .75)); grad.addColorStop(1, rgba(colors[0], .55));
    g.fillStyle = grad; g.shadowColor = rgba(colors[0], .8); g.shadowBlur = 18;
    for (let i = 0; i < n; i++) {
      const k = Math.floor(Math.pow(i / n, 1.6) * 100) + 1; // más detalle en graves
      const v = d[k] / 255, h = Math.max(H * .01, v * v * H * .42);
      const x = gap + i * (bw + gap);
      g.globalAlpha = .55 + v * .45;
      roundRect(x, base - h, bw, h, bw / 2);
      g.globalAlpha = .18 * v; roundRect(x, base + 4, bw, h * .35, bw / 2); // reflejo
    }
    g.globalAlpha = 1; g.shadowBlur = 0;
  }
  function drawAura(d, W, H) {
    const ah = B.screen === 'musica-ahora', cx = W * (ah ? .23 : .62), cy = H * (ah ? .5 : .45), r0 = Math.min(W, H) * ((ah ? .34 : .24) + bass * .05), n = 96;
    const glow = g.createRadialGradient(cx, cy, r0 * .3, cx, cy, r0 * 2.2);
    glow.addColorStop(0, rgba(colors[0], .28 + bass * .3)); glow.addColorStop(.5, rgba(colors[1], .12)); glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.lineCap = 'round'; g.lineWidth = Math.max(2, W * .0035); g.shadowBlur = 14;
    const rotA = (performance.now() - t0) / 9000;
    for (let i = 0; i < n; i++) {
      const k = Math.floor((i < n / 2 ? i : n - i) / (n / 2) * 70) + 1, v = d[k] / 255;
      const a = rotA + i / n * Math.PI * 2, len = r0 * (.08 + v * v * .9);
      const c = colors[i % 3]; g.strokeStyle = rgba(c, .5 + v * .5); g.shadowColor = rgba(c, .9);
      g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len)); g.stroke();
    }
    g.shadowBlur = 0;
  }
  function drawLights(W, H) {
    g.globalCompositeOperation = 'lighter';
    for (const o of blobs) {
      if (!reduce()) { o.x += o.vx * 16 * (1 + level * 3); o.y += o.vy * 16 * (1 + level * 3); }
      if (o.x < -.1 || o.x > 1.1) o.vx *= -1; if (o.y < -.1 || o.y > 1.1) o.vy *= -1;
      const r = Math.min(W, H) * o.r * (1 + bass * .6), x = o.x * W, y = o.y * H;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rgba(colors[o.c], .45 + level * .4)); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'source-over';
  }
  function roundRect(x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, Math.min(r, h / 2)); else g.rect(x, y, w, h); g.fill(); }
  function start() { if (!raf && (style() || videoSrc())) { const s = window.MusicaPantalla && window.MusicaPantalla.nowCover(); if (s) pickColors(s); raf = requestAnimationFrame(frame); } }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; stopMirror(); hideVideo(true); if (cv) cv.remove(); }

  // Arranca al entrar en Música o Ahora suena; se para solo al salir.
  const obs = new MutationObserver(() => { if (B.screen === 'musica' || B.screen === 'musica-ahora') start(); });
  obs.observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });
  M.onChange((c) => {
    const s = window.MusicaPantalla && window.MusicaPantalla.nowCover();
    if (s) pickColors(s);
    if (B.screen === 'musica' || B.screen === 'musica-ahora') start();
  });
  window.MusicaViz = { start, stop, set colors(c) { colors = c; } };
})();
