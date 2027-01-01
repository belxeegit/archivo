// relicario 4.1.0 — La tele de tu cuarto: vídeos de tus juegos al azar, uno detrás de otro, mientras estás en él.
//  · Salen los vídeos que ya tienes bajados (los de Skraper o ScreenScraper). Sin ninguno, la tele se queda como siempre.
//  · Con música puesta, la tele va muda; si le das voz tú, la música se para mientras tanto.
//  · Ajustes → Pantalla y tema → «Vídeos en la tele» y «Sonido de la tele». Dentro del cuarto, X y Y.
//  · 5.19.0: la luz que echa en el cuarto puede seguir a lo que sale en cada momento. Apagado de serie (Juanjo prefiere la de siempre); en Ajustes, «La tele ilumina tu setup».
(() => {
  const B = window.Boxshelf, api = window.boxshelf; if (!B) return;
  const ui = () => (B.config && B.config.ui) || {}, guarda = () => { if (api && api.saveConfig) api.saveConfig(B.config); }, lim = (v, a, b) => Math.max(a, Math.min(b, v));
  const activa = () => ui().teleVideos !== false, ilumina = () => ui().teleLuz === true, vale = (g) => !!(g && g.video && !/youtu\.?be/.test(g.video)), GRIS = [84, 100, 140], TOPE = 90, FALLOS = 8;

  // Lo último que jugaste, según tu diario y lo que detecta relicario en Steam y los emuladores.
  const JUGADO = new Set(['jugado', 'jugando', 'abandonado']);
  function ultimo() {
    const D = window.Diary, l = D && D.data && D.data.games; if (!l) return null; let m = null, f = ''; for (const id in l) { const e = l[id], t = [e.verified && e.verified.last, ...(e.history || []).filter((h) => JUGADO.has(h.status)).map((h) => h.date), JUGADO.has(e.status) ? e.date : ''].filter(Boolean).sort().pop(); if (t && (t > f || (t === f && ((e.mod && e.mod.s) || 0) > ((l[m].mod && l[m].mod.s) || 0)))) { f = t; m = id; } }
    return m ? B.library.games.find((g) => g.id === m) || null : null;
  }
  const pantalla = (g) => { const a = (t) => ((g.art || []).find((x) => x.type === t) || {}).src; return a('title_screen') || (g.screenshots || [])[0] || a('screenshot') || ''; };

  // 5.19.0: de la imagen (sus tres colores, de 0 a 1 y en luz de verdad) a la luz que echa. Con una imagen corriente alumbra lo mismo que
  // antes; lo oscuro alumbra menos, lo claro algo más y el color se nota un poco más de lo que es.
  const BASE = [0.05, 0.055, 0.07];
  function tono(c, sale = [0, 0, 0]) { const m = Math.max(1e-4, (c[0] + c[1] + c[2]) / 3), f = 1.5 * Math.sqrt(m); for (let i = 0; i < 3; i++) sale[i] = BASE[i] + lim((1 + (c[i] / m - 1) * 1.5) * f, 0, 1.6); return sale; }
  // El color medio de la imagen, sin parar nada: lo saca la gráfica en un solo punto y llega unos milisegundos después.
  function ojo(T) {
    const rt = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter }), cam = new T.Camera(), sc = new T.Scene();
    const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null } }, vertexShader: 'void main() { gl_Position = vec4( position.xy, 0., 1. ); }', fragmentShader: 'uniform sampler2D t; void main() { vec3 s = vec3( 0. ); for ( int i = 0; i < 64; i ++ ) s += pow( texture2D( t, ( vec2( i % 8, i / 8 ) + .5 ) / 8. ).rgb, vec3( 2.2 ) ); gl_FragColor = vec4( sqrt( s / 64. ), 1. ); }' });
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q); let pide = 0, n = 0, espera = false, fallos = 0;
    return { get roto() { return fallos > 3; }, mira(r, tx, llega) { // como mucho 11 veces por segundo y nunca dos a la vez
      const t = performance.now(); if (t - pide < (fallos > 3 ? 10000 : espera ? 3000 : 90)) return; pide = t; espera = true; const mio = ++n, b = new Uint8Array(4), mal = (e) => { if (mio !== n) return; espera = false; if (++fallos === 4) console.warn('Luz de la tele: no se puede leer el color, se queda fija y se prueba cada 10 s:', e); };
      try { m.uniforms.t.value = tx; r.setRenderTarget(rt); r.render(sc, cam); r.setRenderTarget(null); const sale = r.readRenderTargetPixelsAsync(rt, 0, 0, 1, 1, b), gl = r.getContext(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); /* three lo deja puesto mientras espera, y con él cualquier otra lectura falla */ sale.then(() => { if (mio !== n) return; espera = false; fallos = 0; llega([0, 1, 2].map((i) => (b[i] / 255) ** 2)); }).catch(mal); } catch (e) { r.setRenderTarget(null); mal(e); }
    } };
  }

  // T: three. pon({ t, ima, propio }): hay imagen nueva que enseñar; pon(null): ya no hay.
  function tele(T, pon, volumen) {
    let modo = 'nada', de = null, clip = null, fallos = 0, vistos = [], lista = null, forz = null, callada = 0, mini = null, vista = null, ve = null; const NIEVE = [0.1, 0.11, 0.13];
    const S = { ultimo: null, k: 0, n: 0, col: [...GRIS], meta: GRIS, propio: false, luz: tono(NIEVE) };
    const lee = () => (lista = B.library.games.filter(vale)); // cada vez que se enciende: puede haber vídeos nuevos
    function suelta(c) { if (!c) return; c.fuera = true; clearTimeout(c.tope); c.v.pause(); c.v.onplaying = c.v.onended = c.v.onerror = null; c.v.removeAttribute('src'); c.v.load(); c.v.remove(); if (c.tx) c.tx.dispose(); }
    function pone(g, propio) {
      const v = document.createElement('video'), c = { g, v, propio }, viejo = clip; Object.assign(v, { crossOrigin: 'anonymous', playsInline: true, loop: propio, volume: 0, preload: 'auto' }); v.style.display = 'none'; document.body.append(v); // en la página, para que el salvapantallas sepa que estás viendo algo
      c.antes = viejo && !viejo.tx ? viejo.antes : viejo; if (viejo && !viejo.tx) suelta(viejo); clip = c;
      const falla = () => { if (c.fuera || clip !== c) return; clip = c.antes; suelta(c); if (++fallos > FALLOS || propio) { suelta(clip); clip = null; if (!propio) { lista = []; pon(null); } else fallos = 0; return; } siguiente(); };
      c.tope = setTimeout(falla, 7000); v.onerror = falla;
      v.onplaying = () => {
        if (c.fuera || c.tx) return; clearTimeout(c.tope); if (!v.videoWidth) return falla(); fallos = 0; c.tx = new T.VideoTexture(v); c.tx.generateMipmaps = false; c.tx.minFilter = T.LinearFilter; c.desde = performance.now(); S.propio = propio; pon({ t: c.tx, ima: v.videoWidth / v.videoHeight, propio }); suelta(c.antes); c.antes = null;
        if (!propio) c.tope = setTimeout(() => clip === c && siguiente(), TOPE * 1000);
      };
      if (!propio) v.onended = () => clip === c && siguiente(); v.src = g.video; v.play().catch(() => {});
    }
    // 5.11.0: al entrar, lo último que jugaste. Su vídeo o, si no tiene, su pantalla de título un rato.
    function primero() {
      const g = ui().teleUltimo !== false && ultimo(); S.ultimo = null; if (!g) return siguiente(); S.ultimo = g; if (vale(g)) return pone(g, false); const src = pantalla(g); if (!src) { S.ultimo = null; return siguiente(); }
      const c = { g, v: document.createElement('video'), propio: false, desde: 0 }, im = new Image(); clip = c; c.tope = setTimeout(() => im.onerror(), 7000); im.crossOrigin = 'anonymous';
      im.onerror = () => { if (c.fuera || c.tx || clip !== c) return; clip = null; suelta(c); S.ultimo = null; siguiente(); };
      im.onload = () => { if (c.fuera || c.tx || clip !== c) return; clearTimeout(c.tope); const k = Math.min(1, 1024 / im.naturalWidth), q = document.createElement('canvas'); q.width = Math.round(im.naturalWidth * k); q.height = Math.round(im.naturalHeight * k); q.getContext('2d').drawImage(im, 0, 0, q.width, q.height); c.tx = new T.CanvasTexture(q); c.im = q; c.desde = performance.now(); pon({ t: c.tx, ima: q.width / q.height }); c.tope = setTimeout(() => clip === c && siguiente(), 25000); }; im.src = src;
    }
    function siguiente() {
      const l = lista || lee(); if (!l.length) return; let g = null; for (let i = 0; i < 40; i++) { g = l[Math.floor(Math.random() * l.length)]; if (!vistos.includes(g.id)) break; } // sin repetir hasta dar una buena vuelta
      vistos.push(g.id); if (vistos.length > Math.min(200, l.length - 1)) vistos = vistos.slice(-Math.floor(Math.min(200, l.length - 1) / 2)); if (l.length === 1) vistos = []; pone(g, false);
    }
    const musica = () => { const c = window.Music && Music.current(); return !!(c && c.playing); };
    const oye = () => ui().sounds !== false && (forz != null ? forz : ui().teleSonido !== false && !musica() && !(window.Music && Music.muted));
    const devuelve = () => { if (callada && window.Music) Music.duck(false); callada = 0; forz = null; };
    // La luz que echa en el cuarto: el color medio del vídeo, uno por vídeo, para que el cuarto quieto siga nítido.
    function color(c) { c.color = true; try { if (!mini) { const m = document.createElement('canvas'); m.width = m.height = 4; mini = m.getContext('2d', { willReadFrequently: true }); } mini.drawImage(c.im || c.v, 0, 0, 4, 4); const d = mini.getImageData(0, 0, 4, 4).data, s = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k] / 16; if (Math.max(...s) > 14) S.meta = s; else c.color = performance.now() - c.desde > 6000; } catch (e) { S.meta = GRIS; } }
    const F = {
      get juego() { return clip && clip.tx ? clip.g : null; }, get modo() { return modo; }, hay: () => activa() && (lista || lee()).length > 0, oye: () => !!clip && oye(),
      // Lo que toca ahora: 'nada', 'propio' (el vídeo del juego que has metido) o 'azar'. aparte: la consola tiene su propia pantalla.
      quiere(m, g, aparte) {
        if (!activa()) m = 'nada'; if (m === 'propio' && !vale(g)) m = 'nada'; if (m === modo && (m !== 'propio' || g === de)) return; const antes = modo; modo = m; de = g;
        if (m === 'azar' && antes === 'propio' && clip && !aparte) { clip.propio = false; clip.v.loop = false; const c = clip; c.v.onended = () => clip === c && siguiente(); S.propio = false; return; } // sigue el que estaba y luego los demás
        if (m === 'nada') { suelta(clip && clip.antes); suelta(clip); clip = null; lista = null; devuelve(); S.meta = GRIS; pon(null); return; }
        suelta(clip && clip.antes); suelta(clip); clip = null; if (antes !== 'nada') pon(null); if (m === 'propio') pone(g, true); else { fallos = 0; lee(); primero(); }
      },
      cada(dt) {
        const azar = modo === 'azar' && (clip || (lista && lista.length)); S.k = lim(S.k + (azar ? dt : -dt) / (azar ? 0.7 : 0.25), 0, 1); const c = clip;
        const nuevo = c && c.tx ? performance.now() - c.desde : c && c.antes ? 1e4 : 0; // mientras llega el siguiente se queda la última imagen; al cambiar, un poco de nieve
        S.n = azar ? (nuevo ? 1 - lim((nuevo - 120) / 200, 0, 1) : 1) : 0;
        if (c && c.tx && c.color !== true && performance.now() - c.desde > 900) color(c); for (let i = 0; i < 3; i++) { const d = S.meta[i] - S.col[i]; S.col[i] = Math.abs(d) < 0.5 ? S.meta[i] : S.col[i] + d * (1 - Math.exp(-dt * 4)); }
        if (callada && performance.now() - callada > 900 && musica()) { callada = 0; forz = null; } // has puesto un disco: la tele se calla
        if (c && c.tx) { const m = oye() ? Math.min(1, volumen()) * 0.8 : 0, v = c.v.volume; c.v.muted = !m && v < 0.01; c.v.volume = lim(v + lim(m - v, -dt * 2, dt * 1.2), 0, 1); }
      },
      // La luz de ahora mismo (S.luz). r: con lo que se dibuja el cuarto. Sigue a la imagen con suavidad, sin fogonazos.
      alumbra(r, dt) {
        const c = clip; if (!vista) vista = ojo(T); if (c && c.tx) vista.mira(r, c.tx, (l) => { if (clip === c) ve = l; }); else if (!c) ve = null;
        const q = tono(vista.roto ? S.col.map((x) => (x / 255) ** 2.2) : ve || NIEVE), k = 1 - Math.exp(-Math.min(dt, 0.1) * 5); for (let i = 0; i < 3; i++) S.luz[i] += (q[i] - S.luz[i]) * k;
      },
      otro() { if (modo === 'azar') siguiente(); },
      alterna() { B.config.ui.teleVideos = !activa(); guarda(); },
      voz() { // darle o quitarle el sonido
        const si = !oye(); if (si) { ui().teleSonido = true; forz = true; if (musica()) { callada = performance.now(); Music.duck(true); } } else { ui().teleSonido = false; devuelve(); forz = false; } guarda(); return si;
      },
      para() { if (modo !== 'nada') { modo = 'nada'; suelta(clip && clip.antes); suelta(clip); clip = null; lista = null; devuelve(); pon(null); } S.k = S.n = 0; S.meta = GRIS; forz = null; },
    };
    return Object.defineProperties(S, Object.getOwnPropertyDescriptors(F));
  }
  B.registerSetting({ label: 'Vídeos en la tele de tu setup', section: 'pantalla', value: () => (activa() ? 'Sí' : 'No'), change: () => { B.config.ui.teleVideos = !activa(); } });
  B.registerSetting({ label: 'Tu último juego, al entrar en tu setup', section: 'pantalla', value: () => (ui().teleUltimo === false ? 'No' : 'En la tele'), change: () => { B.config.ui.teleUltimo = ui().teleUltimo === false; } });
  B.registerSetting({ label: 'Sonido de la tele de tu setup', section: 'pantalla', value: () => (ui().teleSonido === false ? 'No' : 'Si no hay música puesta'), change: () => { B.config.ui.teleSonido = ui().teleSonido === false; } });
  B.registerSetting({ label: 'La tele ilumina tu setup', section: 'pantalla', value: () => (ilumina() ? 'Sí, según el vídeo' : 'No'), change: () => { B.config.ui.teleLuz = !ilumina(); } });
  window.RelicarioTele = { tele, activa, ultimo, ilumina, tono };
})();
