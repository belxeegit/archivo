// relicario 1.10.3 — Visor 3D de la caja y el cartucho (o disco) del juego.
// Se abre con el icono «Ver en 3D» de la ficha «Pestañas laterales» (pedido de Juanjo: en vez de la tira de arte,
// que ya está en la pestaña Arte). La caja se hace con las mismas caras que la caja 3D de la ficha (portada,
// contraportada, lomo o la caja desplegada de Skraper); el cartucho tiene la forma de su consola y lleva la foto
// «Cartucho / disco» de Skraper o, si no hay, la «Carátula del soporte» (o la portada) como pegatina.
// Stick derecho o ratón: girar · LT/RT o rueda: zoom · ◀ ▶: Caja / Cartucho / Juntos · X: centrar · B: volver.
// Usa three.js (renderer/vendor/three, licencia MIT). No toca nada del resto de la app.
(() => {
  const B = window.Boxshelf;
  if (!B) return;
  const esc = (s) => B.esc(s);
  const reduce = () => document.documentElement.classList.contains('reduce-motion');
  const put = (el, html) => el.replaceChildren(...new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html').body.childNodes);
  const platOf = (g) => (B.library.platforms || []).find((p) => p.id === g.platform) || {};
  let T3 = null;
  const three = () => (T3 = T3 || (async () => {
    const base = new URL('vendor/three/', document.baseURI).href;
    const [THREE, { RoomEnvironment }] = await Promise.all([import(base + 'three.module.min.js'), import(base + 'RoomEnvironment.js')]);
    if (window.RelicarioNitidez) RelicarioNitidez.aligera(THREE); // 5.7.0
    return { THREE, RoomEnvironment };
  })());

  // ---------- Medidas reales (mm) ----------
  // Cartuchos: ancho × alto × grueso, zona de la pegatina (fracciones desde arriba a la izquierda) y color del plástico.
  const CARTS = {
    n64: { w: 116, h: 75, d: 19, r: [9, 9, 3, 3], lbl: [0.09, 0.1, 0.91, 0.86], col: '#8b8d92', grip: true },
    sfc: { w: 135, h: 121, d: 20, r: [16, 16, 4, 4], lbl: [0.1, 0.07, 0.9, 0.6], col: '#a7a8ac' },
    nes: { w: 120, h: 133, d: 17, r: [4, 4, 4, 4], lbl: [0.08, 0.05, 0.92, 0.52], col: '#8d8d8d' },
    fc: { w: 108, h: 73, d: 16, r: [5, 5, 5, 5], lbl: [0.1, 0.12, 0.9, 0.72], col: '#c8b48a' },
    gb: { w: 57, h: 65, d: 8, r: [2, 7, 3, 3], lbl: [0.12, 0.3, 0.88, 0.92], col: '#9c9da1', notch: true },
    gba: { w: 57, h: 35, d: 8, r: [7, 7, 2, 2], lbl: [0.1, 0.14, 0.9, 0.86], col: '#3b3d43' },
    ds: { w: 35, h: 33, d: 4, r: [2, 2, 2, 2], lbl: [0.1, 0.24, 0.9, 0.92], col: '#2c2d31' },
    sw: { w: 21, h: 31, d: 3.4, r: [2, 2, 2, 2], lbl: [0.1, 0.12, 0.9, 0.92], col: '#202124' },
    md: { w: 69, h: 110, d: 19, r: [5, 5, 3, 3], lbl: [0.1, 0.12, 0.9, 0.6], col: '#161616' },
  };
  const CART_OF = { n64: 'n64', snes: 'sfc', sfc: 'sfc', nes: 'nes', famicom: 'fc', gb: 'gb', gbc: 'gb', gba: 'gba', md: 'md', megadrive: 'md',
    nds: 'ds', '3ds': 'ds', n3ds: 'ds', switch: 'sw', sms: 'md', gg: 'gb', ngp: 'gb', ws: 'gb', pce: 'gb', vb: 'gb', neogeo: 'neogeo' };
  const CART_NAME = { ds: 'Tarjeta', sw: 'Tarjeta' };
  // Cajas: lado largo (mm) y grueso respecto al lado largo (el mismo reparto que la caja 3D de la ficha).
  const BOX_MM = { nes: 178, famicom: 150, snes: 178, sfc: 178, n64: 190, md: 280, megadrive: 280, gb: 125, gbc: 125, gba: 125,
    ps1: 142, psx: 142, saturn: 280, dc: 190, ps2: 190, gc: 190, wii: 190, ps3: 170, ps4: 170, x360: 190, xbox: 190, nds: 137, '3ds': 137, switch: 170, neogeo: 249 };
  const BOX_DEPTH = { nes: 0.138, famicom: 0.147, snes: 0.169, sfc: 0.169, n64: 0.179, md: 0.13, megadrive: 0.13, gb: 0.184, gbc: 0.184, gba: 0.184,
    ps1: 0.08, psx: 0.08, saturn: 0.09, dc: 0.1, ps2: 0.075, gc: 0.075, wii: 0.075, ps3: 0.08, ps4: 0.08, x360: 0.075, nds: 0.11, '3ds': 0.11, switch: 0.065, neogeo: 0.177 };
  const PLASTIC = { ps2: '#141416', gc: '#141416', ps3: '#1c3d7a', ps4: '#1f4fa8', x360: '#2f8f3a', xbox: '#2f8f3a', wii: '#e1e3e5', switch: '#d62a1f',
    nds: '#e9e9ea', '3ds': '#e9e9ea', dc: '#141416', ps1: '#141416', psx: '#141416', saturn: '#141416', md: '#141416', megadrive: '#141416', neogeo: '#141416' }; // 2.10.1: cantos de DS en blanco (antes #202022)

  // ---------- Imágenes → texturas ----------
  const loadImg = (src) => new Promise((res) => {
    if (!src) return res(null);
    const im = new Image();
    im.crossOrigin = 'anonymous'; // el protocolo boxshelf:// lo permite: sin esto, WebGL no puede usar la imagen
    im.onload = () => res(im.naturalWidth ? im : null);
    im.onerror = () => res(null);
    im.src = src;
  });
  // Recorte (en píxeles de la imagen) y giro: 0, 90 (a la derecha) o -90.
  function canvasOf(im, crop, rot = 0, max = 2048) {
    const [sx, sy, sw, sh] = crop || [0, 0, im.naturalWidth, im.naturalHeight];
    const k = Math.min(1, max / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * k)), h = Math.max(1, Math.round(sh * k));
    const cv = document.createElement('canvas');
    cv.width = rot ? h : w; cv.height = rot ? w : h;
    const x = cv.getContext('2d');
    if (rot) { x.translate(cv.width / 2, cv.height / 2); x.rotate((rot * Math.PI) / 180); x.drawImage(im, sx, sy, sw, sh, -w / 2, -h / 2, w, h); } else x.drawImage(im, sx, sy, sw, sh, 0, 0, w, h);
    return cv;
  }
  function avgColor(src, region) {
    try {
      const N = 48, cv = document.createElement('canvas'); cv.width = cv.height = N;
      const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, N, N);
      const d = x.getImageData(0, 0, N, N).data, [x0, y0, x1, y1] = region || [0, 0, N, N];
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = y0; y < y1; y++) for (let xx = x0; xx < x1; xx++) { const i = (y * N + xx) * 4; if (d[i + 3] < 200) continue; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      return n ? `rgb(${(r / n) | 0},${(g / n) | 0},${(b / n) | 0})` : null;
    } catch (e) { return null; }
  }
  // 2.22.5-2.22.6: color que domina en un borde de la imagen ('l', 'r', 't', 'b', o 'all' = todo el contorno). Antes era la media del borde y salían
  // colores de barro (amarillo + negro = marrón); ahora el canto sigue el color que trae la portada en ese lado: negro,
  // rojo, blanco… Se mira un poco hacia dentro, porque los escaneos traen el filo blanco o roto.
  function edgeColor(src, side) {
    try {
      const M = 96, cv = document.createElement('canvas'); cv.width = cv.height = M;
      const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, M, M);
      const d = x.getImageData(0, 0, M, M).data, a = Math.round(M * 0.015), b = Math.round(M * 0.05), bins = new Map();
      for (const sd of side === 'all' ? ['l', 'r', 't', 'b'] : [side]) for (let i = 0; i < M; i++) for (let k = a; k < b; k++) {
        const side = sd, X = side === 'l' ? k : side === 'r' ? M - 1 - k : i, Y = side === 't' ? k : side === 'b' ? M - 1 - k : i, o = (Y * M + X) * 4;
        if (d[o + 3] < 200) continue;
        const key = (d[o] >> 5) * 64 + (d[o + 1] >> 5) * 8 + (d[o + 2] >> 5), e = bins.get(key) || [0, 0, 0, 0];
        e[0] += d[o]; e[1] += d[o + 1]; e[2] += d[o + 2]; e[3]++; bins.set(key, e);
      }
      let best = null; for (const e of bins.values()) if (!best || e[3] > best[3]) best = e;
      return best ? `rgb(${(best[0] / best[3]) | 0},${(best[1] / best[3]) | 0},${(best[2] / best[3]) | 0})` : null;
    } catch (e) { return null; }
  }
  const isLight = (c) => { const h = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(c), m = h ? h.slice(1).map((v) => parseInt(v, 16)) : String(c).match(/\d+/g); if (!m) return false; const [r, g, b] = m.map(Number); return 0.299 * r + 0.587 * g + 0.114 * b > 170; };
  const coverFit = (x, im, X, Y, W, H) => {
    const s = Math.max(W / im.width, H / im.height), w = im.width * s, h = im.height * s;
    x.save(); x.beginPath(); x.rect(X, Y, W, H); x.clip(); x.drawImage(im, X + (W - w) / 2, Y + (H - h) / 2, w, h); x.restore();
  };
  const roundRect = (x, X, Y, W, H, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r); x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath(); };

  // ---------- Modelos ----------
  // Lo que enseña la caja de la ficha (misma versión, mismas caras). Se lee de la ficha al abrir el visor.
  function facesFromFicha(g) {
    const q = (s) => document.querySelector('#detail-cover ' + s);
    const src = (el) => (el && el.getAttribute('src')) || '';
    const box = q('.box3d'), cover = src(q('.b3-front img')) || src(q('img.dc-cover:not(.dc-render3d)')) || findArt(g, 'box_front') || g.cover || '';
    const bx = B.boxArt(g, cover); // 3.11.1: lo que no enseña la ficha, solo si es de la misma edición
    return {
      ed: bx.ed, eds: bx.eds,
      // 2.15.7: si la ficha enseña la foto de la caja 3D ya hecha (.dc-render3d), esa foto no vale de portada.
      cover,
      // 2.21.3: si la ficha no los enseña (otro estilo de ficha), del arte del juego.
      back: src(q('.b3-back > img:not(.b3-back-logo)')) || bx.back,
      // En las cajas apaisadas (N64…) la ficha pasa el lomo a la cara de arriba (.b3-top).
      spine: src(q('.b3-spine > img')) || src(q('.b3-top > img.b3-topimg')) || bx.spine,
      full: (box && box.dataset.full) || bx.full,
    };
  }
  // Primero el arte de la versión elegida; luego el del juego (la foto del cartucho puede estar solo ahí).
  const artOf = (g) => { let l = []; try { l = B.artOf(g) || []; } catch (e) { l = []; } return [...l, ...(g.art || [])]; };
  const findArt = (g, ...t) => { const l = artOf(g); for (const k of t) { const a = l.find((x) => x.type === k); if (a) return a.src; } return ''; };

  // 2.15.7: plantilla verde (croma) de ScreenScraper, sin arte: no se usa (como en la importación de Skraper, 1.5.2).
  function isChroma(im) {
    try {
      const N = 32, cv = document.createElement('canvas'); cv.width = cv.height = N;
      const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, N, N);
      const d = x.getImageData(0, 0, N, N).data; let gr = 0, n = 0;
      for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; n++; if (d[i + 1] > 180 && d[i] < 90 && d[i + 2] < 90) gr++; }
      return n > 0 && gr / n > 0.5;
    } catch (e) { return false; }
  }
  // 2.15.7: cajas de plástico de tamaño fijo (ancho × alto × grueso, mm), con el lomo siempre al lado. La caja de DS es
  // algo más ancha que alta y su portada pasaba de 1,1: se montaba como las apaisadas de N64, con el lomo arriba y gruesa.
  // 3.5.0: las de PlayStation también (la portada con su tira negra pasaba de 1,1 y salía apaisada, con el lomo arriba).
  const BOX_FIXED = { ps1: [142, 125, 11], psx: [142, 125, 11], nds: [137, 125, 14], '3ds': [137, 125, 14] };

  // Cajas de cartón: las de cada edición, [ancho, alto, grueso] en mm. Se reconoce por la forma de la portada: las japonesas son
  // otras (Super Famicom y Nintendo 64, de pie; Advance y Famicom, tumbadas; Game Boy, más estrecha). jp: el otro canto va liso.
  const FC = [150, 104, 22, 'jp'], CARTON = { nes: [[127, 178, 24.5], FC], famicom: [FC, [104, 150, 22, 'jp']], snes: [[178, 125, 30], [105, 190, 30, 'jp']], n64: [[190, 138.5, 34.4], [130, 181, 26.8, 'jp']],
    gb: [[125, 125, 22.7], [98, 125, 22, 'jp']], gba: [[125, 125, 23.1], [132, 84, 21, 'jp']] };
  CARTON.sfc = CARTON.snes; CARTON.gbc = CARTON.gb;

  // Pasa una tira tumbada (el lomo) a otra proporción sin deformar las letras: quita, o alarga, el tramo más liso. null = no se puede.
  function tira(cv, r) {
    const L = cv.width, S = cv.height, q = L / S / r; if (q > 0.94 && q < 1.06) return cv;
    const N = 200, M = 24, m = document.createElement('canvas'); m.width = N; m.height = M; const y = m.getContext('2d', { willReadFrequently: true }); y.drawImage(cv, 0, 0, N, M); const d = y.getImageData(0, 0, N, M).data;
    const dif = (a, b) => { let s = 0; for (let j = 0; j < M; j++) for (let c = 0; c < 3; c++) s += Math.abs(d[(j * N + a) * 4 + c] - d[(j * N + b) * 4 + c]); return s / (M * 3); };
    const ac = [0]; for (let i = 1; i < N; i++) ac.push(ac[i - 1] + dif(i - 1, i));
    const k = q > 1 ? Math.ceil(N * (1 - 1 / q)) : 8; let mejor = null; for (let a = 4; a + k < N - 4; a++) { const v = (ac[a + k] - ac[a]) / k + dif(a, a + k) * 0.25; if (!mejor || v < mejor.v) mejor = { a, v }; }
    const o = document.createElement('canvas'); o.width = Math.round(S * r); o.height = S; const x = o.getContext('2d');
    if (!mejor || mejor.v > 5) { if (q > 1.3 || q < 0.72) return null; x.drawImage(cv, 0, 0, o.width, S); return o; }
    const e = L / N, a = Math.round(mejor.a * e), b = Math.round((mejor.a + k) * e), fin = L - b;
    x.drawImage(cv, 0, 0, a, S, 0, 0, a, S); x.drawImage(cv, b, 0, fin, S, o.width - fin, 0, fin, S); if (o.width - fin > a) x.drawImage(cv, a, 0, b - a, S, a, 0, o.width - fin - a, S); return o;
  }
  // La solapa de los extremos: se mete por delante, así que ahí se ve el canto del cartón y la rendija. e: píxeles por mm.
  function solapa(cv, e) {
    const o = document.createElement('canvas'), w = (o.width = cv.width), h = (o.height = cv.height), x = o.getContext('2d'); x.drawImage(cv, 0, 0);
    x.fillStyle = 'rgba(226,220,206,.8)'; x.fillRect(0, h - 0.5 * e, w, 0.5 * e); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, h - 0.85 * e, w, 0.35 * e);
    const g = x.createLinearGradient(0, h - 3 * e, 0, h - 0.85 * e); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.2)'); x.fillStyle = g; x.fillRect(0, h - 3 * e, w, 2.2 * e);
    for (const [a, s] of [[0, 1], [w, -1]]) { x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.moveTo(a, h - 0.6 * e); x.lineTo(a + s * 1.8 * e, h - 0.6 * e); x.lineTo(a, h - 3.4 * e); x.fill(); x.fillRect(s > 0 ? 0 : w - 0.22 * e, 0, 0.22 * e, h); }
    return o;
  }

  // Un lomo mucho más estrecho que el de la caja (el americano en una caja europea) no se estira: se queda a su tamaño, en
  // medio, y a los lados sigue el color de su borde.
  function lomoJusto(cv, r) {
    if (!r || cv.width / cv.height > r * 0.75) return cv;
    const o = document.createElement('canvas'); o.height = cv.height; o.width = Math.round(cv.height * r); const x = o.getContext('2d'), a = Math.round((o.width - cv.width) / 2), b = Math.max(1, Math.round(cv.width * 0.04));
    x.drawImage(cv, b, 0, 1, cv.height, 0, 0, a + 1, cv.height); x.drawImage(cv, cv.width - 1 - b, 0, 1, cv.height, a + cv.width - 1, 0, o.width - a - cv.width + 1, cv.height); x.drawImage(cv, b, 0, cv.width - 2 * b, cv.height, a + b, 0, cv.width - 2 * b, cv.height); return o;
  }

  // 3.5.0: las caras de la caja (recortes, colores y medidas), aparte del montaje. No usa nada de la ventana salvo
  // canvas, para que la estantería (estanteria3d.js) pueda hacerlas en segundo plano con el mismo resultado.
  // o = { cov, back, spine, full } ya cargadas; g = { platform, title }; M = medidas de la consola; max = lado mayor.
  function boxFaces(o, g, M, max = 2048) {
    let { cov, back, spine, full } = o;
    if (cov && isChroma(cov)) cov = null;
    if (!cov) return null;
    if (back && isChroma(back)) back = null;
    if (spine && isChroma(spine)) spine = null;
    if (full && isChroma(full)) full = null;
    const { fixed, long, plastic } = M;
    const cr = cov.naturalWidth / cov.naturalHeight, land = !fixed && cr > 1.1; // caja apaisada (N64 europea…): el lomo va arriba
    let ed = null; for (const x of M.carton || []) if (!ed || Math.abs(Math.log(x[0] / x[1] / cr)) < Math.abs(Math.log(ed[0] / ed[1] / cr))) ed = x;
    // 3.11.1: si no se sabe la edición de la portada, su forma dice si es japonesa: entonces solo valen el lomo y la trasera que lo sean (y al revés).
    if (ed && o.eds && !o.ed) { const jp = ed[3] === 'jp', no = (k) => { const e = o.eds[k]; return e !== 'juego' && (jp ? e !== 'jp' : e === 'jp'); }; if (no('back')) back = null; if (no('spine')) spine = null; if (no('full')) full = null; }
    const lar = ed ? Math.max(ed[0], ed[1]) : long, W = fixed ? fixed[0] : cr > 1 ? lar : lar * cr, H = fixed ? fixed[1] : cr > 1 ? lar / cr : lar;
    let backC = back ? canvasOf(back, null, 0, max) : null, spineC = null, depth = fixed ? fixed[2] : ed ? ed[2] : M.depth * long, end = null;
    if (spine) {
      const sl = spine.naturalWidth > spine.naturalHeight;
      // De lado (caja vertical) el lomo va de pie; arriba (caja apaisada) va tumbado.
      spineC = canvasOf(spine, null, land ? (sl ? 0 : -90) : (sl ? 90 : 0), max); // como en la ficha: el lomo tumbado se gira a la derecha
      const a = Math.min(spine.naturalWidth, spine.naturalHeight) / Math.max(spine.naturalWidth, spine.naturalHeight);
      if (!fixed && !ed && a > 0.03 && a < 0.5) depth = a * (land ? W : H);
    }
    // Caja desplegada de Skraper (contraportada | lomo | portada): de ahí salen las caras que falten.
    if (full && (!backC || !spineC)) {
      const FW = full.naturalWidth, FH = full.naturalHeight;
      const rw = FH / cr, rs = FW - 2 * rw, fw = FH * cr, sw = FW - 2 * fw;
      if (land && FW > FH && rs > rw * 0.02 && rs < rw * 0.5) {
        if (!backC) backC = canvasOf(full, [0, 0, rw, FH], 90, max);
        if (!spineC) { spineC = canvasOf(full, [rw, 0, rs, FH], -90, max); if (!ed) depth = (rs / FH) * W; }
      } else if (FW > FH && sw > fw * 0.02 && sw < fw * 0.5) {
        if (!backC) backC = canvasOf(full, [0, 0, fw, FH], 0, max);
        if (!spineC) { spineC = canvasOf(full, [fw, 0, sw, FH], 0, max); if (!fixed && !ed) depth = (sw / FH) * H; }
      }
    }
    // Cartón: el mismo dibujo va en los dos cantos largos y, ajustado, en las solapas. En las apaisadas el «lomo» que trae el arte
    // puede ser el largo o el corto: se sabe por su proporción.
    if (ed && spineC) {
      const tum = land ? spineC : canvasOf(Object.assign(spineC, { naturalWidth: spineC.width, naturalHeight: spineC.height }), null, -90, max), r = tum.width / tum.height, A = (land ? W : H) / depth, B2 = (land ? H : W) / depth;
      const corto = land && Math.abs(Math.log(r / B2)) < Math.abs(Math.log(r / A)), e = corto ? tum : tira(tum, B2);
      if (corto) spineC = tira(tum, A) || tum;
      if (e) end = solapa(e, e.width / (land ? H : W));
      if (end && land) end = canvasOf(Object.assign(end, { naturalWidth: end.width, naturalHeight: end.height }), null, 90, max);
      if (!land) spineC = lomoJusto(spineC, depth / H);
    }
    // Sin contraportada: la portada oscurecida con el título; sin lomo: color del canto con el título.
    const N = 48, edge = (r) => avgColor(cov, r) || '#111';
    const title = String(g.title || '').replace(/ - /g, ': ');
    if (!backC) {
      backC = document.createElement('canvas'); backC.width = 900; backC.height = Math.round(900 / cr);
      const x = backC.getContext('2d'); coverFit(x, cov, 0, 0, backC.width, backC.height);
      x.fillStyle = 'rgba(8,9,14,.78)'; x.fillRect(0, 0, backC.width, backC.height);
      x.fillStyle = '#fff'; x.font = `700 ${Math.round(backC.width / 18)}px sans-serif`; x.textAlign = 'center'; x.fillText(title.slice(0, 34), backC.width / 2, backC.height * 0.18);
    }
    // 2.22.6: un solo color para todos los cantos de la caja, y para el lomo que se dibuja (Juanjo no quiere dos distintos):
    // plástico del color de la consola, o el cartón del color que domina en todo el contorno de la portada (si falla, la media de cada borde).
    const boxEdge = plastic ? null : edgeColor(cov, 'all');
    const sideCol = plastic || boxEdge || edge([0, 0, 3, N]);
    if (!spineC) {
      spineC = document.createElement('canvas');
      const L = 1400, S = Math.max(60, Math.round((L * depth) / (land ? W : H)));
      spineC.width = land ? L : S; spineC.height = land ? S : L;
      const x = spineC.getContext('2d'); x.fillStyle = sideCol; x.fillRect(0, 0, spineC.width, spineC.height);
      // El título cabe entero en el lomo: se achica la letra si hace falta.
      let fs = Math.round(S * 0.42);
      x.font = `700 ${fs}px sans-serif`;
      const tw = x.measureText(title).width; if (tw > L * 0.88) fs = Math.max(10, Math.floor((fs * L * 0.88) / tw));
      x.fillStyle = isLight(sideCol) ? '#1b1c20' : '#fff'; // 2.15.7: en el lomo blanco (DS…), el título en negro
      x.font = `700 ${fs}px sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
      if (land) x.fillText(title, L / 2, S / 2); else { x.translate(S / 2, L / 2); x.rotate(Math.PI / 2); x.fillText(title, 0, 0); }
    }
    spineC = lomoJusto(spineC, M.justo);
    const solid = plastic || boxEdge;
    return { W, H, depth, land, jp: !!(ed && ed[3]), propias: !!((back && spine) || full), end, dos: !!(end && !ed[3]), front: canvasOf(cov, null, 0, max), back: backC, spine: spineC,
      right: solid || edge([N - 3, 0, N, N]), left: solid || edge([0, 0, 3, N]), top: solid || edge([0, 0, N, 3]), bottom: solid || edge([0, N - 3, N, N]) };
  }
  // Las que tienen su forma de verdad (cajas3d.js) miden siempre lo mismo.
  const boxMeasures = (p) => ({ fixed: (window.RelicarioCajas && RelicarioCajas.mide(p)) || BOX_FIXED[p], long: BOX_MM[p] || 190, depth: BOX_DEPTH[p] || 0.09, plastic: PLASTIC[p], carton: CARTON[p],
    ...(window.RelicarioCajas && RelicarioCajas.has(p) ? { plastic: RelicarioCajas.lomo(p), canto: RelicarioCajas.color(p), justo: RelicarioCajas.justo(p) } : {}) });

  async function makeBox(THREE, g, F) {
    const [cov, back, spine, full] = await Promise.all([loadImg(F.cover), loadImg(F.back), loadImg(F.spine), loadImg(F.full)]);
    const c = boxFaces({ cov, back, spine, full, ed: F.ed, eds: F.eds }, g, boxMeasures(g.platform));
    if (!c) return null;
    const tex = (cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    const RC = window.RelicarioCajas;
    if (RC && RC.has(g.platform)) {
      const o = RC.cerrada(THREE, g.platform, RC.materiales(THREE, g.platform, [tex(c.front), tex(c.back), tex(c.spine)]));
      o.userData = { size: [c.W, c.H, c.depth], land: false }; return o;
    }
    if (RC && !PLASTIC[g.platform]) { const o = new THREE.Group(); o.add(RC.carton(THREE, c, RC.cartonMats(THREE, c, [c.front, c.back, c.spine, c.end].filter(Boolean).map(tex)))); o.userData = { size: [c.W, c.H, c.depth], land: c.land, jp: c.jp, faltan: !c.propias }; return o; }
    const mat = (o) => new THREE.MeshStandardMaterial({ roughness: PLASTIC[g.platform] ? 0.32 : 0.62, metalness: 0, ...o });
    const plain = (col) => mat({ color: new THREE.Color(col) });
    const spineM = mat({ map: tex(c.spine) }), frontM = mat({ map: tex(c.front) }), backM = mat({ map: tex(c.back) });
    // Orden de caras de BoxGeometry: +x, -x, +y, -y, +z (frente), -z (dorso).
    const mats = c.land
      ? [plain(c.right), plain(c.left), spineM, plain(c.bottom), frontM, backM]
      : [plain(c.right), spineM, plain(c.top), plain(c.bottom), frontM, backM];
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(c.W, c.H, c.depth), mats);
    mesh.castShadow = true;
    const grp = new THREE.Group(); grp.add(mesh);
    grp.userData = { size: [c.W, c.H, c.depth], land: c.land };
    return grp;
  }

  function cartShape(THREE, c) {
    const { w, h } = c, [tl, tr, br, bl] = c.r, s = new THREE.Shape();
    const x0 = -w / 2, x1 = w / 2, y0 = -h / 2, y1 = h / 2;
    s.moveTo(x0 + bl, y0); s.lineTo(x1 - br, y0); s.quadraticCurveTo(x1, y0, x1, y0 + br);
    if (c.notch) { s.lineTo(x1, y1 - 6); s.lineTo(x1 - 6, y1); } else { s.lineTo(x1, y1 - tr); s.quadraticCurveTo(x1, y1, x1 - tr, y1); }
    s.lineTo(x0 + tl, y1); s.quadraticCurveTo(x0, y1, x0, y1 - tl); s.lineTo(x0, y0 + bl); s.quadraticCurveTo(x0, y0, x0 + bl, y0);
    return s;
  }
  async function makeCart(THREE, g, F) {
    const kind = CART_OF[g.platform];
    const photo = await loadImg(findArt(g, 'media'));
    const label = await loadImg(findArt(g, 'media_label') || F.cover);
    if (!kind) return makeDisc(THREE, g, photo, label);
    // 1.15.0: cartucho modelado de verdad (cartuchos3d.js). Se apaga en Editor de tema → «Visor 3D: cartucho modelado».
    const RC = window.RelicarioCartuchos, k3 = /^(3ds|n3ds)$/.test(g.platform) ? '3ds' : kind;
    if (RC && RC.has(k3) && !(window.Theme && Theme.json && Theme.json.cart3d === false)) {
      const [lab, cov] = await Promise.all([loadImg(findArt(g, 'media_label')), loadImg(F.cover)]);
      const grp = RC.build(THREE, k3, { photo, label: lab, cover: cov, titulo: g.title, consola: g.platform, marca: g.publisher || g.developer, ed: F.ed || (B.boxArt ? B.boxArt(g, F.cover).ed : '') });
      if (grp) return grp;
    }
    const c = { ...CARTS[kind] };
    // Con foto del cartucho, la forma sigue la proporción de la foto (hay cartuchos de muchos tamaños).
    if (photo) c.h = c.w * (photo.naturalHeight / photo.naturalWidth);
    const body = (photo && avgColor(photo)) || c.col;
    const shape = cartShape(THREE, c);
    const bev = Math.min(c.d * 0.18, 1.6);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: c.d - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev * 0.7, bevelSegments: 3, curveSegments: 18 });
    geo.translate(0, 0, -(c.d - 2 * bev) / 2);
    const plasticM = new THREE.MeshStandardMaterial({ color: new THREE.Color(body), roughness: 0.55, metalness: 0.02 });
    const grp = new THREE.Group();
    const m = new THREE.Mesh(geo, plasticM); m.castShadow = true; grp.add(m);
    // Cara de delante: la foto entera, o el plástico con la pegatina.
    const S = 1600, cv = document.createElement('canvas'); cv.width = S; cv.height = Math.round((S * c.h) / c.w);
    const x = cv.getContext('2d');
    x.fillStyle = body; x.fillRect(0, 0, cv.width, cv.height);
    if (photo) x.drawImage(photo, 0, 0, cv.width, cv.height);
    else {
      if (c.grip) { x.strokeStyle = 'rgba(0,0,0,.18)'; x.lineWidth = 6; for (let i = 0; i < 9; i++) { const yy = cv.height * (0.02 + i * 0.008) * 1; x.beginPath(); x.moveTo(cv.width * 0.2, yy + i * 4); x.lineTo(cv.width * 0.8, yy + i * 4); x.stroke(); } }
      const [a, b, cc, d] = c.lbl, X = a * cv.width, Y = b * cv.height, W2 = (cc - a) * cv.width, H2 = (d - b) * cv.height;
      x.save(); x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 18; x.fillStyle = '#fff'; roundRect(x, X, Y, W2, H2, 18); x.fill(); x.restore();
      if (label) { x.save(); roundRect(x, X + 6, Y + 6, W2 - 12, H2 - 12, 14); x.clip(); coverFit(x, label, X + 6, Y + 6, W2 - 12, H2 - 12); x.restore(); }
    }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const face = new THREE.ShapeGeometry(shape, 18);
    const pos = face.attributes.position, uv = face.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + c.w / 2) / c.w, (pos.getY(i) + c.h / 2) / c.h);
    const front = new THREE.Mesh(face, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, metalness: 0.02 }));
    front.position.z = c.d / 2 + 0.05; grp.add(front);
    // Detrás: plástico con una pegatina pequeña sin texto.
    const bcv = document.createElement('canvas'); bcv.width = 512; bcv.height = Math.round((512 * c.h) / c.w);
    const bx = bcv.getContext('2d'); bx.fillStyle = body; bx.fillRect(0, 0, bcv.width, bcv.height);
    bx.fillStyle = 'rgba(255,255,255,.55)'; roundRect(bx, bcv.width * 0.3, bcv.height * 0.55, bcv.width * 0.4, bcv.height * 0.18, 10); bx.fill();
    bx.strokeStyle = 'rgba(0,0,0,.15)'; bx.lineWidth = 4; for (let i = 0; i < 3; i++) { bx.beginPath(); bx.arc(bcv.width / 2, bcv.height * 0.3, 14 + i * 2, 0, 7); bx.stroke(); }
    const btex = new THREE.CanvasTexture(bcv); btex.colorSpace = THREE.SRGBColorSpace;
    const backF = new THREE.Mesh(face.clone(), new THREE.MeshStandardMaterial({ map: btex, roughness: 0.55 }));
    backF.rotation.y = Math.PI; backF.position.z = -c.d / 2 - 0.05; grp.add(backF);
    grp.userData = { size: [c.w, c.h, c.d], name: CART_NAME[kind] || 'Cartucho' };
    return grp;
  }
  function makeDisc(THREE, g, photo, label) {
    const R = 60, r = 7.5, T = 1.2, img = photo || label;
    const grp = new THREE.Group();
    const edge = new THREE.Mesh(new THREE.CylinderGeometry(R, R, T, 128, 1, true), new THREE.MeshStandardMaterial({ color: 0xcfd3da, metalness: 0.7, roughness: 0.25 }));
    edge.rotation.x = Math.PI / 2; grp.add(edge);
    const S = 1600, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const x = cv.getContext('2d');
    x.fillStyle = '#d9dce2'; x.fillRect(0, 0, S, S);
    if (img) {
      x.save(); x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, 7); x.clip();
      // Foto del disco (ya es redonda) o la pegatina/portada encajada en el círculo.
      if (photo) x.drawImage(photo, 0, 0, S, S); else coverFit(x, label, 0, 0, S, S);
      x.restore();
    }
    x.fillStyle = 'rgba(225,230,238,.9)'; x.beginPath(); x.arc(S / 2, S / 2, S * 0.17, 0, 7); x.fill(); // anillo transparente del centro
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const top = new THREE.Mesh(new THREE.RingGeometry(r, R, 128, 1), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, side: THREE.FrontSide }));
    top.position.z = T / 2; grp.add(top);
    const back = new THREE.Mesh(new THREE.RingGeometry(r, R, 128, 1), new THREE.MeshPhysicalMaterial({ color: 0xe6e8ee, metalness: 1, roughness: 0.12, iridescence: 1, iridescenceIOR: 1.6 }));
    back.rotation.y = Math.PI; back.position.z = -T / 2; grp.add(back);
    grp.userData = { size: [2 * R, 2 * R, T], name: 'Disco' };
    return grp;
  }

  // ---------- Escena ----------
  let V = null;
  async function stage() {
    if (V) return V;
    const { THREE, RoomEnvironment } = await three();
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    RelicarioNitidez.deCerca(renderer);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.className = 'v3-canvas';
    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.7;
    const key = new THREE.DirectionalLight(0xfff4e6, 2.2); key.position.set(250, 420, 380); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -400, right: 400, top: 400, bottom: -400, near: 10, far: 2000 }); key.shadow.bias = -0.0005;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x9cc8ff, 1.1); rim.position.set(-300, 200, -300); scene.add(rim);
    // Suelo invisible que solo recoge la sombra.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShadowMaterial({ opacity: 0.35 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    const cam = new THREE.PerspectiveCamera(30, 16 / 9, 1, 6000);
    const holder = new THREE.Group(); scene.add(holder);
    V = { THREE, renderer, scene, cam, floor, holder, clock: new THREE.Clock() };
    return V;
  }
  function dispose(obj) {
    if (!obj) return;
    obj.traverse((o) => {
      if (o.geometry && !o.geometry.userData.comun) o.geometry.dispose();
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const mt of ms) { if (mt.map) mt.map.dispose(); if (mt.normalMap) mt.normalMap.dispose(); mt.dispose(); }
    });
  }

  // ---------- Pantalla ----------
  const MODES = [['caja', 'Caja'], ['soporte', 'Cartucho'], ['juntos', 'Juntos']];
  let el = null, g0 = null, con0 = null, faces = null, objs = { caja: null, soporte: null }, mode = 'caja', tok = 0, raf = 0;
  const view = { yaw: -0.45, pitch: 0.12, zoom: 1, tYaw: -0.45, tPitch: 0.12, tZoom: 1, last: 0 };
  // Postura de partida: la caja enseña su lomo (a la izquierda en las verticales, arriba en las apaisadas, como en la ficha).
  const restPose = () => {
    const c = objs.caja;
    if (c && c.userData.consola) return { y: -0.5, x: 0.26 };
    if (mode === 'soporte' || !c) return { y: -0.45, x: 0.12 };
    return c.userData.land ? { y: -0.3, x: 0.38 } : { y: 0.45, x: 0.12 };
  };
  const resetView = (now) => { const p = restPose(); view.tYaw = p.y; view.tPitch = p.x; view.tZoom = 1; view.last = performance.now(); if (now) { view.yaw = p.y; view.pitch = p.x; view.zoom = 1; } };

  function open(g) {
    if (!g) return;
    con0 = null; g0 = g; faces = facesFromFicha(g); mode = 'caja';
    B.openScreen('visor3d');
  }
  // 5.20.0: una consola del Museo (consolas3d.js), sola en el mismo visor. Hace de «caja»: girar, zoom y centrar son los mismos.
  const hayConsola = (p) => !!(p && window.RelicarioConsolas && RelicarioConsolas.modelo(p.id));
  function openConsola(p) {
    if (!hayConsola(p)) return;
    g0 = null; faces = null; con0 = p; mode = 'caja';
    B.openScreen('visor3d');
  }
  async function makeConsola(THREE, id) {
    const { GLTFLoader } = await import(new URL('vendor/three/GLTFLoader.js', document.baseURI).href);
    const C = await RelicarioConsolas.carga(THREE, GLTFLoader, id), grp = new THREE.Group();
    // Las portátiles, abiertas y de cara, como al jugar; las de mesa, apoyadas.
    C.pon({ mete: 0, hunde: 0, puerta: 0, bandeja: 0, on: 0, pulsa: 0, tapa: 0, abre: 1 });
    if (C.poseJuega) C.R.quaternion.copy(C.poseJuega);
    grp.add(C.R); grp.updateMatrixWorld(true);
    const bx = new THREE.Box3(), una = new THREE.Box3();
    C.R.traverse((o) => { if (o.isMesh && o.visible) bx.union(una.setFromObject(o, true)); });
    const c = bx.getCenter(new THREE.Vector3()), t = bx.getSize(new THREE.Vector3());
    C.R.position.sub(c);
    grp.userData = { size: [t.x, t.y, t.z], consola: true };
    return grp;
  }
  function paintConsola(host) {
    el = host; host.classList.add('v3-screen');
    const p = con0;
    put(host, `<div class="v3-stage" data-nav></div>
      <div class="v3-head"><h1 class="v3-title">${esc(p.name)}</h1><div class="hero-kicker v3-kick">${esc([p.maker, p.year].filter(Boolean).join(' · '))}</div></div>
      <p class="v3-load">Montando la consola…</p>`);
    B.setBackground('museo-' + p.id, p.background || null, p.color);
    buildConsola(p);
    setTimeout(() => B.focus(host.querySelector('.v3-stage')));
  }
  function quita() { for (const k of ['caja', 'soporte']) if (objs[k]) { V.holder.remove(objs[k]); dispose(objs[k]); objs[k] = null; } }
  async function buildConsola(p) {
    const my = ++tok;
    let v;
    try { v = await stage(); } catch (e) { console.error(e); B.toast('Este equipo no puede dibujar en 3D'); return; }
    if (my !== tok) return;
    quita();
    v.renderer.clear();
    el.querySelector('.v3-stage').appendChild(v.renderer.domElement); wirePointer(v.renderer.domElement);
    const c = await makeConsola(v.THREE, p.id).catch((e) => { console.warn('visor3d consola', e); return null; });
    if (my !== tok) { dispose(c); return; }
    const ld = el.querySelector('.v3-load');
    if (!c) { if (ld) ld.textContent = 'No se ha podido abrir el modelo'; return; }
    objs.caja = c; v.holder.add(c); if (ld) ld.hidden = true;
    resetView(true); layout(true); startLoop();
  }
  window.Visor3D = { open, view, hayConsola, openConsola,
    // 3.5.0: piezas para la estantería en 3D (estanteria3d.js).
    three, makeCart, findArt, boxMeasures, isDisc: (p) => !CART_OF[p],
    facesCode: () => [canvasOf, avgColor, edgeColor, isChroma, tira, solapa, lomoJusto, boxFaces].map(String).join('\n') + `\nconst isLight = ${isLight};\nconst coverFit = ${coverFit};` };

  function paint(host) {
    el = host; host.classList.add('v3-screen');
    const g = g0, p = platOf(g), logo = B.logoOf(g);
    const supName = CART_OF[g.platform] ? CART_NAME[CART_OF[g.platform]] || 'Cartucho' : 'Disco';
    put(host, `<div class="v3-stage"></div>
      <div class="v3-head">${logo ? `<img class="v3-logo" src="${esc(logo)}" alt="">` : `<h1 class="v3-title">${esc(String(g.title).replace(/ - /g, ': '))}</h1>`}
        <div class="hero-kicker v3-kick">${esc([p.name, g.year].filter(Boolean).join(' · '))}</div></div>
      <div class="v3-modes">${MODES.map(([id, l]) => `<button type="button" class="v3-mode" data-nav data-mode="${id}">${esc(id === 'soporte' ? supName : l)}</button>`).join('')}</div>
      <p class="v3-load">Montando la caja…</p>`);
    host.querySelectorAll('.v3-mode').forEach((b) => { b.onclick = () => setMode(b.dataset.mode); b.addEventListener('bs-focus', () => setMode(b.dataset.mode)); });
    const bd = B.backdropOf(g); B.setBackground('v3-' + g.id, (bd && bd.src) || g.cover, p.color || '#05060a', bd && bd.kind);
    build(g);
    setTimeout(() => B.focus(host.querySelector(`.v3-mode[data-mode="${mode}"]`)));
  }
  async function build(g) {
    const my = ++tok;
    let v;
    try { v = await stage(); } catch (e) { console.error(e); B.toast('Este equipo no puede dibujar en 3D'); return; }
    if (my !== tok) return;
    const st = el.querySelector('.v3-stage'); st.appendChild(v.renderer.domElement); wirePointer(v.renderer.domElement);
    quita();
    const [caja, sop] = await Promise.all([makeBox(v.THREE, g, faces).catch((e) => { console.warn('visor3d caja', e); return null; }), makeCart(v.THREE, g, faces).catch((e) => { console.warn('visor3d soporte', e); return null; })]);
    if (my !== tok) { dispose(caja); dispose(sop); return; }
    objs = { caja, soporte: sop };
    for (const o of [caja, sop]) if (o) v.holder.add(o);
    const ld = el.querySelector('.v3-load'); if (ld) ld.hidden = true;
    if (!caja) { el.querySelector('[data-mode="caja"]').remove(); el.querySelector('[data-mode="juntos"]').remove(); if (mode !== 'soporte') setMode('soporte'); }
    resetView(true);
    layout(true);
    startLoop();
    // 2.21.3/2.21.4: sin contraportada o sin lomo, se piden a ScreenScraper (claves de desarrollador) SIN hacer esperar:
    // la caja sale ya y, si llegan, se vuelve a montar con las caras de verdad. Lo que falla no se repite en la sesión.
    const ed = faces.ed || (caja && caja.userData.jp ? 'jp' : ''), propia = (k) => faces[k] && (!ed || faces.eds[k] === ed);
    // 3.12.1: también si las que hay son de otra edición (B.traeCaras no lo repite, y las deja para la ficha y la estantería).
    if (caja && (((!faces.back || !faces.spine) && !faces.full) || (faces.ed && !(propia('back') && propia('spine'))) || caja.userData.faltan)) {
      (async () => {
        const r = await B.traeCaras(g, { ed, back: faces.back, spine: faces.spine }); let n = 0;
        if (!r || my !== tok || !objs.caja) return;
        for (const k of ['back', 'spine']) { const e = (r.eds || {})[k] || ''; if (r[k] && r[k] !== faces[k] && (!faces[k] || (ed && e === ed))) { faces[k] = r[k]; faces.eds[k] = e; n++; } }
        if (!n) return;
        const nb = await makeBox(v.THREE, g, faces).catch(() => null);
        if (!nb || my !== tok || !objs.caja) { dispose(nb); return; }
        nb.position.copy(objs.caja.position); nb.rotation.copy(objs.caja.rotation); nb.scale.copy(objs.caja.scale); nb.visible = objs.caja.visible;
        v.holder.remove(objs.caja); dispose(objs.caja); objs.caja = nb; v.holder.add(nb);
        layout(true);
      })().catch((e) => console.warn('visor3d ScreenScraper', e));
    }
  }
  function setMode(m) {
    if (!MODES.some((x) => x[0] === m) || !el) return;
    if (m !== mode) { mode = m; resetView(); layout(); }
    el.querySelectorAll('.v3-mode').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
  }
  // Coloca los objetos: uno solo en el centro, o los dos a tamaño real (la caja detrás, el cartucho delante).
  const place = { caja: { x: 0, z: 0, show: 1 }, soporte: { x: 0, z: 0, show: 0 } };
  let frameR = 200;
  function layout(now) {
    const c = objs.caja, s = objs.soporte;
    const sz = (o) => (o ? o.userData.size : [0, 0, 0]);
    if (mode === 'juntos' && c && s) {
      const [cw] = sz(c), [sw, , sd] = sz(s);
      Object.assign(place.caja, { x: -sw * 0.35, z: 0, show: 1 });
      Object.assign(place.soporte, { x: cw / 2 + sw * 0.15, z: sz(c)[2] / 2 + sd + 20, show: 1 });
      frameR = Math.max(cw + sw, sz(c)[1]) * 0.75;
    } else {
      const k = mode === 'soporte' || !c ? 'soporte' : 'caja', o = objs[k];
      Object.assign(place[k], { x: 0, z: 0, show: 1 }); place[k === 'caja' ? 'soporte' : 'caja'].show = 0;
      frameR = (con0 ? Math.max(Math.hypot(sz(o)[0], sz(o)[2]) * 0.52, sz(o)[1] * 0.85) : Math.max(...sz(o).slice(0, 2)) * 0.8) || 100;
    }
    if (now) view.frame = frameR;
  }
  function wirePointer(cv) {
    if (cv.dataset.wired) return; cv.dataset.wired = '1';
    let drag = null;
    cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener('pointermove', (e) => {
      if (!drag) return;
      view.tYaw += (e.clientX - drag.x) * 0.008; view.tPitch = Math.max(-1.2, Math.min(1.2, view.tPitch + (e.clientY - drag.y) * 0.006));
      drag = { x: e.clientX, y: e.clientY }; view.last = performance.now();
    });
    cv.addEventListener('pointerup', () => { drag = null; });
    cv.addEventListener('wheel', (e) => { view.tZoom = Math.max(0.5, Math.min(3.5, view.tZoom * (e.deltaY < 0 ? 1.1 : 0.9))); view.last = performance.now(); e.preventDefault(); }, { passive: false });
  }
  const startLoop = () => { if (!raf) raf = requestAnimationFrame(loop); };
  let zoomHeld = 0, zoomT = 0;
  function loop(t) {
    raf = 0;
    if (B.screen !== 'visor3d' || !V || !el || !el.isConnected) return; // fuera del visor no se dibuja
    const v = V, cv = v.renderer.domElement, host = cv.parentElement, w = host ? host.clientWidth : 0, h = host ? host.clientHeight : 0;
    // 5.7.0: si los fotogramas no llegan a tiempo, un poco menos de nitidez. Antes, en ventana, el lienzo se creaba de nuevo en cada fotograma.
    const nz = (v.nz = v.nz || RelicarioNitidez.medidor()), de = t - (v.antes || 0); v.antes = t; if (de > 400) { nz.abre(); v.desde = t; } else if (t - v.desde > 1200) nz.mide(de); else nz.limpia();
    if (w && h && RelicarioNitidez.mide(v.renderer, w, h, nz.valor)) { cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
    const dt = Math.min(0.05, v.clock.getDelta());
    const st = window.Input && Input.rightStick ? Input.rightStick() : { x: 0, y: 0 };
    if (Math.abs(st.x) + Math.abs(st.y) > 0.05) { view.tYaw += st.x * dt * 2.8; view.tPitch = Math.max(-1.2, Math.min(1.2, view.tPitch + st.y * dt * 1.8)); view.last = t; }
    if (zoomHeld) { view.tZoom = Math.max(0.5, Math.min(3.5, view.tZoom * (1 + zoomHeld * dt * 1.5))); view.last = t; }
    if (!reduce() && t - view.last > 3500) view.tYaw += dt * 0.3; // quieto, gira despacio solo
    const k = reduce() ? 1 : 1 - Math.pow(0.002, dt);
    view.yaw += (view.tYaw - view.yaw) * k; view.pitch += (view.tPitch - view.pitch) * k; view.zoom += (view.tZoom - view.zoom) * k;
    view.frame = (view.frame || frameR) + (frameR - (view.frame || frameR)) * k;
    let lift = 0;
    for (const key of ['caja', 'soporte']) {
      const o = objs[key], P = place[key]; if (!o) continue;
      o.userData.s = (o.userData.s ?? P.show) + (P.show - (o.userData.s ?? P.show)) * k;
      const s = Math.max(0.0001, o.userData.s); o.visible = s > 0.02; o.scale.setScalar(s);
      o.userData.x = (o.userData.x ?? P.x) + (P.x - (o.userData.x ?? P.x)) * k; o.userData.z = (o.userData.z ?? P.z) + (P.z - (o.userData.z ?? P.z)) * k;
      const H = o.userData.size[1]; lift = Math.max(lift, P.show ? H / 2 : 0);
      o.position.set(o.userData.x, (H / 2) * s, o.userData.z);
    }
    v.holder.rotation.y = view.yaw;
    // Cámara: mira al centro de los objetos, desde un poco arriba; el giro vertical sube y baja la cámara.
    const R = view.frame / Math.tan((v.cam.fov * Math.PI) / 360) / view.zoom;
    const cy = lift, ph = Math.max(-1.2, Math.min(1.2, view.pitch));
    v.cam.aspect = w && h ? w / h : 16 / 9;
    v.cam.position.set(0, cy + Math.sin(ph) * R, Math.cos(ph) * R);
    v.cam.lookAt(0, cy, 0);
    v.floor.visible = ph > -0.05;
    v.cam.updateProjectionMatrix();
    v.renderer.render(v.scene, v.cam);
    raf = requestAnimationFrame(loop);
  }

  B.registerScreen('visor3d', {
    render: (host) => { if (con0) paintConsola(host); else if (g0) paint(host); },
    onShow: () => { if (con0) B.setBackground('museo-' + con0.id, con0.background || null, con0.color); startLoop(); }, // el fondo del Museo, no un juego al azar
    get crumb() { return con0 ? ['Explorar', 'Museo', con0.name, 'En 3D'] : g0 ? [String(g0.title).replace(/ - /g, ': '), 'En 3D'] : ['En 3D']; },
    hints: () => (con0 ? [] : [['◀ ▶', g0 && CART_OF[g0.platform] ? 'Caja / ' + (CART_NAME[CART_OF[g0.platform]] || 'cartucho').toLowerCase() : 'Caja / disco']]).concat([['R', 'Girar'], ['LT RT', 'Zoom'], ['X', 'Centrar'], ['B', 'Volver']]),
    onAction: (a) => {
      if (con0 && (a === 'prev' || a === 'next')) return true;
      if (con0 && (a === 'left' || a === 'right')) { view.tYaw += a === 'left' ? -0.4 : 0.4; view.last = performance.now(); return true; } // con las flechas también se gira
      if (a === 'left' || a === 'right' || a === 'prev' || a === 'next') {
        const ids = [...el.querySelectorAll('.v3-mode')].map((b) => b.dataset.mode), i = ids.indexOf(mode);
        const n = ids[(i + (a === 'right' || a === 'next' ? 1 : -1) + ids.length) % ids.length];
        B.focus(el.querySelector(`.v3-mode[data-mode="${n}"]`)); setMode(n); B.play('move'); return true;
      }
      if (a === 'up' || a === 'down' || a === 'accept') return true;
      if (a === 'pagePrev' || a === 'pageNext') { zoomHeld = a === 'pageNext' ? 1 : -1; clearTimeout(zoomT); zoomT = setTimeout(() => { zoomHeld = 0; }, 180); return true; }
      if (a === 'mark') { resetView(); return true; }
      return false;
    },
  });
})();
