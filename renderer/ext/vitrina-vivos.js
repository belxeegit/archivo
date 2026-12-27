// relicario — Objetos de la Vitrina que hacen algo: en el modo admirar, A les da vida (la Poké Ball se abre, la torreta despierta…).
//  · Cada objeto es una función de un solo reloj (t, en segundos): empieza y acaba tal como estaba.
//  · Las piezas que se mueven son las del propio modelo, que vienen sueltas dentro de la malla. Si tu modelo es otro y no las trae,
//    ese objeto se queda quieto, como siempre.
//  · Los sonidos se hacen aquí mismo (sin archivos) y ninguno es de los juegos.
// Lo usa vitrina.js: prepara(THREE, root, modelo) → { nombre, mira, dale(), paso(dt, luz) } o null.
(() => {
  const B = window.Boxshelf; if (!B) return;
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), tr = (a, b, x) => lim((x - a) / (b - a), 0, 1), ss = (a, b, x) => { x = tr(a, b, x); return x * x * (3 - 2 * x); };
  const mete = (a, b, x) => ss(a, b, x), rebote = (x) => { x = lim(x, 0, 1) - 1; return 1 + 2.4 * x * x * x + 1.4 * x * x; }; // llega, se pasa un poco y vuelve
  const pulso = (t, t0, d) => (t < t0 ? 0 : Math.exp(-(t - t0) / d)), sale = (t, a, b, c, d) => ss(a, b, t) * (1 - ss(c, d, t));
  const azar = (i, k = 0) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const norma = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

  // ---------- Sonidos ----------
  // S(c, sal) da las herramientas para un AudioContext cualquiera: así también se pueden pintar a un archivo.
  function herramientas(c, sal) {
    if (!c.relRuido) {
      const ruido = c.relRuido = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = Math.round(c.sampleRate * 1.8), ir = c.relEco = c.createBuffer(2, n, c.sampleRate);
      for (let k = 0; k < 2; k++) { const x = ir.getChannelData(k); let y = 0; for (let i = 0; i < n; i++) { y += ((Math.random() * 2 - 1) - y) * 0.35; x[i] = y * Math.pow(1 - i / n, 3.2); } }
    }
    const ruido = c.relRuido, eco = c.createConvolver(), moja = c.createGain(); eco.buffer = c.relEco; moja.gain.value = 0.55; eco.connect(moja).connect(sal);
    const env = (g, t, v, sube, dur) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(v, 0.0002), t + sube); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); };
    const une = (g, e) => { g.connect(sal); if (e) { const w = c.createGain(); w.gain.value = e; g.connect(w).connect(eco); } };
    return { c,
      soplo(t, v, f, f2, dur, { q = 1, sube = 0.003, e = 0 } = {}) {
        const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = ruido; s.loop = true; b.type = 'bandpass'; b.Q.value = q;
        b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + dur); env(g, t, v, sube, dur); s.connect(b).connect(g); une(g, e); s.start(t, Math.random()); s.stop(t + dur + 0.05);
      },
      tono(t, v, f, f2, dur, { tipo = 'sine', sube = 0.004, e = 0, corte = 0 } = {}) {
        const o = c.createOscillator(), g = c.createGain(); o.type = tipo; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); env(g, t, v, sube, dur);
        if (corte) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = corte; o.connect(l).connect(g); } else o.connect(g);
        une(g, e); o.start(t); o.stop(t + dur + 0.05);
      },
      // Metal que vibra: varios tonos que no casan entre sí.
      metal(t, v, f, dur, e = 0.5) { [1, 2.76, 5.4, 8.93].forEach((k, i) => this.tono(t, v / (1 + i * 1.3), f * k, f * k * 0.998, dur / (1 + i * 0.6), { e })); },
      // Flauta de barro: casi un tono puro, con aire, un vibrato que tarda en llegar y mucho eco.
      flauta(t, v, f, dur) {
        const g = c.createGain(), vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.2; vg.gain.setValueAtTime(0, t); vg.gain.linearRampToValueAtTime(0, t + 0.18); vg.gain.linearRampToValueAtTime(f * 0.007, t + 0.5);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.05); g.gain.setValueAtTime(v, t + Math.max(0.06, dur - 0.09)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
        for (const [k, a] of [[1, 1], [2, 0.09], [3, 0.05]]) { const o = c.createOscillator(), og = c.createGain(); o.frequency.setValueAtTime(f * k * 0.975, t); o.frequency.exponentialRampToValueAtTime(f * k, t + 0.06); og.gain.value = a; vib.connect(vg); vg.connect(o.frequency); o.connect(og).connect(g); o.start(t); o.stop(t + dur + 0.1); }
        vib.start(t); vib.stop(t + dur + 0.1); une(g, 0.8); this.soplo(t, v * 0.35, f * 2, f * 2, 0.09, { q: 3 }); this.soplo(t, v * 0.05, f * 3, f * 3, dur, { q: 2, sube: 0.06 });
      },
    };
  }
  const RUIDOS = {
    bola(S, t) {
      S.soplo(t + 0.02, 0.25, 2600, 2300, 0.03, { q: 2 }); S.tono(t + 0.02, 0.16, 1250, 1250, 0.09); S.tono(t + 0.26, 0.16, 1250, 1250, 0.09);
      S.soplo(t + 0.5, 0.6, 1700, 900, 0.07, { q: 0.9 }); S.tono(t + 0.5, 0.35, 240, 90, 0.12); S.soplo(t + 0.52, 0.3, 700, 5200, 0.55, { q: 0.8, sube: 0.05, e: 0.5 });
      [0, 4, 7, 12, 16, 19].forEach((n, i) => S.tono(t + 0.58 + i * 0.07, 0.085, 880 * 2 ** (n / 12), 880 * 2 ** (n / 12), 0.7, { e: 0.7 }));
      S.tono(t + 0.6, 0.06, 330, 495, 2.1, { sube: 0.5, tipo: 'triangle', e: 0.4 }); S.soplo(t + 2.55, 0.16, 4200, 600, 0.45, { sube: 0.2 });
      S.soplo(t + 3.02, 0.8, 1300, 1000, 0.06); S.soplo(t + 3.05, 0.35, 3000, 2800, 0.03, { q: 2 }); S.tono(t + 3.02, 0.5, 190, 70, 0.13); S.tono(t + 3.3, 0.12, 1660, 1660, 0.12);
    },
    ocarina(S, t) { for (const [t0, f, d] of NOTAS) S.flauta(t + t0, 0.17, f, d); },
    espada(S, t) {
      S.tono(t + 0.25, 0.14, 110, 330, 1.6, { tipo: 'triangle', sube: 0.9, e: 0.4 }); S.tono(t + 0.25, 0.09, 220, 990, 1.55, { sube: 1.2, e: 0.6 }); S.soplo(t + 0.3, 0.14, 700, 5200, 1.5, { q: 1.5, sube: 1.3 });
      for (let i = 0; i < 9; i++) S.tono(t + 0.5 + i * 0.135, 0.035, 1320 * 2 ** (i / 6), 1320 * 2 ** (i / 6), 0.3, { e: 0.8 });
      S.metal(t + 1.8, 0.24, 1245, 2, 0.9); S.soplo(t + 1.8, 0.25, 6000, 3800, 0.3, { e: 0.6 }); S.tono(t + 1.85, 0.07, 415, 415, 1.5, { tipo: 'triangle', sube: 0.3, e: 0.5 });
      S.soplo(t + 3.15, 0.65, 500, 3200, 0.55, { q: 0.8, sube: 0.12, e: 0.7 }); S.tono(t + 3.2, 0.4, 260, 55, 0.6, { e: 0.4 }); S.metal(t + 3.25, 0.1, 830, 1.4, 0.9);
    },
    torreta(S, t) {
      S.tono(t + 0.03, 0.12, 620, 620, 0.1, { e: 0.3 }); S.tono(t + 0.16, 0.12, 930, 930, 0.14, { e: 0.3 });
      const servo = (a, f, f2) => { S.tono(t + a, 0.07, f, f2, 0.5, { tipo: 'sawtooth', corte: 1500, sube: 0.05 }); S.soplo(t + a, 0.1, 1900, 2600, 0.5, { q: 3, sube: 0.05 }); S.soplo(t + a + 0.5, 0.5, 1300, 900, 0.06); S.tono(t + a + 0.5, 0.3, 170, 80, 0.1); };
      servo(0.4, 170, 310); S.tono(t + 1.05, 0.035, 1900, 1900, 1.7, { sube: 0.1 }); for (const a of [1.25, 1.75, 2.25]) S.tono(t + a, 0.07, 1480, 1480, 0.07, { e: 0.3 });
      S.tono(t + 2.65, 0.14, 1980, 1980, 0.16, { e: 0.3 });
      for (const a of TIROS) { S.soplo(t + a, 0.75, 1500, 500, 0.075, { q: 0.6, e: 0.12 }); S.tono(t + a, 0.45, 210, 60, 0.07); } S.soplo(t + TIROS.at(-1) + 0.05, 0.12, 900, 300, 0.7, { e: 0.5 });
      servo(4.5, 310, 170); S.tono(t + 5.2, 0.1, 930, 620, 0.25, { e: 0.3 });
    },
    chomp(S, t) {
      BOCADOS.forEach((a, i) => { const k = i === 2 ? 1.25 : 1;
        S.tono(t + a - 0.26, 0.3 * k, 170, 420 / k, 0.13, { tipo: 'sawtooth', corte: 1500, sube: 0.015, e: 0.1 }); S.tono(t + a - 0.13, 0.32 * k, 430 / k, 120, 0.14, { tipo: 'sawtooth', corte: 1300, e: 0.1 }); S.soplo(t + a - 0.24, 0.22, 900, 700, 0.2, { q: 1.2, sube: 0.02 }); // ladrido
        S.soplo(t + a, 0.7 * k, 2600, 1500, 0.045); S.metal(t + a, 0.17 * k, 540, 0.35, 0.3); S.tono(t + a + 0.12, 0.35 * k, 120, 45, 0.14); }); // dientes y botón contra el suelo
    },
  };
  const NOTAS = [[0.35, 659.26, 0.42], [0.8, 783.99, 0.2], [1.02, 739.99, 0.2], [1.25, 587.33, 0.72], [2.05, 659.26, 0.42], [2.5, 880, 0.2], [2.72, 783.99, 0.2], [2.95, 987.77, 1.25]]; // frase inventada, no es de ningún juego
  const TIROS = Array.from({ length: 13 }, (_, i) => 2.95 + i * 0.085), BOCADOS = [0.62, 1.22, 2.02];
  let ctx = null, sal = null, mudo = 0;
  const calla = () => { if (sal) { sal.disconnect(); sal = null; } };
  function suena(n) {
    const u = (B.config && B.config.ui) || {}; if (u.sounds === false) return;
    try {
      if (!ctx) ctx = new AudioContext({ latencyHint: 'interactive' });
      calla(); sal = ctx.createGain(); sal.connect(ctx.destination); // una salida por vez, para poder cortarla a medias
      if (ctx.state === 'suspended') ctx.resume();
      sal.gain.value = Math.min(1.2, (u.volume ?? 0.5) * ((window.Theme && Theme.json && Theme.json.soundVolume) ?? 0.6) * 2.4); RUIDOS[n](herramientas(ctx, sal), ctx.currentTime + 0.02);
    } catch (e) { /* sin audio */ }
  }

  // ---------- Luz: puntos, ondas y rayos ----------
  // Suman luz a lo que hay detrás sin tocar la transparencia del dibujo (el fondo del juego se ve por detrás del lienzo).
  function luces(T, padre) {
    const mat = (o) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor, ...o });
    const pon = (o) => { o.frustumCulled = false; o.userData.luz = true; o.visible = false; padre.add(o); return o; };
    return { mat, pon,
      // n puntos redondos y suaves; pinta(f) pide a f(i) su [x, y, z, brillo, tamaño].
      puntos(n, color, encima) {
        const g = new T.BufferGeometry(), p = new Float32Array(n * 3), a = new Float32Array(n * 2); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('dato', new T.BufferAttribute(a, 2));
        const m = mat({ depthTest: !encima, uniforms: { color: { value: new T.Color(color).convertLinearToSRGB() }, alto: { value: 1 } },
          vertexShader: 'attribute vec2 dato; uniform float alto; varying float k; void main(){ k = dato.x; vec4 q = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = dato.y * length(modelMatrix[0].xyz) * projectionMatrix[1][1] * alto / max(.1, -q.z); }',
          fragmentShader: 'uniform vec3 color; varying float k; void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard; float h = pow(1. - d, 2.4), n = smoothstep(.34, 0., d); gl_FragColor = vec4((color * h + vec3(1.) * n * .65) * k, 0.); }' });
        const o = pon(new T.Points(g, m)), v2 = new T.Vector2();
        o.onBeforeRender = (r) => { const rt = r.getRenderTarget(); m.uniforms.alto.value = (rt ? rt.height : r.getDrawingBufferSize(v2).y) * 0.5; m.uniformsNeedUpdate = true; };
        o.pinta = (f) => { let algo = false; for (let i = 0; i < n; i++) { const q = f(i); p[i * 3] = q[0]; p[i * 3 + 1] = q[1]; p[i * 3 + 2] = q[2]; a[i * 2] = q[3]; a[i * 2 + 1] = q[3] > 0.004 ? q[4] : 0; algo = algo || q[3] > 0.004; } g.attributes.position.needsUpdate = g.attributes.dato.needsUpdate = true; o.visible = algo; };
        return o;
      },
      onda(color, tumbada) {
        const m = mat({ side: T.DoubleSide, uniforms: { color: { value: new T.Color(color).convertLinearToSRGB() }, k: { value: 0 }, fino: { value: 0.12 } }, vertexShader: 'varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader: 'uniform vec3 color; uniform float k, fino; varying vec2 u; void main(){ float d = length(u), a = smoothstep(1. - fino * 3., 1. - fino, d) * smoothstep(1., 1. - fino, d); gl_FragColor = vec4(color * a * k, 0.); }' });
        const o = pon(new T.Mesh(new T.PlaneGeometry(2, 2), m)); if (tumbada) o.rotation.x = -Math.PI / 2;
        o.onBeforeRender = (r) => { m.uniforms.k.value = r.getRenderTarget() ? 0 : o.userData.k; m.uniformsNeedUpdate = true; }; // en el reflejo de la peana saldría cortada
        o.pinta = (r, k) => { o.visible = k > 0.004; o.userData.k = k; o.scale.setScalar(Math.max(r, 1e-3)); }; return o;
      },
    };
  }
  // ---------- Piezas sueltas de una malla ----------
  // Junta los triángulos que se tocan, pregunta a donde(caja, centro) a qué grupo va cada pieza y devuelve una malla por grupo.
  function trocea(T, mesh, donde) {
    const g = mesh.geometry, P = g.attributes.position, n = P.count, I = g.index, m = (I || P).count, id = new Uint32Array(n), ya = new Map(), pad = [];
    for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 5000) + ',' + Math.round(P.getY(i) * 5000) + ',' + Math.round(P.getZ(i) * 5000); let q = ya.get(k); if (q === undefined) { q = pad.length; pad.push(q); ya.set(k, q); } id[i] = q; }
    const raiz = (x) => { while (pad[x] !== x) x = pad[x] = pad[pad[x]]; return x; }, v = (i) => (I ? I.getX(i) : i);
    for (let i = 0; i < m; i += 3) { const a = raiz(id[v(i)]); pad[raiz(id[v(i + 1)])] = a; pad[raiz(id[v(i + 2)])] = a; }
    const cajas = new Map(), p = new T.Vector3(); for (let i = 0; i < m; i++) { const r = raiz(id[v(i)]); if (!cajas.has(r)) cajas.set(r, new T.Box3()); cajas.get(r).expandByPoint(p.fromBufferAttribute(P, v(i))); }
    const grupo = new Map(), listas = {}; for (const [r, c] of cajas) grupo.set(r, donde(c, c.getCenter(new T.Vector3())));
    for (let i = 0; i < m; i += 3) { const k = grupo.get(raiz(id[v(i)])); (listas[k] = listas[k] || []).push(v(i), v(i + 1), v(i + 2)); }
    const out = {}; for (const [k, l] of Object.entries(listas)) { const h = new T.BufferGeometry(); for (const [a, b] of Object.entries(g.attributes)) h.setAttribute(a, b); h.setIndex(l); const o = new T.Mesh(h, mesh.material); o.castShadow = mesh.castShadow; o.receiveShadow = mesh.receiveShadow; out[k] = o; }
    return out;
  }
  // Cuelga objetos de un eje puesto en (x, y, z), sin que se muevan de sitio.
  function eje(T, padre, x, y, z, objs) { const e = new T.Group(), d = new T.Group(); e.position.set(x, y, z); d.position.set(-x, -y, -z); e.add(d); padre.add(e); for (const o of objs) if (o) d.add(o); return e; }
  const mallas = (root) => { const l = []; root.traverse((o) => { if (o.isMesh) l.push(o); }); return l; };

  // ---------- Los objetos ----------
  // Cada uno: (T, root) → { dura, mira, pinta(t, luz) → cuánta luz de estudio queda (1 = toda) } o null si el modelo no tiene lo que hace falta.
  const OBJETOS = {
    bola: { nombre: 'Abrir', cual: (t) => /\bpoke ?ball\b/.test(t), monta(T, root) {
      const ms = mallas(root); if (ms.length !== 1) return null; const base = ms[0].parent, q = trocea(T, ms[0], (c, m) => (c.max.y - c.min.y > 0.4 ? (m.y > 0.5 ? 'tapa' : 'culo') : 'boton')); if (!q.tapa || !q.culo) return null;
      ms[0].removeFromParent(); base.add(q.culo); if (q.boton) base.add(q.boton); const tapa = eje(T, base, 0, 0.5, -0.47, [q.tapa]);
      const L = luces(T, base), nucleo = L.puntos(3, '#ffb3a0', true), chis = L.puntos(90, '#ffd9c8'), bot = L.puntos(1, '#ffffff', true);
      return { dura: 3.9, mira: -0.55, zoom: 0.72, pinta(t, luz) {
        const ab = rebote(tr(0.5, 0.95, t)) * (1 - mete(2.82, 3.02, t) ** 2); tapa.rotation.x = -1.25 * ab;
        const tiembla = sale(t, 0, 0.1, 0.4, 0.5) * 0.035 + pulso(t, 3.02, 0.12) * 0.03; base.rotation.z = Math.sin(t * 52) * tiembla; base.position.y = -0.02 * Math.sin(Math.PI * tr(3.02, 3.2, t));
        const f = sale(t, 0.5, 0.72, 2.35, 2.95), des = pulso(t, 0.52, 0.16);
        nucleo.pinta((i) => [0, 0.52 + i * 0.13 * f, 0, (i ? 0.3 : 0.6) * f + des * 0.4, [1, 1.4, 1.8][i] * (0.7 + 0.3 * f + des * 0.3)]);
        bot.pinta(() => [0, 0.5, 0.5, Math.max(pulso(t, 0.02, 0.1), pulso(t, 0.26, 0.1), pulso(t, 3.3, 0.16) * 0.9) * 0.9, 0.5]);
        chis.pinta((i) => { const a0 = 0.55 + azar(i) * 1.6, x = (t - a0) / (0.75 + azar(i, 1) * 0.7); if (x < 0 || x > 1) return [0, 0, 0, 0, 0]; const w = azar(i, 2) * 6.28 + x * 3.6, r = 0.1 + 0.42 * x * (0.4 + azar(i, 3)); return [Math.cos(w) * r, 0.5 + x * (0.75 + azar(i, 4) * 0.5), Math.sin(w) * r, Math.sin(Math.PI * Math.sqrt(x)) * 0.9, 0.035 + azar(i, 5) * 0.05]; });
        luz.color.set('#ffd2c0'); luz.position.set(0, 0.75, 0.15); luz.intensity = 9 * f + 14 * des; return 1 - 0.5 * f;
      } };
    } },
    ocarina: { nombre: 'Tocar', cual: (t) => /\bocarina\b/.test(t), monta(T, root) {
      const ms = mallas(root); if (!ms.length) return null; const p = ms[0].parent, base = new T.Group(); p.add(base); ms.forEach((o) => base.add(o)); const L = luces(T, p), ondas = NOTAS.map(() => L.onda('#7fb6ff')), chis = L.puntos(NOTAS.length * 9, '#a9ceff'), aura = L.puntos(1, '#4f86ff', true);
      return { dura: 5.2, mira: -0.35, pinta(t, luz) {
        const s = sale(t, 0, 0.5, 4.2, 5.1); base.position.y = s * (0.13 + Math.sin(t * 2.1) * 0.015); base.rotation.z = s * Math.sin(t * 2.7) * 0.07; base.rotation.x = -0.12 * s;
        let v = 0; NOTAS.forEach(([t0, , d], i) => { const x = (t - t0) / 1.5; v = Math.max(v, sale(t, t0, t0 + 0.05, t0 + d * 0.7, t0 + d + 0.25)); ondas[i].position.set(0, 0.42 + base.position.y, -0.05); ondas[i].pinta(0.3 + 0.95 * Math.sqrt(Math.max(0, x)), x > 0 && x < 1 ? 0.55 * (1 - x) ** 1.6 * tr(0, 0.08, x) : 0); });
        chis.pinta((i) => { const k = i % NOTAS.length, x = (t - NOTAS[k][0] - azar(i, 1) * 0.12) / (1 + azar(i, 2) * 0.6); if (x < 0 || x > 1) return [0, 0, 0, 0, 0]; const w = azar(i) * 6.28, r = 0.22 + 0.5 * x * azar(i, 3); return [Math.cos(w) * r * 1.5, 0.45 + x * (0.35 + 0.5 * azar(i, 4)) + 0.04 * Math.sin(x * 9 + i), Math.sin(w) * r, Math.sin(Math.PI * x) ** 0.7 * 0.85, 0.03 + azar(i, 5) * 0.035]; });
        aura.pinta(() => [0, 0.42 + base.position.y, 0, 0.32 * v * s, 1.7]); luz.color.set('#86b4ff'); luz.position.set(0.1, 0.85, 0.65); luz.intensity = 5 * v * s; return 1 - 0.45 * s;
      } };
    } },
    espada: { nombre: 'Despertar', cual: (t) => /\b(master sword|espada maestra)\b/.test(t), monta(T, root) {
      const ms = mallas(root); if (ms.length !== 1) return null; const base = ms[0].parent, q = trocea(T, ms[0], (c) => (c.max.y - c.min.y > 0.6 ? 'hoja' : 'resto')); if (!q.hoja) return null; const L = luces(T, base);
      const u = { alto: { value: 0 }, k: { value: 0 }, t: { value: 0 }, gordo: { value: 0 } }, capa = (gordo, f) => { const o = L.pon(new T.Mesh(q.hoja.geometry, L.mat({ side: gordo ? T.BackSide : T.FrontSide, uniforms: { ...u, gordo: { value: gordo } },
        vertexShader: 'uniform float gordo; varying vec3 n, w; varying float y; void main(){ y = position.y; n = normalize(normalMatrix * normal); vec4 q = modelViewMatrix * vec4(position + normal * gordo, 1.); w = normalize(-q.xyz); gl_Position = projectionMatrix * q; }',
        fragmentShader: `uniform float alto, k, t; varying vec3 n, w; varying float y; void main(){ float r = 1. - abs(dot(normalize(n), normalize(w))), lleno = smoothstep(alto + .015, alto - .03, y), filo = exp(-pow((y - alto) / .022, 2.)), llama = .82 + .18 * sin(y * 46. - t * 17.) * sin(y * 19. - t * 9.); vec3 c = vec3(.2, .52, 1.); gl_FragColor = vec4((${f}) * k, 0.); }` }))); return o; };
      const nucleo = capa(0, 'c * lleno * llama * (.42 + .9 * r) + vec3(.8, .93, 1.) * filo * .9'), halos = [0.006, 0.014, 0.026, 0.042].map((g, i) => capa(g, `c * (lleno * llama + filo) * ${(0.6 / (i + 1)).toFixed(3)}`));
      const chis = L.puntos(80, '#9fd0ff'), punta = L.puntos(2, '#8cc4ff', true), onda = [L.onda('#8cc8ff', true), L.onda('#4f8dff', true)];
      return { dura: 4.8, mira: -0.45, pinta(t, luz) {
        const sube = mete(0.35, 1.8, t), alto = 0.24 + 0.8 * sube, fin = 1 - ss(3.2, 4.1, t), k = ss(0.25, 0.5, t) * fin * (0.85 + 0.6 * pulso(t, 1.8, 0.25) + 0.7 * pulso(t, 3.18, 0.14));
        u.alto.value = alto; u.k.value = k; u.t.value = t; nucleo.visible = k > 0.004; halos.forEach((o) => { o.visible = nucleo.visible; });
        const de = pulso(t, 1.8, 0.22); punta.pinta((i) => [0, Math.min(alto, 0.985), 0, i ? de * 0.95 : k * (0.4 + 0.15 * Math.sin(t * 21)) * (1 - ss(1.9, 2.6, t) * 0.7), i ? 0.9 : 0.3]);
        chis.pinta((i) => { const carga = i < 40, a0 = carga ? 0.3 + azar(i) * 1.3 : 1.8 + azar(i) * 1.2, x = (t - a0) / (0.6 + azar(i, 1) * 0.5); if (x < 0 || x > 1) return [0, 0, 0, 0, 0]; const w = azar(i, 2) * 6.28 + x * 2.4;
          if (carga) { const r = 0.42 * (1 - x) ** 1.5 + 0.02, y1 = 0.24 + 0.8 * mete(0.35, 1.8, a0 + 0.6); return [Math.cos(w) * r, y1 - 0.22 * (1 - x), Math.sin(w) * r, Math.sin(Math.PI * x) * 0.9, 0.022 + azar(i, 5) * 0.02]; } // acuden a la hoja
          const r = 0.05 + 0.13 * x; return [Math.cos(w) * r, 0.3 + azar(i, 3) * 0.6 + x * 0.22, Math.sin(w) * r, Math.sin(Math.PI * x) * 0.8 * fin, 0.018 + azar(i, 5) * 0.018]; });
        onda.forEach((o, i) => { const x = tr(3.16 + i * 0.09, 4.2 + i * 0.09, t); o.position.set(0, 0.5, 0); o.rotation.set(-Math.PI / 2 + 0.3, i ? -0.18 : 0.14, 0); o.pinta(0.08 + 1.5 * (1 - (1 - x) ** 2.4), x > 0 && x < 1 ? (1 - x) ** 1.5 * 0.9 : 0); });
        luz.color.set('#6fb0ff'); luz.position.set(0.12, Math.min(0.9, alto), 0.3); luz.intensity = 6 * k; return 1 - 0.82 * ss(0, 0.6, t) * (1 - ss(3.3, 4.7, t));
      } };
    } },
    torreta: { nombre: 'Encender', cual: (t, j) => /\b(sentry turret|turret|torreta)\b/.test(t) && /portal|orange/.test(t + ' ' + j), monta(T, root) {
      const ms = mallas(root); if (ms.length !== 1) return null; const base = ms[0].parent, q = trocea(T, ms[0], (c, m) => (Math.abs(m.x) > 0.095 && m.y > 0.24 && c.max.x * c.min.x > 0 ? (m.x > 0 ? 'der' : 'izq') : 'cuerpo')); if (!q.der || !q.izq || !q.cuerpo) return null;
      ms[0].removeFromParent(); const cu = new T.Group(); base.add(cu); cu.add(q.cuerpo, q.der, q.izq); const L = luces(T, cu), ojo = L.puntos(2, '#ff2a18', true), fogo = L.puntos(4, '#ffb347', true), casq = L.puntos(26, '#ffcf7a');
      const OJO = [0, 0.6, 0.2], BOCAS = [[0.13, 0.565, 0.21], [0.13, 0.51, 0.21], [-0.13, 0.565, 0.21], [-0.13, 0.51, 0.21]];
      const rayo = L.pon(new T.Mesh(new T.CylinderGeometry(0.003, 0.003, 1, 10, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2), L.mat({ uniforms: { k: { value: 0 } }, vertexShader: 'varying float z; void main(){ z = position.z; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform float k; varying float z; void main(){ gl_FragColor = vec4(vec3(1., .13, .08) * k * pow(1. - z, .7), 0.); }' }))); rayo.position.set(...OJO); rayo.scale.z = 3.2;
      return { dura: 5.6, mira: -0.62, pinta(t, luz) {
        const ab = rebote(tr(0.4, 0.92, t)) * (1 - mete(4.5, 5, t)), on = sale(t, 0.02, 0.12, 5.1, 5.5), v = sale(t, 0.95, 1.05, 2.8, 2.95) + sale(t, 2.95, 3, 4.05, 4.3), x = tr(1.1, 2.6, t);
        q.der.position.x = 0.115 * ab; q.izq.position.x = -0.115 * ab;
        const giro = Math.sin(x * Math.PI * 2) * 0.42 * (1 - x * 0.2) * (x < 1 ? 1 : 0), tiro = TIROS.reduce((a, b) => Math.max(a, t >= b ? Math.exp(-(t - b) / 0.028) : 0), 0);
        cu.rotation.y = giro * 0.35; cu.position.z = -0.012 * tiro; cu.rotation.x = -0.012 * tiro; rayo.rotation.set(0.04 * Math.sin(t * 2.3), giro, 0); rayo.visible = v > 0.01; rayo.material.uniforms.k.value = v * (0.8 + 0.2 * Math.sin(t * 60));
        ojo.pinta((i) => [OJO[0], OJO[1], OJO[2] + 0.01, on * (i ? 0.5 : 0.95) + pulso(t, 2.65, 0.1) * 0.5, i ? 0.5 : 0.13]);
        const n = TIROS.findLastIndex((b) => t >= b); fogo.pinta((i) => [BOCAS[i][0] + Math.sign(BOCAS[i][0]) * 0.115 * ab, BOCAS[i][1], BOCAS[i][2] + 0.03, n >= 0 && (n + i) % 2 === 0 ? tiro : 0, 0.34 + 0.2 * azar(n, i)]);
        casq.pinta((i) => { const y = t - TIROS[i >> 1]; if (y < 0 || y > 0.55) return [0, 0, 0, 0, 0]; const s = i % 2 ? 1 : -1; return [s * (0.27 + y * (0.45 + 0.4 * azar(i))), 0.55 + y * (0.9 + 0.5 * azar(i, 1)) - 3.2 * y * y, 0.1 - y * 0.2 * azar(i, 2), 0.8 * (1 - y / 0.55), 0.028]; });
        luz.color.set(tiro > 0.05 ? '#ffb45a' : '#ff3020'); luz.position.set(0, 0.6, 0.55); luz.intensity = 2.2 * on + 16 * tiro; return 1 - 0.5 * sale(t, 0, 0.4, 4.9, 5.5);
      } };
    } },
    chomp: { nombre: 'Provocar', cual: (t) => /\b(chain chomp|chomp)\b/.test(t), monta(T, root) {
      const ms = mallas(root), caja = (o) => { o.geometry.computeBoundingBox(); return o.geometry.boundingBox; }; if (ms.length !== 5) return null; const base = ms[0].parent;
      const orden = [...ms].sort((a, b) => caja(a).getCenter(new T.Vector3()).y - caja(b).getCenter(new T.Vector3()).y), alto = ms.reduce((a, o) => (caja(o).max.y > caja(a).max.y ? o : a)), bajo = ms.reduce((a, o) => (caja(o).min.y < caja(a).min.y ? o : a));
      const ojos = ms.find((o) => caja(o).min.y > 0.6), dientes = ms.find((o) => o !== alto && o !== bajo && o !== ojos && o.geometry.attributes.position.count > 20), boca = ms.find((o) => ![alto, bajo, ojos, dientes].includes(o)); if (!ojos || !dientes || !boca || !orden) return null;
      const d = trocea(T, dientes, (c, m) => (m.y > 0.455 ? 'sup' : 'inf')); if (!d.sup || !d.inf) return null; const b2 = new T.Group(); base.add(b2); dientes.removeFromParent();
      const C = [0, 0.475, 0], arr = eje(T, b2, ...C, [alto, ojos, d.sup]), aba = eje(T, b2, ...C, [bajo, d.inf]); b2.add(boca);
      // El fondo de la boca une las dos mitades: cada punto sigue a la que toca.
      const P = boca.geometry.attributes.position, P0 = Array.from({ length: P.count * 3 }, (_, i) => P.getComponent((i / 3) | 0, i % 3)), toca = (g) => { const Q = g.geometry.attributes.position, l = []; for (let i = 0; i < P.count; i++) { let m = 9; for (let k = 0; k < Q.count; k++) m = Math.min(m, Math.hypot(Q.getX(k) - P0[i * 3], Q.getY(k) - P0[i * 3 + 1], Q.getZ(k) - P0[i * 3 + 2])); l.push(m); } return l; }, a1 = toca(alto), a2 = toca(bajo);
      const L = luces(T, base), chis = L.puntos(54, '#ffdf9a'), polvo = L.puntos(30, '#8a7a66');
      return { dura: 3.1, mira: -0.6, zoom: 0.76, pinta(t, luz) {
        let abre = 0, z = 0, y = 0, inc = 0, gol = 0; // abre: + abre más la boca, − la cierra
        BOCADOS.forEach((b, i) => { const g = i === 2 ? 1.35 : 1, s = tr(b - 0.3, b + 0.12, t); z += g * 0.26 * Math.sin(Math.PI * tr(b - 0.3, b + 0.42, t)) ; y += g * 0.24 * Math.sin(Math.PI * s); abre += 0.3 * sale(t, b - 0.3, b - 0.12, b - 0.07, b) - sale(t, b - 0.06, b, b + 0.1, b + 0.28); inc += -0.28 * g * sale(t, b - 0.34, b - 0.16, b - 0.08, b + 0.05) + 0.1 * pulso(t, b, 0.09); gol = Math.max(gol, pulso(t, b, 0.07)); });
        const atras = sale(t, 0, 0.22, 0.3, 0.42) + sale(t, 1.5, 1.68, 1.72, 1.84), nerv = atras * Math.sin(t * 70) * 0.012; let apla = 0; BOCADOS.forEach((b) => { apla += 0.13 * sale(t, b + 0.1, b + 0.15, b + 0.17, b + 0.32); });
        const a = 0.44 * abre; arr.rotation.x = -a * (abre > 0 ? 1 : 0.92); aba.rotation.x = a * (abre > 0 ? 0.5 : 0.92);
        b2.position.set(nerv, y, z - 0.15 * atras); b2.rotation.x = inc - 0.1 * atras; b2.scale.set(1 + apla * 0.5, 1 - apla, 1 + apla * 0.5);
        for (let i = 0; i < P.count; i++) { const e = Math.min(a1[i], a2[i]) > 0.06 || Math.abs(a1[i] - a2[i]) < 1e-4 ? 0 : a1[i] < a2[i] ? arr.rotation.x : aba.rotation.x, cy = P0[i * 3 + 1] - C[1], cz = P0[i * 3 + 2] - C[2], co = Math.cos(e), si = Math.sin(e); P.setXYZ(i, P0[i * 3], C[1] + cy * co - cz * si, C[2] + cy * si + cz * co); } P.needsUpdate = true;
        chis.pinta((i) => { const k = i % 3, x = (t - BOCADOS[k]) / (0.25 + azar(i, 1) * 0.3); if (x < 0 || x > 1) return [0, 0, 0, 0, 0]; const w = azar(i) * 3.14 - 0.0, r = 0.1 + x * (0.35 + azar(i, 2) * 0.4); return [Math.cos(w) * r * 1.2 , 0.5 + b2.position.y + (azar(i, 3) - 0.35) * x * 0.6 - x * x * 0.2, 0.52 + b2.position.z + Math.sin(w) * r * 0.4, (1 - x) * 0.95, 0.025 + 0.03 * azar(i, 4)]; });
        polvo.pinta((i) => { const k = i % 3, x = (t - BOCADOS[k] - 0.12) / 0.6; if (x < 0 || x > 1) return [0, 0, 0, 0, 0]; const w = azar(i) * 6.28, r = 0.35 + 0.4 * Math.sqrt(x); return [Math.cos(w) * r, 0.03 + x * 0.09, Math.sin(w) * r + 0.1, 0.16 * (1 - x), 0.16 + 0.2 * x]; });
        luz.color.set('#ffd08a'); luz.position.set(0, 0.6, 0.8 + z); luz.intensity = 7 * gol; return 1;
      } };
    } },
  };

  function prepara(T, root, m) {
    const t = norma(m.title), j = norma(m.gameName);
    for (const [id, o] of Object.entries(OBJETOS)) {
      if (!o.cual(t, j)) continue;
      let q = null; try { q = o.monta(T, root); } catch (e) { console.warn('vitrina: no se puede animar', m.name, e); } if (!q) return null;
      let r = -1; const nada = { color: new T.Color(), position: new T.Vector3(), intensity: 0 }, w = new T.Vector3(); q.pinta(0, nada);
      return { id, nombre: o.nombre, mira: q.mira, zoom: q.zoom || 1, dura: q.dura, get activo() { return r >= 0; },
        dale() { if (r >= 0) return false; r = 0; suena(id); if (window.Music && Music.duck) { clearTimeout(mudo); Music.duck(true); mudo = setTimeout(() => Music.duck(false), q.dura * 1000); } return true; },
        para() { if (r < 0) return; r = -1; q.pinta(0, nada); calla(); clearTimeout(mudo); if (window.Music && Music.duck) Music.duck(false); },
        paso(dt, luz) { if (r < 0) { luz.intensity = 0; return 1; } r += dt; const fin = r >= q.dura, k = q.pinta(fin ? 0 : r, luz); root.updateWorldMatrix(true, false); luz.position.copy(root.localToWorld(w.copy(luz.position))); if (fin) { r = -1; luz.intensity = 0; return 1; } return k; } };
    }
    return null;
  }
  window.RelicarioVivos = { prepara, herramientas, RUIDOS };
})();
