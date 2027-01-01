// Música: dos fuentes.
//  - "bg": tu música de fondo (carpeta elegida en Ajustes), con aleatorio y volumen.
//  - "ost": la banda sonora de un juego, que se escucha desde su ficha. Al acabar, vuelve tu música.
//  - "lib" (1.3): lo que pones desde la pantalla Música, con su cola, aleatorio y repetir. Manda hasta que vuelves a tu música.
// Fundido suave al cambiar de canción.
(function () {
  const audio = new Audio();
  let list = [], order = [], pos = -1, volume = 0.5, shuffle = true, enabled = true;
  let mode = 'bg', ost = [], ostPos = -1, ostGame = null;
  let token = 0, ducked = false;
  let vez = 0; // 5.18.0: cambia cada vez que una canción empieza (aunque sea la misma): lo que se apuntara antes ya no vale
  // 1.13: silencio (botón de arriba, L3 o S). Sigue sonando por debajo a volumen 0, así al quitarlo vuelve donde iba.
  let muted = false;
  const vol = () => (muted ? 0 : volume);
  const changeListeners = [];
  const notify = () => changeListeners.forEach((fn) => fn(api.current()));

  function makeOrder() {
    order = list.map((_, i) => i);
    if (shuffle) for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]];
    }
  }

  // Dos motores: <audio> para mp3/ogg/flac… y Chip (game-music-emu) para SPC, NSF, GBS, VGM…
  let chipOn = false; // la pista actual suena con Chip
  const getVol = () => (chipOn ? window.Chip.volume : audio.volume);
  const setVol = (v) => { if (chipOn) window.Chip.volume = v; else audio.volume = v; };
  const isPaused = () => (chipOn ? !window.Chip.playing : audio.paused);
  let fadeId = 0;
  // 2.12.1: con la ventana minimizada o detrás, requestAnimationFrame no llega y el fundido de entrada
  // se quedaba a volumen 0 (la siguiente canción «sonaba» muda). En segundo plano se usa un temporizador.
  const tick = (fn) => (document.hidden ? setTimeout(() => fn(performance.now()), 40) : requestAnimationFrame(fn));
  function fadeTo(target, ms) {
    const id = ++fadeId; // un fundido nuevo corta el anterior
    return new Promise((res) => {
      const start = getVol(), t0 = performance.now();
      const step = (now) => {
        if (id !== fadeId) return res();
        const k = Math.min(1, (now - t0) / ms);
        setVol(Math.max(0, Math.min(1, start + (target - start) * k)));
        k < 1 ? tick(step) : res();
      };
      tick(step);
    });
  }

  // item: url (texto) o { url, sub } para una pista dentro de un archivo de consola.
  async function playUrl(item) {
    const url = typeof item === 'string' ? item : item.url, sub = (item && item.sub) || 0;
    const my = ++token; vez++;
    if (!isPaused()) await fadeTo(0, 350);
    if (my !== token) return;
    const chip = !!(window.Chip && window.Chip.test(url));
    if (chip) {
      audio.pause();
      chipOn = true;
      window.Chip.volume = 0;
      try { await window.Chip.play(url, sub, onEnded); } catch (e) { console.warn(e); if (my === token) setTimeout(onEnded, 300); return; }
      if (my !== token) return;
    } else {
      if (chipOn && window.Chip) window.Chip.stop();
      chipOn = false;
      audio.src = url;
      audio.volume = 0;
      try { await audio.play(); } catch (e) { return; }
    }
    fadeTo(vol(), 700);
    notify();
  }
  function onEnded() { mode === 'lib' ? playLib(libPos + (libRepeat === 'one' ? 0 : 1), true) : mode === 'ost' ? playOst(ostPos + 1) : mode === 'ctx' ? playCtx(ctxPos + 1) : playBg(pos + 1); }

  // 1.3: cola de la pantalla Música. libItems = [{title, url, ...lo que quiera la pantalla}], libOrder = orden de escucha.
  let libItems = [], libOrder = [], libPos = -1, libShuffle = false, libRepeat = 'all';
  const shuffled = (n, first) => {
    const o = Array.from({ length: n }, (_, i) => i).filter((i) => i !== first);
    for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
    return first >= 0 ? [first, ...o] : o;
  };
  function playLib(p, auto) {
    if (!libOrder.length) return playBg(pos + 1);
    if (p >= libOrder.length) {
      if (auto && libRepeat === 'off') { libPos = libOrder.length - 1; audio.pause(); if (chipOn && window.Chip) window.Chip.stop(); notify(); return; }
      p = 0;
    }
    if (p < 0) p = libOrder.length - 1;
    mode = 'lib'; libPos = p; ostGame = null; ctxKey = null;
    playUrl(libItems[libOrder[p]]);
  }

  // Música según dónde estés: bandas sonoras de la consola enfocada o del juego abierto, en orden aleatorio.
  // Sin pistas para ese sitio, vuelve tu música. Lo que pongas tú a mano (mode 'ost') manda.
  let ctx = [], ctxPos = -1, ctxKey = null;
  function playCtx(i) {
    if (!ctx.length || !enabled) return playBg(pos + 1);
    mode = 'ctx'; ctxPos = (i + ctx.length) % ctx.length;
    playUrl(ctx[ctxPos]);
  }

  function playBg(p) {
    mode = 'bg';
    if (!list.length || !enabled) { audio.pause(); if (chipOn && window.Chip) window.Chip.stop(); notify(); return; }
    pos = (p + order.length) % order.length;
    playUrl(list[order[pos]].url);
  }
  function playOst(i) {
    if (i >= ost.length) { ostGame = null; return playBg(pos + 1); }
    mode = 'ost'; ostPos = i;
    playUrl(ost[i]);
  }

  audio.addEventListener('ended', () => { if (!chipOn) onEnded(); });
  audio.addEventListener('error', () => { if (!chipOn && audio.getAttribute('src')) setTimeout(onEnded, 300); });
  audio.addEventListener('pause', notify);
  audio.addEventListener('play', notify);

  const api = {
    setList(tracks) { list = tracks; makeOrder(); pos = -1; },
    configure(cfg) {
      volume = cfg.volume; enabled = cfg.enabled;
      if (shuffle !== cfg.shuffle) { shuffle = cfg.shuffle; makeOrder(); }
      if ('muted' in cfg) muted = !!cfg.muted;
      if (!isPaused()) setVol(vol());
      if (!enabled && mode !== 'ost' && mode !== 'lib') { audio.pause(); if (chipOn && window.Chip) window.Chip.stop(); }
    },
    start() { if (mode === 'bg' && isPaused() && list.length && enabled) playBg(pos + 1); },
    next() { if (mode === 'lib') return playLib(libPos + 1); mode === 'ost' ? playOst(ostPos + 1) : mode === 'ctx' ? playCtx(ctxPos + 1) : playBg(pos + 1); },
    // Banda sonora de un juego: tracks = [{title, url}], game = id del juego.
    playSoundtrack(tracks, i, game) { ost = tracks; ostGame = game; playOst(i); },
    backToMine() { ostGame = null; ctxKey = null; playBg(pos + 1); },
    setContext(key, tracks) {
      if (key === ctxKey || mode === 'ost' || mode === 'lib' || !enabled) return;
      ctxKey = key;
      if (tracks && tracks.length) {
        ctx = tracks.slice();
        for (let i = ctx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ctx[i], ctx[j]] = [ctx[j], ctx[i]]; }
        playCtx(0);
      } else if (mode === 'ctx') playBg(pos + 1);
    },
    current() {
      const playing = !isPaused();
      if (mode === 'lib' && libItems[libOrder[libPos]]) return { source: 'lib', ...libItems[libOrder[libPos]], index: libOrder[libPos], playing };
      if (mode === 'ost' && ost[ostPos]) return { source: 'ost', game: ostGame, index: ostPos, title: ost[ostPos].title, playing };
      if (mode === 'ctx' && ctx[ctxPos]) return { source: 'ctx', title: ctx[ctxPos].title, playing };
      if (pos >= 0 && list.length) return { source: 'bg', title: list[order[pos]].title, url: list[order[pos]].url, playing };
      return null;
    },
    count() { return list.length; },
    // 1.1.3: para Relic. Tus canciones (solo títulos) y poner una concreta.
    songs() { return list.map((t) => t.title); },
    playSong(i) { if (!list[i] || !enabled) return false; ostGame = null; ctxKey = null; mode = 'bg'; pos = Math.max(0, order.indexOf(i)); playUrl(list[i].url); return true; },
    // Bajar del todo mientras suena un tráiler, y volver después.
    duck(on) {
      if (on && !isPaused()) { ducked = true; fadeTo(0, 300).then(() => { if (ducked) chipOn ? window.Chip.pause() : audio.pause(); }); }
      else if (!on && ducked) { ducked = false; (chipOn ? window.Chip.resume() : audio.play()).then(() => fadeTo(vol(), 600)).catch(() => {}); }
    },
    // 3.13.0: el tocadiscos toma el mando; lo que estuviera en pausa por un juego ya no vuelve solo.
    suelta() { ducked = false; },
    // Al cambiar de pantalla, la música baja un poco y vuelve (fundido corto). level = cuánto baja (0..1).
    dip(level = 0.45) {
      if (isPaused() || ducked || !enabled) return;
      const my = token;
      fadeTo(vol() * (1 - level), 220).then(() => { if (my === token && !ducked && !isPaused()) fadeTo(vol(), 900); });
    },
    onChange(fn) { changeListeners.push(fn); },
    // 1.13: silenciar / quitar el silencio con un fundido corto.
    setMuted(on) { muted = !!on; if (!isPaused() && !ducked) fadeTo(vol(), 400); notify(); return muted; },
    get muted() { return muted; },

    // ---------- 1.3: pantalla Música ----------
    // Pone una lista (items = [{title, url, ...}]) empezando por start. shuffle: orden aleatorio (start va primero).
    playQueue(items, start = 0, opts = {}) {
      libItems = items.slice(); if (!libItems.length) return false;
      if (opts.shuffle !== undefined) libShuffle = !!opts.shuffle;
      const first = start == null || start < 0 ? (libShuffle ? Math.floor(Math.random() * libItems.length) : 0) : Math.min(start, libItems.length - 1);
      libOrder = libShuffle ? shuffled(libItems.length, first) : libItems.map((_, i) => i);
      playLib(libShuffle ? 0 : first); return true;
    },
    // Añade al final de la cola (si no hay cola, empieza a sonar).
    enqueue(items) {
      if (mode !== 'lib' || !libItems.length) return api.playQueue(items, 0);
      const base = libItems.length; libItems.push(...items);
      libOrder.push(...items.map((_, i) => base + i)); notify(); return true;
    },
    // Suena justo después de la actual.
    playNext(items) {
      if (mode !== 'lib' || !libItems.length) return api.playQueue(items, 0);
      const base = libItems.length; libItems.push(...items);
      libOrder.splice(libPos + 1, 0, ...items.map((_, i) => base + i)); notify(); return true;
    },
    prev() {
      if (mode !== 'lib') return;
      if (!chipOn && audio.currentTime > 4) { audio.currentTime = 0; vez++; return; }
      playLib(libPos - 1);
    },
    // Salta a una canción de la cola (posición dentro de upcoming() + libPos + 1, o índice absoluto con abs).
    jump(p) { if (mode === 'lib' && libOrder[p] != null) playLib(p); },
    toggle() {
      if (chipOn && window.Chip) { window.Chip.playing ? window.Chip.pause() : window.Chip.resume(); notify(); return; }
      if (!audio.getAttribute('src')) { if (list.length) playBg(pos + 1); return; }
      if (audio.paused) audio.play().then(() => fadeTo(vol(), 300)).catch(() => {}); else audio.pause();
    },
    get libMode() { return mode === 'lib'; },
    queue() { return { items: libOrder.map((i) => libItems[i]), pos: libPos, shuffle: libShuffle, repeat: libRepeat, active: mode === 'lib' }; },
    setShuffle(on) {
      libShuffle = !!on;
      if (mode === 'lib' && libOrder.length) {
        const cur = libOrder[libPos];
        // Lo ya escuchado se queda atrás; solo se baraja (o se ordena) lo que falta.
        const done = libOrder.slice(0, libPos + 1), rest = libOrder.slice(libPos + 1);
        if (libShuffle) for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
        else rest.sort((a, b) => a - b);
        libOrder = [...done, ...rest];
      }
      notify(); return libShuffle;
    },
    cycleRepeat() { libRepeat = libRepeat === 'all' ? 'one' : libRepeat === 'one' ? 'off' : 'all'; notify(); return libRepeat; },
    get vez() { return vez; },
    time() { return chipOn ? window.Chip.time() : { t: audio.currentTime || 0, d: isFinite(audio.duration) ? audio.duration : 0 }; },
    seek(sec) { if (chipOn) window.Chip.seek(sec); else if (isFinite(audio.duration)) audio.currentTime = Math.max(0, Math.min(audio.duration - 0.5, sec)); },
  };
  window.Music = api;
})();
