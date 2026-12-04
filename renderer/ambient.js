// Sonido ambiente: bosque, lluvia, mar, hoguera o noche, generados en tiempo real con Web Audio
// (no hay grabaciones de terceros), o tus propios archivos de Alejandria-datos/ambient/ en bucle.
// Suena a la vez que tu música, con su propio volumen.
(function () {
  const BUILTIN = { bosque: 'Bosque', lluvia: 'Lluvia', mar: 'Mar', hoguera: 'Hoguera', noche: 'Noche de verano' };
  let ctx = null, master = null, current = null, files = [], volume = 0.35, ducked = false, name = '';

  function ensure() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination);
      // Sin interacción previa el navegador puede tenerlo en pausa: se reanuda al primer toque o tecla.
      const resume = () => ctx.state === 'suspended' && ctx.resume();
      ['pointerdown', 'keydown', 'touchstart'].forEach((e) => window.addEventListener(e, resume));
    }
    return ctx;
  }
  const level = () => (ducked ? 0 : volume);
  function setMaster(v, secs = 1.2) {
    if (!ctx) return;
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(v, ctx.currentTime, secs / 3);
  }

  function noiseBuffer(kind) {
    const len = ctx.sampleRate * 4, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return b;
  }
  function noise(kind, out, nodes) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuffer(kind); s.loop = true;
    s.connect(out); s.start(); nodes.push(s); return s;
  }
  function filter(type, freq, q, out, nodes) {
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
    f.connect(out); nodes.push(f); return f;
  }
  function gain(v, out, nodes) { const g = ctx.createGain(); g.gain.value = v; g.connect(out); nodes.push(g); return g; }
  function lfo(rate, depth, param, nodes) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(param); o.start(); nodes.push(o, g);
  }
  // Sucesos sueltos (pájaros, chasquidos, gotas) a intervalos aleatorios.
  function every(min, max, fn, timers) {
    const tick = () => { fn(); timers.t = setTimeout(tick, min + Math.random() * (max - min)); };
    timers.t = setTimeout(tick, min + Math.random() * (max - min));
  }
  function burst(out, freq, dur, vol) {
    const s = ctx.createBufferSource(); s.buffer = burst.buf || (burst.buf = noiseBuffer('white'));
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.5;
    const g = ctx.createGain(), t = ctx.currentTime;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 3); s.stop(t + dur + 0.05);
  }
  function chirp(out) {
    const t0 = ctx.currentTime, n = 2 + Math.floor(Math.random() * 5), base = 2200 + Math.random() * 2200;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; pan.connect(out); }
    for (let i = 0; i < n; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + i * (0.09 + Math.random() * 0.08);
      o.type = 'sine';
      o.frequency.setValueAtTime(base * (0.9 + Math.random() * 0.2), t);
      o.frequency.exponentialRampToValueAtTime(base * (1.2 + Math.random() * 0.5), t + 0.06);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      o.connect(g); g.connect(pan || out); o.start(t); o.stop(t + 0.1);
    }
  }

  const SCENES = {
    bosque(out, nodes, timers) {
      const wind = gain(0.25, out, nodes); lfo(0.07, 0.12, wind.gain, nodes);
      noise('brown', filter('lowpass', 500, 0, wind, nodes), nodes);
      const leaves = gain(0.025, out, nodes); lfo(0.13, 0.02, leaves.gain, nodes);
      noise('white', filter('bandpass', 3200, 0.8, leaves, nodes), nodes);
      every(1500, 6000, () => chirp(out), timers);
    },
    lluvia(out, nodes, timers) {
      const rain = gain(0.12, out, nodes);
      noise('white', filter('highpass', 600, 0, filter('lowpass', 7000, 0, rain, nodes), nodes), nodes);
      const low = gain(0.3, out, nodes); noise('brown', filter('lowpass', 250, 0, low, nodes), nodes);
      every(40, 260, () => burst(out, 2500 + Math.random() * 4000, 0.03, 0.12), timers);
    },
    mar(out, nodes) {
      const a = gain(0.3, out, nodes); lfo(0.085, 0.27, a.gain, nodes);
      noise('brown', filter('lowpass', 900, 0, a, nodes), nodes);
      const b = gain(0.05, out, nodes); lfo(0.11, 0.045, b.gain, nodes);
      noise('white', filter('bandpass', 1800, 0.6, b, nodes), nodes);
    },
    hoguera(out, nodes, timers) {
      const roar = gain(0.35, out, nodes); noise('brown', filter('lowpass', 320, 0, roar, nodes), nodes);
      every(30, 380, () => burst(out, 1500 + Math.random() * 4500, 0.015 + Math.random() * 0.04, 0.1 + Math.random() * 0.25), timers);
    },
    noche(out, nodes, timers) {
      const breeze = gain(0.12, out, nodes); lfo(0.05, 0.06, breeze.gain, nodes);
      noise('brown', filter('lowpass', 400, 0, breeze, nodes), nodes);
      const cr = gain(0, out, nodes); const o = ctx.createOscillator(); o.frequency.value = 4400; o.connect(cr); o.start(); nodes.push(o);
      const am = ctx.createOscillator(), amg = ctx.createGain(); am.type = 'square'; am.frequency.value = 22; amg.gain.value = 0.012;
      am.connect(amg); amg.connect(cr.gain); am.start(); nodes.push(am, amg);
      every(2500, 7000, () => { cr.gain.setTargetAtTime(cr.gain.value > 0 ? 0 : 0.012, ctx.currentTime, 0.3); }, timers);
    },
  };

  function stopCurrent() {
    if (!current) return;
    const c = current; current = null;
    clearTimeout(c.timers.t);
    if (c.audio) { c.audio.pause(); return; }
    setTimeout(() => c.nodes.forEach((n) => { try { n.stop && n.stop(); n.disconnect(); } catch (e) {} }), 1500);
    try { c.out.gain.setTargetAtTime(0, ctx.currentTime, 0.4); } catch (e) {}
  }

  const api = {
    load(list) { files = list || []; },
    options() { return ['', ...Object.keys(BUILTIN), ...files.map((f) => f.url)]; },
    label(id) { if (!id) return 'Ninguno'; if (BUILTIN[id]) return BUILTIN[id]; const f = files.find((x) => x.url === id); return f ? f.title : 'Ninguno'; },
    play(id, vol) {
      if (vol != null) volume = vol;
      if (id === name && current) { api.setVolume(volume); return; }
      name = id || '';
      stopCurrent();
      if (!id) return;
      if (BUILTIN[id]) {
        ensure();
        const out = ctx.createGain(); out.gain.value = 1; out.connect(master);
        current = { nodes: [], timers: {}, out };
        SCENES[id](out, current.nodes, current.timers);
        setMaster(level());
      } else {
        const f = files.find((x) => x.url === id); if (!f) return;
        const a = new Audio(f.url); a.loop = true; a.volume = level();
        a.play().catch(() => {});
        current = { audio: a, timers: {} };
      }
    },
    setVolume(v) { volume = v; if (current && current.audio) current.audio.volume = level(); else setMaster(level(), 0.3); },
    duck(on) { ducked = on; api.setVolume(volume); },
    get playing() { return name; },
  };
  window.Ambient = api;
})();
