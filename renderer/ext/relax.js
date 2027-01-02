// relicario 2.16.0 — Relax (Explorar → Leer y escuchar). Tus vídeos de paisajes a pantalla completa, para dejarlos
// puestos de fondo: el bosque de Hyrule, un lago, una ciudad de noche…
//  · Los vídeos van en Relicario-datos\fondos\ (también en subcarpetas): .mp4, .webm, .m4v, .mov, .mkv.
//  · Nombre «Sitio - Juego.mp4» (como en Música): sale el sitio en grande y el juego debajo. Sin guion, solo el nombre.
//  · Cada vídeo trae su propia ambientación: al entrar se paran tu música de fondo y el sonido ambiente, y vuelven al
//    salir. El vídeo suena con el volumen de la música (config.music.volume).
//  · 2.20.0: clips cortos que se repiten sin cortes (ver seamless) y sonido aparte con el mismo nombre (.mp3, .ogg…).
//  · A o ▶ otro paisaje, ◀ el anterior, X esconde o enseña los textos, B sale. Los textos se apagan solos a los pocos
//    segundos y vuelven al tocar cualquier botón.
// No toca nada de lo que ya había: es una pantalla y una tarjeta nuevas.
(() => {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let list = [], dir = '', loaded = null;
  function load(force) {
    if (!api || !api.scanFondos) return Promise.resolve([]);
    if (loaded && !force) return loaded;
    loaded = api.scanFondos().then((r) => { list = (r && r.items) || []; dir = (r && r.dir) || ''; return list; }).catch(() => { list = []; return list; });
    return loaded;
  }
  // «Bosque Perdido - Ocarina of Time» → sitio y juego.
  function split(name) {
    const m = String(name || '').match(/^(.+?)\s+[-–—]\s+(.+)$/);
    return m ? { place: m[1].trim(), game: m[2].trim() } : { place: String(name || '').trim(), game: '' };
  }

  // ---------- Pantalla ----------
  let root = null, order = [], pos = 0, hideTimer = null, clockTimer = null, quiet = false, ducked = false;
  const vol = () => { const c = B.config || {}; return Math.max(0, Math.min(1, c.music && c.music.volume != null ? +c.music.volume : 0.7)); };

  function duck(on) {
    if (on === ducked) return;
    ducked = on;
    try { if (window.Music && window.Music.duck) window.Music.duck(on); } catch (e) { /* nada */ }
    try { if (window.Ambient && window.Ambient.duck) window.Ambient.duck(on); } catch (e) { /* nada */ }
  }
  function shuffle() {
    order = list.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    pos = 0;
  }
  function tick() {
    clearTimeout(clockTimer);
    if (!root || B.screen !== 'relax') return;
    const d = new Date(), b = root.querySelector('.rx-clock b'), s = root.querySelector('.rx-clock span');
    if (b) b.textContent = d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    if (s) s.textContent = d.toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' });
    clockTimer = setTimeout(tick, 1000 * (61 - d.getSeconds()));
  }
  // Los textos se apagan solos; cualquier botón los vuelve a encender (X los deja apagados del todo).
  function wake() {
    if (!root) return;
    clearTimeout(hideTimer);
    root.classList.toggle('rx-quiet', quiet);
    root.classList.remove('rx-dim');
    if (!quiet) hideTimer = setTimeout(() => { if (root) root.classList.add('rx-dim'); }, 7000);
  }
  function info(it) {
    const box = root && root.querySelector('.rx-info');
    if (!box) return;
    const { place, game } = split(it.name);
    box.innerHTML = `<b class="rx-place">${esc(place)}</b>${game ? `<div class="rx-game">${esc(game)}</div>` : ''}
      <div class="rx-count">${pos + 1} / ${list.length}</div>`;
    box.classList.remove('in'); void box.offsetWidth; box.classList.add('in');
  }
  // 2.20.0: bucle sin cortes. Dos copias del mismo archivo: un poco antes del final, la otra arranca desde el principio
  // y se funden (imagen y sonido), así no se ve el salto ni se oye el corte al volver a empezar. Sirve para clips de
  // 1-2 minutos. Si hay un sonido con el mismo nombre («Sitio - Juego.mp3»), el vídeo va mudo y ese sonido hace su
  // propio bucle aparte (así el sonido puede durar distinto que la imagen y el corte nunca coincide).
  const FADE = 1.6;
  function seamless(tag, url, volume, opts) {
    const isV = tag === 'video', box = isV ? document.createElement('div') : null;
    if (box) box.className = 'rx-video';
    const els = [0, 1].map(() => {
      const e = document.createElement(tag);
      e.preload = 'auto'; e.src = url; e.volume = 0;
      if (isV) { e.playsInline = true; e.muted = !!(opts && opts.mute); e.className = 'rx-v'; box.appendChild(e); }
      return e;
    });
    let cur = 0, fadeAt = 0, timer = null, gone = false, z = 1;
    const loopSelf = () => { const d = els[0].duration; return d && isFinite(d) && d < FADE * 4; }; // clip muy corto: bucle normal
    els[0].volume = volume; if (isV) els[0].classList.add('on');
    function tick() {
      if (gone) return;
      const a = els[cur], b = els[1 - cur], d = a.duration;
      if (fadeAt) {
        const k = Math.min(1, (performance.now() - fadeAt) / (FADE * 1000));
        b.volume = volume * k; a.volume = volume * (1 - k);
        if (k >= 1) { a.pause(); if (isV) a.classList.remove('on'); cur = 1 - cur; fadeAt = 0; }
      } else if (d && isFinite(d) && !els[0].loop && d - a.currentTime < FADE + 0.15) {
        b.currentTime = 0; b.volume = 0;
        if (isV) { b.style.zIndex = ++z; b.classList.add('on'); }
        b.play().catch(() => {});
        fadeAt = performance.now();
      }
    }
    els[0].addEventListener('loadedmetadata', () => { if (loopSelf()) els[0].loop = true; }, { once: true });
    return {
      el: box, first: els[0],
      play() { els[0].play().catch(() => {}); timer = setInterval(tick, 50); },
      destroy() { gone = true; clearInterval(timer); els.forEach((e) => { e.pause(); e.removeAttribute('src'); e.load(); }); if (box) box.remove(); },
    };
  }
  let sound = null; // el sonido aparte del paisaje que se ve
  function show(step) {
    if (!root || !list.length) return;
    if (order.length !== list.length) shuffle();
    if (step) pos = (pos + step + order.length) % order.length;
    const it = list[order[pos]];
    const stage = root.querySelector('.rx-stage');
    const lp = seamless('video', it.url, it.audio ? 0 : vol(), { mute: !!it.audio });
    const v = lp.el;
    v._loop = lp;
    const done = () => {
      if (!v.isConnected) return;
      requestAnimationFrame(() => v.classList.add('in'));
      [...stage.querySelectorAll('.rx-video')].filter((o) => o !== v).forEach((o) => {
        o.classList.remove('in');
        setTimeout(() => { if (o._loop) o._loop.destroy(); else o.remove(); }, 1400);
      });
    };
    lp.first.addEventListener('playing', done, { once: true });
    lp.first.addEventListener('error', () => { lp.destroy(); if (list.length > 1 && step !== 0) { /* se salta el que no se puede ver */ setTimeout(() => show(step || 1), 200); } }, { once: true });
    stage.appendChild(v);
    lp.play();
    if (sound) { const old = sound; sound = null; setTimeout(() => old.destroy(), 700); }
    if (it.audio) { sound = seamless('audio', it.audio, vol()); sound.play(); }
    info(it);
    wake();
  }
  function stopAll() {
    clearTimeout(hideTimer); clearTimeout(clockTimer);
    if (root) root.querySelectorAll('.rx-video').forEach((o) => { if (o._loop) o._loop.destroy(); else o.remove(); });
    if (sound) { sound.destroy(); sound = null; }
    duck(false);
  }
  function paint() {
    if (!root) return;
    root.classList.add('rx-screen');
    if (!list.length) {
      root.innerHTML = `<div class="rx"><div class="rx-empty">
          <div class="rx-empty-art">${MOUNTAINS}</div>
          <h1>Relax</h1>
          <p>Pon tus vídeos de paisajes en esta carpeta y aparecerán aquí, a pantalla completa y con su propio sonido:</p>
          <code>${esc(dir || 'Relicario-datos\\fondos')}</code>
          <p class="rx-tip">Llámalos «Sitio - Juego», por ejemplo <i>Bosque Perdido - Ocarina of Time.mp4</i>, y saldrá el nombre del sitio y del juego.</p>
          <p class="rx-tip">Basta con clips de 1 o 2 minutos: se repiten en bucle sin que se note el corte. Si quieres el sonido aparte, pon al lado <i>Bosque Perdido - Ocarina of Time.mp3</i> y hará su propio bucle.</p>
          <button type="button" class="rx-btn" data-nav data-act="reload">Volver a mirar la carpeta</button>
        </div></div>`;
      root.querySelector('[data-act="reload"]').onclick = () => reload();
      setTimeout(() => { const b = root && root.querySelector('[data-nav]'); if (b) B.focus(b); });
      duck(false);
      return;
    }
    root.innerHTML = `<div class="rx"><div class="rx-stage"></div><div class="rx-shade"></div>
      <div class="rx-ui">
        <div class="rx-brand"><i class="rx-angel"></i><span>relicario <i>· Relax</i></span></div>
        <div class="rx-clock"><b></b><span></span></div>
        <div class="rx-info"></div>
        <div class="rx-hint">
          <div class="rx-chip"><span class="rx-key">A</span>Otro paisaje</div>
          <div class="rx-chip"><span class="rx-key">X</span>Ocultar textos</div>
          <div class="rx-chip"><span class="rx-key">B</span>Salir</div>
        </div>
      </div></div>`;
    duck(true);
    tick();
    show(0);
  }
  function reload() { load(true).then(() => { if (root && B.screen === 'relax') { shuffle(); paint(); } }); }

  B.registerScreen('relax', {
    render: (el) => {
      root = el; quiet = false;
      root.innerHTML = '';
      load(true).then(() => { if (root !== el) return; shuffle(); paint(); });
    },
    get crumb() { return ['Explorar', 'Relax']; },
    hints: () => (list.length ? [] : [['A', 'Volver a mirar'], ['B', 'Volver']]),
    onAction(a) {
      if (!root || !list.length) return false;
      if (a === 'back') return false; // la app vuelve atrás
      if (a === 'accept' || a === 'right' || a === 'next') { show(1); return true; }
      if (a === 'left' || a === 'prev') { show(-1); return true; }
      if (a === 'mark') { quiet = !quiet; wake(); return true; }
      wake();
      return true; // aquí no se mueve nada más (ni «Otra canción»: la música está parada)
    },
  });
  // Al salir de la pantalla: se para el vídeo y vuelven tu música y el ambiente.
  new MutationObserver(() => { if (document.body.dataset.screen !== 'relax') stopAll(); })
    .observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });

  // ---------- Tarjeta (Leer y escuchar) ----------
  // Montañas y pinos de línea, para cuando aún no hay vídeos.
  const MOUNTAINS = `<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">
    <circle cx="238" cy="44" r="14"/>
    <path d="M0 132 L62 70 L96 102 L148 46 L214 116 L246 92 L320 150"/>
    <path d="M126 70 l22-24 l18 20 M62 70 l12 12"/>
    <path d="M0 156 C60 146 120 150 170 158 S270 164 320 156"/>
    <path d="M40 160 l10-28 l10 28 z M46 146 h8 M58 162 l8-22 l8 22 z M268 164 l9-26 l9 26 z M274 150 h6"/></svg>`;
  let thumbPick = -1;
  B.registerExplore({
    id: 'relax', icon: '◐', name: 'Relax', color: '#1d4a52',
    hide: () => true, // 5.24.1 (Juanjo): fuera del menú de momento. Para que vuelva, basta con quitar esta línea.
    open: () => B.openScreen('relax'),
    meta: () => (list.length ? `${list.length} ${list.length === 1 ? 'paisaje' : 'paisajes'} con su propio sonido` : 'Tus vídeos de paisajes, a pantalla completa'),
    text: () => 'Tus vídeos de paisajes a pantalla completa, con su propia ambientación: la música de fondo se para mientras estás aquí.',
    // Un fotograma de uno de tus vídeos (cambia cada vez que se pinta el apartado); sin vídeos, el dibujo de línea.
    art: () => {
      if (!list.length) return `<div class="rx-thumb rx-thumb-line">${MOUNTAINS}</div>`;
      thumbPick = (thumbPick + 1 + Math.floor(Math.random() * list.length)) % list.length;
      const it = list[thumbPick];
      return `<div class="rx-thumb"><video src="${esc(it.url)}#t=12" muted preload="metadata" playsinline></video><span class="rx-thumb-tag">${esc(split(it.name).place)}</span></div>`;
    },
  });
  // Que la tarjeta tenga su fotograma sin esperar a entrar.
  setTimeout(() => { load(false); }, 1500);
})();
