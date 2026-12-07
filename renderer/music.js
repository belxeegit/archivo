// Música: dos fuentes.
//  - "bg": tu música de fondo (carpeta elegida en Ajustes), con aleatorio y volumen.
//  - "ost": la banda sonora de un juego, que se escucha desde su ficha. Al acabar, vuelve tu música.
// Fundido suave al cambiar de canción.
(function () {
  const audio = new Audio();
  let list = [], order = [], pos = -1, volume = 0.5, shuffle = true, enabled = true;
  let mode = 'bg', ost = [], ostPos = -1, ostGame = null;
  let token = 0, ducked = false;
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
  function fadeTo(target, ms) {
    const id = ++fadeId; // un fundido nuevo corta el anterior
    return new Promise((res) => {
      const start = getVol(), t0 = performance.now();
      const step = (now) => {
        if (id !== fadeId) return res();
        const k = Math.min(1, (now - t0) / ms);
        setVol(Math.max(0, Math.min(1, start + (target - start) * k)));
        k < 1 ? requestAnimationFrame(step) : res();
      };
      requestAnimationFrame(step);
    });
  }

  // item: url (texto) o { url, sub } para una pista dentro de un archivo de consola.
  async function playUrl(item) {
    const url = typeof item === 'string' ? item : item.url, sub = (item && item.sub) || 0;
    const my = ++token;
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
    fadeTo(volume, 700);
    notify();
  }
  function onEnded() { mode === 'ost' ? playOst(ostPos + 1) : mode === 'ctx' ? playCtx(ctxPos + 1) : playBg(pos + 1); }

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
      if (!isPaused()) setVol(volume);
      if (!enabled && mode !== 'ost') { audio.pause(); if (chipOn && window.Chip) window.Chip.stop(); }
    },
    start() { if (mode === 'bg' && isPaused() && list.length && enabled) playBg(pos + 1); },
    next() { mode === 'ost' ? playOst(ostPos + 1) : mode === 'ctx' ? playCtx(ctxPos + 1) : playBg(pos + 1); },
    // Banda sonora de un juego: tracks = [{title, url}], game = id del juego.
    playSoundtrack(tracks, i, game) { ost = tracks; ostGame = game; playOst(i); },
    backToMine() { ostGame = null; ctxKey = null; playBg(pos + 1); },
    setContext(key, tracks) {
      if (key === ctxKey || mode === 'ost' || !enabled) return;
      ctxKey = key;
      if (tracks && tracks.length) {
        ctx = tracks.slice();
        for (let i = ctx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ctx[i], ctx[j]] = [ctx[j], ctx[i]]; }
        playCtx(0);
      } else if (mode === 'ctx') playBg(pos + 1);
    },
    current() {
      const playing = !isPaused();
      if (mode === 'ost' && ost[ostPos]) return { source: 'ost', game: ostGame, index: ostPos, title: ost[ostPos].title, playing };
      if (mode === 'ctx' && ctx[ctxPos]) return { source: 'ctx', title: ctx[ctxPos].title, playing };
      if (pos >= 0 && list.length) return { source: 'bg', title: list[order[pos]].title, playing };
      return null;
    },
    count() { return list.length; },
    // 1.1.3: para Relic. Tus canciones (solo títulos) y poner una concreta.
    songs() { return list.map((t) => t.title); },
    playSong(i) { if (!list[i] || !enabled) return false; ostGame = null; ctxKey = null; mode = 'bg'; pos = Math.max(0, order.indexOf(i)); playUrl(list[i].url); return true; },
    // Bajar del todo mientras suena un tráiler, y volver después.
    duck(on) {
      if (on && !isPaused()) { ducked = true; fadeTo(0, 300).then(() => { if (ducked) chipOn ? window.Chip.pause() : audio.pause(); }); }
      else if (!on && ducked) { ducked = false; (chipOn ? window.Chip.resume() : audio.play()).then(() => fadeTo(volume, 600)).catch(() => {}); }
    },
    // Al cambiar de pantalla, la música baja un poco y vuelve (fundido corto). level = cuánto baja (0..1).
    dip(level = 0.45) {
      if (isPaused() || ducked || !enabled) return;
      const my = token;
      fadeTo(volume * (1 - level), 220).then(() => { if (my === token && !ducked && !isPaused()) fadeTo(volume, 900); });
    },
    onChange(fn) { changeListeners.push(fn); },
  };
  window.Music = api;
})();
