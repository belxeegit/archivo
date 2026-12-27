// Estilos de sonido para los menús (Ajustes → Música y sonido → «Estilo de los sonidos»): moverse, aceptar y atrás.
// Aquí no hay grabaciones: cada sonido se calcula entero (golpes, láminas que vibran, ruido filtrado y un poco de sala) y se
// guarda ya hecho, así suena al instante. Moverse tiene varias tomas por estilo y nunca repite la misma dos veces seguidas.
// Para añadir un estilo basta con otra entrada en ESTILOS. «Finos» y «Clásicos» los sigue haciendo theme.js.
(function () {
  const TAU = Math.PI * 2;

  // Pinceles: cada uno suma algo al sonido b (muestras a sr por segundo).
  const pinceles = (b, sr) => ({
    // Algo que vibra a f Hz y se apaga en dec segundos. fin: a dónde se va el tono; en: lo que tarda; ataque: lo que tarda en salir.
    // arm: volumen de cada armónico; sin él, un tono puro.
    tono({ f, fin = f, en = 0.03, t = 0, dec, v = 1, ataque = 0.001, arm = [1] }) {
      let fase = 0;
      const ini = Math.round(t * sr);
      for (let i = ini; i < b.length; i++) {
        const s = (i - ini) / sr, env = Math.min(1, s / ataque) * Math.exp(-s / dec);
        if (s > ataque && env < 1e-4) break;
        const hz = fin + (f - fin) * Math.exp(-s / en);
        fase += (TAU * hz) / sr;
        let x = 0;
        for (let h = 0; h < arm.length; h++) if (arm[h] && hz * (h + 1) < sr * 0.45) x += arm[h] * Math.sin(fase * (h + 1));
        b[i] += x * env * v;
      }
    },
    // Ruido filtrado: el roce o el golpe. tipo: banda, bajo o alto. fin: a dónde se mueve el filtro.
    ruido({ f, fin = f, en = 0.05, q = 1, t = 0, dec, v = 1, ataque = 0.0005, tipo = 'banda' }) {
      let bajo = 0, banda = 0;
      const ini = Math.round(t * sr);
      for (let i = ini; i < b.length; i++) {
        const s = (i - ini) / sr, env = Math.min(1, s / ataque) * Math.exp(-s / dec);
        if (s > ataque && env < 1e-4) break;
        const g = 2 * Math.sin(Math.PI * Math.min(0.16, (fin + (f - fin) * Math.exp(-s / en)) / sr));
        const alto = Math.random() * 2 - 1 - bajo - banda / q;
        banda += g * alto; bajo += g * banda;
        b[i] += (tipo === 'bajo' ? bajo : tipo === 'alto' ? alto : banda) * env * v;
      }
    },
  });

  // Sala: ecos muy cortos y distintos en cada oído, para que el sonido no salga seco y pegado al altavoz.
  function sala(b, sr, mezcla, cola) {
    const lado = (retardos) => {
      const out = new Float32Array(b.length);
      for (const ms of retardos) {
        const d = Math.round((ms / 1000) * sr), buf = new Float32Array(d), vuelta = Math.pow(0.001, ms / 1000 / cola);
        let lp = 0;
        for (let i = 0, k = 0; i < b.length; i++, k = (k + 1) % d) { const y = buf[k]; lp += (y - lp) * 0.45; buf[k] = b[i] + lp * vuelta; out[i] += y; }
      }
      for (const [ms, g] of [[5.1, 0.6], [1.7, 0.6]]) {
        const d = Math.round((ms / 1000) * sr), buf = new Float32Array(d);
        for (let i = 0, k = 0; i < b.length; i++, k = (k + 1) % d) { const y = buf[k] - g * out[i]; buf[k] = out[i] + g * y; out[i] = y; }
      }
      for (let i = 0; i < b.length; i++) out[i] = b[i] + (out[i] * mezcla) / retardos.length;
      return out;
    };
    return [lado([23.3, 27.1, 31.7, 36.9]), lado([24.7, 28.9, 33.1, 38.3])];
  }

  // Lámina de madera, copa, lengüeta… : los mismos parciales que da el objeto real, cada uno con su volumen y su caída.
  const lamina = (p, f, parciales, dec, v = 1, t = 0) => parciales.forEach(([r, a, d]) => p.tono({ f: f * r, t, dec: dec * d, v: v * a }));
  const MARIMBA = [[1, 1, 1], [3.93, 0.28, 0.3], [9.4, 0.08, 0.12]];
  const COPA = [[1, 1, 1], [2.32, 0.4, 0.6], [4.25, 0.22, 0.35], [6.63, 0.1, 0.2]];
  const KALIMBA = [[1, 1, 1], [2.01, 0.14, 0.6], [5.42, 0.16, 0.12], [8.9, 0.06, 0.06]];
  const nota = (n) => 440 * Math.pow(2, (n - 69) / 12); // número de nota MIDI a Hz

  // dura: segundos de cada sonido; sala: [cuánta, cuánto dura]; tomas: cuántas versiones tiene moverse.
  const ESTILOS = [
    { id: 'madera', nombre: 'Madera', como: 'golpecitos de marimba', dura: 0.6, sala: [0.35, 0.35], tomas: 5,
      mover(p, i) { p.ruido({ f: 1900, q: 1.2, dec: 0.004, v: 0.5 }); lamina(p, nota([72, 74, 76, 79, 81][i]), MARIMBA, 0.045); },
      aceptar(p) { p.ruido({ f: 1700, dec: 0.005, v: 0.5 }); lamina(p, nota(67), MARIMBA, 0.09); lamina(p, nota(76), MARIMBA, 0.13, 0.9, 0.075); },
      atras(p) { p.ruido({ f: 1300, dec: 0.005, v: 0.5 }); lamina(p, nota(69), MARIMBA, 0.06, 0.9); lamina(p, nota(62), MARIMBA, 0.1, 1, 0.075); } },
    { id: 'cristal', nombre: 'Cristal', como: 'copas que se rozan', dura: 1.2, sala: [0.5, 0.8], tomas: 5,
      mover(p, i) { p.ruido({ f: 6500, q: 1.5, dec: 0.002, v: 0.25 }); lamina(p, nota([88, 90, 93, 95, 97][i]), COPA, 0.05); },
      aceptar(p) { p.ruido({ f: 6000, dec: 0.002, v: 0.3 }); lamina(p, nota(85), COPA, 0.16, 0.8); lamina(p, nota(92), COPA, 0.24, 0.8, 0.06); },
      atras(p) { p.ruido({ f: 5000, dec: 0.002, v: 0.3 }); lamina(p, nota(88), COPA, 0.08, 0.7); lamina(p, nota(80), COPA, 0.17, 0.9, 0.06); } },
    { id: 'gota', nombre: 'Gota', como: 'agua cayendo en un cuenco', dura: 0.8, sala: [0.45, 0.55], tomas: 5,
      mover(p, i) { const f = [620, 690, 760, 850, 940][i]; p.tono({ f, fin: f * 1.9, en: 0.035, dec: 0.022, ataque: 0.003 }); },
      aceptar(p) { p.tono({ f: 430, fin: 900, en: 0.05, dec: 0.045, ataque: 0.004 }); p.tono({ f: 720, fin: 1650, en: 0.05, t: 0.085, dec: 0.05, ataque: 0.003, v: 0.8 }); },
      atras(p) { p.tono({ f: 900, fin: 380, en: 0.05, dec: 0.05, ataque: 0.004 }); p.tono({ f: 300, fin: 420, en: 0.05, t: 0.09, dec: 0.05, ataque: 0.004, v: 0.8 }); } },
    { id: 'kalimba', nombre: 'Kalimba', como: 'lengüetas de metal, cálido', dura: 1.3, sala: [0.4, 0.7], tomas: 6,
      mover(p, i) { p.ruido({ f: 900, dec: 0.006, v: 0.35 }); lamina(p, nota([69, 72, 74, 76, 79, 81][i]), KALIMBA, 0.1); },
      aceptar(p) { p.ruido({ f: 800, dec: 0.006, v: 0.35 }); [[65, 0], [72, 0.055], [76, 0.11]].forEach(([n, t]) => lamina(p, nota(n), KALIMBA, 0.24, 0.8, t)); },
      atras(p) { p.ruido({ f: 700, dec: 0.006, v: 0.35 }); [[72, 0], [65, 0.08]].forEach(([n, t]) => lamina(p, nota(n), KALIMBA, 0.16, 0.8, t)); } },
    { id: 'teclado', nombre: 'Teclado mecánico', como: 'teclas de verdad, sin notas', dura: 0.3, sala: [0.2, 0.18], tomas: 6,
      mover(p, i) { const k = [1, 0.93, 1.06, 0.97, 1.1, 0.9][i];
        p.ruido({ f: 4200 * k, q: 2, dec: 0.0025, v: 0.7 }); p.ruido({ f: 1500 * k, q: 3, t: 0.011, dec: 0.007, v: 1 }); p.tono({ f: 240 * k, fin: 180 * k, t: 0.011, dec: 0.014, v: 0.35 }); },
      aceptar(p) { p.ruido({ f: 3600, q: 2, dec: 0.003, v: 0.7 }); p.ruido({ f: 950, q: 3, t: 0.014, dec: 0.013, v: 1.2 }); p.tono({ f: 170, fin: 115, t: 0.014, dec: 0.035, v: 0.8 }); p.ruido({ f: 2900, q: 2.5, t: 0.085, dec: 0.004, v: 0.45 }); },
      atras(p) { p.ruido({ f: 2700, q: 2, dec: 0.003, v: 0.6 }); p.ruido({ f: 700, q: 3, t: 0.01, dec: 0.012, v: 1.2 }); p.tono({ f: 140, fin: 90, t: 0.01, dec: 0.03, v: 0.7 }); } },
    { id: 'cartucho', nombre: 'Cartucho', como: 'plástico que encaja en la consola', dura: 0.45, sala: [0.25, 0.22], tomas: 5,
      mover(p, i) { const k = [1, 1.08, 0.94, 1.15, 0.88][i];
        p.ruido({ f: 2300 * k, q: 4, dec: 0.005, v: 1 }); p.tono({ f: 1150 * k, dec: 0.006, v: 0.4 }); p.tono({ f: 410 * k, dec: 0.012, v: 0.35 }); },
      aceptar(p) { p.ruido({ f: 1800, fin: 3200, en: 0.05, q: 1, dec: 0.03, ataque: 0.03, v: 0.35 }); // entra rozando…
        p.ruido({ f: 1500, q: 3, t: 0.085, dec: 0.009, v: 1.3 }); p.tono({ f: 260, fin: 150, t: 0.085, dec: 0.035, v: 0.9 }); p.tono({ f: 880, t: 0.085, dec: 0.012, v: 0.35 }); }, // …y hace «clac»
      atras(p) { p.ruido({ f: 2100, q: 3, dec: 0.006, v: 1 }); p.tono({ f: 330, fin: 210, dec: 0.022, v: 0.6 }); p.ruido({ f: 3000, fin: 1300, en: 0.05, q: 1, t: 0.012, dec: 0.028, ataque: 0.015, v: 0.35 }); } },
    { id: 'ocho-bits', nombre: '8 bits', como: 'de consola antigua', dura: 0.45, sala: [0.08, 0.15], tomas: 4,
      mover(p, i) { p.tono({ f: nota([79, 81, 83, 84][i]), dec: 0.016, arm: CUADRADA }); },
      aceptar(p) { p.tono({ f: nota(76), dec: 0.03, v: 0.8, arm: CUADRADA }); p.tono({ f: nota(83), t: 0.06, dec: 0.07, v: 0.9, arm: CUADRADA }); },
      atras(p) { p.tono({ f: nota(76), dec: 0.03, v: 0.8, arm: CUADRADA }); p.tono({ f: nota(69), t: 0.06, dec: 0.055, v: 0.9, arm: CUADRADA }); } },
    { id: 'sinte', nombre: 'Sinte', como: 'sintetizador analógico, redondo', dura: 1, sala: [0.45, 0.6], tomas: 5,
      mover(p, i) { const f = nota([60, 62, 64, 67, 69][i]); p.tono({ f, dec: 0.05, ataque: 0.003, arm: [1, 0.35, 0.18, 0.08] }); p.tono({ f: f * 1.006, dec: 0.05, ataque: 0.003, arm: [0.7, 0.25] }); },
      aceptar(p) { [[53, 0], [60, 0.03], [67, 0.06]].forEach(([n, t]) => { const f = nota(n); p.tono({ f, t, dec: 0.15, ataque: 0.006, v: 0.7, arm: [1, 0.4, 0.22, 0.1, 0.05] }); p.tono({ f: f * 1.007, t, dec: 0.15, ataque: 0.006, v: 0.5, arm: [1, 0.3, 0.1] }); }); },
      atras(p) { [1, 1.007].forEach((k) => p.tono({ f: nota(65) * k, fin: nota(53) * k, en: 0.05, dec: 0.09, ataque: 0.005, v: 0.7, arm: [1, 0.35, 0.15, 0.06] })); } },
    { id: 'aire', nombre: 'Aire', como: 'soplidos, casi no se nota', dura: 0.9, sala: [0.5, 0.6], tomas: 4,
      mover(p, i) { const f = [2100, 2500, 2900, 2300][i]; p.ruido({ f, fin: f * 1.5, q: 1.6, dec: 0.02, ataque: 0.012 }); },
      aceptar(p) { p.ruido({ f: 900, fin: 3800, en: 0.09, q: 1.6, dec: 0.06, ataque: 0.05 }); p.tono({ f: nota(74), t: 0.05, dec: 0.14, ataque: 0.03, v: 0.14 }); p.tono({ f: nota(81), t: 0.07, dec: 0.14, ataque: 0.03, v: 0.09 }); },
      atras(p) { p.ruido({ f: 3400, fin: 700, en: 0.08, q: 1.6, dec: 0.055, ataque: 0.03 }); p.tono({ f: nota(69), t: 0.03, dec: 0.1, ataque: 0.03, v: 0.12 }); } },
    { id: 'terciopelo', nombre: 'Terciopelo', como: 'toques graves y sordos', dura: 0.5, sala: [0.2, 0.3], tomas: 5,
      mover(p, i) { const f = [205, 220, 235, 212, 246][i]; p.tono({ f, fin: f * 0.72, dec: 0.026, ataque: 0.002 }); p.ruido({ f: 700, dec: 0.005, v: 0.3, tipo: 'bajo' }); },
      aceptar(p) { p.tono({ f: 165, fin: 98, dec: 0.06, ataque: 0.002 }); p.tono({ f: 294, t: 0.05, dec: 0.08, ataque: 0.008, v: 0.4 }); p.ruido({ f: 600, dec: 0.007, v: 0.35, tipo: 'bajo' }); },
      atras(p) { p.tono({ f: 210, fin: 110, en: 0.06, dec: 0.055, ataque: 0.002 }); p.ruido({ f: 450, dec: 0.008, v: 0.35, tipo: 'bajo' }); } },
  ];
  const CUADRADA = Array.from({ length: 13 }, (_, h) => (h % 2 ? 0 : 1 / (h + 1)));

  // Todos al mismo volumen percibido: se mide el tramo de 20 ms más fuerte (sin contar los graves, que se oyen menos).
  const FUERZA = { mover: 0.055, aceptar: 0.1, atras: 0.088 }; // como los finos
  function fuerza(b, sr) {
    const n = Math.round(sr * 0.02), a = Math.exp((-TAU * 200) / sr);
    let hp = 0, ant = 0, suma = 0, max = 0;
    const cua = new Float32Array(b.length);
    for (let i = 0; i < b.length; i++) {
      hp = a * (hp + b[i] - ant); ant = b[i];
      cua[i] = hp * hp; suma += cua[i] - (i >= n ? cua[i - n] : 0);
      if (suma > max) max = suma;
    }
    return Math.sqrt(max / n);
  }

  // Hace un sonido de un estilo. Devuelve [izquierda, derecha].
  function pinta(estilo, cual, toma, sr) {
    const b = new Float32Array(Math.ceil(estilo.dura * sr));
    estilo[cual](pinceles(b, sr), toma);
    const lados = sala(b, sr, ...estilo.sala), pico = lados.reduce((m, l) => l.reduce((x, y) => Math.max(x, Math.abs(y)), m), 0);
    const g = Math.min(FUERZA[cual] / (fuerza(lados[0], sr) || 1), 0.95 / (pico || 1)), fin = Math.round(sr * 0.03);
    for (const l of lados) for (let i = 0; i < l.length; i++) l[i] *= g * Math.min(1, (l.length - i) / fin);
    return lados;
  }

  window.SonidosMenu = {
    lista: ESTILOS.map(({ id, nombre, como }) => ({ id, nombre, como })),
    tiene: (id) => ESTILOS.some((e) => e.id === id),
    // Prepara un estilo entero en un AudioContext: { mover: [AudioBuffer…], aceptar: […], atras: […] }
    prepara(ctx, id) {
      const e = ESTILOS.find((x) => x.id === id), out = {};
      for (const [cual, n] of [['mover', e.tomas], ['aceptar', 1], ['atras', 1]]) {
        out[cual] = Array.from({ length: n }, (_, i) => {
          const lados = pinta(e, cual, i, ctx.sampleRate), buf = ctx.createBuffer(2, lados[0].length, ctx.sampleRate);
          lados.forEach((l, c) => buf.copyToChannel(l, c));
          return buf;
        });
      }
      return out;
    },
  };
})();
