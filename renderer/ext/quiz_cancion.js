// 2.15.0: «Adivina la canción» (Explorar → Descubrir). Idea de Juanjo: «adivinar la canción escuchando muy poco, como
// un Heardle». Va con TUS canciones (las de la pantalla Música, «Tema - Juego») y se adivina el JUEGO.
//   · Seis intentos: se oyen 1, 2, 4, 7, 11 y 16 segundos desde el principio (se salta el silencio del arranque).
//     Cada fallo o intento pasado deja oír un poco más y destapa una pista (consola, año, compositor, tema, inicial).
//   · Tres formas de enseñarlo (Ajustes → «Adivina la canción»): Onda (la onda real de la canción),
//     Tramos (barra partida, el Heardle de siempre) y Vinilo (un disco que gira con un aro por tramos; de serie,
//     lo eligió Juanjo), o mezcla.
//   · Reto diario con racha y un sobre de regalo al acertarlo (como «Adivina la carátula»); partida libre sin premio.
//   · Mientras estás en la pantalla, tu música de fondo se calla; al salir vuelve donde iba.
// Se responde como en el quiz de carátulas (teclado en pantalla con sugerencias). Datos en usuario/cancion.json.
// Se llama quiz_cancion.js para cargarse justo después de quiz.js (su tarjeta sale al lado de la del quiz).
(function () {
  const B = window.Boxshelf; if (!B) return;
  const esc = (s) => B.esc(s);
  const TRIES = 6;
  const SECS = [1, 2, 4, 7, 11, 16];
  const MAX = SECS[TRIES - 1];
  const MODES = { vinilo: 'Vinilo', onda: 'Onda', tramos: 'Tramos' };
  const MODE_IDS = Object.keys(MODES);
  const BARS = 112;

  // ---------- Datos guardados ----------
  let Q = { daily: null, streak: 0, best: 0, last: '', played: 0, wins: 0, dist: [0, 0, 0, 0, 0, 0], seen: [], free: { played: 0, wins: 0 } };
  let readOk = false;
  const ready = Promise.resolve(B.store.get('cancion')).then((d) => { if (d && typeof d === 'object') Q = { ...Q, ...d, free: { ...Q.free, ...(d.free || {}) } }; readOk = true; })
    .catch((e) => { console.warn('cancion: no se pudo leer usuario/cancion.json', e); readOk = true; });
  const save = () => { if (!readOk) return; try { Promise.resolve(B.store.set('cancion', Q)).catch(() => {}); } catch (e) { /* sin disco */ } };
  const modePref = () => { const c = B.config || {}; return (c.ui && c.ui.songQuizMode) || 'vinilo'; };

  // ---------- Fechas ----------
  const iso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const yesterday = () => { const y = new Date(); y.setDate(y.getDate() - 1); return iso(y); };
  const DAY0 = new Date(2026, 11, 15, 12).getTime(); // reto nº 1: el día que se pidió
  const dayNum = (s = iso()) => Math.max(1, Math.round((new Date(s + 'T12:00:00').getTime() - DAY0) / 864e5) + 1);
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const longDate = (d = new Date()) => `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`;
  function rng(seed) { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- Canciones y juegos ----------
  const MP = () => window.MusicaPantalla;
  let songs = [];
  const loadSongs = () => (MP() && MP().all ? MP().all().then((l) => { songs = (l || []).filter((s) => s && s.url && s.gameName && s.gameName !== 'Sin juego'); return songs; }).catch(() => songs) : Promise.resolve(songs));
  const platName = (id) => { const p = (B.library.platforms || []).find((x) => x.id === id); return (p && (p.short || p.name)) || ''; };
  const cleanTitle = (t) => String(t || '').replace(/\s*[([].*?[)\]]/g, '').trim();
  const nice = (t) => cleanTitle(t).replace(/\s+[-–—]\s+/, ': ');
  const key = (t) => B.norm(cleanTitle(t)).replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^(the|a) /, '').replace(/ the$/, '').trim();
  // Lo que se puede responder: todos los juegos del archivo (uno por título) y los de tus canciones que no están en él.
  let titles = null, titlesFor = '';
  function suma(byKey, title, plat, fame, propio) {
    const k = key(title); if (!k) return;
    let t = byKey.get(k);
    if (!t) byKey.set(k, (t = { k, title: nice(title), plats: new Set(), fame: 0 }));
    else if (propio) byKey.set(k, (t = { ...t, plats: new Set(t.plats) })); // los del archivo no se tocan
    if (plat) t.plats.add(plat); t.fame = Math.max(t.fame, fame);
    if (propio) t.n = B.norm(t.title);
  }
  // 4.10.2: los del archivo se preparan a ratos (B.preparado, app.js); luego se suman tus canciones.
  const delArchivo = B.preparado(() => (B.library.games || []).length, function* () {
    const byKey = new Map(); let n = 0;
    for (const g of B.library.games || []) { if (++n % 100 === 0) yield; suma(byKey, g.title, platName(g.platform), ((g.versions || []).length || 1) + ((g.art || []).length / 4)); }
    for (const t of byKey.values()) { if (++n % 500 === 0) yield; t.n = B.norm(t.title); }
    return byKey;
  });
  function buildTitles() {
    const sig = (B.library.games || []).length + ':' + songs.length;
    if (titles && titlesFor === sig) return titles;
    const byKey = new Map(delArchivo.ya());
    for (const s of songs) suma(byKey, s.gameName, s.platform ? platName(s.platform) : 'Tus canciones', 50, true); // las tuyas, primero
    titles = [...byKey.values()];
    titlesFor = sig;
    return titles;
  }
  const songKeys = (s) => new Set([key(s.gameName), s.game ? key(s.game.title) : ''].filter(Boolean));
  const bySid = (id) => songs.find((s) => s.id === id);
  // Del mismo juego salen menos seguidas: se evitan los juegos de los últimos retos.
  function pick(r, avoid) {
    const list = songs.filter((s) => !avoid.has(s.albumKey));
    const src = list.length ? list : songs;
    return src.length ? src[Math.floor(r() * src.length)] : null;
  }
  const chooseMode = (r) => { const m = modePref(); return MODES[m] ? m : MODE_IDS[Math.floor(r() * 3)]; };

  // ---------- Partida ----------
  let G = null, root = null, typed = '', sugs = [], kbOpen = false;
  function dailyGame() {
    const today = iso();
    if (!Q.daily || Q.daily.date !== today || !bySid(Q.daily.sid)) {
      if (Q.daily && Q.daily.date === today && Q.daily.done) return null; // ya jugado y la canción ya no está
      const r = rng('relicario-cancion-' + today);
      const keep = Math.max(0, Math.min(30, Math.floor(new Set(songs.map((s) => s.albumKey)).size / 2)));
      const s = pick(r, new Set((Q.seen || []).slice(-keep)));
      if (!s) return null;
      Q.daily = { date: today, sid: s.id, mode: chooseMode(r), guesses: [], done: false, won: false };
      Q.seen = [...(Q.seen || []), s.albumKey].slice(-60);
      save();
    }
    return { daily: true, s: bySid(Q.daily.sid), mode: Q.daily.mode, guesses: Q.daily.guesses, done: Q.daily.done, won: Q.daily.won, num: dayNum(today) };
  }
  function freeGame() {
    const r = rng(Date.now() + ':' + Math.random());
    const avoid = new Set([...(Q.seen || []).slice(-3), ...(G && G.s ? [G.s.albumKey] : []), ...(Q.daily ? [((bySid(Q.daily.sid) || {}).albumKey) || ''] : [])]);
    const s = pick(r, avoid);
    return s ? { daily: false, s, mode: chooseMode(r), guesses: [], done: false, won: false } : null;
  }
  const stage = () => Math.min(TRIES - 1, G.guesses.length);
  const limit = () => (G.done ? Infinity : SECS[stage()]);
  const isRight = (t) => !!t && songKeys(G.s).has(t.k);
  function answer(t) {
    if (!G || G.done) return;
    if (t && G.guesses.some((x) => x && x === t.k)) { B.toast('Ese ya lo has dicho'); B.play('back'); return; }
    G.guesses.push(t ? t.k : '');
    const ok = !!t && isRight(t);
    typed = ''; sugs = []; kbOpen = false;
    if (ok || G.guesses.length >= TRIES) { finish(ok); paint(); focusMain(); playFull(); return; }
    B.play(t ? 'back' : 'move');
    if (G.daily) { Q.daily.guesses = G.guesses; save(); }
    if (t && sameSaga(t.k)) B.toast('¡Caliente! Es de la misma saga');
    paint(); focusMain();
    setTimeout(() => { if (G && !G.done && B.screen === 'cancion') playSnippet(); }, 350); // se oye el trozo nuevo
  }
  function finish(won) {
    G.done = true; G.won = won;
    B.play(won ? 'accept' : 'back');
    if (!G.daily) { Q.free.played++; if (won) Q.free.wins++; save(); return; }
    Object.assign(Q.daily, { guesses: G.guesses, done: true, won });
    Q.played = (Q.played || 0) + 1;
    if (won) {
      Q.wins = (Q.wins || 0) + 1;
      Q.dist[G.guesses.length - 1] = (Q.dist[G.guesses.length - 1] || 0) + 1;
      Q.streak = Q.last === yesterday() ? (Q.streak || 0) + 1 : 1;
      Q.best = Math.max(Q.best || 0, Q.streak); Q.last = Q.daily.date;
      Q.daily.reward = !!window.RelicarioSobres;
      if (window.RelicarioSobres && RelicarioSobres.grant) RelicarioSobres.grant(1).catch(() => {});
    } else Q.streak = 0;
    save();
  }
  const streakNow = () => (Q.last === iso() || Q.last === yesterday() ? Q.streak || 0 : 0);
  // 2.1.1 del quiz: un fallo de la misma saga sale en amarillo.
  function sameSaga(k) {
    const g = G && G.s && G.s.game; if (!k || !g || !B.sagaOf) return false;
    const s = B.sagaOf(g); if (!s) return false;
    const t = buildTitles().find((x) => x.k === k); if (!t) return false;
    if ((B.library.games || []).some((x) => key(x.title) === k && (B.sagaOf(x) || {}).key === s.key)) return true;
    const STOP = new Set(['the', 'of', 'and', 'a', 'legend', 'super', 'new', 'game', 'games', 'adventure', 'adventures', 'world', 'series']);
    const words = key(s.name || '').split(' ').filter((w) => w.length >= 3 && !STOP.has(w));
    const have = new Set(k.split(' '));
    return words.length > 0 && words.every((w) => have.has(w));
  }

  // ---------- Sonido ----------
  // Un reproductor propio: tu música de fondo se calla (duck) mientras estás aquí y vuelve al salir.
  const au = new Audio(); au.preload = 'auto';
  let raf = 0, playing = false, ducked = false, loadedFor = '';
  const vol = () => { const m = (B.config && B.config.music) || {}; return Math.max(0.15, Math.min(1, +m.volume || 0.6)); };
  function duck(on) {
    if (on === ducked || !window.Music || !window.Music.duck) return;
    ducked = on; try { window.Music.duck(on); } catch (e) { /* nada */ }
  }
  function setSrc() {
    if (!G) return;
    if (loadedFor !== G.s.url) { loadedFor = G.s.url; au.src = G.s.url; }
  }
  function startAt() { const w = waveOf(G.s); return w ? w.start : 0; }
  function playSnippet() {
    if (!G) return;
    setSrc(); duck(true);
    const st = startAt();
    const go = () => {
      try { au.currentTime = st; } catch (e) { /* aún sin datos */ }
      au.volume = vol();
      au.play().then(() => { playing = true; loop(); paintPlay(); }).catch((e) => { console.warn('cancion: no suena', e); B.toast('No se pudo poner la canción'); });
    };
    if (au.readyState >= 1) go(); else au.addEventListener('loadedmetadata', go, { once: true });
  }
  function playFull() {
    if (!G) return;
    setSrc(); duck(true);
    au.volume = vol();
    au.play().then(() => { playing = true; loop(); paintPlay(); }).catch(() => {});
  }
  function stop() { au.pause(); playing = false; cancelAnimationFrame(raf); paintPlay(); paintTime(); }
  function toggle() {
    if (playing) { stop(); return; }
    if (G && G.done) playFull(); else playSnippet();
  }
  const elapsed = () => Math.max(0, (au.currentTime || 0) - startAt());
  function loop() {
    cancelAnimationFrame(raf);
    const step = () => {
      if (!playing) return;
      if (!G || elapsed() >= limit() || au.ended) { stop(); if (G && !G.done) { try { au.currentTime = startAt(); } catch (e) { /* nada */ } } return; }
      paintTime();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  }
  au.addEventListener('ended', () => { playing = false; paintPlay(); });
  // Al salir de la pantalla: se calla y vuelve tu música.
  new MutationObserver(() => {
    if (document.body.dataset.screen !== 'cancion') { if (playing) stop(); duck(false); }
  }).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });

  // ---------- La onda ----------
  // Se lee el principio de la canción (solo los primeros segundos) y se saca su forma. Si no se puede, una onda
  // inventada con la misma semilla (siempre igual para cada canción).
  const waves = new Map(); let actx = null;
  const waveOf = (s) => waves.get(s.id) || null;
  function wantWave(s) {
    if (waves.has(s.id) || !s) return;
    waves.set(s.id, null);
    fetch(s.url).then((r) => r.arrayBuffer()).then((buf) => {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const isMp3 = /\.mp3(\?|$)/i.test(s.url) || /\.mp3$/i.test(s.file || '');
      const part = isMp3 && buf.byteLength > 2.5e6 ? buf.slice(0, 2.5e6) : buf;
      return actx.decodeAudioData(part).catch(() => (part !== buf ? actx.decodeAudioData(buf) : Promise.reject()));
    }).then((ab) => {
      const d = ab.getChannelData(0), sr = ab.sampleRate;
      // El silencio del principio no cuenta (como mucho 6 s).
      let i0 = 0; const lim = Math.min(d.length, sr * 6);
      while (i0 < lim && Math.abs(d[i0]) < 0.015) i0++;
      if (i0 >= lim) i0 = 0;
      const start = Math.max(0, i0 / sr - 0.05);
      const per = Math.floor((sr * MAX) / BARS), amp = [];
      for (let b = 0; b < BARS; b++) {
        let sum = 0, n = 0;
        for (let j = Math.floor(start * sr) + b * per, e = j + per; j < e && j < d.length; j += 4) { sum += d[j] * d[j]; n++; }
        amp.push(n ? Math.sqrt(sum / n) : 0);
      }
      const top = Math.max(...amp, 1e-4);
      waves.set(s.id, { start, amp: amp.map((a) => Math.max(0.06, Math.min(1, a / top))), real: true });
    }).catch(() => {
      const r = rng('onda-' + s.id), amp = []; let v = 0.4;
      for (let b = 0; b < BARS; b++) { v = 0.6 * v + 0.4 * (0.3 + 0.7 * r()); amp.push(v); }
      waves.set(s.id, { start: 0, amp, real: false });
    }).then(() => { if (G && G.s === s && root) paintStage(); });
  }

  // ---------- Pantalla ----------
  const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  function stageHtml() {
    const s = stage(), done = G.done;
    const shown = done ? MAX : SECS[s];
    const label = done ? 'Toda la canción' : `Se ${SECS[s] === 1 ? 'oye el primer segundo' : `oyen los primeros ${SECS[s]} segundos`}`;
    const ticks = SECS.map((t, i) => `<span class="hq-tick${!done && i > s ? ' off' : ''}" style="left:${(t / MAX) * 100}%">${t} s</span>`).join('');
    const playBtn = (cls = '') => `<button type="button" class="hq-play ${cls}" data-nav data-act="play" aria-label="Escuchar"><i></i></button>`;
    const time = `<div class="hq-time"><b class="hq-now">0:00</b><span>${done ? '' : ` / ${fmt(SECS[s])}`}</span></div>`;
    if (G.mode === 'vinilo') {
      const R = 290, C = 2 * Math.PI * R;
      const arcs = SECS.map((t, i) => {
        const a = i ? SECS[i - 1] : 0, len = ((t - a) / MAX) * C - 12;
        return `<circle r="${R}" class="hq-arc${!done && i > s ? ' off' : ''}" stroke-dasharray="${len.toFixed(1)} ${C}" stroke-dashoffset="${(-(a / MAX) * C).toFixed(1)}"/>`;
      }).join('');
      const grooves = Array.from({ length: 30 }, (_, i) => `<circle r="${95 + i * 5}" class="hq-groove"/>`).join('');
      const label2 = done && (G.s.cover || G.s.art) ? `<image href="${esc(G.s.cover || G.s.art)}" x="-88" y="-88" width="176" height="176" clip-path="url(#hq-lab)" preserveAspectRatio="xMidYMid slice"/>` : `<text y="22" text-anchor="middle" class="hq-q">${done ? '♪' : '?'}</text>`; // 2.19.1: sin carátula, una nota
      return `<div class="hq-vinilo"><svg viewBox="-320 -320 640 640" class="hq-disc-svg"><defs><clipPath id="hq-lab"><circle r="88"/></clipPath>
        <radialGradient id="hq-v" r="1"><stop offset=".3" stop-color="#16181f"/><stop offset="1" stop-color="#050608"/></radialGradient></defs>
        <g class="hq-arcs" transform="rotate(-90)">${arcs}<circle r="${R}" class="hq-arc-on" stroke-dasharray="0 ${C}" data-c="${C}"/></g>
        <g class="hq-disc"><circle r="250" fill="url(#hq-v)" stroke="rgba(255,255,255,.1)"/>${grooves}<circle r="88" fill="#e9ecf2"/>${label2}</g></svg>
        <div class="hq-vside"><div class="hq-time hq-time-v"><b class="hq-now">0:00</b><span>${done ? 'Toda la canción' : `de ${fmt(SECS[s])} que se ${SECS[s] === 1 ? 'oye' : 'oyen'}`}</span></div><div class="hq-vplay">${playBtn('mid')}<span>${done ? 'Escuchar entera' : 'Escuchar'}</span></div>
        <p>${done ? 'Sigue sonando entera.' : 'El disco gira mientras suena. Cada fallo añade un tramo al aro.'}</p></div></div>`;
    }
    if (G.mode === 'tramos') {
      const segs = SECS.map((t, i) => { const a = i ? SECS[i - 1] : 0; return `<i class="hq-seg${!done && i > s ? ' off' : ''}" style="left:${(a / MAX) * 100}%;width:calc(${((t - a) / MAX) * 100}% - 4px)"></i>`; }).join('');
      return `<div class="hq-center"><div class="hq-label">${esc(label)}</div>${playBtn('big')}${time}
        <div class="hq-bar">${segs}<i class="hq-fill"></i>${ticks}</div></div>`;
    }
    const w = waveOf(G.s), amp = w ? w.amp : Array(BARS).fill(0.08);
    const bars = amp.map((a, i) => { const t = ((i + 0.5) / BARS) * MAX; return `<i class="hq-b${t > shown ? ' off' : ''}" data-t="${t.toFixed(3)}" style="height:${(a * 100).toFixed(1)}%"></i>`; }).join('');
    const lines = SECS.map((t, i) => `<span class="hq-line${!done && i === s ? ' cur' : ''}" style="left:${(t / MAX) * 100}%"></span>`).join('');
    return `<div class="hq-center"><div class="hq-label">${esc(label)}</div>
      <div class="hq-wave${w ? '' : ' loading'}">${bars}${lines}${ticks}</div>
      <div class="hq-row">${playBtn('mid')}${time}</div></div>`;
  }
  function paintStage() {
    const box = root && root.querySelector('.hq-stage'); if (!box || !G) return;
    const had = B.focused && box.contains(B.focused);
    box.innerHTML = `${G.done ? '' : `<div class="qz-mode">${MODES[G.mode]}</div>`}${stageHtml()}`;
    box.querySelector('[data-act="play"]').onclick = () => { B.play('move'); toggle(); };
    if (had) B.focus(box.querySelector('[data-act="play"]'));
    paintPlay(); paintTime();
  }
  function paintPlay() {
    if (!root) return;
    root.querySelectorAll('.hq-play').forEach((b) => b.classList.toggle('on', playing));
    root.querySelectorAll('.hq-disc').forEach((d) => d.classList.toggle('spin', playing));
  }
  function paintTime() {
    if (!root || !G) return;
    const t = G.done ? (au.currentTime || 0) : Math.min(elapsed(), limit());
    const now = root.querySelector('.hq-now'); if (now) now.textContent = fmt(t);
    const shownT = G.done ? Math.min(t - startAt(), MAX) : t;
    const fill = root.querySelector('.hq-fill'); if (fill) fill.style.width = `${(Math.max(0, shownT) / MAX) * 100}%`;
    const on = root.querySelector('.hq-arc-on'); if (on) { const C = +on.dataset.c; on.setAttribute('stroke-dasharray', `${((Math.max(0, shownT) / MAX) * C).toFixed(1)} ${C}`); }
    root.querySelectorAll('.hq-b').forEach((b) => b.classList.toggle('on', (playing || G.done) && +b.dataset.t <= shownT));
  }
  function stepsHtml() {
    const n = G.guesses.length, s = stage(), done = G.done;
    return SECS.map((t, i) => {
      const gs = G.guesses[i];
      if (i < n) {
        const ok = done && G.won && i === n - 1, near = !ok && gs && sameSaga(gs);
        return `<div class="hq-step ${ok ? 'ok' : 'past'}${near ? ' saga' : ''}"><b>${t} s</b><small>${ok ? 'Acierto' : gs ? (near ? 'Misma saga' : 'Fallo') : 'Pasado'}</small><em>${ok ? '✓' : near ? '≈' : '✕'}</em><span>${i + 1}</span></div>`;
      }
      if (!done && i === s) return `<div class="hq-step cur"><b>${t} s</b><small>Ahora</small><span>${i + 1}</span></div>`;
      return `<div class="hq-step fut"><b>${t} s</b><small>${done ? '·' : `+${t - SECS[i - 1]} s`}</small><span>${i + 1}</span></div>`;
    }).join('');
  }
  function paint() {
    const el = root; if (!el || !G) return;
    el.classList.add('qz-screen');
    const s = stage(), done = G.done, so = G.s, g = so.game, n = G.guesses.length;
    const CLUES = [
      ['Consola', so.platform ? platName(so.platform) : (g ? platName(g.platform) : '¿?')],
      ['Año', so.year || '¿?'],
      ['Compositor', (so.composers || []).slice(0, 2).join(', ') || '¿?'],
      ['Nombre del tema', so.title || '¿?'],
      ['Empieza por', (nice(so.gameName).match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase()],
    ];
    const clues = CLUES.map(([k, v], i) => (done || i < n
      ? `<div class="qz-clue"><span>${k}</span><b>${esc(v)}</b></div>`
      : `<div class="qz-clue lock"><span>${k}</span><i>tras el intento ${i + 1}</i></div>`)).join('');
    const titleOf = (k) => { const t = buildTitles().find((x) => x.k === k); return t ? t.title : k; };
    const fails = G.guesses.slice(0, done && G.won ? -1 : undefined).map((k) => (k ? `<span class="qz-fail${sameSaga(k) ? ' saga' : ''}">${sameSaga(k) ? '≈' : '✕'} <s>${esc(titleOf(k))}</s>${sameSaga(k) ? '<em>misma saga</em>' : ''}</span>` : '<span class="qz-fail skip">Intento pasado</span>')).join('');
    const head = `<div class="qz-top"><div class="hero-kicker">${G.daily ? `Reto diario nº ${G.num} · ${longDate()}` : 'Partida libre'}</div>
      <div class="qz-streak"><i></i>${streakNow() ? `Racha de ${streakNow()} ${streakNow() === 1 ? 'día' : 'días'}` : 'Sin racha todavía'}</div></div>`;
    let side;
    if (!done) {
      side = `<div class="qz-kick">Intento ${s + 1} de ${TRIES}</div><h1 class="qz-h1">¿De qué juego <br>es esta canción?</h1>
        <div class="qz-sec">Pistas</div><div class="qz-clues">${clues}</div>
        ${fails ? `<div class="qz-sec">Fallos</div><div class="qz-fails">${fails}</div>` : ''}
        <div class="qz-answer" data-nav data-act="type"><input class="qz-input" type="text" autocomplete="off" spellcheck="false" placeholder="Escribe el nombre del juego…" value="${esc(typed)}"></div>
        <div class="qz-sugs"></div>
        <div class="qz-osk nav-trap"${kbOpen ? '' : ' hidden'}></div>`;
    } else {
      const st = (l, v, sub) => `<div class="qz-stat"><div class="qz-sec">${l}</div><b>${v}</b><span>${sub}</span></div>`;
      side = `<div class="qz-kick ${G.won ? 'win' : 'lose'}">${G.won ? (n === 1 ? '¡Con un segundo!' : `¡Acertado en el ${n}.º intento!`) : 'Esta vez no ha podido ser'}</div>
        <h1 class="qz-h1 qz-name">${esc(nice(so.gameName))}</h1>
        <div class="qz-meta">${esc([so.platform ? platName(so.platform) : '', so.year, G.won ? `con ${SECS[n - 1]} ${SECS[n - 1] === 1 ? 'segundo' : 'segundos'}` : ''].filter(Boolean).join(' · '))}</div>
        ${G.daily ? `<div class="qz-stats">${st('Racha', streakNow(), streakNow() === 1 ? 'día' : 'días seguidos')}${st('Mejor', Q.best || 0, Q.best === 1 ? 'día' : 'días')}${st('Aciertos', Q.played ? Math.round(100 * (Q.wins || 0) / Q.played) + '%' : '—', `de ${Q.played} ${Q.played === 1 ? 'reto' : 'retos'}`)}</div>` : ''}
        ${G.daily && G.won && Q.daily.reward ? '<div class="qz-sec">Premio</div><div class="qz-prize"><div class="qz-pack"></div><div><b>1 sobre de cartas</b><span>Ya lo tienes en Mi colección → Sobres</span></div></div>' : ''}
        ${G.daily ? '<p class="qz-next">Mañana, otra canción. Mientras, juega las que quieras en partida libre.</p>' : ''}
        <div class="qz-btns">${g ? '<button type="button" class="btn" data-nav data-act="ficha">Ver la ficha</button>' : ''}<button type="button" class="btn" data-nav data-act="album">Abrir en Música</button><button type="button" class="btn" data-nav data-act="free">${G.daily ? 'Partida libre' : 'Otra partida'}</button></div>`;
    }
    const sung = done ? `<div class="hq-sung"><div class="hq-cover">${so.cover || so.art ? `<img src="${esc(so.cover || so.art)}" alt="">` : '<i>♪</i>'}</div><div><div class="qz-sec">Sonaba</div><b>${esc(so.title)}</b><small>${esc((so.composers || []).join(', '))}</small></div></div>` : '';
    el.innerHTML = `<div class="qz hq">${head}<div class="qz-stage"><div class="hq-box${done ? ' done' : ''}">${sung}<div class="hq-stage"></div></div>
      <div class="hq-steps">${stepsHtml()}</div></div><div class="qz-side${kbOpen && !done ? ' qz-typing' : ''}">${side}</div></div>`;
    // De fondo, nada que chive el juego; al terminar, su carátula.
    B.setBackground(done ? 'cancion:' + so.id : 'cancion', done ? (so.cover || so.art || '') : '', done ? null : '#1b2030');
    wantWave(so);
    paintStage();
    if (!done) wireAnswer(el); else {
      const f = el.querySelector('[data-act="ficha"]'); if (f) f.onclick = () => B.openGame(g);
      el.querySelector('[data-act="album"]').onclick = () => { stop(); if (MP() && MP().openAlbum) MP().openAlbum(so); };
      el.querySelector('[data-act="free"]').onclick = () => newFree();
    }
    B.hints();
  }
  function newFree() {
    const f = freeGame(); if (!f) return;
    stop(); G = f; paint(); focusMain();
  }
  function focusMain() {
    if (!root) return;
    const t = (G && G.done) ? root.querySelector('[data-act="free"]') : kbOpen ? root.querySelector('.qz-osk [data-k="q"]') : root.querySelector('[data-act="type"]');
    if (t) B.focus(t);
  }

  // ---------- Escribir la respuesta (como en el quiz de carátulas) ----------
  const OSK_ROWS = ['1234567890', 'qwertyuiop', 'asdfghjklñ', "zxcvbnm-.'"];
  function suggest(q) {
    const all = buildTitles();
    const w = B.norm(q).trim(); if (w.length < 2) return [];
    const words = w.split(/\s+/);
    const hit = all.filter((t) => words.every((x) => t.n.includes(x)));
    const score = (t) => (t.n.startsWith(w) ? 0 : t.n.split(/[\s:\-]+/).some((p) => p.startsWith(words[0])) ? 1 : 2);
    return hit.sort((a, b) => score(a) - score(b) || b.fame - a.fame || a.title.length - b.title.length).slice(0, 5);
  }
  function hl(title, q) {
    const n = B.norm(title), w = B.norm(q).trim(), i = w ? n.indexOf(w) : -1;
    if (i < 0 || n.length !== title.length) return esc(title);
    return esc(title.slice(0, i)) + '<b>' + esc(title.slice(i, i + w.length)) + '</b>' + esc(title.slice(i + w.length));
  }
  const sugRow = (t, i, np) => `<button type="button" class="qz-sug" data-nav data-sug="${i}"><span>${hl(t.title, typed)}</span><small>${esc([...t.plats].slice(0, np).join(' · '))}</small></button>`;
  function paintSugs() {
    const box = root && root.querySelector('.qz-sugs'); if (!box) return;
    sugs = suggest(typed);
    const had = B.focused && box.contains(B.focused);
    box.innerHTML = sugs.map((t, i) => sugRow(t, i, 3)).join('') || (typed.trim().length >= 2 ? '<div class="qz-sug-none">Ningún juego se llama así</div>' : '');
    box.querySelectorAll('[data-sug]').forEach((b) => (b.onclick = () => answer(sugs[+b.dataset.sug])));
    if (had) B.focus(box.querySelector('[data-sug]') || root.querySelector('[data-act="type"]'));
  }
  function wireAnswer(el) {
    const inp = el.querySelector('.qz-input'), field = el.querySelector('[data-act="type"]');
    inp.addEventListener('input', () => { typed = inp.value; paintSugs(); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); if (sugs[0]) answer(sugs[0]); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); const f = el.querySelector('[data-sug]'); if (f) { inp.blur(); B.focus(f); B.hints(); } }
    });
    field.onclick = (e) => { if (e.target !== inp) startTyping(); };
    paintSugs();
    if (kbOpen) paintOsk();
  }
  const pad = () => navigator.getGamepads && [...navigator.getGamepads()].some(Boolean);
  function startTyping() {
    const inp = root.querySelector('.qz-input');
    if (document.body.classList.contains('touch') || !pad()) { inp.focus(); return; }
    kbOpen = true; root.querySelector('.qz-side').classList.add('qz-typing'); paintOsk();
    B.focus(root.querySelector('.qz-osk [data-k="q"]')); B.hints();
  }
  function paintOsk() {
    const o = root.querySelector('.qz-osk'); if (!o) return;
    o.hidden = false;
    o.innerHTML = '<div class="qz-osk-sugs"></div><div class="qz-keys">' + OSK_ROWS.join('').split('').map((k) => `<button type="button" data-nav data-k="${esc(k)}">${esc(k)}</button>`).join('')
      + '<button type="button" data-nav data-k=" " class="wide">Espacio <kbd>Y</kbd></button><button type="button" data-nav data-k="del" class="wide">⌫ <kbd>X</kbd></button><button type="button" data-nav data-k="ok" class="wide ok">Cerrar</button></div>';
    o.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => key_(b.dataset.k)));
    paintOskSugs();
  }
  function paintOskSugs() {
    const box = root && root.querySelector('.qz-osk-sugs'); if (!box) return;
    const had = B.focused && box.contains(B.focused);
    box.innerHTML = `<div class="qz-osk-typed">${esc(typed) || '<i>Escribe el nombre del juego</i>'}<span class="qz-caret"></span></div>` + sugs.slice(0, 3).map((t, i) => sugRow(t, i, 2)).join('');
    box.querySelectorAll('[data-sug]').forEach((b) => (b.onclick = () => answer(sugs[+b.dataset.sug])));
    if (had) B.focus(box.querySelector('[data-sug]') || root.querySelector('.qz-osk [data-k="q"]'));
  }
  function key_(k) {
    if (k === 'ok') { closeOsk(); return; }
    typed = k === 'del' ? typed.slice(0, -1) : (k === ' ' && (!typed || typed.endsWith(' '))) ? typed : (typed + k).slice(0, 60);
    const inp = root.querySelector('.qz-input'); if (inp) inp.value = typed;
    paintSugs(); paintOskSugs(); B.play('move');
  }
  function closeOsk() {
    kbOpen = false;
    const o = root.querySelector('.qz-osk'); if (o) { o.hidden = true; o.innerHTML = ''; }
    const sd = root.querySelector('.qz-side'); if (sd) sd.classList.remove('qz-typing');
    B.focus(root.querySelector('[data-sug]') || root.querySelector('[data-act="type"]')); B.hints();
  }

  // ---------- Registro ----------
  B.registerScreen('cancion', {
    render: (el) => {
      root = el; typed = ''; sugs = []; kbOpen = false;
      el.innerHTML = '<div class="qz-loading">Preparando la canción…</div>';
      duck(true);
      Promise.all([ready, loadSongs(), delArchivo.pronto()]).then(() => {
        if (root !== el) return;
        if (!songs.length) { el.innerHTML = '<div class="qz-loading">Para jugar, pon tus canciones en la carpeta de música (se llaman «Tema - Juego»).</div>'; return; }
        const d = dailyGame();
        G = d && d.s ? d : freeGame();
        if (!G) { el.innerHTML = '<div class="qz-loading">No hay canciones para jugar todavía.</div>'; return; }
        paint(); focusMain();
      });
    },
    onShow: () => { if (root && G && B.screen === 'cancion') { duck(true); paint(); focusMain(); } },
    onResize: () => { if (root && G) paintStage(); },
    get crumb() { return ['Explorar', 'Adivina la canción']; },
    hints: () => {
      const f = B.focused;
      if (!G) return [['B', 'Volver']];
      if (G.done) return [['A', 'Elegir'], ['Y', playing ? 'Pausa' : 'Escuchar'], ['B', 'Volver']];
      if (kbOpen) return f && f.dataset.sug != null ? [['A', 'Responder'], ['B', 'Cerrar teclado']] : [['A', 'Escribir'], ['X', 'Borrar'], ['Y', 'Espacio'], ['B', 'Cerrar teclado']];
      if (f && f.dataset.sug != null) return [['A', 'Responder'], ['X', 'Pasar (+ tiempo)'], ['Y', 'Volver a oír'], ['B', 'Volver']];
      return [['A', f && f.dataset.act === 'play' ? 'Escuchar' : 'Escribir'], ['X', 'Pasar (+ tiempo)'], ['Y', playing ? 'Parar' : 'Escuchar'], ['B', 'Volver']];
    },
    onAction(a) {
      if (!G || !root) return false;
      const inp = root.querySelector('.qz-input');
      if (inp && document.activeElement === inp) { if (a === 'back') { inp.blur(); B.focus(root.querySelector('[data-act="type"]')); return true; } return false; }
      if (kbOpen) {
        if (a === 'back') { closeOsk(); B.play('back'); return true; }
        if (a === 'mark') { key_('del'); return true; }
        if (a === 'music') { key_(' '); return true; }
        if (a === 'menu') { closeOsk(); return true; }
        if (['prev', 'next', 'pagePrev', 'pageNext'].includes(a)) return true;
        return false;
      }
      if (a === 'music') { toggle(); B.hints(); return true; }
      if (a === 'mark' && !G.done) { answer(null); B.toast('Intento pasado: ahora se oye un poco más'); return true; }
      if (a === 'mark' && G.done) { newFree(); return true; }
      return false;
    },
  });

  B.registerSetting({
    label: 'Adivina la canción', section: 'pantalla',
    value: () => ({ vinilo: 'Vinilo', onda: 'Onda', tramos: 'Tramos', mix: 'Mezcla de las tres' }[modePref()] || 'Vinilo'),
    change: (d) => {
      const c = B.config; c.ui = c.ui || {};
      const all = [...MODE_IDS, 'mix'], i = all.indexOf(modePref());
      c.ui.songQuizMode = all[(i + d + all.length) % all.length];
    },
  });

  // Tarjeta en Explorar (Descubrir), al lado de «Adivina la carátula».
  B.registerExplore({ id: 'cancion', icon: '♪', name: 'Adivina la canción', color: '#1e3f5a', open: () => B.openScreen('cancion'),
    meta: () => {
      const d = Q.daily && Q.daily.date === iso() ? Q.daily : null;
      const s = streakNow();
      return d && d.done ? (d.won ? `Canción de hoy acertada${s > 1 ? ` · racha de ${s} días` : ''}` : 'Canción de hoy fallada · mañana, otra') : `Reto nº ${dayNum()} sin jugar${s ? ` · racha de ${s} ${s === 1 ? 'día' : 'días'}` : ''}`;
    },
    text: () => 'Un segundo de una de tus canciones, y cada fallo un poco más. Seis intentos, un reto al día y un sobre si lo aciertas.' });
})();
