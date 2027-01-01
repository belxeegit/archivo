// Música de consola: SPC (Super Nintendo), NSF/NSFE (NES), GBS (Game Boy), VGM/VGZ (Mega Drive, Master System…),
// GYM, HES (PC Engine), KSS (MSX), AY y SAP, reproducidos con game-music-emu (renderer/vendor/libgme, LGPL).
// La librería (900 KB) solo se carga la primera vez que suena una pista de este tipo.
(function () {
  const CHIP = /\.(spc|nsf|nsfe|gbs|vgm|vgz|gym|hes|kss|ay|sap)$/i;
  const MULTI = /\.(nsf|nsfe|gbs|hes|kss|ay|sap)$/i; // un archivo con muchas pistas
  let loading = null, M = null;
  function lib() {
    if (M) return Promise.resolve(M);
    if (!loading) loading = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'vendor/libgme/gme.js';
      s.onload = () => { M = window.GME; res(M); };
      s.onerror = () => rej(new Error('No se pudo cargar el reproductor de música de consola'));
      document.head.appendChild(s);
    });
    return loading;
  }

  const cache = new Map(); // url -> Uint8Array
  async function data(url) {
    if (cache.has(url)) return cache.get(url);
    const r = await fetch(url);
    if (!r.ok) throw new Error('No se encuentra ' + url);
    const d = new Uint8Array(await r.arrayBuffer());
    if (cache.size > 12) cache.delete(cache.keys().next().value);
    cache.set(url, d);
    return d;
  }

  // Abre un archivo en un emulador nuevo; devuelve el puntero (o lanza).
  function open(bytes, rate) {
    const ref = M._malloc(4), buf = M._malloc(bytes.length);
    M.HEAPU8.set(bytes, buf);
    const err = M._gme_open_data(buf, bytes.length, ref, rate);
    M._free(buf);
    const emu = M.getValue(ref, 'i32');
    M._free(ref);
    if (err) throw new Error('Formato no reconocido');
    return emu;
  }
  const str = (p) => { let s = ''; for (let c, i = 0; (c = M.HEAPU8[p + i]); i++) s += String.fromCharCode(c); try { return decodeURIComponent(escape(s)); } catch (e) { return s; } };
  // Datos de la pista: título, juego, autor y duración (ms; -1 si el archivo no la dice).
  function info(emu, sub) {
    const ref = M._malloc(4);
    if (M._gme_track_info(emu, ref, sub)) { M._free(ref); return {}; }
    const p = M.getValue(ref, 'i32'); M._free(ref);
    const i32 = (o) => M.getValue(p + o, 'i32'), s = (o) => str(M.getValue(p + o, 'i32'));
    const r = { length: i32(0), introLength: i32(4), loopLength: i32(8), playLength: i32(12), system: s(64), game: s(68), song: s(72), author: s(76) };
    M._gme_free_info(p);
    return r;
  }

  // Lista de pistas de un archivo: [{sub, title, duration(s)}].
  async function tracks(url) {
    await lib();
    const emu = open(await data(url), 44100);
    const n = M._gme_track_count(emu), out = [];
    for (let i = 0; i < n; i++) {
      const t = info(emu, i);
      out.push({ sub: i, title: t.song || '', game: t.game || '', author: t.author || '', duration: t.length > 0 ? Math.round(t.length / 1000) : 0 });
    }
    M._gme_delete(emu);
    return out;
  }

  // Reproductor: una sola pista a la vez, con volumen y aviso al acabar.
  let ctx = null, node = null, gain = null, emu = 0, pcm = 0, ended = null, playing = false, vol = 0.5, token = 0, len = 0;
  const FRAMES = 4096;
  function stop() {
    token++;
    playing = false;
    if (node) { node.onaudioprocess = null; try { node.disconnect(); } catch (e) { /* nada */ } node = null; }
    if (emu) { M._gme_delete(emu); emu = 0; }
  }
  async function play(url, sub = 0, onEnded) {
    stop();
    const my = token;
    await lib();
    const bytes = await data(url);
    if (my !== token) return;
    ctx = ctx || new AudioContext();
    if (ctx.state === 'suspended') await ctx.resume();
    emu = open(bytes, ctx.sampleRate);
    M._gme_ignore_silence(emu, 0);
    const t = info(emu, sub);
    // Sin duración en el archivo: 2 min 30 s y fundido de 8 s (lo habitual en los reproductores de VGM).
    len = t.length > 0 ? t.length : t.loopLength > 0 ? t.introLength + t.loopLength * 2 : 150000;
    if (M._gme_start_track(emu, sub)) { stop(); throw new Error('No se pudo iniciar la pista'); }
    M._gme_set_fade(emu, len);
    if (!pcm) pcm = M._malloc(FRAMES * 2 * 2);
    gain = gain || ctx.createGain();
    gain.gain.value = vol;
    gain.connect(ctx.destination);
    node = ctx.createScriptProcessor(FRAMES, 0, 2);
    ended = onEnded;
    const e0 = emu;
    node.onaudioprocess = (ev) => {
      const L = ev.outputBuffer.getChannelData(0), R = ev.outputBuffer.getChannelData(1);
      if (!emu || emu !== e0 || M._gme_track_ended(emu)) {
        L.fill(0); R.fill(0);
        if (emu === e0 && playing) { playing = false; setTimeout(() => { if (emu === e0) { stop(); ended && ended(); } }, 0); }
        return;
      }
      M._gme_play(emu, FRAMES * 2, pcm);
      const h = pcm >> 1;
      for (let i = 0; i < FRAMES; i++) { L[i] = M.HEAP16[h + 2 * i] / 32768; R[i] = M.HEAP16[h + 2 * i + 1] / 32768; }
    };
    node.connect(gain);
    playing = true;
    return { title: t.song || '', game: t.game || '', author: t.author || '' };
  }

  window.Chip = {
    test: (u) => CHIP.test(String(u || '').split('?')[0]),
    multi: (u) => MULTI.test(String(u || '').split('?')[0]),
    tracks, play, stop,
    get playing() { return playing && !!ctx && ctx.state === 'running'; },
    // 5.18.0: por dónde va y saltar a otra parte (segundos). El fundido se quita para saltar (si no, al pasar por él la pista se da por acabada) y se vuelve a poner.
    time() { return emu ? { t: M._gme_tell(emu) / 1000, d: (len + 8000) / 1000 } : { t: 0, d: 0 }; },
    seek(sec) { if (!emu) return; M._gme_set_fade(emu, 0x3fffffff); M._gme_seek(emu, Math.round(Math.max(0, Math.min(len + 7000, sec * 1000)))); M._gme_set_fade(emu, len); },
    get active() { return !!emu; },
    pause() { if (ctx && emu) ctx.suspend(); },
    resume() { if (ctx && emu) return ctx.resume(); return Promise.resolve(); },
    get volume() { return gain ? gain.gain.value : vol; },
    set volume(v) { vol = Math.max(0, Math.min(1, v)); if (gain) gain.gain.value = vol; },
  };
})();
