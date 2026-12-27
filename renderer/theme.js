// Aplica un tema: theme.json se convierte en variables CSS y clases del <body>;
// theme.css (opcional) se inyecta después y puede cambiarlo todo.
// También lleva los sonidos de interfaz y el color dinámico sacado de la carátula.
(function () {
  let sounds = {};
  let j = {};
  const prefs = { sounds: true, volume: 0.5, finos: true, estilo: '' }; // ajustes del usuario (Ajustes → Sonidos de la interfaz)

  // 2.25.2: los tamaños en vw de los temas usan la unidad de la app (--vw, ver base.css), también en los temas propios.
  const unit = (t) => String(t).replace(/(\/\*[^]*?\*\/|url\([^)]*\))|(?<![\w.#-])(-?)(\d*\.?\d+)vw\b/g, (m, skip, sign, n) => (skip || +n >= 80 ? m : `calc(${sign}${n} * var(--vw))`));

  function flatten(obj, prefix, out) {
    for (const [k, v] of Object.entries(obj || {})) {
      const name = prefix + '-' + k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
      if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, name, out);
      else if (typeof v === 'string' || typeof v === 'number') out.push(`${name}: ${unit(v)};`);
    }
    return out;
  }

  function apply(theme) {
    if (!theme) return;
    j = theme.json;
    const vars = flatten({ color: j.colors, font: j.fonts && { body: j.fonts.body, title: j.fonts.title },
                           layout: j.layout, anim: j.animation, bg: j.background && { dim: j.background.dim } }, '--bs', []);
    // Rutas del tema (imágenes, fuentes) relativas a su carpeta.
    const url = (p) => (p ? `url("${theme.base}${encodeURIComponent(p).replace(/%2F/g, '/')}")` : 'none');
    if (j.background && j.background.image) vars.push(`--bs-bg-image: ${url(j.background.image)};`);
    // font-display: block evita que el texto salte de una fuente a otra al cargar.
    const fontFaces = ((j.fonts && j.fonts.files) || [])
      .map((f) => `@font-face { font-family: "${f.family}"; src: ${url(f.src)}; font-weight: ${f.weight || 'normal'}; font-style: ${f.style || 'normal'}; font-display: block; }`).join('\n');
    document.getElementById('theme-vars').textContent = `${fontFaces}\n:root { ${vars.join(' ')} }`;
    // Las rutas url(...) dentro de theme.css se resuelven contra la carpeta del tema.
    document.getElementById('theme-css').textContent =
      unit(theme.css || '').replace(/url\((['"]?)(?!data:|https?:|boxshelf:)([^'")]+)\1\)/g, (_m, _q, p) => url(p));

    const b = document.body;
    b.className = b.className.replace(/\b(layout|transition)-\S+/g, '').trim();
    // Disposición por pantalla: "rail" (fila que se desliza, también sirve para coverflow o lista) o "grid" (rejilla).
    const L = j.layout || {};
    b.classList.add('layout-platforms-' + (L.platforms || 'rail'), 'layout-games-' + (L.games || L.library || 'rail'));
    b.classList.add('transition-' + ((j.animation && j.animation.screenTransition) || 'fade'));
    b.classList.toggle('cover-crop', L.coverFit === 'cover');
    b.classList.toggle('bg-game-art', !!(j.background && j.background.useGameArt));
    b.classList.toggle('bg-detail-blur', !(j.background && j.background.detailBlur === false));
    const sh = j.boxShine;
    b.classList.toggle('box-shine', !(sh === false || (sh && sh.enabled === false)));
    document.documentElement.style.setProperty('--bs-shine-every', ((sh && +sh.every) || 9) + 's');
    b.classList.toggle('dyn-color', j.dynamicColor !== false);
    accentBase = (j.colors && (j.colors.accent || j.colors.focus)) || '#7cc4ff';
    setDyn(null);

    sounds = {};
    for (const [k, p] of Object.entries(j.sounds || {})) {
      if (!p) continue;
      const a = new Audio(theme.base + encodeURIComponent(p).replace(/%2F/g, '/'));
      a.preload = 'auto';
      sounds[k] = a;
    }
  }

  // ---------- Sonidos de interfaz ----------
  // move, accept, back (y los que quieras: Theme.play('nombre')). Si el tema trae un archivo para ese
  // nombre se usa; si no, se genera un sonido muy suave. "uiSound": "none" en theme.json los quita.
  let ctx = null;
  const SYNTH = {
    move: [[1318, 0, 0.045]],
    rare: [[523.25, 0, 1.1, .9], [659.25, 0.06, 1.1, .8], [783.99, 0.12, 1.2, .8], [1046.5, 0.2, 1.4, .6]], // 2.14.0: acorde de carta rubí o animada
    accept: [[880, 0, 0.07], [1318, 0.055, 0.09]],
    back: [[1046, 0, 0.06], [698, 0.05, 0.08]],
    error: [[220, 0, 0.12]],
    // 1.0.2: al pulsar «entrar» en la pantalla de inicio. Un arpegio corto que sube (la-do#-mi-la) y se apaga despacio.
    enter: [[880, 0, 0.16, 0.8], [1109, 0.06, 0.18, 0.7], [1318, 0.12, 0.22, 0.7], [1760, 0.18, 0.55, 0.6], [440, 0, 0.5, 0.35]],
  };
  // Sonidos finos: un clic seco y grave en vez de un pitido, distinto para moverse, entrar y volver. Cada uno es un golpecito
  // de ruido filtrado (la «tecla») más un cuerpo grave que cae, y entrar lleva además una nota suave por encima.
  // ruido: [frecuencia, segundos, volumen]; tono: [desde Hz, hasta Hz, empieza, dura, volumen].
  const FINOS = {
    move: { ruido: [2600, 0.016, 0.5], tonos: [[330, 210, 0, 0.05, 0.5]], varia: 0.05 },
    accept: { ruido: [1700, 0.022, 0.6], tonos: [[210, 105, 0, 0.13, 1], [523, 523, 0.02, 0.3, 0.2], [784, 784, 0.055, 0.38, 0.15]] },
    back: { ruido: [1100, 0.026, 0.55], tonos: [[300, 130, 0, 0.12, 0.8], [440, 330, 0.015, 0.22, 0.17]] },
  };
  // Pinta un sonido fino en un contexto de audio a partir del segundo t0.
  function fino(c, name, t0, vol) {
    const { ruido, tonos, varia = 0 } = FINOS[name], k = 1 + (Math.random() * 2 - 1) * varia;
    const [f, dur, v] = ruido, n = Math.ceil(c.sampleRate * dur * 4), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (c.sampleRate * dur * 0.5));
    const s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; bp.type = 'bandpass'; bp.frequency.value = f * k; bp.Q.value = 0.9; g.gain.value = v * vol;
    s.connect(bp).connect(g).connect(c.destination); s.start(t0);
    for (const [a, z, at, len, tv] of tonos) {
      const o = c.createOscillator(), og = c.createGain(), t = t0 + at;
      o.frequency.setValueAtTime(a * k, t); o.frequency.exponentialRampToValueAtTime(z * k, t + len * 0.6);
      og.gain.setValueAtTime(0, t); og.gain.linearRampToValueAtTime(tv * vol, t + 0.004); og.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(og).connect(c.destination); o.start(t); o.stop(t + len + 0.02);
    }
  }
  // 1.0.3: el AudioContext se abre al arrancar (no al primer sonido). Abrir la salida de audio en Windows
  // tarda un poco, y por eso el sonido de «entrar» llegaba con retraso: era el primer sonido de la sesión.
  function warmAudio() {
    try {
      ctx = ctx || new AudioContext({ latencyHint: 'interactive' });
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const b = ctx.createBuffer(1, 1, 22050), src = ctx.createBufferSource();
      src.buffer = b; src.connect(ctx.destination); src.start();
      const estilo = estiloActual(); if (estilo) deEstilo(estilo); // ya hecho para el primer movimiento
    } catch (e) { /* sin audio */ }
  }
  setTimeout(warmAudio, 0);
  // 3.14.0: pasar una hoja de papel: un soplido corto de ruido que sube y se apaga.
  function papel() {
    try {
      ctx = ctx || new AudioContext({ latencyHint: 'interactive' }); if (ctx.state === 'suspended') ctx.resume();
      const t0 = ctx.currentTime, dur = 0.3 + Math.random() * 0.08, n = Math.round(ctx.sampleRate * dur), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) { const q = i / n; d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * q ** 0.6) ** 2 * (0.7 + 0.3 * Math.random()); }
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = b; f.type = 'bandpass'; f.Q.value = 0.7;
      f.frequency.setValueAtTime(1500, t0); f.frequency.exponentialRampToValueAtTime(4200 + Math.random() * 900, t0 + dur * 0.6); g.gain.value = prefs.volume * (j.soundVolume ?? 0.6) * 0.16;
      s.connect(f).connect(g).connect(ctx.destination); s.start(t0);
    } catch (e) { /* sin audio */ }
  }
  function synth(name) {
    if (name === 'papel') return papel();
    const notes = SYNTH[name];
    if (!notes) return;
    try {
      ctx = ctx || new AudioContext({ latencyHint: 'interactive' });
      if (ctx.state === 'suspended') ctx.resume();
      const estilo = NOMBRES[name] && estiloActual();
      if (estilo) return suenaEstilo(estilo, name);
      const t0 = ctx.currentTime, vol = prefs.volume * (j.soundVolume ?? 0.6) * 0.09;
      if (prefs.finos && FINOS[name]) return fino(ctx, name, t0, prefs.volume * (j.soundVolume ?? 0.6) * 0.3);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600; lp.connect(ctx.destination);
      for (const [f, at, dur, k = 1] of notes) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0, t0 + at);
        g.gain.linearRampToValueAtTime(vol * k, t0 + at + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
        o.connect(g).connect(lp); o.start(t0 + at); o.stop(t0 + at + dur + 0.02);
      }
    } catch (e) { /* sin audio */ }
  }
  // Estilos de sonidos-menu.js. prefs.estilo: '' = los finos o los clásicos de siempre (según prefs.finos); el id de un estilo;
  // o 'variado' = uno al azar cada vez que se abre relicario. Cada estilo se calcula una vez y queda en hechos.
  const NOMBRES = { move: 'mover', accept: 'aceptar', back: 'atras' };
  const hechos = new Map();
  let deHoy = null, ultima = -1;
  function estiloActual() {
    const S = window.SonidosMenu;
    if (!S || !prefs.estilo) return null;
    if (prefs.estilo !== 'variado') return S.tiene(prefs.estilo) ? prefs.estilo : null;
    deHoy = deHoy || S.lista[Math.floor(Math.random() * S.lista.length)].id;
    return deHoy;
  }
  function deEstilo(id) {
    if (!hechos.has(id)) hechos.set(id, window.SonidosMenu.prepara(ctx, id));
    return hechos.get(id);
  }
  function suenaEstilo(id, name) {
    const tomas = deEstilo(id)[NOMBRES[name]];
    let i = 0;
    if (tomas.length > 1) { do i = Math.floor(Math.random() * tomas.length); while (i === ultima); ultima = i; }
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = tomas[i]; g.gain.value = prefs.volume * (j.soundVolume ?? 0.6);
    s.connect(g).connect(ctx.destination); s.start();
  }
  // Muestra del estilo elegido, para Ajustes: moverse tres veces, aceptar y atrás. Si se cambia de estilo a mitad, se corta.
  let pases = [];
  function muestra() {
    pases.forEach(clearTimeout);
    pases = prefs.sounds ? [['move', 0], ['move', 150], ['move', 300], ['accept', 560], ['back', 1060]].map(([n, ms]) => setTimeout(() => synth(n), ms)) : [];
  }
  let lastMove = 0, resolver = null;
  const ovCache = new Map();
  function play(name) {
    if (!prefs.sounds) return;
    if (name === 'move') { const now = performance.now(); if (now - lastMove < 45) return; lastMove = now; } // al mantener pulsado no "taladra"
    // 0.27: sonidos propios de la consola en la que estás (los pone app.js con Theme.setSoundResolver).
    const ov = resolver && (() => { try { return resolver(name); } catch (e) { return null; } })();
    if (ov) { let a = ovCache.get(ov); if (!a) { a = new Audio(ov); a.preload = 'auto'; ovCache.set(ov, a); }
      const c = a.cloneNode(); c.volume = Math.min(1, prefs.volume * (j.soundVolume ?? 0.6) * 1.6); c.play().catch(() => {}); return; }
    const s = sounds[name];
    if (s) { const c = s.cloneNode(); c.volume = Math.min(1, prefs.volume * (j.soundVolume ?? 0.6) * 1.6); c.play().catch(() => {}); return; }
    if (j.uiSound !== 'none') synth(name);
  }

  // ---------- Color dinámico ----------
  // Saca el color más vivo de una imagen (carátula) y lo pone en --bs-dyn / --bs-dyn-on.
  // Los temas lo usan con var(--bs-dyn); "dynamicColor": false en theme.json lo apaga.
  const tints = new Map();
  let tintToken = 0;
  function hexToRgb(h) {
    const m = String(h || '').trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (!m) return null;
    let x = m[1]; if (x.length === 3) x = x.split('').map((c) => c + c).join('');
    return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16));
  }
  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
    if (mx === mn) return [0, 0, l];
    const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
  }
  // Ajusta el color para que se lea bien sobre fondo oscuro.
  const readable = ([h, s, l]) => `hsl(${Math.round(h)} ${Math.round(Math.max(s, 0.5) * 100)}% ${Math.round(Math.min(0.72, Math.max(0.58, l)) * 100)}%)`;
  function extract(img) {
    const c = document.createElement('canvas'); c.width = c.height = 28;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, 28, 28);
    const d = x.getImageData(0, 0, 28, 28).data;
    const buckets = Array.from({ length: 18 }, () => ({ w: 0, h: 0, s: 0, l: 0 }));
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
      if (s < 0.25 || l < 0.15 || l > 0.9) continue;
      const w = s * (1 - Math.abs(l - 0.5) * 1.6);
      const bk = buckets[Math.floor(h / 20) % 18];
      bk.w += w; bk.h += h * w; bk.s += s * w; bk.l += l * w;
    }
    const best = buckets.reduce((a, b) => (b.w > a.w ? b : a));
    if (best.w < 2) return null; // carátula casi gris: usar el color de reserva
    return readable([best.h / best.w, best.s / best.w, best.l / best.w]);
  }
  let accentBase = '#7cc4ff';
  // Sin color propio (o con el color dinámico apagado) vuelve al color de acento del tema.
  function setDyn(color) { document.documentElement.style.setProperty('--bs-dyn', color || accentBase); }
  function fallbackColor(fb) { const rgb = hexToRgb(fb); return rgb ? readable(rgbToHsl(...rgb)) : null; }
  function tint(src, fallback) {
    if (j.dynamicColor === false) return;
    const tok = ++tintToken;
    if (!src) { setDyn(fallbackColor(fallback)); return; }
    if (tints.has(src)) { setDyn(tints.get(src) || fallbackColor(fallback)); return; }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let col = null;
      try { col = extract(img); } catch (e) { /* imagen sin permiso de lectura */ }
      tints.set(src, col);
      if (tok === tintToken) setDyn(col || fallbackColor(fallback));
    };
    img.onerror = () => { tints.set(src, null); if (tok === tintToken) setDyn(fallbackColor(fallback)); };
    img.src = src;
  }

  let current = null;
  window.Theme = {
    apply: (t) => { current = t; apply(t); }, play, tint, warmAudio,
    setSoundResolver: (fn) => { resolver = fn; },
    setPrefs: (p) => { const antes = prefs.estilo; Object.assign(prefs, p); if (prefs.estilo !== antes) setTimeout(warmAudio, 0); }, muestra,
    get json() { return current ? current.json : {}; }, get base() { return current ? current.base : ''; },
  };
})();
