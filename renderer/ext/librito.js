// relicario 3.14.0 — El librito: hojas de papel que se pasan de verdad, dobladas y con su sombra. Lo usan el manual que sale de la caja
// (manual3d.js) y las revistas del kiosko (revistas.js).
//
//  · dePdf / deImagenes: de dónde salen las hojas del escaneo. reparte: qué página va en cada cara (una hoja apaisada son dos páginas).
//  · fuente: dibuja las páginas de alrededor, de una en una, y al acercarse repite con más nitidez las dos que se miran.
//  · cuerpo: el objeto de three.js, con sus montones, las hojas que vuelan y por dónde va abierto (pos = hojas ya pasadas).
//
// Medidas: siempre 170 de alto; el ancho, según el escaneo.
(() => {
  const ALTO = 170, N = 28, FILAS = 6, PAPEL = '#f1eee6';
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const suave = (x) => { x = lim(x, 0, 1); return x * x * (3 - 2 * x); };
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  // ---------- El archivo: hojas del escaneo → páginas del librito ----------
  // Una foto cortada a medias no se deja abrir; con relleno y un final postizo enseña lo que haya.
  const aMedias = (f) => createImageBitmap(new Blob([f, new Uint8Array(4096), new Uint8Array([0xff, 0xd9])], { type: f.type }));
  // foto(i): la imagen de una hoja (Blob). medidas: ancho entre alto de cada una, si ya se sabe.
  async function deImagenes(n, foto, medidas) {
    const abre = async (i) => { const f = await foto(i); return createImageBitmap(f).catch(() => aMedias(f)); }, mide = async (i) => { const b = await abre(i), r = b.width / b.height; b.close(); return r; };
    const r = Array.from({ length: n }, (_, i) => (medidas && medidas[i]) || 0); if (!medidas) for (const i of new Set([0, Math.min(1, n - 1), n - 1])) r[i] = await mide(i);
    const uno = r[1] || r.find((x) => x) || (await mide(0)); for (let i = 0; i < n; i++) if (!r[i]) r[i] = uno;
    return { n, ratios: r, async pinta(i, alto) { const b = await abre(i), c = lienzo((alto * b.width) / b.height, alto), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close(); return c; } };
  }
  async function dePdf(doc) {
    const n = doc.numPages, ratios = [];
    for (let i = 0; i < n; i++) ratios.push(await doc.getPage(i + 1).then((p) => { const v = p.getViewport({ scale: 1 }); return v.width / v.height; }).catch(() => 0)); // una hoja estropeada no estropea el resto
    const buena = ratios.find((x) => x); if (!buena) throw new Error('no se puede leer ninguna página'); for (let i = 0; i < n; i++) if (!ratios[i]) ratios[i] = ratios[i - 1] || buena;
    return { n, ratios, async pinta(i, alto) {
      const pg = await doc.getPage(i + 1), v = pg.getViewport({ scale: alto / pg.getViewport({ scale: 1 }).height }), c = lienzo(v.width, v.height);
      await pg.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: v }).promise; pg.cleanup(); return c;
    } };
  }
  // La portada se mira y luego se dibuja: la última hoja se guarda para no leerla dos veces.
  function conUltima(d) { let k = '', c = null; const { pinta } = d; d.pinta = (i, alto) => { if (k !== i + '|' + alto) { k = i + '|' + alto; c = pinta(i, alto); c.catch(() => { k = ''; }); } return c; }; return d; }
  // Ancho entre alto de una página suelta, más o menos, según la caja donde va: para saber si una hoja apaisada son dos páginas.
  const suelta = (p) => (/^(ps1|psx|dc|saturn|nds|3ds|n3ds)$/.test(p) ? 1 : /^(gb|gbc|gba)$/.test(p) ? 0.9 : /^(ps3|ps4|ps5)$/.test(p) ? 0.8 : 0.66);
  // Portada o contraportada escaneada en una hoja doble con lo demás en negro o en blanco: dónde está de verdad [de, a] (0-1).
  async function hueco(doc, i, alto) {
    const o = await doc.pinta(i, alto), h = 120, w = Math.round((h * o.width) / o.height), c = lienzo(w, h), cx = c.getContext('2d'); cx.drawImage(o, 0, 0, w, h); const d = cx.getImageData(0, 0, w, h).data;
    const fondo = (x) => { const k = (3 * w + x) * 4, m = [d[k], d[k + 1], d[k + 2]]; return Math.max(...m) < 28 || Math.min(...m) > 240 ? m : null; };
    const iz = fondo(2), de = fondo(w - 3); if (!iz && !de) return null;
    const vacia = (x, m) => { let n = 0; for (let y = 0; y < h; y++) { const k = (y * w + x) * 4; if (Math.abs(d[k] - m[0]) + Math.abs(d[k + 1] - m[1]) + Math.abs(d[k + 2] - m[2]) > 70) n++; } return n < h * 0.08; };
    let a = 0, b = w; if (iz) while (a < w && vacia(a, iz)) a++; if (de) while (b > a && vacia(b - 1, de)) b--;
    return b - a > w * 0.3 && b - a < w * 0.62 ? [a / w, b / w] : null;
  }
  // revista: true: casi todas las hojas van sueltas y, si alguna son dos páginas, tiene que caer con el centro en el doblez.
  // Devuelve { caras: [{ h (hoja del escaneo, -1 = en blanco), a, b }], asp, cabe (hay hojas que podrían ser dobles), dobles }.
  async function reparte(doc, plat, fuerza, alto = 900, revista = false) {
    const R = doc.ratios, min = Math.min(...R), max = Math.max(...R), mezcla = revista ? doc.ratios.some((r) => r < 1.05) && max > 1.05 : max / min > 1.6;
    const corte = revista ? 1.05 : mezcla ? min * 1.5 : suelta(plat) * Math.SQRT2, dobles = fuerza ? fuerza === 'doble' : max > corte;
    const doble = R.map((r) => dobles && (revista ? r > corte : mezcla ? r > min * 1.5 : true)), caras = [], ult = doc.n - 1; let cola = null;
    for (let i = 0; i < doc.n; i++) {
      if (!doble[i]) { caras.push({ h: i, a: 0, b: 1 }); continue; }
      const u = !mezcla && (i === 0 || (i === ult && !cola)) ? await hueco(doc, i, alto) : null;
      if (u) caras.push({ h: i, a: u[0], b: u[1] });
      else if (i === 0) { caras.push({ h: 0, a: 0.5, b: 1 }); cola = { h: 0, a: 0, b: 0.5 }; } // contraportada y portada en la misma hoja
      else { if (revista && caras.length % 2 === 0) caras.push({ h: -1 }); caras.push({ h: i, a: 0, b: 0.5 }, { h: i, a: 0.5, b: 1 }); }
    }
    // Una revista a la que le falta una página: el hueco va antes de la contraportada, no detrás.
    if ((caras.length + (cola ? 1 : 0)) % 2) caras.splice(revista && !cola && caras.length > 2 && !doble[ult] ? caras.length - 1 : caras.length, 0, { h: -1 }); if (cola) caras.push(cola);
    const as = caras.filter((c) => c.h >= 0).map((c) => R[c.h] * (c.b - c.a)).sort((x, y) => x - y);
    return { caras, asp: lim(as[as.length >> 1], 0.4, 1.8), cabe: max > 1.02, dobles };
  }

  // ---------- Las páginas dibujadas ----------
  // r: el dibujante de three.js. o: { doc, caras, asp } (lo que da reparte) y alto, en píxeles.
  function fuente(T, r, o) {
    const tex = new Map(), subir = []; let muerta = false, ocupado = false;
    // Una hoja del escaneo da una o dos páginas de una vez.
    async function dibuja(n, alto) {
      const h = o.caras[n].rota ? -1 : o.caras[n].h, van = h < 0 ? [n] : [n - 1, n, n + 1].filter((i) => o.caras[i] && o.caras[i].h === h);
      const hoja = h < 0 ? null : await o.doc.pinta(h, alto); if (muerta) return;
      for (const i of van) {
        const c = o.caras[i], l = lienzo(alto * o.asp, alto), x = l.getContext('2d'); x.fillStyle = PAPEL; x.fillRect(0, 0, l.width, l.height);
        if (c.rota) { x.fillStyle = '#8a8478'; x.font = `${Math.round(alto * 0.022)}px sans-serif`; x.textAlign = 'center'; x.fillText('No se ha podido leer esta página', l.width / 2, l.height / 2); }
        if (hoja) { // casi de la misma forma: se ajusta; muy distinta (un desplegable): entera, con papel alrededor
          const w = hoja.width * (c.b - c.a), k = w / hoja.height / o.asp; let dw = l.width, dh = l.height; if (k > 1.14) dh = l.height * (1 / k); else if (k < 0.86) dw = l.width * k;
          x.imageSmoothingQuality = 'high'; x.drawImage(hoja, hoja.width * c.a, 0, w, hoja.height, (l.width - dw) / 2, (l.height - dh) / 2, dw, dh);
        }
        const t = new T.CanvasTexture(l); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; subir.push({ i, t, alto });
      }
    }
    return { tex, dibuja, get parada() { return !ocupado && !subir.length; },
      // Qué páginas hacen falta ahora: las que se ven, las siguientes y las anteriores. fino: alto en píxeles de las dos que se miran de cerca (0 = no).
      // vuelos: las hojas que se están pasando, para no soltar lo que llevan dibujado.
      pide(pos, fino, vuelos = []) {
        const vuela = (i) => vuelos.some((v) => i === 2 * v.a - 1 || i === 2 * v.a || i === 2 * v.b + 1 || i === 2 * v.b + 2);
        const c = 2 * pos, quiero = [c, c - 1, c + 1, c + 2, c + 3, c + 4, c - 2, c - 3, c - 4, c - 5].filter((i) => i >= 0 && i < o.caras.length);
        for (const [i, t] of tex) if (i && Math.abs(i - c) > (t.alto > o.alto * 1.3 ? 4 : 8) && !vuela(i)) { // las de cerca pesan mucho más
          t.t.dispose(); tex.delete(i); }
        if (ocupado || subir.length) return;
        const falta = quiero.find((i) => !tex.has(i)), mejor = fino ? [c - 1, c].find((i) => tex.has(i) && tex.get(i).alto < fino * 0.98 && o.caras[i].h >= 0 && !o.caras[i].rota) : undefined;
        const n = falta !== undefined && (Math.abs(falta - c) < 2 || mejor === undefined) ? falta : mejor; if (n === undefined) return;
        ocupado = true; dibuja(n, n === falta ? o.alto : Math.round(fino)).catch((e) => { console.warn('Página', n, e); if (!muerta && !tex.has(n)) o.caras[n] = { ...o.caras[n], rota: true }; }).finally(() => { ocupado = false; });
      },
      // A la gráfica, una por fotograma, para que no dé tirones al pasar de página.
      sube() { const s = subir.shift(); if (!s) return false; r.initTexture(s.t); const v = tex.get(s.i); tex.set(s.i, s); if (v) v.t.dispose(); return true; },
      imagen(i) { const t = tex.get(i) || subir.find((x) => x.i === i); return t ? t.t.image : null; },
      tira() { muerta = true; for (const s of [...tex.values(), ...subir]) s.t.dispose(); tex.clear(); subir.length = 0; } };
  }

  // ---------- El objeto ----------
  let hechas = null;
  function pinturas(T) {
    if (hechas) return hechas; const hace = (c) => { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
    const c = lienzo(4, 4), x = c.getContext('2d'); x.fillStyle = PAPEL; x.fillRect(0, 0, 4, 4);
    const q = lienzo(4, 32), y = q.getContext('2d'); for (let i = 0; i < 32; i++) { y.fillStyle = i % 4 < 1 ? '#a9a499' : i % 4 < 2 ? '#d8d3c7' : '#f3f0e8'; y.fillRect(0, i, 4, 1); }
    return (hechas = { blanco: hace(c), cantos: hace(q) });
  }
  // Lomo de hojas (lo que queda a cada lado): la página de arriba y los cantos.
  function monton(T, lado, pw) {
    const n = N + 1, pos = new Float32Array((n * 2 + n * 4 + 4) * 3), col = new Float32Array(pos.length).fill(1), uv = new Float32Array((n * 6 + 4) * 2), idx = [], can = [];
    for (let i = 0; i < n; i++) { const u = i / N, x = lado > 0 ? u : 1 - u; uv.set([x, 1, x, 0], i * 4); uv.set([u, 1, u, 0, u, 1, u, 0], (n * 2 + i * 4) * 2); }
    uv.set([0, 1, 0, 0, 1, 1, 1, 0], n * 6 * 2);
    const cara = (l, a, b, c, d) => (lado > 0 ? l.push(a, b, c, b, d, c) : l.push(a, c, b, b, c, d)); // a arriba-dentro, b abajo-dentro, c arriba-fuera, d abajo-fuera
    for (let i = 0; i < N; i++) { cara(idx, i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 3); const k = n * 2 + i * 4; can.push(k, k + 4, k + 1, k + 1, k + 4, k + 5, k + 2, k + 3, k + 6, k + 3, k + 7, k + 6); }
    const e = n * 6; can.push(e, e + 1, e + 2, e + 1, e + 3, e + 2);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex([...can, ...idx]); g.addGroup(0, can.length, 1); g.addGroup(can.length, idx.length, 0); // los cantos, debajo
    const m = new T.Mesh(g, [papel(T), papel(T, pinturas(T).cantos)]); m.material[1].side = T.DoubleSide; for (const x of m.material) x.depthWrite = false; // las hojas que se pasan van siempre por encima
    m.frustumCulled = false; m.renderOrder = 61; return Object.assign(m, { lado, pw });
  }
  // «transparent» solo para que se dibujen después de la sombra que oscurece lo de detrás.
  const papel = (T, map) => new T.MeshBasicMaterial({ map: map || pinturas(T).blanco, vertexColors: true, toneMapped: false, transparent: true });
  // La hoja que se está pasando: dos caras sobre los mismos puntos.
  function hoja(T) {
    const n = (N + 1) * (FILAS + 1), pos = new T.BufferAttribute(new Float32Array(n * 3), 3), grupo = new T.Group();
    grupo.caras = [1, -1].map((s) => {
      const g = new T.BufferGeometry(), uv = new Float32Array(n * 2), idx = [];
      for (let j = 0; j <= FILAS; j++) for (let i = 0; i <= N; i++) uv.set([s > 0 ? i / N : 1 - i / N, 1 - j / FILAS], (j * (N + 1) + i) * 2);
      for (let j = 0; j < FILAS; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; if (s > 0) idx.push(a, b, a + 1, b, b + 1, a + 1); else idx.push(a, a + 1, b, b, a + 1, b + 1); }
      g.setAttribute('position', pos); g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = new T.Mesh(g, papel(T)); m.frustumCulled = false; m.renderOrder = 62; grupo.add(m); return m;
    });
    grupo.pos = pos; return grupo;
  }

  // Alto de la página en reposo a «u» del centro: h = lo que abulta su montón; abierto (0-1), la curva hacia el centro.
  const reposo = (u, h, ab, pw) => { const e = Math.exp(-u / 8); return lerp(h, h * (1 - e), ab) + 4.5 * ab * (1 - e) * (1 - 0.75 * (u / pw) ** 2); };
  // Luz: viene de arriba a la izquierda. nx, nz: hacia dónde mira la cara.
  const luz = (nx, nz) => lim(1 + 0.62 * (-0.42 * nx + 0.907 * nz - 0.907), 0.34, 1);

  function pintaMonton(m, h, ab, sombra, visible) {
    m.visible = visible; if (!visible) return; const { pw, lado } = m, p = m.geometry.attributes.position, c = m.geometry.attributes.color, n = N + 1, y = ALTO / 2;
    for (let i = 0; i < n; i++) {
      const u = (i / N) * pw, z = reposo(u, h, ab, pw), d = (reposo(u + 0.5, h, ab, pw) - reposo(Math.max(0, u - 0.5), h, ab, pw)) / (u < 0.5 ? 0.5 + u : 1), q = Math.hypot(d, 1), x = lado * u;
      const k = luz((-lado * d) / q, 1 / q) * (1 - 0.34 * ab * Math.exp(-u / 9)) * (1 - sombra(u));
      p.setXYZ(i * 2, x, y, z); p.setXYZ(i * 2 + 1, x, -y, z); c.setXYZ(i * 2, k, k, k); c.setXYZ(i * 2 + 1, k, k, k);
      const b = n * 2 + i * 4; p.setXYZ(b, x, y, z); p.setXYZ(b + 1, x, y, 0); p.setXYZ(b + 2, x, -y, z); p.setXYZ(b + 3, x, -y, 0); for (let j = 0; j < 4; j++) c.setXYZ(b + j, 0.62, 0.62, 0.62);
    }
    const b = n * 6, z = reposo(pw, h, ab, pw); [[y, z], [-y, z], [y, 0], [-y, 0]].forEach(([yy, zz], j) => { p.setXYZ(b + j, lado * pw, yy, zz); c.setXYZ(b + j, 0.7, 0.7, 0.7); });
    p.needsUpdate = c.needsUpdate = true;
  }
  // p: 0 = a la derecha, 1 = a la izquierda. El borde de fuera va por delante del centro, y la esquina de abajo un poco antes.
  // Cada trozo de la hoja se apoya en el montón que tiene debajo (el derecho mientras no se ha levantado, el izquierdo al caer): si toda la
  // hoja cambiara de altura a la vez, el montón la atravesaría y se vería otra página. sobre: [derecha, izquierda], cuántas hojas de las que
  // se están pasando lleva debajo, para que dos casi planas no caigan a la misma altura y parpadeen.
  const HOLGURA = 0.35;
  function pintaHoja(o, p, hi, hd, ab, pw, sobre = [0, 0]) {
    const ds = pw / N, pos = o.pos, [c1, c2] = o.caras.map((m) => m.geometry.attributes.color); let punta = 0;
    for (let j = 0; j <= FILAS; j++) {
      let x = 0, z = 0; const y = ALTO / 2 - (j / FILAS) * ALTO, atras = 0.1 * (1 - j / FILAS), fila = lim(p * (1 + 0.1) - atras, 0, 1);
      for (let i = 0; i <= N; i++) {
        const u = i / N, a = Math.PI * suave(fila * 1.45 - 0.45 * (1 - u)), k = j * (N + 1) + i; if (i) { x += Math.cos(a) * ds; z += Math.sin(a) * ds; }
        const w = Math.abs(x), q = (1 - Math.cos(a)) / 2, ed = reposo(w, hd, ab, pw) + HOLGURA * sobre[0], ei = reposo(w, hi, ab, pw) + HOLGURA * sobre[1], d = 1, der = reposo(w + d, hd, ab, pw) - reposo(w, hd, ab, pw), izq = reposo(w + d, hi, ab, pw) - reposo(w, hi, ab, pw);
        const b = a + lerp(der, -izq, q) * (1 - Math.sin(a)), nx = -Math.sin(b), nz = Math.cos(b), oc = 1 - 0.34 * ab * Math.exp(-w / 9) * (1 - Math.sin(a) * 0.6);
        pos.setXYZ(k, x, y, Math.max(z + lerp(ed, ei, q), x < 0 ? ei : ed) + 0.06); const f = luz(nx, nz) * oc, t = luz(-nx, -nz) * oc; c1.setXYZ(k, f, f, f); c2.setXYZ(k, t, t, t);
      }
      if (j === FILAS >> 1) punta = x;
    }
    pos.needsUpdate = c1.needsUpdate = c2.needsUpdate = true; return punta;
  }

  // o: { caras, asp }, F: su fuente, grosor: lo que puede abultar.
  function cuerpo(T, o, F, grosor = 5) {
    const pw = ALTO * o.asp, L = o.caras.length / 2, g = new T.Group(), izq = monton(T, -1, pw), der = monton(T, 1, pw), hojas = [], grueso = lim(L * 0.16, 1, grosor); g.add(izq, der);
    let vuelos = [], ab = 0;
    const mapa = (m, i) => { const t = F.tex.get(i), x = (t && t.t) || pinturas(T).blanco; if (m.map !== x) { m.map = x; return true; } return false; };
    const C = { g, pw, L, pos: 0, off: -pw / 2, get vuelos() { return vuelos; },
      materiales: () => [izq, der, ...hojas.flatMap((h) => h.caras)].flatMap((m) => m.material),
      // Abrirlo por un sitio sin pasar las hojas.
      abre(pos) { C.pos = lim(pos, 0, L); vuelos = []; C.off = C.pos === 0 ? -pw / 2 : C.pos === L ? pw / 2 : 0; ab = C.pos > 0 && C.pos < L ? 1 : 0; },
      // Un vuelo lleva de la hoja a hasta la b (varias juntas al saltar o al cerrar). dir: 1 hacia delante, -1 hacia atrás.
      // Devuelve false si no hay más. todo: que no se quede a medias aunque haya muchas en el aire (al cerrar).
      pasa(d, todo) {
        const v = vuelos;
        if (d > 0) {
          if (C.pos >= L) return false; const w = v.find((x) => x.a <= C.pos && x.b >= C.pos);
          if (w) { w.dir = 1; C.pos = w.b + 1; } else { if (v.length > 4) return true; const b = Math.min(L, C.pos + d) - 1; v.push({ a: C.pos, b, q: 0, dir: 1 }); C.pos = b + 1; }
        } else {
          if (C.pos <= 0) return false; const w = v.find((x) => x.a <= C.pos - 1 && x.b >= C.pos - 1);
          if (w) { w.dir = -1; C.pos = w.a; if (todo && C.pos) return C.pasa(-C.pos, true); } else { if (v.length > 4 && !todo) return true; const a = Math.max(0, C.pos + d); v.push({ a, b: C.pos - 1, q: 1, dir: -1 }); C.pos = a; }
        }
        v.sort((x, y) => x.a - y.a); return true;
      },
      // Un fotograma. ya: sin animación. Devuelve true si algo ha cambiado.
      paso(dt, ya) {
        const kk = ya ? 1 : 1 - Math.exp(-dt * 9), antes = vuelos.length, ab0 = ab, off0 = C.off;
        for (const v of vuelos) v.q = ya ? (v.dir > 0 ? 1 : 0) : lim(v.q + (dt * v.dir) / 0.62, 0, 1);
        vuelos = vuelos.filter((v) => !(v.dir > 0 ? v.q >= 1 : v.q <= 0));
        const v = vuelos, a = v.length ? v[0].a : C.pos, b = v.length ? v[v.length - 1].b + 1 : C.pos, hi = (grueso * a) / L, hd = (grueso * (L - b)) / L;
        const abA = C.pos > 0 && C.pos < L ? 1 : 0, offA = C.pos === 0 ? -pw / 2 : C.pos === L ? pw / 2 : 0;
        ab += (abA - ab) * kk; if (Math.abs(abA - ab) < 0.001) ab = abA; C.off += (offA - C.off) * (ya ? 1 : 1 - Math.exp(-dt * 6.5)); if (Math.abs(offA - C.off) < 0.02) C.off = offA; g.position.x = C.off;
        while (hojas.length < v.length) { const h = hoja(T); g.add(h); hojas.push(h); }
        let si = 0, sd = 0, ti = 1, td = 1, nuevo = false;
        hojas.forEach((h, i) => { const w = v[i]; h.visible = !!w; if (!w) return; mapa(h.caras[0].material, 2 * w.a); mapa(h.caras[1].material, 2 * w.b + 1); const x = pintaHoja(h, suave(w.q), hi, hd, ab, pw, [v.length - 1 - i, i]), f = Math.sin(Math.PI * w.q) * 0.42; if (x >= 0) { if (f > sd) { sd = f; td = x; } } else if (f > si) { si = f; ti = -x; } });
        const sombra = (f, t) => (u) => (f ? f * (1 - suave((u - t * 0.55) / (t * 0.75 + 14))) : 0);
        if (mapa(izq.material[0], 2 * a - 1)) nuevo = true; if (mapa(der.material[0], 2 * b)) nuevo = true;
        const mueve = antes > 0 || ab !== ab0 || C.off !== off0 || nuevo || !C.hecho; C.hecho = true;
        if (mueve) { pintaMonton(izq, hi, ab, sombra(si, ti), a > 0); pintaMonton(der, hd, ab, sombra(sd, td), b < L); } return mueve;
      },
      tira() { for (const m of [izq, der, ...hojas.flatMap((h) => h.caras)]) { m.geometry.dispose(); for (const x of [m.material].flat()) x.dispose(); } } };
    return C;
  }

  window.RelicarioLibrito = { ALTO, lienzo, deImagenes, dePdf, conUltima, reparte, fuente, cuerpo };
})();
