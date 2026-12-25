// relicario 3.14.0 — El manual en la mano: con la caja abierta en la estantería (estanteria3d.js), el manual sale de su sitio (de la
// tapa en las de plástico, de dentro en las de cartón), viene hacia ti y se pasan sus páginas como en un librito.
//
//  · Es el mismo manual de la pestaña «Manual» de la ficha: PDF de ScreenScraper o imágenes de tu biblioteca.
//  · Muchos escaneos traen las páginas de dos en dos, y algunos la portada sola o con media hoja en negro: «reparte» los deja en
//    páginas sueltas y en orden. Si alguna vez se equivoca, X lo cambia y se recuerda para ese juego (usuario/manuales3d.json).
//  · Solo se dibujan las páginas de alrededor; al acercarte, las dos que miras se repiten con más nitidez.
//
// Medidas del librito: 170 de alto, sea cual sea el de verdad; el tamaño real solo cuenta mientras está en la caja.
(() => {
  const B = window.Boxshelf, api = window.boxshelf || {};
  if (!B) return;
  const ALTO = 170, N = 28, FILAS = 6, PAPEL = '#f1eee6';
  const quieto = () => document.documentElement.classList.contains('reduce-motion');
  const lim = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
  const suave = (x) => { x = lim(x, 0, 1); return x * x * (3 - 2 * x); };
  const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  // ---------- El archivo: hojas del escaneo → páginas del librito ----------
  async function documento(g) {
    if (g.manualPages.length) {
      const L = g.manualPages, foto = async (i) => createImageBitmap(await (await fetch(L[i])).blob());
      const mide = async (i) => { const b = await foto(i), r = b.width / b.height; b.close(); return r; };
      const n = L.length, r = Array(n).fill(0); for (const i of new Set([0, Math.min(1, n - 1), n - 1])) r[i] = await mide(i);
      for (let i = 0; i < n; i++) if (!r[i]) r[i] = r[1];
      return { n, ratios: r, async pinta(i, alto) { const b = await foto(i), c = lienzo((alto * b.width) / b.height, alto), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, c.width, c.height); b.close(); return c; } };
    }
    const doc = await B.pdf(g.manualUrl), n = doc.numPages, ratios = [];
    for (let i = 0; i < n; i++) { const v = (await doc.getPage(i + 1)).getViewport({ scale: 1 }); ratios.push(v.width / v.height); }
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
  // Devuelve { caras: [{ h (hoja del escaneo, -1 = en blanco), a, b }], asp, cabe (hay hojas que podrían ser dobles), dobles }.
  async function reparte(doc, plat, fuerza, alto = 900) {
    const R = doc.ratios, min = Math.min(...R), max = Math.max(...R), mezcla = max / min > 1.6;
    const corte = mezcla ? min * 1.5 : suelta(plat) * Math.SQRT2, dobles = fuerza ? fuerza === 'doble' : max > corte;
    const doble = R.map((r) => dobles && (mezcla ? r > min * 1.5 : true)), caras = [], ult = doc.n - 1; let cola = null;
    for (let i = 0; i < doc.n; i++) {
      if (!doble[i]) { caras.push({ h: i, a: 0, b: 1 }); continue; }
      const u = !mezcla && (i === 0 || (i === ult && !cola)) ? await hueco(doc, i, alto) : null;
      if (u) caras.push({ h: i, a: u[0], b: u[1] });
      else if (i === 0) { caras.push({ h: 0, a: 0.5, b: 1 }); cola = { h: 0, a: 0, b: 0.5 }; } // contraportada y portada en la misma hoja
      else caras.push({ h: i, a: 0, b: 0.5 }, { h: i, a: 0.5, b: 1 });
    }
    if ((caras.length + (cola ? 1 : 0)) % 2) caras.push({ h: -1 }); if (cola) caras.push(cola);
    const as = caras.filter((c) => c.h >= 0).map((c) => R[c.h] * (c.b - c.a)).sort((x, y) => x - y);
    return { caras, asp: lim(as[as.length >> 1], 0.4, 1.8), cabe: max > 1.02, dobles };
  }

  // ---------- El librito ----------
  let P = null; // el preparado: { g, doc, caras, asp, tex: Map(cara → { t, alto }), … }
  let S = null; // el que está fuera de la caja
  let blanco = null, cantos = null, ajustes = null;
  const tiene = (g) => !!(g && ((g.manualPages && g.manualPages.length) || g.manualUrl));
  const clave = (g) => g.id + '|' + (g.manualUrl || g.manualPages[0]);
  const vale = (p) => p === P && !p.muerto;

  function prepara(V, f, g) {
    if (!tiene(g)) return Promise.resolve(null);
    if (P && P.clave === clave(g) && !P.fallo) return P.listo;
    olvida(); const p = (P = { g, V, clave: clave(g), tex: new Map(), cola: [], subir: [] });
    p.listo = (async () => {
      try {
        if (!ajustes) ajustes = (await B.store.get('manuales3d').catch(() => null)) || {};
        p.alto = altoDe(V); p.doc = conUltima(await documento(g)); Object.assign(p, await reparte(p.doc, g.platform, ajustes[g.id], p.alto));
        if (!vale(p)) return null;
        await dibuja(p, 0, p.alto); return vale(p) ? p : null;
      } catch (e) { console.error('Manual:', e); p.fallo = true; return null; }
    })();
    return p.listo;
  }
  function olvida() { if (!P) return; P.muerto = true; for (const t of P.tex.values()) t.t.dispose(); P = null; }
  const altoDe = (V) => lim(Math.round(V.r.getDrawingBufferSize(new V.T.Vector2()).y * 0.95), 700, 1600);

  // Una hoja del escaneo da una o dos páginas de una vez.
  async function dibuja(p, n, alto) {
    const h = p.caras[n].h, van = p.caras.map((c, i) => [c, i]).filter(([c, i]) => c.h === h && (i === n || Math.abs(i - n) === 1));
    const hoja = h < 0 ? null : await p.doc.pinta(h, alto); if (!vale(p)) return;
    for (const [c, i] of van) {
      const o = lienzo(alto * p.asp, alto), x = o.getContext('2d'); x.fillStyle = PAPEL; x.fillRect(0, 0, o.width, o.height);
      if (hoja) { // casi de la misma forma: se ajusta; muy distinta (un desplegable): entera, con papel alrededor
        const w = hoja.width * (c.b - c.a), k = w / hoja.height / p.asp; let dw = o.width, dh = o.height; if (k > 1.14) dh = o.height * (1 / k); else if (k < 0.86) dw = o.width * k;
        x.imageSmoothingQuality = 'high'; x.drawImage(hoja, hoja.width * c.a, 0, w, hoja.height, (o.width - dw) / 2, (o.height - dh) / 2, dw, dh);
      }
      const T = p.V.T, t = new T.CanvasTexture(o); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; p.subir.push({ i, t, alto });
    }
  }
  // Qué páginas hacen falta ahora: las que se ven, las siguientes y las anteriores. De una en una.
  function pide(p, pos, cerca) {
    const c = 2 * pos, quiero = [c, c - 1, c + 1, c + 2, c - 2, c - 3, c + 3, c + 4, c - 4, c - 5].filter((i) => i >= 0 && i < p.caras.length);
    for (const [i, t] of p.tex) if (i && Math.abs(i - c) > 11) { t.t.dispose(); p.tex.delete(i); }
    if (p.ocupado || p.subir.length) return;
    const fino = cerca ? Math.min(2600, p.alto * 1.9) : 0, falta = quiero.find((i) => !p.tex.has(i)), mejor = fino ? [c - 1, c].find((i) => p.tex.has(i) && p.tex.get(i).alto < fino * 0.98) : undefined;
    const n = falta !== undefined && (Math.abs(falta - c) < 2 || mejor === undefined) ? falta : mejor; if (n === undefined) return;
    p.ocupado = true; dibuja(p, n, n === falta ? p.alto : Math.round(fino)).catch((e) => { console.warn('Manual, página', n, e); if (vale(p) && !p.tex.has(n)) p.caras[n] = { h: -1 }; }).finally(() => { p.ocupado = false; });
  }
  // A la gráfica, una por fotograma, para que no dé tirones al pasar de página.
  function sube(p) { const s = p.subir.shift(); if (!s) return false; p.V.r.initTexture(s.t); const v = p.tex.get(s.i); p.tex.set(s.i, s); if (v) v.t.dispose(); return true; }

  // Lomo de hojas (lo que queda a cada lado): la página de arriba y los cantos.
  function monton(T, lado, pw) {
    const n = N + 1, pos = new Float32Array((n * 2 + n * 4 + 4) * 3), col = new Float32Array(pos.length).fill(1), uv = new Float32Array((n * 6 + 4) * 2), idx = [], can = [];
    for (let i = 0; i < n; i++) { const u = i / N, x = lado > 0 ? u : 1 - u; uv.set([x, 1, x, 0], i * 4); uv.set([u, 1, u, 0, u, 1, u, 0], (n * 2 + i * 4) * 2); }
    uv.set([0, 1, 0, 0, 1, 1, 1, 0], n * 6 * 2);
    const cara = (l, a, b, c, d) => (lado > 0 ? l.push(a, b, c, b, d, c) : l.push(a, c, b, b, c, d)); // a arriba-dentro, b abajo-dentro, c arriba-fuera, d abajo-fuera
    for (let i = 0; i < N; i++) { cara(idx, i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 3); const k = n * 2 + i * 4; can.push(k, k + 4, k + 1, k + 1, k + 4, k + 5, k + 2, k + 3, k + 6, k + 3, k + 7, k + 6); }
    const e = n * 6; can.push(e, e + 1, e + 2, e + 1, e + 3, e + 2);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex([...idx, ...can]); g.addGroup(0, idx.length, 0); g.addGroup(idx.length, can.length, 1);
    const m = new T.Mesh(g, [papel(T), papel(T, cantos)]); m.material[1].side = T.DoubleSide; m.frustumCulled = false; m.renderOrder = 61; return Object.assign(m, { lado, pw });
  }
  // «transparent» solo para que se dibujen después de la sombra que oscurece lo de detrás.
  const papel = (T, map) => new T.MeshBasicMaterial({ map: map || blanco, vertexColors: true, toneMapped: false, transparent: true });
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
  function pintaHoja(o, p, hi, hd, ab, pw) {
    const ds = pw / N, pos = o.pos, [c1, c2] = o.caras.map((m) => m.geometry.attributes.color); let punta = 0;
    for (let j = 0; j <= FILAS; j++) {
      let x = 0, z = 0; const y = ALTO / 2 - (j / FILAS) * ALTO, atras = 0.1 * (1 - j / FILAS), fila = lim(p * (1 + 0.1) - atras, 0, 1);
      for (let i = 0; i <= N; i++) {
        const u = i / N, a = Math.PI * suave(fila * 1.45 - 0.45 * (1 - u)), k = j * (N + 1) + i; if (i) { x += Math.cos(a) * ds; z += Math.sin(a) * ds; }
        const w = Math.abs(x), q = p, e = lerp(reposo(w, hd, ab, pw), reposo(w, hi, ab, pw), q), d = 1, der = reposo(w + d, hd, ab, pw) - reposo(w, hd, ab, pw), izq = reposo(w + d, hi, ab, pw) - reposo(w, hi, ab, pw);
        const b = a + lerp(der, -izq, q) * (1 - Math.sin(a)), nx = -Math.sin(b), nz = Math.cos(b), oc = 1 - 0.34 * ab * Math.exp(-w / 9) * (1 - Math.sin(a) * 0.6);
        pos.setXYZ(k, x, y, z + e + 0.06); const f = luz(nx, nz) * oc, t = luz(-nx, -nz) * oc; c1.setXYZ(k, f, f, f); c2.setXYZ(k, t, t, t);
      }
      if (j === FILAS >> 1) punta = x;
    }
    pos.needsUpdate = c1.needsUpdate = c2.needsUpdate = true; return punta;
  }

  // ---------- Sacarlo y guardarlo ----------
  // de: { malla, mas } (el que ya se ve en la tapa: se esconde mientras está fuera) o { caja, W, H, D, land } (la de cartón: sale de dentro).
  async function saca(V, f, g, de, pantalla, alSalir) {
    if (S) return true; const espera = { V, g, f, fase: 'espera', pantalla }; S = espera;
    const avisa = setTimeout(() => { if (S === espera) B.toast('Abriendo el manual…'); }, 700), p = await prepara(V, f, g); clearTimeout(avisa);
    if (S !== espera) return true; if (!p || !p.caras.length) { S = null; B.hints(); return false; }
    const { T } = V; while (p.subir.length) sube(p);
    if (!blanco) {
      const c = lienzo(4, 4), x = c.getContext('2d'); x.fillStyle = PAPEL; x.fillRect(0, 0, 4, 4); blanco = new T.CanvasTexture(c); blanco.colorSpace = T.SRGBColorSpace;
      const q = lienzo(4, 32), y = q.getContext('2d'); for (let i = 0; i < 32; i++) { y.fillStyle = i % 4 < 1 ? '#a9a499' : i % 4 < 2 ? '#d8d3c7' : '#f3f0e8'; y.fillRect(0, i, 4, 1); } cantos = new T.CanvasTexture(q); cantos.colorSpace = T.SRGBColorSpace;
    }
    const raiz = new T.Group(), libro = new T.Group(), pw = ALTO * p.asp; raiz.add(libro);
    const velo = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: 0x040507, transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false })); velo.renderOrder = 60; velo.frustumCulled = false;
    V.sc.add(raiz, velo);
    const s = (S = { V, g, f, p, de, pantalla, alSalir, raiz, libro, velo, pw, L: p.caras.length / 2, pos: 0, vuelos: [], hojas: [], k: 0, dir: 1, fase: 'sale', off: -pw / 2, ab: 0, z: 0, tz: 0, px: 0, py: 0, tx: 0, ty: 0, gx: 0, gy: 0,
      izq: monton(T, -1, pw), der: monton(T, 1, pw), A: new T.Vector3(), Z: new T.Vector3(), qa: new T.Quaternion(), qz: new T.Quaternion(), e: new T.Euler(), v: new T.Vector3() });
    libro.add(s.izq, s.der); s.grueso = lim(s.L * 0.16, 1, 5); if (!de.malla) { const r = de.land && p.asp < 1, an = (r ? de.H : de.W) - 8, al = (r ? de.W : de.H) - 8; s.rollo = r ? -Math.PI / 2 : 0; s.real = Math.min(al, an / p.asp); } else s.real = de.real(p.asp);
    if (de.malla) for (const m of [de.malla, ...(de.mas || [])]) m.visible = false;
    pantalla.classList.add('e3-leyendo'); let n = pantalla.querySelector('.m3-n'); if (!n) { n = document.createElement('p'); n.className = 'm3-n'; pantalla.appendChild(n); } s.n = n; cuenta(); B.play('papel'); B.hints(); return true;
  }
  function guarda() {
    if (!S || S.fase !== 'lee') return; const s = S; s.fase = 'cierra'; if (s.pos) pasa(-s.pos); else B.play('papel'); B.hints();
  }
  function fin() {
    const s = S; if (!s) return; S = null; if (s.fase === 'espera') return;
    s.V.sc.remove(s.raiz, s.velo); for (const m of [s.izq, s.der, s.velo, ...s.hojas.flatMap((h) => h.caras)]) { m.geometry.dispose(); for (const x of [m.material].flat()) x.dispose(); }
    if (s.de.malla) for (const m of [s.de.malla, ...(s.de.mas || [])]) m.visible = true;
    s.pantalla.classList.remove('e3-leyendo', 'e3-cerca'); if (s.alSalir) s.alSalir(); B.hints();
  }
  function corta() { fin(); olvida(); }

  // ---------- Pasar páginas ----------
  // Un vuelo lleva de la hoja a hasta la b (varias juntas al saltar o al cerrar). dir: 1 hacia delante, -1 hacia atrás.
  function pasa(d) {
    const s = S; if (!s || !d) return false; const v = s.vuelos;
    if (d > 0) {
      if (s.pos >= s.L) return false; const w = v.find((x) => x.a <= s.pos && x.b >= s.pos);
      if (w) { w.dir = 1; s.pos = w.b + 1; } else { if (v.length > 4) return true; const b = Math.min(s.L, s.pos + d) - 1; v.push({ a: s.pos, b, q: 0, dir: 1 }); s.pos = b + 1; }
    } else {
      if (s.pos <= 0) return false; const w = v.find((x) => x.a <= s.pos - 1 && x.b >= s.pos - 1);
      if (w) { w.dir = -1; s.pos = w.a; if (s.fase === 'cierra' && s.pos) return pasa(-s.pos); } else { if (v.length > 4 && s.fase !== 'cierra') return true; const a = Math.max(0, s.pos + d); v.push({ a, b: s.pos - 1, q: 1, dir: -1 }); s.pos = a; }
    }
    v.sort((x, y) => x.a - y.a); B.play('papel'); cuenta(); B.hints(); return true;
  }
  function cuenta() {
    const s = S; if (!s || !s.n) return; const t = s.p.caras.length, a = 2 * s.pos, l = [a, a + 1].filter((x) => x > 0 && x <= t);
    s.n.textContent = s.pos === 0 ? 'Portada' : s.pos === s.L ? 'Contraportada' : `Páginas ${l.join(' y ')} de ${t}`;
  }
  const mapa = (s, m, i) => { const t = s.p.tex.get(i), x = (t && t.t) || blanco; if (m.map !== x) m.map = x; };

  // Un fotograma: lo llama la estantería cuando ya ha colocado sus cajas y su cámara.
  function paso(dt) {
    const s = S; if (!s || s.fase === 'espera') return; const { V, p, pw } = s, { T } = V, cam = V.cam, ya = quieto(), kk = ya ? 1 : 1 - Math.exp(-dt * 9);
    if (!sube(p)) pide(p, s.pos, s.tz > 0);
    // Hojas que se están pasando.
    for (const v of s.vuelos) v.q = ya ? (v.dir > 0 ? 1 : 0) : lim(v.q + (dt * v.dir) / 0.62, 0, 1);
    s.vuelos = s.vuelos.filter((v) => !(v.dir > 0 ? v.q >= 1 : v.q <= 0));
    const v = s.vuelos, a = v.length ? v[0].a : s.pos, b = v.length ? v[v.length - 1].b + 1 : s.pos, hi = (s.grueso * a) / s.L, hd = (s.grueso * (s.L - b)) / s.L;
    s.ab += ((s.pos > 0 && s.pos < s.L ? 1 : 0) - s.ab) * kk; s.off += ((s.pos === 0 ? -pw / 2 : s.pos === s.L ? pw / 2 : 0) - s.off) * (ya ? 1 : 1 - Math.exp(-dt * 6.5)); s.libro.position.x = s.off;
    while (s.hojas.length < v.length) { const h = hoja(T); s.libro.add(h); s.hojas.push(h); }
    let si = 0, sd = 0, ti = 1, td = 1;
    s.hojas.forEach((h, i) => { const w = v[i]; h.visible = !!w; if (!w) return; mapa(s, h.caras[0].material, 2 * w.a); mapa(s, h.caras[1].material, 2 * w.b + 1); const x = pintaHoja(h, suave(w.q), hi, hd, s.ab, pw), f = Math.sin(Math.PI * w.q) * 0.42; if (x >= 0) { if (f > sd) { sd = f; td = x; } } else if (f > si) { si = f; ti = -x; } });
    const sombra = (f, t) => (u) => (f ? f * (1 - suave((u - t * 0.55) / (t * 0.75 + 14))) : 0);
    mapa(s, s.izq.material[0], 2 * a - 1); mapa(s, s.der.material[0], 2 * b); pintaMonton(s.izq, hi, s.ab, sombra(si, ti), a > 0); pintaMonton(s.der, hd, s.ab, sombra(sd, td), b < s.L);
    // De la caja a tus manos.
    if (s.fase === 'cierra' && (!v.length || v[0].q < 0.4)) { s.fase = 'vuelve'; s.dir = -1; }
    s.k = ya ? (s.dir > 0 ? 1 : 0) : lim(s.k + (dt * s.dir) / 1.15, 0, 1); if (s.fase === 'sale' && s.k >= 1) { s.fase = 'lee'; B.hints(); }
    const c = s.de.malla || s.de.caja, k1 = suave(s.k / 0.34), k2 = suave((s.k - 0.24) / 0.76); c.updateWorldMatrix(true, false);
    if (s.de.malla) s.v.set(-5 * k1, 0, 24 * k1); else if (s.de.land) s.v.set(s.de.W * 0.95 * k1, 0, 0); else s.v.set(0, s.de.H * 0.95 * k1, 0);
    c.matrixWorld.decompose(s.A, s.qa, s.Z); s.A.copy(s.v.applyMatrix4(c.matrixWorld)); if (s.rollo) s.qa.multiply(s.qz.setFromEuler(s.e.set(0, 0, s.rollo)));
    if (s.f.gu && s.de.land) s.f.gu.position.z -= 110 * suave(s.k / 0.3); // el cartucho se echa atrás: el manual sale por delante
    // Dónde se lee: que quepa abierto entre el borde de arriba y las ayudas de abajo.
    const H = s.pantalla.clientHeight || 720, W = s.pantalla.clientWidth || 1280, bajo = 118 / H, alto = 1 - bajo - 0.035, tan = Math.tan((cam.fov * Math.PI) / 360), vis = Math.max(ALTO / alto, (2 * pw) / (0.93 * cam.aspect));
    const st = window.Input && Input.rightStick ? Input.rightStick() : { x: 0, y: 0 }, max = lim((0.94 * vis * cam.aspect) / pw, 1, 2);
    if (s.tz) { s.tx = lim(s.tx + st.x * dt * 220, -1.02 * pw, 1.02 * pw); s.ty = lim(s.ty - st.y * dt * 190, -ALTO * 0.3, ALTO * 0.3); if (s.pos === 0) s.tx = lim(s.tx, pw * 0.2, pw * 0.8); if (s.pos === s.L) s.tx = lim(s.tx, -pw * 0.8, -pw * 0.2); } else if (!s.arrastra) { s.gx = lerp(s.gx, st.x * 0.5, kk); s.gy = lerp(s.gy, st.y * 0.4, kk); }
    s.z += (s.tz - s.z) * kk; s.px += (s.tx - s.px) * kk; s.py += (s.ty - s.py) * kk;
    const lupa = lerp(1, max, s.z), cabe = Math.min(1, (900 * tan) / vis), dist = (cabe * vis) / lupa / 2 / tan, cy = ((bajo - 0.035) / 2) * (vis / lupa) * cabe; // muy ancho: más pequeño, no más lejos, que se metería en la caja
    s.v.set(-(s.px + s.off) * s.z * cabe, cy - s.py * s.z * cabe, -dist).applyQuaternion(cam.quaternion).add(cam.position);
    s.qz.setFromEuler(s.e.set(lerp(-0.1, -0.03, s.z) + s.gy * (1 - s.z), s.gx * (1 - s.z), 0)).premultiply(cam.quaternion);
    s.raiz.position.copy(s.A).lerp(s.v, k2); s.raiz.quaternion.copy(s.qa).slerp(s.qz, k2); s.raiz.scale.setScalar(lerp(s.real / ALTO, cabe, k2));
    const br = lerp(0.72, 1, k2); for (const m of [s.izq, s.der, ...s.hojas.flatMap((h) => h.caras)]) for (const x of [m.material].flat()) x.color.setScalar(br);
    // La sombra que apaga lo de detrás.
    const dv = 1200; s.velo.material.opacity = 0.7 * k2; s.velo.quaternion.copy(cam.quaternion); s.velo.position.set(0, 0, -dv).applyQuaternion(cam.quaternion).add(cam.position); s.velo.scale.set(2.4 * dv * tan * cam.aspect, 2.4 * dv * tan, 1);
    if (s.fase === 'vuelve' && s.k <= 0) fin();
  }

  // ---------- Mando, teclado y ratón ----------
  function lupa(lado) {
    const s = S; if (s.tz) { s.tz = 0; } else { s.tz = 1; s.gx = s.gy = 0; mira(lado || (s.pos === 0 ? 1 : -1), 1); s.px = s.tx; s.py = s.ty; }
    s.pantalla.classList.toggle('e3-cerca', !!s.tz); B.play(s.tz ? 'accept' : 'back'); B.hints();
  }
  const mira = (lado, arriba) => { const s = S; s.tx = (lado * s.pw) / 2; s.ty = arriba * ALTO * 0.26; };
  // De cerca se lee en orden: página de la izquierda, la de la derecha y a la hoja siguiente.
  function lee(d) {
    const s = S; if (!s.tz) return pasa(d); const izq = s.tx < 0;
    if (d > 0 && izq && s.pos < s.L) { mira(1, 1); B.play('move'); return true; } if (d < 0 && !izq && s.pos > 0) { mira(-1, 1); B.play('move'); return true; }
    if (!pasa(d)) return false; mira(s.pos === 0 ? 1 : s.pos === s.L ? -1 : d > 0 ? -1 : 1, 1); return true;
  }
  async function cambia() { // páginas de dos en dos ↔ sueltas
    const s = S, p = s.p; if (!p.cabe || s.cambiando) return; s.cambiando = true; const { V, f, g, de, pantalla, alSalir } = s;
    ajustes[g.id] = p.dobles ? 'simple' : 'doble'; B.store.set('manuales3d', ajustes).catch(() => null); olvida(); await prepara(V, f, g);
    if (S !== s) return; s.alSalir = null; fin(); if (await saca(V, f, g, de, pantalla, alSalir)) { if (S && S.p) { S.k = 1; S.fase = 'lee'; B.hints(); } } else if (alSalir) alSalir();
  }
  function accion(a) {
    const s = S; if (!s) return false; if (['menu', 'profile', 'mute', 'song', 'music', 'musicHold'].includes(a)) return false;
    if (s.fase === 'espera') { if (a === 'back') { fin(); s.pantalla.classList.remove('e3-leyendo'); } return true; } if (s.fase === 'cierra' || s.fase === 'vuelve') return true;
    if (a === 'right' || a === 'next') lee(1); else if (a === 'left' || a === 'prev') lee(-1);
    else if (a === 'pageNext' || a === 'pagePrev') { const d = a === 'pageNext' ? 5 : -5; if (pasa(d) && s.tz) mira(s.pos === 0 ? 1 : -1, 1); }
    else if (a === 'up' || a === 'down') { if (s.tz) s.ty = lim(s.ty + (a === 'up' ? 1 : -1) * ALTO * 0.13, -ALTO * 0.3, ALTO * 0.3); }
    else if (a === 'accept') { if (s.fase === 'lee') lupa(); } else if (a === 'mark') { if (s.fase === 'lee') cambia(); } else if (a === 'back') { if (s.tz) lupa(); else if (s.fase === 'lee') guarda(); else { s.fase = 'vuelve'; s.dir = -1; } }
    return true;
  }
  function hints() {
    const s = S; if (!s || s.fase !== 'lee') return []; const pg = [['◀ ▶', s.tz ? 'Página' : 'Pasar página']];
    return s.tz ? [...pg, ['▲ ▼', 'Mover'], ['B', 'Alejar']] : [...pg, ['LT RT', 'Saltar'], ['A', 'Acercar'], ...(s.p.cabe ? [['X', s.p.dobles ? 'Juntar páginas' : 'Separar páginas']] : []), ['B', 'Guardarlo']];
  }
  // x, y: 0-1 en la pantalla · dx, dy: lo arrastrado, en px.
  const raton = {
    clic(x) { if (S && S.fase === 'lee') { if (S.tz) lupa(); else lee(x > 0.5 ? 1 : -1); } },
    arrastra(dx, dy) { const s = S; if (!s || s.fase !== 'lee') return; if (s.tz) { s.tx = lim(s.tx - dx * 0.16, -1.02 * s.pw, 1.02 * s.pw); s.ty = lim(s.ty + dy * 0.16, -ALTO * 0.3, ALTO * 0.3); } else { s.arrastra = true; s.gx = lim(s.gx + dx * 0.004, -0.7, 0.7); s.gy = lim(s.gy + dy * 0.004, -0.5, 0.5); } },
    suelta() { if (S) S.arrastra = false; },
    rueda(d) { const s = S; if (!s || s.fase !== 'lee') return; if (s.tz) s.ty = lim(s.ty - Math.sign(d) * ALTO * 0.1, -ALTO * 0.3, ALTO * 0.3); else lee(d > 0 ? 1 : -1); },
  };

  // ---------- Buscarlo en ScreenScraper, si no lo tienes ----------
  const sin = new Set(); let claves = false, buscando = null;
  const mirar = () => { if (api.ssReady) api.ssReady().then((v) => { claves = !!v; }).catch(() => null); };
  async function busca(g) {
    if (buscando) return false; buscando = g.id; B.toast('Buscando el manual en ScreenScraper…');
    const r = await api.ssManual({ id: g.id, title: g.title, platform: g.platform, ssId: g.ssId }).catch((e) => ({ ok: false, error: e.message })); buscando = null;
    if (!r.ok) { sin.add(g.id); B.toast(r.error || 'No hay manual de este juego'); return false; } g.manualUrl = r.url; return true;
  }
  setTimeout(mirar, 3000);

  window.RelicarioManual = { tiene, prepara, saca, paso, accion, hints, raton, corta, mirar, busca,
    puedeBuscar: (g) => !!(claves && api.ssManual && g && g.platform !== 'steam' && !tiene(g) && !sin.has(g.id)),
    imagen: (g) => (P && P.clave === clave(g) && (P.tex.get(0) || P.subir.find((x) => x.i === 0) || { t: {} }).t.image) || null, get activo() { return !!S; }, _test: { get S() { return S; }, get P() { return P; }, reparte } };
})();
