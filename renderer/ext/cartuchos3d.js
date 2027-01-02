// relicario 1.15.0 — Cartuchos modelados en 3D para el visor «Ver en 3D» (visor3d.js).
// Pedido de Juanjo: el cartucho con su forma real, no un bloque plano con la foto encima. Cada consola tiene su
// modelo hecho con geometría propia (three.js, sin modelos ni arte de nadie): carcasa con cantos redondeados, el hueco
// de la pegatina, estrías, tornillos y la ranura del conector. La pegatina sale, por este orden, de la «Carátula del
// soporte» de Skraper, recortada de la foto «Cartucho / disco» (busca sola dónde está la pegatina en la foto) o de la
// portada. El color del plástico se mide en la foto (hay cartuchos de colores); si no hay foto, el de la consola.
// Medidas en milímetros: x a la derecha, y hacia arriba, z hacia delante (la cara de la pegatina). Centro en el medio.
// Expone window.RelicarioCartuchos = { has(tipo), build(THREE, tipo, { photo, label, cover, titulo, consola, ed }) }.
(() => {
  // ---------- Formas ----------
  // Rectángulo con cada esquina redondeada a su medida: [arriba izq, arriba der, abajo der, abajo izq].
  function rr(path, x0, y0, x1, y1, r) {
    const [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
    path.moveTo(x0 + bl, y0); path.lineTo(x1 - br, y0); if (br) path.quadraticCurveTo(x1, y0, x1, y0 + br);
    path.lineTo(x1, y1 - tr); if (tr) path.quadraticCurveTo(x1, y1, x1 - tr, y1);
    path.lineTo(x0 + tl, y1); if (tl) path.quadraticCurveTo(x0, y1, x0, y1 - tl);
    path.lineTo(x0, y0 + bl); if (bl) path.quadraticCurveTo(x0, y0, x0 + bl, y0);
    return path;
  }
  const holeRR = (THREE, x0, y0, x1, y1, r) => rr(new THREE.Path(), x0, y0, x1, y1, r);

  // Como rr, con la esquina de abajo a la izquierda cortada en diagonal (c mm): la pegatina de DS y 3DS.
  function cutRR(path, x0, y0, x1, y1, r, c) {
    path.moveTo(x0 + c, y0); path.lineTo(x1 - r, y0); path.quadraticCurveTo(x1, y0, x1, y0 + r);
    path.lineTo(x1, y1 - r); path.quadraticCurveTo(x1, y1, x1 - r, y1); path.lineTo(x0 + r, y1); path.quadraticCurveTo(x0, y1, x0, y1 - r);
    path.lineTo(x0, y0 + c); path.closePath();
    return path;
  }

  // ---------- Materiales ----------
  let NOISE = null;
  // Grano fino del plástico (bumpMap compartido por todos los modelos: no se libera).
  function noiseTex(THREE) {
    if (NOISE) return NOISE;
    const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const x = cv.getContext('2d'), im = x.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const v = 118 + Math.random() * 20; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    x.putImageData(im, 0, 0);
    NOISE = new THREE.CanvasTexture(cv); NOISE.wrapS = NOISE.wrapT = THREE.RepeatWrapping; NOISE.repeat.set(0.06, 0.06);
    return NOISE;
  }
  const plastic = (THREE, col, o = {}) => new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(col), roughness: 0.58, metalness: 0, clearcoat: 0.18, clearcoatRoughness: 0.55,
    bumpMap: noiseTex(THREE), bumpScale: 0.35, ...o,
  });
  // Un tono más oscuro o más claro del plástico (para tornillos, fondos de ranura…).
  const shade = (THREE, col, k) => { const c = new THREE.Color(col); c.multiplyScalar(k); return c; };

  // ---------- Piezas ----------
  // Extruye una forma de z0 a z1 con el canto redondeado (bev = radio aproximado del redondeo).
  function slab(THREE, shape, z0, z1, bev, mat, seg = 4) {
    const bt = Math.min(bev, (z1 - z0) / 2 - 0.01);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, z1 - z0 - 2 * bt), bevelEnabled: bt > 0, bevelThickness: bt, bevelSize: bt * 0.92, bevelSegments: seg, curveSegments: 20 });
    geo.translate(0, 0, z0 + bt);
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  // Estrías: barritas redondeadas en una cara (side = 1 delante, -1 detrás), horizontales o verticales.
  function ribs(THREE, grp, mat, { x0, x1, y0, y1, n, z, out = 0.45, thick = 0.7, vertical = false, side = 1 }) {
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1);
      const s = new THREE.Shape();
      if (vertical) { const x = x0 + (x1 - x0) * t; rr(s, x - thick / 2, y0, x + thick / 2, y1, thick / 2 - 0.01); } else { const y = y0 + (y1 - y0) * t; rr(s, x0, y - thick / 2, x1, y + thick / 2, thick / 2 - 0.01); }
      const m = side > 0 ? slab(THREE, s, z - 0.3, z + out, Math.min(out, thick) * 0.45, mat, 2) : slab(THREE, s, z - out, z + 0.3, Math.min(out, thick) * 0.45, mat, 2);
      grp.add(m);
    }
  }
  // Tornillo de seguridad: cabeza un poco hundida con su ranura.
  function screw(THREE, grp, col, x, y, z, r = 2, side = -1) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.6, 32), new THREE.MeshStandardMaterial({ color: shade(THREE, col, 0.55), roughness: 0.4, metalness: 0.6 }));
    head.rotation.x = Math.PI / 2; head.position.set(x, y, z + side * 0.05); grp.add(head);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.5, 32, 1, true), new THREE.MeshStandardMaterial({ color: shade(THREE, col, 0.45), roughness: 0.8, side: THREE.DoubleSide }));
    hole.rotation.x = Math.PI / 2; hole.position.set(x, y, z + side * 0.1); grp.add(hole);
    const slot = new THREE.Mesh(new THREE.BoxGeometry(r * 1.3, r * 0.28, 0.2), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }));
    slot.position.set(x, y, z + side * 0.36); slot.rotation.z = 0.6; grp.add(slot);
  }
  // Ranura del conector, abajo.
  function slot(THREE, grp, w, y, d, col = 0x0b0b0c) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, d), new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 }));
    m.position.set(0, y + 0.3, 0); grp.add(m);
  }
  // Flecha en relieve (triángulo redondeado) que apunta hacia abajo, como las de los cartuchos portátiles.
  function arrow(THREE, grp, mat, x, y, z, s) {
    const sh = new THREE.Shape(); sh.moveTo(x - s, y + s * 0.6); sh.lineTo(x + s, y + s * 0.6); sh.lineTo(x, y - s * 0.7); sh.closePath();
    grp.add(slab(THREE, sh, z - 0.2, z + 0.35, 0.15, mat, 2));
  }

  // ---------- Pegatina ----------
  // Busca en la foto del cartucho el rectángulo de la pegatina: lo que no es del color del plástico dentro de la zona
  // donde suele estar (fracciones [x0, y0, x1, y1] desde arriba a la izquierda). Si no lo ve claro, usa esa zona.
  function findLabel(photo, zone) {
    const W = 220, H = Math.max(8, Math.round((W * photo.naturalHeight) / photo.naturalWidth));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(photo, 0, 0, W, H);
    let d; try { d = x.getImageData(0, 0, W, H).data; } catch (e) { return null; }
    const at = (px, py) => { const i = (py * W + px) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
    // Plástico: la media de dos franjas a los lados, fuera de la pegatina.
    let pr = 0, pg = 0, pb = 0, pn = 0;
    const strip = (fx0, fx1) => { for (let py = Math.round(H * 0.3); py < H * 0.7; py++) for (let px = Math.round(W * fx0); px < W * fx1; px++) { const c = at(px, py); if (c[3] < 200) continue; pr += c[0]; pg += c[1]; pb += c[2]; pn++; } };
    strip(Math.max(0.02, zone[0] - 0.12), Math.max(0.03, zone[0] - 0.04)); strip(Math.min(0.97, zone[2] + 0.04), Math.min(0.98, zone[2] + 0.12));
    if (!pn) return { body: null, rect: zone };
    const body = [pr / pn, pg / pn, pb / pn];
    const X0 = Math.max(0, Math.round((zone[0] - 0.08) * W)), X1 = Math.min(W, Math.round((zone[2] + 0.08) * W));
    const Y0 = Math.max(0, Math.round((zone[1] - 0.08) * H)), Y1 = Math.min(H, Math.round((zone[3] + 0.08) * H));
    const diff = (c) => c[3] > 200 && Math.abs(c[0] - body[0]) + Math.abs(c[1] - body[1]) + Math.abs(c[2] - body[2]) > 70;
    const runOf = (prof, n, thr) => { let best = [0, -1], s = -1; for (let i = 0; i <= n; i++) { if (i < n && prof[i] > thr) { if (s < 0) s = i; } else if (s >= 0) { if (i - s > best[1] - best[0]) best = [s, i]; s = -1; } } return best; };
    const cols = []; for (let px = X0; px < X1; px++) { let k = 0; for (let py = Y0; py < Y1; py++) if (diff(at(px, py))) k++; cols.push(k / (Y1 - Y0)); }
    const [cx0, cx1] = runOf(cols, cols.length, 0.3);
    const rows = []; for (let py = Y0; py < Y1; py++) { let k = 0; for (let px = X0 + cx0; px < X0 + cx1; px++) if (diff(at(px, py))) k++; rows.push(k / Math.max(1, cx1 - cx0)); }
    const [ry0, ry1] = runOf(rows, rows.length, 0.3);
    const rect = [(X0 + cx0) / W, (Y0 + ry0) / H, (X0 + cx1) / W, (Y0 + ry1) / H];
    const area = (r) => Math.max(0, r[2] - r[0]) * Math.max(0, r[3] - r[1]);
    const ok = area(rect) > area(zone) * 0.35 && area(rect) < area(zone) * 1.6;
    return { body: `rgb(${body.map((v) => v | 0).join(',')})`, rect: ok ? rect : zone };
  }
  const coverFit = (x, im, X, Y, W, H) => {
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, s = Math.max(W / iw, H / ih), w = iw * s, h = ih * s;
    x.drawImage(im, X + (W - w) / 2, Y + (H - h) / 2, w, h);
  };
  const containFit = (x, im, X, Y, W, H) => {
    const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, s = Math.min(W / iw, H / ih), w = iw * s, h = ih * s;
    x.drawImage(im, X + (W - w) / 2, Y + (H - h) / 2, w, h);
  };
  // Textura de la pegatina con su proporción (lw × lh mm). 2.26.2: nunca se corta: si la imagen casi tiene la proporción
  // del hueco se ajusta a él; si es muy distinta, sale entera sobre su propio desenfoque.
  function labelCanvas(src, lw, lh) {
    if (src.img && !src.crop && !src.whole) {
      const k = (src.img.naturalWidth / src.img.naturalHeight) / (lw / lh);
      src = k > 0.85 && k < 1.18 ? { img: src.img, crop: [0, 0, 1, 1] } : { img: src.img, whole: true };
    }
    const S = 1400, cv = document.createElement('canvas');
    cv.width = lw >= lh ? S : Math.round((S * lw) / lh); cv.height = lw >= lh ? Math.round((S * lh) / lw) : S;
    const x = cv.getContext('2d'); x.fillStyle = '#e9e7e2'; x.fillRect(0, 0, cv.width, cv.height);
    if (src.whole) { x.filter = 'blur(28px) brightness(.8)'; coverFit(x, src.img, -40, -40, cv.width + 80, cv.height + 80); x.filter = 'none'; containFit(x, src.img, 0, 0, cv.width, cv.height); } else if (src.crop) { const [a, b, c, d] = src.crop, im = src.img, iw = im.naturalWidth, ih = im.naturalHeight; x.drawImage(im, a * iw, b * ih, (c - a) * iw, (d - b) * ih, 0, 0, cv.width, cv.height); }
    return cv;
  }
  // La pegatina: una lámina finísima con las esquinas redondeadas, un poco satinada.
  function addLabel(THREE, grp, src, x0, y0, x1, y1, z, r = 1.2, side = 1, cut = 0, mate = 0) {
    if (!src || !src.img) return;
    const lw = x1 - x0, lh = y1 - y0;
    const tex = new THREE.CanvasTexture(labelCanvas(src, lw, lh)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const sh = cut ? cutRR(new THREE.Shape(), x0, y0, x1, y1, r, cut) : rr(new THREE.Shape(), x0, y0, x1, y1, r), geo = new THREE.ShapeGeometry(sh, 12);
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / lw, (p.getY(i) - y0) / lh);
    const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: tex, color: mate ? 0xd2d2d2 : 0xffffff, roughness: mate ? 0.5 : 0.42, clearcoat: mate ? 0.15 : 0.25, clearcoatRoughness: 0.35 })); if (mate > 1) { m.material.envMapIntensity = 0.35; m.material.clearcoat = 0.06; m.material.color.set(0xe2e2e2); }
    m.position.z = z; if (side < 0) { m.rotation.y = Math.PI; m.position.z = z; }
    m.receiveShadow = true; grp.add(m);
  }

  // ---------- Modelos ----------
  // Cada uno: medidas, zona de la pegatina en mm (para buscarla en la foto) y cómo se monta.
  const M = {};

  // Placa de delante: rectángulo con cantos redondeados que se apoya en la concha de atrás.
  const plate = (THREE, grp, mat, x0, y0, x1, y1, z0, z1, r = 0.8, bev = 0.5) => grp.add(slab(THREE, rr(new THREE.Shape(), x0 + bev, y0 + bev, x1 - bev, y1 - bev, r), z0, z1, bev, mat, 3));

  // ---------- Portátiles de Nintendo, con todo el detalle (3.9.0) ----------
  // Medidas sacadas de fotos de cartuchos reales: el hueco del dedo con las letras en relieve, las estrías, la flecha
  // hundida, el escalón de los lados y el conector. Los de plástico transparente enseñan su placa por dentro.
  // Placa con el canto redondeado hacia dentro: la forma «sh(k)» ya viene metida k mm.
  const BIS = 0.22;

  // Los dibujos de los moldes son iguales en todos los cartuchos: se hacen una vez y se comparten (como NOISE).
  const HECHAS = new Map();
  function unaVez(clave, hace) {
    if (HECHAS.has(clave)) return HECHAS.get(clave);
    const t = hace(); if (document.fonts.check('700 10px "Relicario Boot"') && document.fonts.check('700 10px "Alejandria Manrope"')) HECHAS.set(clave, t); return t; // sin las letras cargadas no se guarda
  }

  // Mapa de normales a partir de un dibujo en blanco y negro (blanco = relieve) y algo de grano de plástico.
  function relieve(THREE, wmm, hmm, dibuja, { ppm = 26, alto = 1, grano = 0.02 } = {}) {
    const W = Math.round(wmm * ppm), H = Math.round(hmm * ppm), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    x.save(); x.filter = `blur(${(ppm * 0.05).toFixed(2)}px)`; x.scale(ppm, ppm); x.fillStyle = x.strokeStyle = '#fff'; dibuja(x, wmm, hmm); x.restore();
    const im = x.getImageData(0, 0, W, H), d = im.data, a = new Float32Array(W * H); for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const p = j * W + i, gx = (a[p - (i > 0)] - a[p + (i < W - 1)]) * alto * 2.2 + (Math.random() - 0.5) * grano * 2, gy = (a[p + (j < H - 1 ? W : 0)] - a[p - (j > 0 ? W : 0)]) * alto * 2.2 + (Math.random() - 0.5) * grano * 2, n = 127 / Math.hypot(gx, gy, 1);
      d[p * 4] = 128 + gx * n; d[p * 4 + 1] = 128 + gy * n; d[p * 4 + 2] = 128 + n; d[p * 4 + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.anisotropy = 8; return t;
  }
  // Una palabra encajada en su sitio (mm desde arriba a la izquierda), con la inclinación que lleve.
  function palabra(x, t, X, Y, w, h, { f = '800 10px "Relicario Boot", "Unbounded", sans-serif', incl = 0, gordo = 0 } = {}) {
    x.save(); x.font = f; x.textBaseline = 'alphabetic'; const m = x.measureText(t), al = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, an = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    x.transform(1, 0, -incl, 1, X + incl * h, Y + h); x.scale(w / an, h / al); x.fillText(t, m.actualBoundingBoxLeft, -m.actualBoundingBoxDescent); if (gordo) { x.lineWidth = gordo; x.lineJoin = 'round'; x.strokeText(t, m.actualBoundingBoxLeft, -m.actualBoundingBoxDescent); } x.restore();
  }
  const MANROPE = '800 10px "Alejandria Manrope", "Manrope", sans-serif';

  // Hueco redondeado: anillos que van del esqueleto «S» al borde «P», con la hondura «hondo(x, y, k)» (k = 1 en el borde).
  // El sombreado de dentro va pintado en los vértices: más oscuro donde es más hondo.
  function cuenco(THREE, grp, mat, P, S, z, hondo, normal) {
    const n = P.length, K = 18, pos = [], uv = [], co = [], idx = []; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, mx = 0.01;
    for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    for (let r = 0; r <= K; r++) { const k = 1 - (1 - r / K) ** 1.8; for (let i = 0; i < n; i++) { const X = S[i][0] + (P[i][0] - S[i][0]) * k, Y = S[i][1] + (P[i][1] - S[i][1]) * k, h = hondo(X, Y, k); mx = Math.max(mx, h); pos.push(X, Y, z - h); uv.push((X - x0) / (x1 - x0), (Y - y0) / (y1 - y0)); co.push(h); } }
    for (let r = 0; r < K; r++) for (let i = 0; i < n; i++) { const a = r * n + i, b = r * n + ((i + 1) % n); idx.push(a, a + n, b, b, a + n, b + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(co.flatMap((h) => { const v = 1 - 0.42 * (h / mx) ** 1.5; return [v, v, v]; }), 3)); g.setIndex(idx); g.computeVertexNormals();
    const m2 = mat.clone(); m2.vertexColors = true; m2.bumpMap = null; if (normal) { m2.normalMap = normal; m2.normalScale.set(1, 1); }
    const m = new THREE.Mesh(g, m2); m.receiveShadow = true; grp.add(m); return m;
  }
  // Lámina con letras en relieve pegada a una cara.
  function letras(THREE, grp, mat, x0, y0, x1, y1, z, clave, dibuja, side = 1, canto = 0) { // «canto»: además, el brillo y la sombra de los cantos, para que se lea en el plástico negro
    const m2 = mat.clone(); m2.bumpMap = null; m2.normalMap = unaVez(clave, () => relieve(THREE, x1 - x0, y1 - y0, dibuja));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), m2); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); if (side < 0) m.rotation.y = Math.PI; m.receiveShadow = true; grp.add(m);
    if (canto) { const n = new THREE.Mesh(m.geometry, tinta(THREE, unaVez(clave + '-canto', () => moldeado(THREE, x1 - x0, y1 - y0, dibuja, { cuerpo: 0.05, luz: 0.42, sombra: 0.9 })))); n.position.copy(m.position); n.rotation.copy(m.rotation); grp.add(suelto(n, 1)); }
  }
  const tri = (sh, x, yt, yb, a, r = 0.5) => { // flecha: triángulo hacia abajo con las puntas de arriba redondeadas
    sh.moveTo(x - a + r, yt); sh.lineTo(x + a - r, yt); sh.quadraticCurveTo(x + a, yt, x + a - r * 0.5, yt - r * 0.7); sh.lineTo(x + 0.35, yb + 0.25); sh.quadraticCurveTo(x, yb, x - 0.35, yb + 0.25); sh.lineTo(x - a + r * 0.5, yt - r * 0.7); sh.quadraticCurveTo(x - a, yt, x - a + r, yt); sh.closePath(); return sh; };
  // Dibujo de la placa: verde oscuro con sus pistas y agujeritos.
  function pistas(THREE) {
    const W = 512, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.fillStyle = '#15573a'; x.fillRect(0, 0, W, H);
    let q = 7; const az = () => (q = (q * 16807) % 2147483647) / 2147483647; x.lineWidth = 3; x.strokeStyle = '#2f8058';
    for (let i = 0; i < 46; i++) { let a = az() * W, b = az() * H; x.beginPath(); x.moveTo(a, b); for (let j = 0; j < 3; j++) { if (j % 2) a += (az() - 0.5) * 200; else b += (az() - 0.5) * 200; x.lineTo(a, b); } x.stroke(); x.fillStyle = '#c0a052'; x.beginPath(); x.arc(a, b, 4, 0, 7); x.fill(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  // La placa del juego: verde, con sus chips, la pila y los contactos dorados que asoman por la ranura de abajo.
  function placa(THREE, grp, { x, y0, y1, z = -0.3, pila = null, contactos = 32 }) {
    const mk = (g, c, px, py, pz, o = {}) => { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o })); m.position.set(px, py, pz); m.userData.dentro = 1; grp.add(m); return m; }, B = (a, b, c) => new THREE.BoxGeometry(a, b, c);
    const h = y1 - y0; mk(B(x * 2, h, 0.9), 0xffffff, 0, (y0 + y1) / 2, z, { map: unaVez('pistas', () => pistas(THREE)) });
    const oro = { metalness: 1, roughness: 0.3 }, paso = (x * 2 - 4) / contactos, dedos = new THREE.InstancedMesh(B(paso * 0.62, 5, 0.12), new THREE.MeshStandardMaterial({ color: 0xd9ad4c, ...oro }), contactos), M4 = new THREE.Matrix4();
    for (let i = 0; i < contactos; i++) dedos.setMatrixAt(i, M4.makeTranslation(-x + 2 + paso * (i + 0.5), y0 + 2.7, z + 0.5)); grp.add(dedos);
    const Y = (f) => y0 + h * f;
    mk(B(x * 0.62, h * 0.2, 1), 0x17181b, -x * 0.38, Y(0.86), z + 0.9); mk(B(x * 0.34, h * 0.13, 0.9), 0x17181b, -x * 0.5, Y(0.6), z + 0.85); mk(B(x * 0.5, h * 0.22, 1), 0x1b1c20, -x * 0.1, Y(0.42), z + 0.9);
    for (let i = 0; i < 7; i++) mk(B(1.1, 0.7, 0.5), i % 2 ? 0xc9a45a : 0x8d8f94, x * (-0.86 + 0.27 * i), Y(i % 3 ? 0.96 : 0.72), z + 0.7, i % 2 ? oro : {});
    if (pila) { const p = mk(new THREE.CylinderGeometry(pila[2], pila[2], 1.5, 40), 0xa4a7ac, pila[0], pila[1], z + 1.2, { metalness: 0.7, roughness: 0.34 }); p.rotation.x = Math.PI / 2; const aro = mk(new THREE.TorusGeometry(pila[2] - 0.9, 0.18, 8, 48), 0x8e9196, pila[0], pila[1], z + 1.95, { metalness: 0.8, roughness: 0.4 }); mk(B(pila[2] * 1.15, 2.1, 0.25), 0xe2e3e4, pila[0] + pila[2] * 0.62, pila[1] - 1.6, z + 2.05, { metalness: 0.7, roughness: 0.3 }); aro.castShadow = false; }
  }
  // Plástico transparente: se ve una sola capa (primero se apunta la hondura y luego se pinta), con la placa detrás.
  function transparente(THREE, grp, col, blanco = 0.25) {
    const tinte = new THREE.Color(col).lerp(new THREE.Color(1, 1, 1), blanco); // lo de dentro se ve teñido del color del plástico
    const hondura = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }), nuevos = [], tocados = new Set();
    grp.traverse((o) => { if (!o.isMesh || o.userData.suelto) return; if (!o.material.transparent) { if (o.userData.dentro && !tocados.has(o.material)) { tocados.add(o.material); o.material.color.multiply(tinte); } return; } o.castShadow = false; o.renderOrder = 2; const p = new THREE.Mesh(o.geometry, hondura); p.position.copy(o.position); p.rotation.copy(o.rotation); p.renderOrder = 1; nuevos.push(p); });
    for (const p of nuevos) grp.add(p);
  }
  // Brillantina del plástico (Pokémon Oro, Plata y Cristal): motas claras.
  function brillantina(THREE) {
    const N = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d'); x.fillStyle = '#c4c4c4'; x.fillRect(0, 0, N, N);
    for (let i = 0; i < 1500; i++) { x.fillStyle = `rgba(255,255,255,${0.35 + Math.random() * 0.65})`; const r = 1 + Math.random() * 2.6; x.fillRect(Math.random() * N, Math.random() * N, r, r); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.045, 0.045); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  // Parte de abajo: la ranura con los contactos dentro.
  function conector(THREE, grp, a, y, z0, z1) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(a * 2, 0.5, z1 - z0), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.95 })); m.position.set(0, y + 0.2, (z0 + z1) / 2); grp.add(m);
    const v = new THREE.Mesh(new THREE.BoxGeometry(a * 2 - 2, 0.1, 0.8), new THREE.MeshStandardMaterial({ color: 0x1f7a4c, roughness: 0.6 })); v.position.set(0, y - 0.07, (z0 + z1) / 2); grp.add(v);
    const n = 32, p = (a * 2 - 4) / n, o = new THREE.InstancedMesh(new THREE.BoxGeometry(p * 0.6, 0.12, 0.25), new THREE.MeshStandardMaterial({ color: 0xd9ad4c, metalness: 1, roughness: 0.3 }), n), M4 = new THREE.Matrix4();
    for (let i = 0; i < n; i++) o.setMatrixAt(i, M4.makeTranslation(-a + 2 + p * (i + 0.5), y - 0.08, (z0 + z1) / 2 + 0.42)); grp.add(o);
  }
  // Contorno de un hueco alargado (medio círculo a cada lado) y su esqueleto.
  function pastilla(cx, cy, a, r, n = 28) { const P = [], S = []; for (let s = 0; s < 2; s++) for (let i = 0; i <= n; i++) { const t = -Math.PI / 2 + (Math.PI * i) / n + s * Math.PI, X = cx + (s ? -a : a); P.push([X + Math.cos(t) * r, cy + Math.sin(t) * r]); S.push([X, cy]); }
    const Q = [], T = [], N = 24; for (let i = 0; i < P.length; i++) { Q.push(P[i]); T.push(S[i]); if (i === n || i === P.length - 1) { const b = P[(i + 1) % P.length], c = S[(i + 1) % P.length]; for (let j = 1; j < N; j++) { const f = j / N; Q.push([P[i][0] + (b[0] - P[i][0]) * f, P[i][1] + (b[1] - P[i][1]) * f]); T.push([S[i][0] + (c[0] - S[i][0]) * f, cy]); } } } return [Q, T]; }
  const trazo = (path, P) => { P.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1]))); path.closePath(); return path; };

  // Game Boy: muesca arriba a la derecha, hueco ovalado con el nombre, cinco estrías a cada lado, pegatina y flecha.
  M.gb = {
    w: 57, h: 65, d: 8, col: '#a7a1a8', name: 'Cartucho', fija: 1,
    label: [-21.1, -23.7, 21.1, 13.4],
    build(THREE, grp, mat, col, lab, op = {}) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, k = BIS, cy = 22.78, r = 6.28, a = 16.02, EST = [26.5, 24.4, 22.35, 20.3, 18.2], ox = (y) => a + Math.sqrt(Math.max(0, r * r - (y - cy) ** 2)) + 0.8;
      // Contorno metido «q» mm: estrías de fondo «fe(y)» y escalón de los lados «esc» en la mitad de abajo.
      const cont = (q, fe, esc) => {
        const s = new THREE.Shape(), X = hw - q, y0 = -hh + q, y1 = hh - q, nx = 23.5 - q, ny = 29.3 - q, xe = X - esc, g = 0.5 + q; let R = [];
        s.moveTo(-xe + 0.9, y0); s.lineTo(xe - 0.9, y0); s.quadraticCurveTo(xe, y0, xe, y0 + 0.9); if (esc) { s.lineTo(xe, 5.28 + q); s.lineTo(X, 5.28 + q); }
        for (const y of [...EST].reverse()) { const xi = fe(y) - q; s.lineTo(X, y - g); s.lineTo(xi, y - g); s.lineTo(xi, y + g); s.lineTo(X, y + g); }
        s.lineTo(X, ny - 0.9); s.quadraticCurveTo(X, ny, X - 0.9, ny); s.lineTo(nx + 0.5, ny); s.quadraticCurveTo(nx, ny, nx, ny + 0.5); s.lineTo(nx, y1 - 0.9); s.quadraticCurveTo(nx, y1, nx - 0.9, y1);
        s.lineTo(-X + 0.9, y1); s.quadraticCurveTo(-X, y1, -X, y1 - 0.9);
        for (const y of EST) { const xi = fe(y) - q; s.lineTo(-X, y + g); s.lineTo(-xi, y + g); s.lineTo(-xi, y - g); s.lineTo(-X, y - g); }
        if (esc) { s.lineTo(-X, 5.28 + q); s.lineTo(-xe, 5.28 + q); } s.lineTo(-xe, y0 + 0.9); s.quadraticCurveTo(-xe, y0, -xe + 0.9, y0); s.closePath(); return s;
      };
      const poco = () => hw - 0.5, [P, S] = pastilla(0, cy, a, r), hueco = (q) => trazo(new THREE.Path(), pastilla(0, cy, a, r + q)[0]);
      grp.add(slab(THREE, cont(0.45, poco, 0), -F, -0.02, 0.45, mat, 4)); // concha de atrás; la junta con la de delante se ve en el canto
      const media = cont(0.3, poco, 0); media.holes.push(hueco(0.3)); grp.add(slab(THREE, media, 0, F - 1, 0.3, mat, 3));
      const cara = cont(k, ox, 1.92); cara.holes.push(hueco(k), holeRR(THREE, L[0] - 0.85 - k, L[1] - 1.1 - k, L[2] + 1 + k, L[3] + 1 + k, 1), tri(new THREE.Path(), 0, -25.96 + k, -30.9 - k * 1.4, 4.3 + k * 1.6)); grp.add(slab(THREE, cara, F - 1.15, F, k, mat, 4));
      plate(THREE, grp, mat, -23.5, -31.6, 23.5, 15, F - 1.1, F - 0.42, 0.5, 0.05); // fondo de la pegatina y de la flecha
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.42 + 0.03, 1.1, 1, 0, 1);
      const nom = unaVez(op.sinNombre ? 'gb-liso' : 'gb', () => relieve(THREE, 44.6, 12.56, (x) => { if (op.sinNombre) return; palabra(x, 'Nintendo', 4.05, 6.05, 14.4, 2.65, { f: MANROPE, gordo: 0.7 }); palabra(x, 'GAME BOY', 18.9, 5.15, 19.1, 3.45, { f: MANROPE, incl: 0.2, gordo: 0.4 }); palabra(x, 'TM', 38, 7.4, 2.2, 1.3, { f: MANROPE }); }));
      cuenco(THREE, grp, mat, P, S, F - 0.16, (x, y, q) => (0.85 + 0.75 * ((y - cy) / r + 1) / 2) * (1 - q ** 5), nom);
      // Detrás: marco, letras del molde y el tornillo.
      const at = rr(new THREE.Shape(), -21.5, -22, 21.5, 14, 1.2); at.holes.push(holeRR(THREE, -20.6, -21.1, 20.6, 13.1, 0.8)); grp.add(slab(THREE, at, -F - 0.22, -F + 0.2, 0.12, mat, 2));
      letras(THREE, grp, mat, -19, -19, 19, 1, -F - 0.02, 'gb-detras', (x) => { x.textAlign = 'center'; x.font = MANROPE.replace('10px', '1.9px'); ['MODEL NO. DMG-006', 'PAT. PEND.', 'MADE IN JAPAN'].forEach((t, i) => x.fillText(t, 19, 8 + i * 3.2)); }, -1);
      screw(THREE, grp, col, 0, 7.5, -F, 1.9, -1); conector(THREE, grp, 21.5, -hh, -F + 1.6, F - 2.4);
      if (op.trans) placa(THREE, grp, { x: 23.5, y0: -hh + 1, y1: 27, z: -1.6, pila: [13, 20, 6] });
    },
  };

  // ---------- Game Boy Color (5.27.0) ----------
  // El logo de verdad, letra a letra (el mismo de defaults/platform-logos/gbc.svg), para el relieve del plástico.
  const LOGO_GBC = ['M437.0,26.3c-1.1-3.6-4.3-7.0-4.3-7.0s-4.7-6.1-14.0-8.2 c-7.9-1.6-14.2,1.8-14.2,1.8s-5.6,2.2-9.9,6.9c-6.7,6.5-8.7,16.0-8.7,16.0 s-2.6,8.3,1.5,14.8l4.4,5.4c6.3,5.2,13.0,5.8,13.0,5.8s5.4,1.2,11.8-0.4 c5.5-1.1,9.6-3.8,9.6-3.8s9.2-5.0,11.7-15.5L437.0,26.3z M422.6,43.6c0,0-3.6,6.4-11.7,5.6 c-9.5-0.9-10.6-9.3-10.6-9.3s-1.3-6.1,4.5-11.4c5.9-4.9,12.1-4.2,12.1-4.2s4.1,0.3,6.2,7.2 C425.9,40.3,422.6,43.6,422.6,43.6', 'M467.7,43.7c-3.0-0.6-7.9,0.5-7.9,0.5s-6.7,2.4-7.8,2.4 c-0.3-0.5-1.2-11.6-1.0-16.1c0.1-7.8-0.5-14.2-0.5-14.2s-0.3-7.5-4.3-12.0 c-4.7-4.8-8.1-2.7-10.0-1.5c-4.5,4.1-2.4,9.1-2.4,9.1l2.3,6.7c0,0,1.1,2.8,1.0,7.6 l1.0,15.9c0,2.1,1.7,16.4,1.7,16.4s0.1,4.6,4.6,5.4c4.5,0.7,9.1-1.5,11.0-2.4 c1.9-0.9,4.4-1.6,4.4-1.6s2.0-0.4,4.1-0.6c4.9-0.4,6.6-1.3,6.6-1.3s1.9-0.2,3.1-2.0 C475.2,54.2,476.8,45.7,467.7,43.7', 'M387.3,50.8c-3.2-0.9-6.9-0.3-6.9-0.3s-10.4,1.0-15.9-0.1 c-8.4-1.4-8.1-10.5-8.1-10.5s-0.2-6.0,4.8-14.2c6.2-10.0,13.2-11.8,13.2-11.8s1.7-0.6,3.3,0.2 c1.0,5.8,6.6,5.8,6.6,5.8s8.1,0.5,7.7-9.3c-0.9-8.1-8.7-9.2-12.0-10.0 c-9.8-1.7-16.2,3.5-16.2,3.5s-6.6,3.5-14.5,16.0c-5.3,7.7-6.0,13.8-6.0,13.8 s-0.6,1.4-0.3,7.8c-0.1,5.0,1.7,8.6,1.7,8.6s2.8,8.6,11.8,12.1c5.4,2.2,13.5,2.2,13.5,2.2 s7.7-0.1,13.7-0.4c3.2,0.2,4.8-1.4,4.8-1.4s3.6-2.3,3.2-6.5 C391.7,56.2,391.0,51.9,387.3,50.8', 'M152.7,62.4h-11.9l-1.5-36.0l-15.5,36.0h-7.9l-6.6-32.5L98.7,62.4 H78.3l-3.0-17.4H61.4l-7.8,17.4H41.1l25.6-58.2h14.7L89.4,51.3l15.2-47.0h11.8l5.8,31.8l13.5-31.8 h14.3L152.7,62.4z M73.5,33.7l-2.1-11.2l-5.0,11.2H73.5', 'M187.0,62.4l1.9-12.4h-20.8l1.6-10.3h18.1L190,27.1h-18.3l1.5-10.3 h20.8l1.9-12.4h-33.0l-9.3,58.2H187.0', 'M342.4,4.2h-13.9l-11.8,19l-7.4-19h-13.6l14.0,30.6l-4.3,27.5h11.9 l3.6-24.3L342.4,4.2', 'M253.3,28.3c3.7-16.0,17.4-26.6,30.7-23.5 c13.2,3.0,20.9,18.5,17.2,34.6c-3.7,16.0-17.4,26.6-30.7,23.5 C257.3,59.9,249.5,44.4,253.3,28.3z M271.4,51.4c6.3,2.8,14.0-2.7,17.3-12.3 c3.2-9.6,0.7-19.8-5.6-22.6c-6.3-2.8-14.0,2.7-17.2,12.4C262.5,38.4,265.0,48.5,271.4,51.4', 'M224.5,16.8c0,0,0.2,0,7.7,0c8.4,0,6.7,10.8-1.3,10.8 c-6.5,0-8.3,0-8.3,0L224.5,16.8z M220.9,39.5c0,0,2.5,0,10.0,0c9.4,0,9.2,11.6-1.3,11.6 c-6.5,0-10.5,0-10.5,0L220.9,39.5L220.9,39.5z M214.3,4.6l-9.2,57.7c0,0,19.1,0,26.9,0 c11.0,0,27.2-16.3,12.5-29.6c15.1-15.6,0.1-27.9-7.9-28.0c-6.4-0.1-22.4,0-22.4,0H214.3', 'M15.6,9.4C4.2,16.5-1.2,27.2,0.2,41.8C1.9,58.8,23.8,69.5,42.4,58.7 c1.6-0.9,0.9-0.7,1.5-1.3l3.7-23.6H25.6l-1.7,10.8h9.2l-1.0,5.8c-5.3,2.1-14.3,1.3-18.2-5.5 c-2.4-4.3-4.7-14.1,5.5-23.1c8.3-7.3,22.8-8.6,31.2-4.7c0,0,1.0-6.1,1.8-11.8 C36.5-0.3,24.0,4.2,15.6,9.4', 'M518.6,24.4c-6.3-10.3-17.4-11.8-17.4-11.8s-3.5-1.1-11.1-0.1 c-14.2,2.7-19.2,13.6-19.2,13.6s-5.0,8.0-3.0,17.7l6.2,12.2c4.5,4.3,6.4,4.3,6.7,4.5 c6.0,2.7,13.1,1.1,13.1,1.1s8.8-0.8,17.0-7.1c6.5-4.7,9.3-11.7,9.3-11.7l0.8-9.4L518.6,24.4 L518.6,24.4z M501.3,45.5c-10.2,6.1-16.6-0.5-16.6-0.5s-2.8-1.8-3.4-7.5 c-0.4-6.6,6.1-10.0,6.1-10.0s3.4-2.1,7.8-1.8c4.3,0.3,5.7,0.0,9.2,2.6 c3.3,3.0,3.1,5.2,3.1,5.2S508.6,40.8,501.3,45.5', 'M520.2,42.8c0,0,0.2,5.7-0.6,7.1c-1.2,2.6-1.0,5.2-1.0,5.2 s-0.8,7.8,8.2,9.1c6.2-0.0,6.9-5.2,7.0-7.4c0.3-1.7,0.2-9.7,0.2-9.7l8.0,6.5 c0,0,5.8,4.9,9.2,7.7c3.5,2.8,4.4,3.3,4.4,3.3s0.7,0.9,3.5,0.5c2.2,0.0,4.2-1.9,4.2-1.9 s2.5-1.8,3.2-5.1c0.7-3.9-2.2-5.8-2.2-5.8s-11.2-9.0-18.7-15.2c5.0-2.7,7.5-4.6,7.5-4.6 s7.0-4.6,8.6-11.8c2.0-7.9-3.8-11.0-3.8-11.0s-3.7-2.6-6.8-4.0c-7.9-3.8-15.2-3.0-15.2-3.0 s-10.4-0.7-17.3,7.7c-3.1,4.0-1.1,9.4-1.1,9.4s0.3,0.8,1.2,4.9 C520.3,32.6,520.2,42.8,520.2,42.8L520.2,42.8z M533.9,26.7l-0.6-9.4c0,0,6.6-0.1,9.3,0.3 c5.4,0.8,5.1,2.3,5.1,2.3s-0.1,1.9-4.3,3.7C538.9,25.9,533.9,26.7,533.9,26.7'];
  const logoGbc = (x, X, Y, w) => { x.save(); x.translate(X, Y); x.scale(w / 566.9, w / 566.9); for (const d of LOGO_GBC) x.fill(new Path2D(d), 'evenodd'); x.restore(); };
  // Lo que va suelto entre el plástico transparente: no entra en el apaño de la hondura ni se tiñe.
  const suelto = (m, orden) => { m.userData.suelto = 1; m.renderOrder = orden; m.castShadow = false; return m; };
  // Relieve de un plástico transparente: en el de verdad se lee por el brillo de un canto de la letra y la sombra del otro.
  function moldeado(THREE, wmm, hmm, dibuja, { ppm = 24, cuerpo = 0.1, luz = 0.85, sombra = 0.6 } = {}) {
    const W = Math.round(wmm * ppm), H = Math.round(hmm * ppm), cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.save(); x.filter = `blur(${(ppm * 0.035).toFixed(2)}px)`; x.scale(ppm, ppm); x.fillStyle = x.strokeStyle = '#fff'; dibuja(x, wmm, hmm); x.restore();
    const im = x.getImageData(0, 0, W, H), d = im.data, a = new Float32Array(W * H), k = Math.max(1, Math.round(ppm * 0.07)); for (let i = 0; i < a.length; i++) a[i] = d[i * 4] / 255;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = j * W + i, q = a[p], g = a[Math.min(H - 1, j + k) * W + Math.min(W - 1, i + k)] - a[Math.max(0, j - k) * W + Math.max(0, i - k)], L = Math.max(0, g) * luz + q * cuerpo, S = Math.max(0, -g) * sombra, t = L + S; d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = t ? (255 * L) / t : 255; d[p * 4 + 3] = Math.min(1, t) * 255; }
    x.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const tinta = (THREE, map, o = {}) => new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...o });
  // Una lámina de relieve pegada a una cara del plástico transparente.
  function grabado(THREE, grp, [x0, y0, x1, y1], z, clave, dibuja, side = 1, o = {}) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), tinta(THREE, unaVez(clave, () => moldeado(THREE, x1 - x0, y1 - y0, (x) => { x.translate(side > 0 ? -x0 : x1, y1); x.scale(side > 0 ? 1 : 1, 1); dibuja(x); }, o))));
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); if (side < 0) m.rotation.y = Math.PI; grp.add(suelto(m, 4)); return m;
  }
  // La placa de dentro, mirando las de verdad: verde oscuro con sus pistas, la serigrafía y los agujeros dorados, los chips con
  // sus patillas, la pila con su lengüeta y los contactos abajo. «caja»: [x0, y0, x1, y1]; «corte»: dónde acaban los contactos.
  function placaColor(THREE, grp, { caja: [x0, y0, x1, y1], corte, z = -1.5, chips, pila, clave, serig, tono = ['#0c4a33', '#146044', '#125a3e', '#07301f'] }) {
    const w = x1 - x0, h = y1 - y0, K = 20;
    const dib = (tras) => unaVez((tras ? 'placa-tras-' : 'placa-') + clave, () => {
      const cv = document.createElement('canvas'); cv.width = Math.round(w * K); cv.height = Math.round(h * K); const x = cv.getContext('2d'); x.scale(K, K); let q = tras ? 29 : 11; const az = () => (q = (q * 16807) % 2147483647) / 2147483647, Y = (y) => y1 - y;
      x.fillStyle = tono[0]; x.fillRect(0, 0, w, h); x.lineCap = x.lineJoin = 'round';
      // Pistas: haces en paralelo que bajan hacia los contactos, del mismo verde algo más claro.
      for (let i = 0; i < 26; i++) { let a = az() * w, b = az() * h * 0.7; const n = 1 + Math.floor(az() * 5), s = az() < 0.5 ? -1 : 1, t = [6 * az() + 2, 5 * az() + 2, 12 * az() + 3]; for (let j = 0; j < n; j++) { x.strokeStyle = j % 2 ? tono[1] : tono[2]; x.lineWidth = 0.2; x.beginPath(); x.moveTo(a + j * 0.5, b); x.lineTo(a + j * 0.5, b + t[0]); x.lineTo(a + j * 0.5 + s * t[1], b + t[0] + t[1]); x.lineTo(a + j * 0.5 + s * t[1], b + t[0] + t[1] + t[2]); x.stroke(); } }
      x.strokeStyle = tono[3]; x.lineWidth = 0.5; x.strokeRect(0.9, 0.9, w - 1.8, h - 1.8);
      for (let i = 0; i < 90; i++) { const a = 1.5 + az() * (w - 3), b = 1.5 + az() * (h - 12); x.fillStyle = '#c9973f'; x.beginPath(); x.arc(a, b, 0.24, 0, 7); x.fill(); x.fillStyle = '#0a2c1f'; x.beginPath(); x.arc(a, b, 0.1, 0, 7); x.fill(); }
      const pad = (a, b, c, d) => { x.fillStyle = '#c8943a'; x.fillRect(a - x0, Y(b), c, d); }; if (!tras) for (const r of serig.pads) pad(...r);
      x.fillStyle = '#d3a24c'; for (const [t, a, b, t2, g] of tras ? [] : serig.t) { x.save(); x.translate(a - x0, Y(b)); if (g) x.rotate(g); x.font = `700 ${t2}px "Alejandria Manrope", Manrope, sans-serif`; x.fillText(t, 0, 0); x.restore(); }
      x.fillStyle = tono[3]; x.fillRect(0, Y(corte), w, corte - y0);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    });
    const pon = (g, m, x, y, zz) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, zz); o.userData.dentro = 1; grp.add(o); return o; }, Std = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...o }), plata = Std(0xb4b5b6, { metalness: 0.85, roughness: 0.35 }), oro = Std(0xd09a4a, { metalness: 0.75, roughness: 0.36 }), N4 = new THREE.Matrix4();
    const serie = (g, m, l) => { const o = new THREE.InstancedMesh(g, m, l.length); l.forEach((p, i) => o.setMatrixAt(i, N4.makeTranslation(...p))); o.userData.dentro = 1; grp.add(o); };
    pon(new THREE.BoxGeometry(w, h, 0.9), Std(0xffffff, { map: dib(false), roughness: 0.38 }), (x0 + x1) / 2, (y0 + y1) / 2, z); pon(new THREE.PlaneGeometry(w, h), Std(0xffffff, { map: dib(true), roughness: 0.38 }), (x0 + x1) / 2, (y0 + y1) / 2, z - 0.46).rotation.y = Math.PI; const f = z + 0.45, paso = (w - 1.2) / 32;
    serie(new THREE.BoxGeometry(paso * 0.72, corte - y0 - 0.9, 0.12), oro, Array.from({ length: 32 }, (_, i) => [x0 + 0.6 + paso * (i + 0.5), (corte + y0) / 2 + 0.1, f + 0.03]));
    serie(new THREE.BoxGeometry(paso * 0.72, corte - y0 - 0.9, 0.12), oro, Array.from({ length: 32 }, (_, i) => [x0 + 0.6 + paso * (i + 0.5), (corte + y0) / 2 + 0.1, z - 0.48]));
    // chips: [x, y, ancho, alto, patillas por lado, rótulo]; las patillas salen por los lados.
    for (const [cx, cy, cw, ch, n, t] of chips) {
      const g = slab(THREE, rr(new THREE.Shape(), cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2, 0.25), f + 0.15, f + 1.5, 0.2, Std(0x1b1c1f, { roughness: 0.6 }), 2); g.userData.dentro = 1; grp.add(g);
      if (n) serie(new THREE.BoxGeometry(1.15, (ch / n) * 0.46, 0.2), plata, Array.from({ length: n * 2 }, (_, i) => [cx + (i < n ? -1 : 1) * (cw / 2 + 0.5), cy - ch / 2 + (ch / n) * ((i % n) + 0.5), f + 0.3]));
      if (t) { const m = pon(new THREE.PlaneGeometry(cw * 0.9, cw * 0.45), tinta(THREE, unaVez('chip-' + t, () => { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#a9abb0'; x.font = '700 40px "Alejandria Manrope", sans-serif'; x.textAlign = 'center'; const l = t.split('|'); l.forEach((u, i) => x.fillText(u, 128, 58 + i * 44, 240)); const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; return q; })), cx, cy, f + 1.53); suelto(m, 1); }
    }
    if (pila) { // [x, y, radio, giro de la lengüeta]
      const [px, py, r, gi] = pila, perfil = [[0, 1.75], [r - 1.5, 1.75], [r - 1.25, 1.6], [r - 0.75, 1.6], [r - 0.3, 1.45], [r, 1.05], [r, 0]].map((p) => new THREE.Vector2(...p)), b = pon(new THREE.LatheGeometry(perfil, 56), Std(0xb9b5ac, { metalness: 0.7, roughness: 0.34, side: THREE.DoubleSide }), px, py, f); b.rotation.x = Math.PI / 2;
      const L = new THREE.Group(); L.position.set(px, py, f); L.rotation.z = gi; grp.add(L); const le = slab(THREE, (() => { const s = rr(new THREE.Shape(), -2.2, -1.35, r + 2.6, 1.35, 0.5); return s; })(), 1.72, 1.98, 0.08, Std(0xc4bba9, { metalness: 0.65, roughness: 0.36 }), 2); le.userData.dentro = 1; L.add(le);
      const so = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), plata); so.scale.set(1.5, 1.2, 0.7); so.position.set(r + 2, 0, 1.7); so.userData.dentro = 1; L.add(so); for (const d of [-0.5, 0.5]) { const o = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), Std(0x8f887a, { metalness: 0.6 })); o.scale.z = 0.3; o.position.set(d * 1.6, 0, 2); o.userData.dentro = 1; L.add(o); }
      const m = pon(new THREE.PlaneGeometry(r * 1.5, r * 1.5), tinta(THREE, unaVez('pila-txt', () => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.fillStyle = 'rgba(52,46,40,.85)'; x.textAlign = 'center'; x.font = '700 34px "Alejandria Manrope", sans-serif'; x.fillText('CR1616', 128, 62); x.fillText('3V', 128, 222); const q = new THREE.CanvasTexture(c); q.colorSpace = THREE.SRGBColorSpace; return q; })), px, py, f + 1.79); suelto(m, 1);
    }
  }
  // El velo del plástico de detrás: lo que se ve por los bordes, donde no hay placa. Uno mira hacia delante y otro hacia atrás.
  function velos(THREE, grp, forma, col, zPlaca, op) {
    for (const s of [1, -1]) { const g = new THREE.ShapeGeometry(forma, 10), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: new THREE.Color(col).multiplyScalar(op.vivo ? 0.5 : 0.3), transparent: true, opacity: op.vivo ? 0.9 : 0.8, roughness: 0.5, depthWrite: false, side: s > 0 ? THREE.FrontSide : THREE.BackSide })); m.position.z = zPlaca - s * 0.75; grp.add(suelto(m, 0)); }
  }
  // La purpurina de Pokémon Cristal, repartida por dentro del plástico.
  function motas(THREE, grp, x0, y0, x1, y1, z, L) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), tinta(THREE, unaVez('motas', () => { const K = 18, cv = document.createElement('canvas'); cv.width = (x1 - x0) * K; cv.height = (y1 - y0) * K; const x = cv.getContext('2d'); for (let i = 0; i < 7600; i++) { const r = 1.2 + Math.random() * 2.6; x.fillStyle = `rgba(${225 + Math.random() * 30},${240 + Math.random() * 15},255,${0.3 + Math.random() ** 2 * 0.7})`; x.fillRect(Math.random() * cv.width, Math.random() * cv.height, r, r); } x.clearRect((L[0] - x0) * K, (y1 - L[3]) * K, (L[2] - L[0]) * K, (L[3] - L[1]) * K); const q = new THREE.CanvasTexture(cv); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; return q; }))); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); m.material.polygonOffset = false; grp.add(suelto(m, 3));
  }
  // El plástico: casi invisible de frente, se cierra en los cantos y brilla donde le da la luz.
  function cristal(mat) {
    mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'float rasa = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 1.6); vec3 brilla = totalSpecular; diffuseColor.a = clamp(diffuseColor.a + rasa * 0.55 + dot(brilla, vec3(0.3, 0.6, 0.1)) * 0.6, 0.0, 0.96);\n#include <opaque_fragment>'); };
    mat.customProgramCacheKey = () => 'cristal-gbc'; return mat;
  }
  // Los de Game Boy Color, sin muesca. Con «ovalo», el de Kirby: el hueco del dedo es un óvalo con anillos y la pegatina va más abajo.
  const transGbc = (ovalo) => ({
    w: 57, h: 64.4, d: 8, col: '#a3a4ab', name: 'Cartucho', fija: 1,
    label: ovalo ? [-21.5, -28.4, 20.5, 7.9] : [-21.3, -26.7, 21.1, 10.4],
    build(THREE, grp, mat, col, lab, op = {}) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, k = BIS; cristal(mat);
      const cont = (q, st = 0) => { const s = new THREE.Shape(), X = hw - q, y0 = -hh + q, y1 = hh - q, g = 0.42 + q * 0.6, xi = X - 0.6, D = [23.8, 22, 20.2, 18.4, 16.6], xb = X - st;
        s.moveTo(-xb + 1, y0); s.lineTo(xb - 1, y0); s.quadraticCurveTo(xb, y0, xb, y0 + 1); if (st) { s.lineTo(xb, -21.5 + q); s.lineTo(X, -21.5 + q); } for (const y of [...D].reverse()) { s.lineTo(X, y - g); s.lineTo(xi, y - g); s.lineTo(xi, y + g); s.lineTo(X, y + g); }
        s.lineTo(X, y1 - 2.6); s.quadraticCurveTo(X, y1, X - 2.6, y1); s.quadraticCurveTo(0, y1 + q * 0.6, -X + 2.6, y1); s.quadraticCurveTo(-X, y1, -X, y1 - 2.6);
        for (const y of D) { s.lineTo(-X, y + g); s.lineTo(-xi, y + g); s.lineTo(-xi, y - g); s.lineTo(-X, y - g); } if (st) { s.lineTo(-X, -21.5 + q); s.lineTo(-xb, -21.5 + q); } s.lineTo(-xb, y0 + 1); s.quadraticCurveTo(-xb, y0, -xb + 1, y0); s.closePath(); return s; };
      let P = [], S = [], cy, yt, yb, gr; const X = 21.7;
      if (ovalo) { cy = 20.6; yt = cy + 7.9; yb = cy - 7.9; const a = 22.4; for (let i = 0; i < 96; i++) { const t = (i / 96) * Math.PI * 2 - Math.PI / 2; P.push([Math.cos(t) * a, cy + Math.sin(t) * 7.9]); S.push([Math.cos(t) * (a - 7.9), cy]); } gr = (q) => trazo(new THREE.Path(), P.map(([x, y]) => [x * (1 + q / a), cy + (y - cy) * (1 + q / 7.9)])); }
      else { yt = 28.1; yb = 13.6; const lado = (a, b, n, c = 0) => { for (let i = 0; i < n; i++) { const f = i / n, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f; P.push([x - Math.sign(x) * c * Math.sin(Math.PI * f), y]); } };
        lado([-X, yb], [X, yb], 40); lado([X, yb], [X, yt], 14, 0.9); lado([X, yt], [-X, yt], 40); lado([-X, yt], [-X, yb], 14, 0.9); cy = (yt + yb) / 2; const a = X - 6.5; for (const p of P) S.push([Math.max(-a, Math.min(a, p[0])), cy]); gr = (q) => trazo(new THREE.Path(), P.map(([x, y]) => [x + Math.sign(x) * q * Math.min(1, Math.abs(x) / 15), y + (y > cy ? q : -q)])); }
      const zp = -1.5; velos(THREE, grp, rr(new THREE.Shape(), -hw + 0.9, -hh + 0.9, hw - 0.9, hh - 0.9, 2), col, zp, op); if (op.brillo) motas(THREE, grp, -hw + 1, -hh + 1, hw - 1, hh - 1, F + 0.05, L);
      grp.add(slab(THREE, cont(0.9), -F, -0.02, 0.9, mat, 5)); const base = cont(0.9, 0.5); base.holes.push(gr(0.3)); grp.add(slab(THREE, base, 0, F - 0.5, 0.9, mat, 5));
      const marco = rr(new THREE.Shape(), -hw + 2.1, -hh + 1.9, hw - 2.1, hh - 1.9, [2, 2, 0.8, 0.8]); marco.holes.push(gr(k), holeRR(THREE, L[0] - 0.6 - k, L[1] - 0.6 - k, L[2] + 0.6 + k, L[3] + 0.6 + k, 1.4)); grp.add(slab(THREE, marco, F - 1.2, F, k, mat, 4));
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.5 + 0.03, 1.5, 1, 0, 2);
      const hu = cuenco(THREE, grp, mat, P, S, F - 0.16, (x, y, q) => (0.7 + 0.6 * (y - yb) / (yt - yb)) * (1 - q ** 6) + (ovalo && q > 0.66 ? 0.1 * Math.sin((q - 0.66) * 74) : 0), null); hu.material.onBeforeCompile = mat.onBeforeCompile; hu.material.customProgramCacheKey = mat.customProgramCacheKey;
      const W = ovalo ? 44.8 : X * 2, H = yt - yb, re = new THREE.Mesh(hu.geometry, tinta(THREE, unaVez(ovalo ? 'gbc-re-o' : 'gbc-re', () => moldeado(THREE, W, H, (x) => {
        if (ovalo) { palabra(x, 'Nintendo', 7, 6.5, 12.4, 2.3, { f: MANROPE, gordo: 0.6 }); palabra(x, 'GAME BOY', 21, 5.9, 16, 2.9, { f: MANROPE, incl: 0.2 }); x.lineWidth = 0.16; for (const q of [0.97, 0.91, 0.85]) { x.beginPath(); x.ellipse(W / 2, H / 2, (W / 2) * q, (H / 2) * q, 0, 0, 7); x.stroke(); } } else { logoGbc(x, 3.5, 4.1, 36.4); x.lineWidth = 0.3; for (const [y, a] of [[10.9, 8.4], [12.5, 6.8]]) { x.beginPath(); x.moveTo(a, y); x.quadraticCurveTo(W / 2, y + 0.5, W - a, y); x.stroke(); } } }, { ppm: 30, cuerpo: 0.16, luz: 0.85, sombra: 0.8 })))); re.position.z = 0.03; grp.add(suelto(re, 4));
      // Lo que se adivina dentro del molde: la pared que sujeta la placa, el escalón, el marco de la pegatina y la flecha.
      grabado(THREE, grp, [-hw, -hh, hw, hh], F + 0.03, ovalo ? 'gbc-molde-o' : 'gbc-molde', (x) => { x.lineWidth = 0.22; const caja = (a, b, c, e, r) => { x.beginPath(); x.roundRect(a, -e, c - a, e - b, r); x.stroke(); };
        caja(-25.4, -30.6, 25.4, 29.6, 1.2); caja(-26.6, -31.4, 26.6, 30.6, 1.6); caja(L[0] - 1.1, L[1] - 1.1, L[2] + 1.1, L[3] + 1.1, 1.8); x.lineWidth = 0.3; for (const s of [-1, 1]) for (const y of [0.5, 12, -12]) { x.beginPath(); x.moveTo(s * 25.4, y); x.lineTo(s * 26.6, y); x.stroke(); } for (const a of [-7, 7]) { x.beginPath(); x.moveTo(a, -29.6); x.lineTo(a, -31); x.stroke(); } x.beginPath(); x.moveTo(-27.4, 21.6); x.lineTo(-25.4, 21.6); x.moveTo(27.4, 21.6); x.lineTo(25.4, 21.6); x.stroke();
        if (!ovalo) { x.lineWidth = 0.26; x.lineJoin = 'round'; x.beginPath(); x.moveTo(-3, 28.5); x.lineTo(3, 28.5); x.lineTo(0, 31.3); x.closePath(); x.stroke(); } }, 1, { ppm: 22, luz: 0.5, sombra: 0.5 });
      const at = rr(new THREE.Shape(), -21.5, -22, 21.5, 14, 1.2); at.holes.push(holeRR(THREE, -20.6, -21.1, 20.6, 13.1, 0.8)); grp.add(slab(THREE, at, -F - 0.22, -F + 0.2, 0.12, mat, 2));
      grabado(THREE, grp, [-20, -19, 20, 3], -F - 0.03, 'gbc-detras', (x) => { x.textAlign = 'center'; x.font = MANROPE.replace('10px', '2px'); ['MODEL NO. CGB-002', 'PAT. PEND.', 'MADE IN JAPAN'].forEach((t, i) => x.fillText(t, 0, 5.5 + i * 3.6)); }, -1, { cuerpo: 0.35 });
      screw(THREE, grp, '#8d8f95', 0, 7.5, -F, 1.9, -1); conector(THREE, grp, 21.5, -hh, -F + 1.6, F - 2.4);
      placaColor(THREE, grp, { caja: [-24.3, -29.6, 24.4, 28], corte: -21.8, z: zp, clave: ovalo ? 'gbk' : 'gbc', chips: ovalo ? [[-4, 20.5, 8.5, 9, 10, 'MBC7'], [12, 20.5, 5, 6, 4, ''], [-15.5, 21, 3.4, 4, 4, '']] : [[-11.9, 20.9, 4.6, 5, 4, 'MM1134'], [-11.2, 11, 7.4, 8, 12, 'LH52256'], [-17.6, 14.6, 1.8, 1.2, 0, ''], [-18, 20, 1.2, 1.9, 0, '']], pila: ovalo ? null : [8.1, 16.7, 7.1, 0],
        serig: { pads: [[-23.3, 26.2, 2, 2.2], [-3.8, 18, 3.6, 2.6], [-23.2, 15.4, 1.8, 2], [21.4, 27, 2.2, 1.4], [-23.3, -19, 1.6, 1.6], [21.8, -19, 1.6, 1.6], [-1.4, 21.4, 1.1, 1.1]], t: [['U4', -13.4, 25.6, 1.3], ['MM1134A', -9, 25.6, 1.3], ['Batt', 0.3, 25.6, 1.3], ['CR1616', 5.8, 25.6, 1.3], ['DMG', 16.6, 25.6, 1.2], ['©2000 Nintendo', 14, 23.6, 0.9], ['C4', -20.4, 17, 1.1], ['16M/32M/64M MROM', -22.3, -16, 1.25, -Math.PI / 2], ['U1', -22.3, 6, 1.25, -Math.PI / 2], ['AGB-E01-20', 22.3, -4, 1.25, -Math.PI / 2], ['U2  256K SRAM', 22.3, 9, 1.25, -Math.PI / 2]] } });
    },
  });
  M.gbc = transGbc(false); M.gbk = transGbc(true);

  // Game Boy Advance: labio de arriba más ancho que el cuerpo, arco del dedo con el nombre, pegatina apaisada y flecha.
  // «alto» = los mm que sube de más el labio en los cartuchos con motor o sensor (Drill Dozer, WarioWare Twisted, Boktai…).
  M.gba = {
    w: 57, h: 33.7, d: 8, col: '#4a4b4e', name: 'Cartucho', fija: 1,
    label: [-20.5, -12.5, 20.45, 9.15],
    pega(alto) { return alto ? [-24.1, -13.5, 24.2, 8.4] : this.label; }, // en los altos la pegatina es más ancha
    build(THREE, grp, mat, col, lab, op = {}) {
      const { w, d } = this, E = op.alto || 0, hw = w / 2, base = -this.h / 2, top = this.h / 2 + E, F = d / 2, conArco = !E, L = this.pega(E), k = BIS, yl = 10.2, ya = 9.95, xb = 26.9, cu = E > 14 ? 7.5 : 3.6;
      const cuerpo = (q, y1) => rr(new THREE.Shape(), -xb + q, base + q, xb - q, y1, [0.2, 0.2, 0.9, 0.9]);
      const labio = (q, abre) => { const s = new THREE.Shape(), X = hw - q, a = yl + q, b = top - q, m = E > 14 ? 2.6 : 0, c = E > 14 ? 2.2 : E ? 0.7 : 0.25; // el borde de arriba va un poco combado, y en los altos se estrecha
        s.moveTo(-X + 0.9, a); if (abre) for (let i = 0; i <= 40; i++) { const u = i / 20 - 1; s.lineTo(u * (19 + q * 1.6), Math.max(a, ya + (5.1 + q) * (1 - u * u) ** 0.8)); } s.lineTo(X - 0.9, a); s.quadraticCurveTo(X, a, X, a + 0.9); s.lineTo(X - m, b - cu - c); s.quadraticCurveTo(X - m, b - c, X - m - cu, b - c * 0.6); s.quadraticCurveTo(0, b + c * 0.6, -X + m + cu, b - c * 0.6); s.quadraticCurveTo(-X + m, b - c, -X + m, b - cu - c); s.lineTo(-X, a + 0.9); s.quadraticCurveTo(-X, a, -X + 0.9, a); s.closePath(); return s; };
      // Arco del dedo: base recta y techo curvo.
      const P = [], S = [], N = 48; for (let i = 0; i < N; i++) P.push([-19 + (38 * i) / N, ya]); for (let i = 0; i < N; i++) { const u = 1 - (2 * i) / N; P.push([u * 19, ya + 5.1 * (1 - u * u) ** 0.8]); }
      for (const p of P) S.push([p[0] * 0.8, ya + 1.8 * (1 - (p[0] / 19) ** 2)]);
      grp.add(slab(THREE, cuerpo(0.6, yl + 2), -F + 0.7, 0, 0.6, mat, 4)); // concha de atrás
      const del = cuerpo(k, conArco ? ya - k : yl + 1); del.holes.push(holeRR(THREE, L[0] - 0.6 - k, L[1] - 0.6 - k, L[2] + 0.55 + k, L[3] + 0.55 + k, 1.1), tri(new THREE.Path(), 0, L[1] - 0.95 + k, L[1] - 3.1 + (E ? 0.6 : 0) - k * 1.2, 4.5 + k * 3, 0.7)); grp.add(slab(THREE, del, F - 1.5, F - 0.4, k, mat, 4));
      grp.add(slab(THREE, cuerpo(0.3, conArco ? ya - 0.3 : yl + 1), 0, F - 0.85, 0.3, mat, 3)); grp.add(slab(THREE, cuerpo(0.3, yl + 1), 0, F - 2.2, 0.3, mat, 3));
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.85 + 0.03, 1, 1, 0, 1);
      // Labio: concha de atrás y de delante, con el arco abierto.
      grp.add(slab(THREE, labio(0.8), -F, F - 2.1, 0.8, mat, 5));
      grp.add(slab(THREE, labio(conArco ? 0.55 : 0.8, conArco), F - 3.2, F, conArco ? 0.55 : 0.8, mat, 5));
      if (conArco) {
        const nom = unaVez('gba', () => relieve(THREE, 38, 5.1, (x) => { palabra(x, 'GAME BOY', 6.9, 2.35, 11.9, 1.95); palabra(x, 'ADVANCE', 19.3, 2.35, 12, 1.95); }, { ppm: 34 }));
        cuenco(THREE, grp, mat, P, S, F - 0.3, (x, y, q) => (0.25 + 1.15 * Math.max(0, (y - ya) / 5.1)) * (1 - q ** 5), nom);
      } else {
        letras(THREE, grp, mat, -13, yl + 1, 13, yl + 4, F + 0.01, 'gba-alto', (x) => { palabra(x, 'GAME BOY', 1, 0.5, 11.9, 1.9); palabra(x, 'ADVANCE', 13.4, 0.5, 11.6, 1.9); });
        if (op.rayas) ribs(THREE, grp, mat, { x0: -25, x1: 25, y0: yl + 6.2, y1: top - 2.6, n: 5, z: F, thick: 1.1, out: 0.45 });
      }
      // Detrás: rayas del agarre, letras del molde y tornillo.
      ribs(THREE, grp, mat, { x0: -18, x1: 18, y0: yl + 1.6, y1: yl + 5, n: 3, z: -F, side: -1, thick: 0.6, out: 0.3 });
      letras(THREE, grp, mat, -19, -12, 19, 0, -F + 0.68, 'gba-detras', (x) => { x.textAlign = 'center'; x.font = MANROPE.replace('10px', '1.7px'); ['MODEL NO. AGB-002', 'PAT. PEND.', 'MADE IN JAPAN'].forEach((t, i) => x.fillText(t, 19, 3.4 + i * 2.9)); }, -1);
      screw(THREE, grp, col, 0, 5, -F + 0.7, 1.7, -1); conector(THREE, grp, 21, base, -F + 2, F - 2.2);
      if (op.trans) placa(THREE, grp, { x: 24, y0: base + 1, y1: E ? top - 4 : 14.5, z: -1.3, pila: E ? null : [11.5, 9.6, 4.6] });
      if (E) for (const c of grp.children) c.position.y -= E / 2; // el centro, en el medio del cartucho entero
      return [w, this.h + E, d];
    },
  };

  // ---------- Sobremesa y tarjetas, con todo el detalle (3.17.0) ----------
  // Medidas sacadas de fotos de cartuchos reales. La cara de delante y la de detrás son una «piel»: una malla fina con la
  // hondura de cada punto (cantos redondeados, juntas, huecos del dedo, estrías, agujeros de los tornillos).
  const suave = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  // Distancia a un rectángulo de esquinas redondeadas (negativa por dentro).
  const cajaR = (x, y, [x0, y0, x1, y1], r = 0) => { const a = Math.abs(x - (x0 + x1) / 2) - (x1 - x0) / 2 + r, b = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - r; };
  const hueco = (d, hondo, w = 0.35) => (d >= 0 ? 0 : hondo * suave(-d / w)); // hondura de un hueco a «d» de su borde
  const junta = (x, a = 0.4, hondo = 0.8) => (Math.abs(x) >= a ? 0 : hondo * (1 - (Math.abs(x) / a) ** 2)); // línea hundida
  const canto = (d, R, T = R) => (d >= R ? 0 : T * (1 - Math.sqrt(Math.max(0, 1 - (1 - Math.max(0, d) / R) ** 2)))); // canto redondeado
  const bisel = (d, A, T) => (d >= A ? 0 : T * (1 - Math.max(0, d) / A)); // canto en rampa
  const flecha = (x, y, cx, yt, yb, a) => { const l = Math.hypot(a, yt - yb); return Math.max(y - yt, ((Math.abs(x - cx) - a) * (yt - yb) + (yt - y) * a) / l); }; // distancia a un triángulo hacia abajo
  function lineas(a, b, paso, marcas = [], finas = []) {
    const v = [a, b]; for (const [p, q, e] of finas) for (let t = p; t <= q; t += e) if (t > a && t < b) v.push(t); for (let i = 1, n = Math.ceil((b - a) / paso); i < n; i++) v.push(a + ((b - a) * i) / n);
    for (const m of marcas) for (const e of [-0.4, -0.2, 0, 0.2, 0.4]) if (m + e > a && m + e < b) v.push(m + e);
    v.sort((p, q) => p - q); return v.filter((n, i) => !i || n - v[i - 1] > 0.02 || n === b);
  }
  // «o»: X e Y = líneas de la malla; izq/der(y) y arr/aba(x) = contorno; canto(x, y, d) y hondo(x, y) = lo que baja desde «z».
  function piel(THREE, grp, mat, z, o, side = 1) {
    const nx = o.X.length, ny = o.Y.length, pos = [], nor = [], uv = [], co = [], idx = [], E = 0.06;
    const alt = (x, y) => o.canto(x, y, Math.min(x - o.izq(y), o.der(y) - x, o.arr(x) - y, y - o.aba(x))) + o.hondo(x, y);
    for (const y0 of o.Y) for (const x1 of o.X) {
      const x0 = o.tuerce ? o.tuerce(x1, y0) : x1, x = Math.max(o.izq(y0), Math.min(o.der(y0), x0)), y = Math.max(o.aba(x), Math.min(o.arr(x), y0)), p = o.hondo(x, y), h = alt(x, y);
      const gx = (alt(x + E, y) - alt(x - E, y)) / (2 * E), gy = (alt(x, y + E) - alt(x, y - E)) / (2 * E), l = Math.hypot(gx, gy, 1), v = 1 - 0.5 * suave(p / 3.2);
      pos.push(x, y, side * (z - h)); nor.push(gx / l, gy / l, side / l); uv.push(x, y); co.push(v, v, v);
    }
    for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; if (side > 0) idx.push(a, b, d, a, d, c); else idx.push(a, d, b, a, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(co, 3)); g.setIndex(idx);
    const m2 = mat.clone(); m2.vertexColors = true; const m = new THREE.Mesh(g, m2); m.castShadow = m.receiveShadow = true; grp.add(m);
    return (x, y) => side * (z - alt(x, y));
  }
  // Paredes: la tira que une las dos pieles por el contorno (lista de puntos). «za» y «zb» = hasta dónde llega detrás y delante
  // en cada punto, para que un hueco abierto por el borde se vea abierto también por el canto.
  function paredes(THREE, grp, mat, P, za, zb, suaves) {
    const pos = [], uv = [], nor = [], N = suaves && P.map((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, (p[0] - q[0]) / l]; });
    const junto = (i, j) => { const a = N[i], b = N[(j + P.length) % P.length]; if (a[0] * b[0] + a[1] * b[1] < 0.8) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
    P.forEach((p, i) => { const na = N && junto(i, i - 1), nb = N && junto(i, i + 1); const q = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.2)); for (let j = 0; j < n; j++) {
      const f = j / n, g = (j + 1) / n, ax = p[0] + (q[0] - p[0]) * f, ay = p[1] + (q[1] - p[1]) * f, bx = p[0] + (q[0] - p[0]) * g, by = p[1] + (q[1] - p[1]) * g, e = 1e-3, m = (u, v) => [u - Math.sign(u) * e, v - Math.sign(v) * e];
      const a0 = za(...m(ax, ay)), a1 = zb(...m(ax, ay)), b0 = za(...m(bx, by)), b1 = zb(...m(bx, by)); pos.push(ax, ay, a0, bx, by, b0, bx, by, b1, ax, ay, a0, bx, by, b1, ax, ay, a1); uv.push(ax + ay, a0, bx + by, b0, bx + by, b1, ax + ay, a0, bx + by, b1, ax + ay, a1);
      if (N) { const me = (t) => [na[0] + (nb[0] - na[0]) * t, na[1] + (nb[1] - na[1]) * t, 0], A = me(f), B = me(g); nor.push(...A, ...B, ...B, ...A, ...B, ...A); }
    } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; grp.add(m);
  }
  // Cabeza del tornillo de seguridad, al fondo de su agujero.
  function cabeza(THREE, grp, x, y, z, side, r = 1.9, col = 0xb9a878) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.86, 1, 28), new THREE.MeshStandardMaterial({ color: col, metalness: 0.95, roughness: 0.32 })); c.rotation.x = side * Math.PI / 2; c.position.set(x, y, z); grp.add(c);
    const k = new THREE.Mesh(new THREE.CircleGeometry(r * 0.36, 6), new THREE.MeshStandardMaterial({ color: 0x17150f, roughness: 0.9 })); k.position.set(x, y, z + side * 0.52); if (side < 0) k.rotation.y = Math.PI; grp.add(k);
  }
  // El sello «Nintendo» del molde.
  function sello(x, X, Y, w, h) { x.lineWidth = h * 0.09; x.beginPath(); x.roundRect(X + h * 0.05, Y + h * 0.05, w - h * 0.1, h * 0.9, h * 0.45); x.stroke(); palabra(x, 'Nintendo', X + w * 0.12, Y + h * 0.24, w * 0.76, h * 0.5, { f: MANROPE, gordo: 0.5 }); }
  // Pegatina de avisos de detrás: renglones de texto pequeño sobre un fondo.
  function avisos(THREE, grp, clave, [x0, y0, x1, y1], z, fondo, tinta, dibuja, r = 1.4) {
    const w = x1 - x0, h = y1 - y0, map = unaVez(clave, () => { const K = 14, cv = document.createElement('canvas'); cv.width = w * K; cv.height = h * K; const x = cv.getContext('2d'); x.fillStyle = fondo; x.fillRect(0, 0, cv.width, cv.height); x.scale(K, K); x.fillStyle = x.strokeStyle = tinta; dibuja(x, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; });
    const g = new THREE.ShapeGeometry(rr(new THREE.Shape(), -w / 2, -h / 2, w / 2, h / 2, r), 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
    const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map, color: 0xd2d2d2, roughness: 0.5, clearcoat: 0.15 })); m.rotation.y = Math.PI; m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); m.receiveShadow = true; grp.add(m);
  }
  const renglones = (x, L, X, Y, alto, paso) => { x.font = MANROPE.replace('10px', alto + 'px'); L.forEach((t, i) => x.fillText(t, X, Y + i * paso)); };
  const espejo = (P) => [...P, ...P.map(([x, y]) => [-x, y]).reverse()]; // media silueta (la derecha, de abajo arriba) → entera

  // Nintendo 64: arco de arriba, juntas a los lados de la pegatina, cantos muy redondos y el escalón de abajo.
  M.n64 = {
    w: 116, h: 76.5, d: 18, col: '#8f9196', name: 'Cartucho',
    label: [-28.4, -32.1, 28.4, 31.4], tono: [[0.05, 0.35, 0.17, 0.6], [0.83, 0.35, 0.95, 0.6]],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, R = 4.2, G = 34.3, arco = (x) => hh - 0.003 * x * x - (Math.abs(x) > 55 ? 0.5 * (Math.abs(x) - 55) ** 2 * 0.6 : 0);
      const P = [[-hw, -hh], [hw, -hh]]; for (let i = 0; i <= 60; i++) { const x = hw - (w * i) / 60; P.push([x, arco(x)]); } 
      const base = { X: lineas(-hw, hw, 0.8, [-hw, hw, -hw + 1, hw - 1, -hw + 2, hw - 2, -G, G, L[0], L[2], -49, 49]), Y: lineas(-hh, hh, 0.6, [-hh, -15.8, L[1], L[3]]), izq: () => -hw, der: () => hw, arr: arco, aba: () => -hh,
        canto: (x, y) => Math.max(canto(hw - Math.abs(x), R), canto(arco(x) - y, 1.6, R), canto(y + hh, 0.7, R)) };
      const zb = piel(THREE, grp, mat, F, { ...base, hondo: (x, y) => junta(Math.abs(x) - G, 0.45, 1.1) + hueco(cajaR(x, y + 0.0014 * x * x, [L[0] - 0.6, L[1] - 0.6, L[2] + 0.6, L[3] + 0.6], 3.6), 0.55) + hueco(cajaR(Math.abs(x), y, [48.8, -60, 80, -15.8], 3.6), 1, 0.5) });
      const lam = grp.children.length; addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.55 + 0.05, 3.1, 1, 0, 1);
      if (grp.children[lam]) { const p = grp.children[lam].geometry.attributes.position; for (let i = 0; i < p.count; i++) { const f = (p.getY(i) - L[1]) / (L[3] - L[1]); p.setY(i, p.getY(i) - f * 0.0014 * p.getX(i) ** 2); } } // el borde de arriba sigue el arco
      const T = [[-33.4, hh - 9.8], [33.4, hh - 9.8]], A = [-39.4, hh - 62.4, 39.4, hh - 22.4];
      const za = piel(THREE, grp, mat, F, { ...base, X: lineas(-hw, hw, 0.7, [-hw, hw, -hw + 1, hw - 1, -hw + 2, hw - 2, -33.4, 33.4, -39.8, 39.8, -50.5, 50.5, -40, 40]), Y: lineas(-hh, hh, 0.6, [-hh, -hh + 9.5, A[1], A[3]]),
        hondo: (x, y) => { const s = Math.min(...T.map(([a, b]) => Math.hypot(x - a, y - b))); const a = cajaR(x, y, [A[0] - 0.4, A[1] - 0.4, A[2] + 0.4, A[3] + 0.4], 1.8); return Math.max(a > 0 ? junta(Math.abs(x) - 33.4, 0.45, 0.9) : 0, hueco(s - 2.6, 2.2, 0.4)) + hueco(a, 0.45) + hueco(cajaR(Math.abs(x), y, [39.8, -60, 50.4, -hh + 9.5], 1.2), 3.4, 0.6); } }, -1); paredes(THREE, grp, mat, P, za, zb);
      for (const [x, y] of T) cabeza(THREE, grp, x, y, -F + 1.9, -1, 2.2);
      letras(THREE, grp, mat, -16, hh - 17, 16, hh - 7.4, -F - 0.02, 'n64-sello', (x) => sello(x, 1.6, 1.1, 28.8, 7.4), -1);
      avisos(THREE, grp, 'n64-avisos', A, -F + 0.4, '#4b4c5e', '#dcdde6', (x) => { palabra(x, 'NINTENDO', 9.5, 2.6, 17, 2.1, { f: MANROPE, gordo: 0.4 }); palabra(x, '64', 27, 2, 2.6, 1.5, { f: MANROPE }); palabra(x, 'GAME PAK', 9.5, 6, 15.5, 2.1, { f: MANROPE, gordo: 0.4 }); x.fillRect(9.5, 5.2, 17, 0.2); palabra(x, 'N', 3, 2.6, 5, 5.5);
        renglones(x, ['CAUTION'], 3, 12, 1.9, 2); renglones(x, ['• DO NOT TURN THE POWER SWITCH ON AND OFF RAPIDLY.', '• DO NOT TOUCH THE EDGE CONNECTOR WITH YOUR FINGERS.', '• THIS GAME PAK MUST BE CLEANED REGULARLY.'], 3, 15, 1.55, 2.2); x.fillRect(3, 21.4, 72.5, 0.15);
        renglones(x, ['ATTENTION'], 3, 24, 1.9, 2); renglones(x, ['• NE PAS TOUCHER AU CONNECTEUR PLAT DE LA CARTOUCHE.', '• VEILLEZ A NETTOYER REGULIEREMENT VOTRE CARTOUCHE DE JEU.'], 3, 27, 1.55, 2.2); x.fillRect(3, 31.2, 72.5, 0.15);
        renglones(x, ['WICHTIG'], 3, 33.8, 1.9, 2); renglones(x, ['• DIE KONTAKTE NICHT MIT DEN FINGERN BERÜHREN.'], 3, 36.6, 1.55, 2.2); renglones(x, ['NUS-EUR-1'], 62, 4.4, 1.9, 2); });
      conector(THREE, grp, 33, -hh, -F + 4, F - 4);
    },
  };

  // Super Nintendo (Europa) y Super Famicom: muescas de los lados, ranura del dedo con su taco en medio y las juntas de abajo.
  M.sfc = {
    w: 128, h: 90, d: 20, col: '#a9aaae', name: 'Cartucho',
    label: [-54, 2.3, 54, 39.5], tono: [[0.2, 0.76, 0.8, 0.95]],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, R = 2.4, MU = [38.6, 34.4, 30.2, 26, 21.8], G = 43.6;
      const borde = (y) => { let m = 0; for (const c of MU) { const t = Math.abs(y - c); if (t < 1.15) m = Math.max(m, 1.7 * Math.sqrt(1 - (t / 1.15) ** 2)); } return hw - m; }, arr = (x) => hh - (Math.abs(x) > hw - 3.5 ? 3.5 - Math.sqrt(Math.max(0, 12.25 - (Math.abs(x) - hw + 3.5) ** 2)) : 0);
      const M2 = [[hw, -hh]]; for (const y of lineas(-hh + 0.1, hh - 3.5, 40, [...MU].reverse().flatMap((c) => [c - 1, c - 0.5, c, c + 0.5, c + 1]))) M2.push([borde(y), y]); for (let i = 0; i <= 8; i++) { const x = hw - (3.5 * i) / 8; M2.push([x, arr(x)]); } 
      const base = { X: lineas(-hw, hw, 0.9, [-hw, hw, -hw + 0.9, hw - 0.9, -hw + 1.8, hw - 1.8, -hw + 2.7, hw - 2.7, -G, G, L[0], L[2]]), Y: lineas(-hh, hh, 0.6, [-hh, hh, hh - 1.2, ...MU, L[1], L[3], -10.2, -18.4]), izq: (y) => -borde(y), der: borde, arr, aba: () => -hh,
        canto: (x, y) => Math.max(canto(borde(y) - Math.abs(x), R), canto(arr(x) - y, 1.8, R), canto(y + hh, 0.8, R)) };
      const TO = [[-56.5, -39.1], [56.5, -39.1]], S = [-37, -18.4, 37, -10.2];
      const zb = piel(THREE, grp, mat, F, { ...base, hondo: (x, y) => { const ax = Math.abs(x), t = Math.min(...TO.map(([a, b]) => Math.hypot(x - a, y - b))), q = cajaR(x, y, S, 2.6), dentro = hueco(q, 2.6, 1.1);
        const fondo = dentro && q < -1.1 ? (ax < 13 ? -0.9 * suave((13 - ax) / 0.4) : 0) + (ax > 13 ? -0.35 * (0.5 + 0.5 * Math.cos((y + 14.3) * 2 * Math.PI / 1.25)) : 0) : 0;
        return Math.max(y < L[1] - 1 || y > L[3] + 1 ? junta(ax - G, 0.42, 0.9) : 0, hueco(t - 2.5, 2.4, 0.4)) + hueco(cajaR(x, y, [L[0] - 0.6, L[1] - 0.6, L[2] + 0.6, L[3] + 0.6], 4.2), 0.6) + dentro + fondo; } });
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.6 + 0.05, 3.7, 1, 0, 1); for (const [x, y] of TO) cabeza(THREE, grp, x, y, F - 2, 1, 2.1);
      // Detrás: rayas finas, el recuadro del sello y la pegatina de avisos.
      const A = [-35.8, -37, 35.8, -5.2], N = [-23, 19.5, 23, 36.5];
      const za = piel(THREE, grp, mat, F, { ...base, Y: lineas(-hh, hh, 0.35, [-hh, hh, hh - 1.2, ...MU]), hondo: (x, y) => { const ax = Math.abs(x), t = Math.min(...TO.map(([a, b]) => Math.hypot(x - a, y - b))), n = cajaR(x, y, N, 1.4), a = cajaR(x, y, [A[0] - 0.5, A[1] - 0.5, A[2] + 0.5, A[3] + 0.5], 1.6);
        return Math.max(junta(ax - G, 0.42, 0.9), hueco(t - 2.4, 3, 0.4)) + hueco(n, 0.5) + hueco(a, 0.45) + (ax < G - 1 && n > 0.4 && a > 0.4 && Math.abs(y) < hh - 3 ? 0.16 * (0.5 + 0.5 * Math.cos((y * 2 * Math.PI) / 1.7)) : 0); } }, -1); paredes(THREE, grp, mat, espejo(M2), za, zb);
      letras(THREE, grp, mat, -21, 21, 21, 35, -F + 0.48, 'sfc-sello', (x) => { sello(x, 6.5, 1.6, 29, 6.6); renglones(x, ['PAT. PEND.   MADE IN JAPAN'], 7.4, 11.8, 1.9, 2); }, -1);
      avisos(THREE, grp, 'sfc-avisos', A, -F + 0.4, '#a29fa6', '#2e2c33', (x) => { renglones(x, ['IMPORTANT'], 2.5, 3.6, 2, 2); renglones(x, ['MODEL NO.: SNSP-006'], 48, 3.6, 1.6, 2); renglones(x, ['• DO NOT TURN THE POWER SWITCH ON AND OFF RAPIDLY.', '• DO NOT TOUCH THE EDGE CONNECTOR WITH YOUR FINGERS.', '• THIS GAME PAK MUST BE CLEANED REGULARLY.'], 2.5, 6.4, 1.5, 2.1);
        x.fillRect(2.5, 11.9, 66.6, 0.15); renglones(x, ['ATTENTION'], 2.5, 14.5, 2, 2); renglones(x, ['• NE PAS TOUCHER AU CONNECTEUR PLAT DE LA CARTOUCHE.', '• VEILLEZ A NETTOYER REGULIEREMENT VOTRE CARTOUCHE DE JEU.'], 2.5, 17.2, 1.5, 2.1);
        x.fillRect(2.5, 20.6, 66.6, 0.15); renglones(x, ['WICHTIG'], 2.5, 23.2, 2, 2); renglones(x, ['• DIE KONTAKTE NICHT MIT DEN FINGERN BERÜHREN.', '• DIESE SPIELKASSETTE MUSS REGELMÄSSIG GEREINIGT WERDEN.'], 2.5, 25.9, 1.5, 2.1); });
      conector(THREE, grp, 47, -hh, -F + 4, F - 4);
    },
  };

  // Super Nintendo americano: los lados en bloques, el centro más saliente y el hueco del dedo con sus dos aletas.
  M.snesus = {
    w: 136, h: 87, d: 20, col: '#a9a7ac', name: 'Cartucho',
    label: [-42.2, 5, 42.2, 43.3], tono: [[0.17, 0.48, 0.83, 0.56]],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, R = 2.6, C = 47.2, BL = [16.7, 30.8, 45, 59.2, 73.3].map((v) => hh - v), arr = (x) => (Math.abs(x) > C ? hh - 2.7 : hh);
      
      const TO = [[-56, hh - 80], [56, hh - 80]], yh = hh - 52.3, H = [-43.6, -90, 43.6, yh];
      const base = { X: lineas(-hw, hw, 0.9, [-hw, hw, -hw + 1, hw - 1, -hw + 2, hw - 2, -C, C, -C - 0.5, C + 0.5, -C + 0.6, C - 0.6, L[0], L[2], -43.6, 43.6, -42.8, 42.8, -12.6, 12.6]), Y: lineas(-hh, hh, 0.6, [-hh, hh, hh - 2.7, ...BL, L[1], yh, yh - 0.8]), izq: () => -hw, der: () => hw, arr, aba: () => -hh,
        canto: (x, y) => Math.max(canto(hw - Math.abs(x), R), canto(arr(x) - y, 1, R), canto(y + hh, 0.8, R)) };
      const lados = (x, y) => (Math.abs(x) > C ? 1.5 + Math.max(...BL.map((b) => junta(y - b, 0.42, 0.9)), junta(Math.abs(x) - C, 0.7, 0.8)) : canto(C - Math.abs(x), 1, 1.5));
      const zb = piel(THREE, grp, mat, F, { ...base, hondo: (x, y) => { const ax = Math.abs(x), t = Math.min(...TO.map(([a, b]) => Math.hypot(x - a, y - b))), q = cajaR(x, y, H, 3.4); let v = Math.max(lados(x, y), hueco(t - 2.5, 3.8, 0.4));
        if (q < 0) { const s = suave((yh - y) / 24), f = 3.4 - 2.3 * s, al = Math.max(0, 1 - Math.abs(ax - 12.6) / 0.45); v += Math.min(1, -q / 1.4) ** 0.6 * (al ? f - Math.max(0, f - 1.5) * suave(al * 1.6) : f); }
        return v + hueco(cajaR(x, y, [L[0] - 0.6, L[1] - 0.6, L[2] + 0.6, 80], 3.4), 0.6); } });
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.6 + 0.05, [0.2, 0.2, 2.9, 2.9], 1, 0, 1); for (const [x, y] of TO) cabeza(THREE, grp, x, y, F - 3.3, 1, 2.1);
      const A = [-39.6, hh - 46.5, 39.6, hh - 15.2];
      const za = piel(THREE, grp, mat, F, { ...base, hondo: (x, y) => { const ax = Math.abs(x), a = cajaR(x, y, [A[0] - 0.5, A[1] - 0.5, A[2] + 0.5, A[3] + 0.5], 1.4); return (a > 0.4 ? Math.max(...BL.map((b) => junta(y - b, 0.4, ax > 41 ? 0.9 : 0.4))) : 0) + hueco(a, 0.45) + hueco(cajaR(ax, y, [53.5, -90, 59, hh - 74], 2.6), 3, 0.5); } }, -1); paredes(THREE, grp, mat, espejo([[hw, -hh], [hw, hh - 2.7], [C, hh - 2.7], [C, hh]]), za, zb);
      avisos(THREE, grp, 'snes-avisos', A, -F + 0.4, '#6d6a72', '#e4e2e8', (x) => { renglones(x, ['IMPORTANT'], 3.5, 5, 2.6, 2); renglones(x, ['MODEL NO. SNS-006'], 22, 3.4, 1.4, 2); renglones(x, ['MADE IN JAPAN'], 64, 3.4, 1.4, 2); renglones(x, ['• POWER MUST BE OFF BEFORE LOADING OR REMOVING A GAME PAK.', '• THIS GAME PAK MUST BE CLEANED REGULARLY.', '   REFER TO THE CONSUMER INFORMATION BOOKLET FOR', '   ADDITIONAL PRECAUTIONS AND MAINTENANCE DETAILS.', '• Veuillez consulter le manuel de l\'utilisateur.', '• Para precauciones y avisos, consulte al folleto.'], 3.5, 9, 2.1, 3.2); });
      letras(THREE, grp, mat, -15.5, hh - 70.6, 15.5, hh - 61, -F - 0.02, 'snes-sello', (x) => sello(x, 1, 1.2, 29, 7.2), -1);
      conector(THREE, grp, 45, -hh, -F + 4, F - 4);
    },
  };

  // NES: columna de estrías con el hueco del dedo arriba, pegatina hasta el borde, flecha hundida y la base más estrecha. Detrás,
  // cantos en rampa, el hueco del dedo, cinco tornillos y la pegatina de avisos.
  M.nes = {
    w: 120, h: 133.8, d: 17, col: '#8e8e8e', name: 'Cartucho',
    label: [-11.8, -24.4, 44.2, 66.7], tono: [[0.45, 0.85, 0.9, 0.97]],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, R = 1.2, sx = 53, sy = -42.2, x0 = -41.4, x1 = -15.2, yp = hh - 17.5, yb = -53.8;
      const izq = (y) => (y < sy ? -sx : -hw), der = (y) => (y < sy ? sx : hw), aba = (x) => (Math.abs(x) > sx ? sy : -hh);
      
      const base = { X: lineas(-hw, hw, 0.9, [-hw, hw, -hw + 0.7, hw - 0.7, -sx, sx, x0, x1, L[0], L[2]], [[-5.6, 6, 0.15]]), Y: lineas(-hh, hh, 0.45, [-hh, hh, hh - 0.8, sy, L[1], yp, yb], [[hh - 109.4, hh - 99.4, 0.15]]), izq, der, arr: () => hh, aba, canto: (x, y, e) => canto(e, 0.9, R) };
      const paso = (yp - 0.4 - yb) / 20, bar = (y, p) => { const t = ((y % p) + p) % p, e = Math.min(t, p - t); return 1.1 * (1 - suave((e - 0.35) / 0.4)); };
      const zb = piel(THREE, grp, mat, F, { ...base, hondo: (x, y) => { let v = Math.max(junta(x - x0, 0.45, 1), junta(x - x1, 0.45, 1));
        if (x > x0 && x < x1) { if (y > yp) v += hueco(cajaR(x, y, [x0, yp, x1, 200], 1.6), 2.6, 0.5) + 0.6 * bar(y - hh, 5); else if (y > yb) v += bar(y - yb, paso); else v += junta(y - yb, 0.45, 1); }
        const ax = Math.abs(x); if (y > hh - 1.3 && ax > 45.4 && ax < 56.2) v += 1.4;
        return v + hueco(cajaR(x, y, [L[0] - 0.5, L[1] - 0.5, L[2] + 0.5, 200], 1.8), 0.55) + hueco(flecha(x, y, 0.2, hh - 99.8, hh - 108.9, 5.4), 0.7, 0.35); } });
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.55 + 0.05, [0.2, 0.2, 1.4, 1.4], 1, 0, 1);
      const TO = [[-52.4, hh - 8], [52.4, hh - 8], [0, hh - 58.3], [-52.4, hh - 99.7], [52.4, hh - 99.7]], A = [-40, hh - 96.2, 40, hh - 64.4], N = [-25, hh - 122.2, 25, hh - 107.2];
      const za = piel(THREE, grp, mat, F, { ...base, X: lineas(-hw, hw, 0.8, [-hw, hw, -54.4, 54.4, -sx, sx, x0, x1, ...TO.map((t) => t[0])]), canto: (x, y) => Math.max(y > sy ? bisel(hw - Math.abs(x), 5.6, 3.2) : canto(sx - Math.abs(x), 0.8, 3.2), bisel(hh - y, 5.2, 3.2), canto(y - aba(x), 0.8, 3.2)),
        hondo: (x, y) => { const t = Math.min(...TO.map(([a, b]) => Math.hypot(x - a, y - b))); return hueco(t - 2.7, 2.6, 0.5) + hueco(cajaR(x, y, [x0, yp, x1, 200], 1.6), 2.4, 0.6) + (x > x0 + 0.5 && x < x1 - 0.5 && y > yp + 0.5 ? 0.6 * bar(y - hh, 5) : 0) + hueco(cajaR(x, y, [A[0] - 0.4, A[1] - 0.4, A[2] + 0.4, A[3] + 0.4], 1.8), 0.4) + hueco(cajaR(x, y, N, 0.4), 0.6); } }, -1); paredes(THREE, grp, mat, espejo([[sx, -hh], [sx, sy], [hw, sy], [hw, hh]]), za, zb);
      for (const [x, y] of TO) cabeza(THREE, grp, x, y, -F + (Math.abs(x) > 50 && y > 0 ? 3 : 2.3), -1, 2.2, 0xb4b6ba);
      avisos(THREE, grp, 'nes-avisos', A, -F + 0.34, '#58535e', '#e6e3ea', (x, W) => { palabra(x, 'CAUTION', W / 2 - 10.6, 3.6, 21.2, 3.2, { f: MANROPE, gordo: 0.3 }); x.fillRect(W / 2 - 15, 8, 30, 0.45); renglones(x, ['• DO NOT STORE IN EXTREME TEMPERATURES.', '• DO NOT IMMERSE IN WATER.', '• DO NOT CLEAN WITH BENZENE, THINNER,', '   ALCOHOL OR OTHER SUCH SOLVENTS.'], 3.8, 12.4, 2.85, 4.3); palabra(x, 'Nintendo', W - 23.5, 26.6, 18.5, 2.9, { f: MANROPE, gordo: 0.8 }); });
      letras(THREE, grp, mat, N[0] + 1, N[1] + 1, N[2] - 1, N[3] - 1, -F + 0.58, 'nes-sello', (x) => { palabra(x, 'Nintendo', 7.6, 2, 20, 3, { f: MANROPE, gordo: 0.7 }); renglones(x, ['PAT. PEND.  MADE IN JAPAN'], 7.6, 10.4, 2.3, 2); }, -1);
      conector(THREE, grp, 47, -hh, -F + 3.6, F - 2);
    },
  };

  // Famicom: cantos en rampa alrededor, pegatina apaisada en su marco y la base más estrecha. «alto» = los mm de más de los
  // cartuchos altos (los de Konami con chip, Koei, los dorados…); «lab.sitio» = dónde va la pegatina en la foto.
  M.fc = {
    w: 108, h: 70, d: 17, col: '#d9d5cb', name: 'Cartucho',
    label: [-45.2, -18, 45.2, 25.8], tono: [[0.12, 0.89, 0.88, 0.96]],
    build(THREE, grp, mat, col, lab, op = {}) {
      const { w, d } = this, E = op.alto || 0, h = this.h + E, hw = w / 2, hh = h / 2, F = d / 2, L = (lab && lab.sitio) || (E ? [-45.2, -hh + 17 + E * 0.35, 45.2, hh - 9.2] : this.label), sx = 45.7, sy = -hh + 9.8, T = 3;
      const izq = (y) => (y < sy ? -sx : -hw), der = (y) => (y < sy ? sx : hw), aba = (x) => (Math.abs(x) > sx ? sy : -hh), arr = (x) => hh - (Math.abs(x) > hw - 1.6 ? 1.6 - Math.sqrt(Math.max(0, 2.56 - (Math.abs(x) - hw + 1.6) ** 2)) : 0);
      const P = [[sx, -hh], [sx, sy], [hw, sy]]; for (let i = 0; i <= 6; i++) { const x = hw - (1.6 * i) / 6; P.push([x, arr(x)]); } 
      const base = { X: lineas(-hw, hw, 0.8, [-hw, hw, -hw + 5.4, hw - 5.4, -sx, sx, L[0], L[2], L[0] - 1.8, L[2] + 1.8], [[-hw, -sx, 0.27], [sx, hw, 0.27]]), Y: lineas(-hh, hh, 0.6, [-hh, hh, hh - 5.4, sy, sy + 3, L[1], L[3], L[1] - 1.8, L[3] + 1.8], [[sy, sy + 3, 0.15], [hh - 5.4, hh, 0.27]]), izq, der, arr, aba };
      const zb = piel(THREE, grp, mat, F, { ...base, canto: (x, y) => { const ax = Math.abs(x); return Math.max(y > sy ? bisel(hw - ax, 5.4, T) : canto(sx - ax, 0.7, T), bisel(arr(x) - y, 5.4, T), ax > sx ? bisel(y - sy, 3, T) : canto(y + hh, 0.8, T)); },
        hondo: (x, y) => { const m = cajaR(x, y, [L[0] - 1.8, L[1] - 1.8, L[2] + 1.8, L[3] + 1.8], 1.6); return -0.45 * suave((0.7 - Math.abs(m)) / 0.5) + hueco(cajaR(x, y, [L[0] - 0.5, L[1] - 0.5, L[2] + 0.5, L[3] + 0.5], 1.4), 0.5); } });
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.5 + 0.05, 1, 1, 0, 1);
      // Rayitas del agarre en los cantos de los lados.
      const n = 26, ray = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.45, d - T - 3), mat, n * 2), M4 = new THREE.Matrix4(); for (let i = 0; i < n * 2; i++) ray.setMatrixAt(i, M4.makeTranslation((i % 2 ? 1 : -1) * hw, hh - 5 - (i >> 1) * 0.92, -0.8)); ray.castShadow = true; grp.add(ray);
      const b0 = L[1] + 3; const za = piel(THREE, grp, mat, F, { ...base, canto: (x, y, e) => canto(e, 1.1, 1.4), hondo: (x, y) => hueco(cajaR(x, y, [-49, b0, 49, hh - 3], 1.4), 0.4) + Math.max(junta(y - sy - 0.2, 0.35, Math.abs(x) < sx ? 0.35 : 0)) }, -1); paredes(THREE, grp, mat, espejo(P), za, zb);
      conector(THREE, grp, 41.5, -hh, -F + 3, F - 2.6);
      return [w, h, d];
    },
  };

  // El de Game Boy Color que vibra: más alto, con la pila AAA y su tapa en medio y la pegatina arriba.
  const VIBRA = /^(10pinbowling|missilecommand|perfectdark|topgearpocket|zebcofishing|vigilante8|polarissnocross|tonkaraceway|ready2rumbleboxing|starwarsepisodeiracer|testdriveoffroad3|tnnoutdoorsfishingchamp|nascarchallenge|holeinonegolf|3dultrapinballthrillride|disneysthelittlemermaidiipinballfrenzy|hollywoodpinball)/;
  M.gbv = {
    w: 57, h: 84, d: 8, col: '#9a9ca6', name: 'Cartucho', fija: 1, label: [-25.6, 19.6, 25.6, 40.2],
    build(THREE, grp, mat, col, lab, op = {}) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, c = (x0, y0, x1, y1, r) => rr(new THREE.Shape(), x0, y0, x1, y1, r), zp = -1.3; cristal(mat);
      const for2 = c(-hw + 1, -hh + 1, hw - 1, hh - 1, 1.6); velos(THREE, grp, for2, col, zp, op);
      grp.add(slab(THREE, c(-hw + 0.8, -hh + 0.8, hw - 0.8, hh - 0.8, 1.6), -F, -0.02, 0.8, mat, 4)); const fr = c(-hw + 0.8, -hh + 0.8, hw - 0.8, 16, 1); fr.holes.push(holeRR(THREE, -24.4, -hh + 1.4, 24.4, -hh + 8.8, 0.5)); grp.add(slab(THREE, fr, 0, F, 0.8, mat, 4));
      grp.add(slab(THREE, c(-hw + 0.8, 18.2, hw - 0.8, hh - 0.8, 1.6), 0, F + 1, 0.8, mat, 4)); addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F + 1.04, 1.6, 1, 0, 2);
      // El hueco de la pila: medio tubo que asoma por delante y por detrás. En los de color es negro y no deja ver la pila.
      const negro = op.vivo ? plastic(THREE, '#17181d') : mat, tubo = new THREE.Shape(), R = 7.4; tubo.moveTo(-F - 1.5, 17.6); tubo.lineTo(F + 1.5, 17.6); tubo.quadraticCurveTo(F + 4.6, 17, F + 4.6, 17.6 - R); tubo.quadraticCurveTo(F + 4.6, -0.6, F, -1.4); tubo.lineTo(-F, -1.4); tubo.quadraticCurveTo(-F - 4, -0.6, -F - 4, 17.6 - R); tubo.quadraticCurveTo(-F - 4, 17, -F - 1.5, 17.6); tubo.closePath();
      const g = new THREE.ExtrudeGeometry(tubo, { depth: 57, bevelEnabled: true, bevelThickness: 0.6, bevelSize: 0.5, bevelSegments: 3, curveSegments: 20 }); g.translate(0, 0, -28.5); g.rotateY(Math.PI / 2); g.scale(1, 1, -1); { const P = g.attributes.position, N = g.attributes.normal; for (let i = 0; i < P.count; i += 3) for (const q of [P, N]) { const a = [q.getX(i + 1), q.getY(i + 1), q.getZ(i + 1)]; q.setXYZ(i + 1, q.getX(i + 2), q.getY(i + 2), q.getZ(i + 2)); q.setXYZ(i + 2, ...a); } } const t = new THREE.Mesh(g, negro); t.castShadow = t.receiveShadow = true; grp.add(t);
      grp.add(slab(THREE, c(-7.4, 12.4, 7.4, 17, 1.2), F + 3.6, F + 5.4, 0.5, negro, 3));
      grabado(THREE, grp, [-7, 12.6, 7, 16.8], F + 5.45, 'gbv-open', (x) => palabra(x, 'OPEN', -3.8, -15.7, 7.6, 2), 1, { cuerpo: 0.25, luz: 1 });
      grabado(THREE, grp, [-20, 0, 20, 12], F + 5.15, 'gbv-tapa', (x) => { x.lineWidth = 0.3; x.beginPath(); x.moveTo(-15.5, 0); x.lineTo(-15.5, -11.4); x.moveTo(15.5, 0); x.lineTo(15.5, -11.4); x.stroke(); x.beginPath(); x.moveTo(-2.6, -10.4); x.lineTo(2.6, -10.4); x.lineTo(0, -7.6); x.closePath(); x.stroke(); }, 1, { luz: 0.9 });
      if (!op.vivo) { // la pila AAA
        const rot = unaVez('pila-aaa', () => { const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const x = cv.getContext('2d'); x.fillStyle = '#111216'; x.fillRect(0, 0, 1024, 512); x.fillStyle = '#23923f'; x.fillRect(150, 0, 360, 512); x.fillStyle = '#c3322c'; x.fillRect(820, 0, 70, 512); x.fillStyle = '#e8eaec'; for (const y of [110, 366]) { x.font = '800 104px "Relicario Boot", sans-serif'; x.fillText('AAA', 180, y + 30); x.font = '700 54px "Alejandria Manrope", sans-serif'; x.fillText('Alkaline', 545, y - 14); x.fillText('LR03  1.5V', 545, y + 48); } const q = new THREE.CanvasTexture(cv); q.colorSpace = THREE.SRGBColorSpace; q.anisotropy = 8; q.wrapS = q.wrapT = THREE.RepeatWrapping; q.center.set(0.5, 0.5); q.rotation = -Math.PI / 2; return q; });
        const de = (ge, m, x) => { const o = new THREE.Mesh(ge, m); o.position.set(x, 8.4, 1.4); o.rotation.z = Math.PI / 2; o.rotation.x = Math.PI / 2; o.userData.dentro = 1; grp.add(o); }, me = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, metalness: 0.9, roughness: 0.3 }); de(new THREE.CylinderGeometry(5.2, 5.2, 40, 40, 1, true), new THREE.MeshStandardMaterial({ map: rot, roughness: 0.35, metalness: 0.2 }), 0); de(new THREE.CylinderGeometry(5.1, 5.1, 1.4, 32), me, -20.5); de(new THREE.CylinderGeometry(5.1, 5.1, 1.4, 32), me, 20.5); de(new THREE.CylinderGeometry(1.9, 1.9, 2, 24), me, 22); de(new THREE.BoxGeometry(9, 1, 7), me, -23.6); de(new THREE.BoxGeometry(9, 1, 7), me, 24);
      }
      for (const x of [-22, 22]) { const a = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.3, 10, 36), mat); a.position.set(x, -26.2, F + 0.05); grp.add(a); cabeza(THREE, grp, x, -26.2, F - 0.1, 1, 2.1); }
      grabado(THREE, grp, [-14, -14.5, 18, -5], F + 0.03, 'gbv-gb', (x) => palabra(x, 'GAME BOY', -12.4, 7.4, 27, 4.6, { f: MANROPE, incl: 0.2 }), 1, { cuerpo: 0.2, luz: 1, sombra: 0.75 });
      grabado(THREE, grp, [-11, -33, 11, -26], F + 0.03, 'gbv-n', (x) => { x.lineWidth = 0.35; x.beginPath(); x.roundRect(-9.4, 27.4, 18.8, 4.4, 2.2); x.stroke(); palabra(x, 'Nintendo', -7.4, 28.4, 14.8, 2.4, { f: MANROPE, gordo: 0.5 }); }, 1, { cuerpo: 0.25, luz: 1, sombra: 0.7 });
      grabado(THREE, grp, [-hw, -hh, hw, -2], F + 0.02, 'gbv-molde', (x) => { x.lineWidth = 0.22; x.beginPath(); x.roundRect(-26, 3, 52, 30, 0.8); x.stroke(); x.beginPath(); x.moveTo(-15.5, 2); x.lineTo(-15.5, 5); x.lineTo(15.5, 5); x.lineTo(15.5, 2); x.stroke(); }, 1, { ppm: 22, luz: 0.5, sombra: 0.5 });
      conector(THREE, grp, 21.5, -hh, -F + 1.6, F - 2.4);
      placaColor(THREE, grp, { caja: [-24.6, -hh + 1.2, 24.6, -2.4], corte: -33.2, z: zp, clave: 'gbv', tono: ['#3d5b5c', '#4a6b6a', '#456463', '#2c4344'], chips: [[1.4, -13.2, 9.4, 17.4, 14, 'MROM|CGB'], [19.6, -13.6, 5.4, 15, 14, 'SRAM'], [-16, -26.4, 1.4, 2.2, 0, '']], pila: [-14.6, -11.8, 6.9, -1.15],
        serig: { pads: [[-23.8, -19.4, 2.4, 2.4], [-4, -26.4, 1.4, 1], [6, -26.4, 1.4, 1]], t: [['64K SRAM', -4.6, -25.2, 1.3], ['U2', 10, -24.4, 1.2], ['CR1616', -23.6, -4.4, 1.2], ['U1', -5, -3.8, 1.2]] } });
      return [58, h, d + 9];
    },
  };

  // ---------- Mega Drive (5.27.0) ----------
  // El de Europa y América, el japonés con sus asas, el de Electronic Arts con la pestaña amarilla, el de Accolade, los de
  // Codemasters (con y sin los dos puertos del J-Cart), Sonic & Knuckles y Virtua Racing. Medidos en fotos de frente.
  // «o»: izq/der(y) y arr/aba(x) = contorno · R = redondeo de los lados · X e Y = líneas que hay que marcar · hondo y detras = huecos.
  function cuerpoMd(THREE, grp, mat, o) {
    const { w, h, F } = o, hw = w / 2, hh = h / 2, der = o.der || (() => hw), izq = o.izq || ((y) => -der(y)), arr = o.arr || (() => hh), aba = o.aba || (() => -hh), R = o.R || 3;
    const base = { X: lineas(-hw, hw, 1.1, [-hw, hw, -hw + 1, hw - 1, -hw + 2, hw - 2, ...(o.X || [])]), Y: lineas(-hh, hh, 0.9, [-hh, hh, hh - 1.2, -hh + 1.2, ...(o.Y || [])]), izq, der, arr, aba, tuerce: o.tuerce,
      canto: (x, y) => Math.max(canto(Math.min(der(y) - x, x - izq(y)), R), canto(arr(x) - y, o.filo ? o.filo(x) : 1.6), canto(y - aba(x), 1.4)) };
    const P = [], xs = lineas(-hw, hw, 1.2, [-hw + 0.5, -hw + 1.4, hw - 1.4, hw - 0.5]), ys = lineas(-hh, hh, 1.2, o.Y || []);
    for (const x of xs) if (x >= izq(-hh) && x <= der(-hh)) P.push([x, aba(x)]); for (const y of ys) if (y > aba(der(y)) && y < arr(der(y))) P.push([der(y), y]);
    for (const x of [...xs].reverse()) if (x >= izq(hh) && x <= der(hh)) P.push([x, arr(x)]); for (const y of [...ys].reverse()) if (y > aba(izq(y)) && y < arr(izq(y))) P.push([izq(y), y]);
    const zb = piel(THREE, grp, mat, F, { ...base, hondo: o.hondo }), za = piel(THREE, grp, mat, F, { ...base, hondo: o.detras || (() => 0) }, -1); paredes(THREE, grp, mat, P, za, zb); return { za, zb };
  }
  // Pegatina con otra forma: la misma lámina, recortada por «sh».
  function pegaForma(THREE, grp, lab, L, z, sh) {
    const n = grp.children.length; addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], z, 1, 1, 0, 2); const m = grp.children[n]; if (!m) return;
    m.geometry.dispose(); const g = (m.geometry = new THREE.ShapeGeometry(sh, 16)), p = g.attributes.position; for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, (p.getX(i) - L[0]) / (L[2] - L[0]), (p.getY(i) - L[1]) / (L[3] - L[1]));
  }
  // La pegatina dobla por el canto de arriba, y ahí va el nombre del juego.
  function cantoMd(THREE, grp, lab, x0, x1, y, F, titulo) {
    const w = x1 - x0, h = 5.6, K = 16, cv = document.createElement('canvas'); cv.width = Math.round(w * K); cv.height = Math.round(h * K); const x = cv.getContext('2d'); let c = [16, 16, 18];
    if (lab && lab.img) try { const m = document.createElement('canvas'); m.width = 32; m.height = 1; const q = m.getContext('2d'), [a, b, d, e] = lab.crop || [0, 0, 1, 1], im = lab.img; q.drawImage(im, a * im.naturalWidth, b * im.naturalHeight, (d - a) * im.naturalWidth, Math.max(1, (e - b) * im.naturalHeight * 0.03), 0, 0, 32, 1); const v = q.getImageData(0, 0, 32, 1).data; c = [0, 1, 2].map((k) => { const l = []; for (let i = 0; i < 32; i++) l.push(v[i * 4 + k]); return l.sort((s, t) => s - t)[16]; }); } catch (e) { /* negro */ }
    x.fillStyle = `rgb(${c.join(',')})`; x.fillRect(0, 0, cv.width, cv.height); const t = String(titulo || '').replace(/ - /g, ': ').replace(/\s*[([].*$/, '').toUpperCase(); let fs = h * K * 0.5; x.font = MANROPE.replace('10px', fs + 'px'); const tw = x.measureText(t).width, tope = cv.width * 0.92; if (tw > tope) { fs *= tope / tw; x.font = MANROPE.replace('10px', fs + 'px'); }
    x.fillStyle = 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2] > 140 ? '#141416' : '#f2f2f2'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, cv.width / 2, cv.height * 0.54);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshPhysicalMaterial({ map: tx, color: 0xd2d2d2, roughness: 0.5, clearcoat: 0.15 })); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y + 0.04, F - h / 2 - 0.25); m.receiveShadow = true; grp.add(m);
  }
  const chapaMd = (THREE, grp, mat, P, z) => { const s = new THREE.Shape(); P.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); const o = mat.clone(); o.color.multiplyScalar(0.35); grp.add(slab(THREE, s, z - 0.3, z + 0.5, 0.35, o, 2)); };
  const SEGA = (x, X, Y, w, h) => palabra(x, 'SEGA', X, Y, w, h, { gordo: 0.6 });
  // Detrás, el de Sega: el asa larga hundida, el nombre en relieve, los dos tornillos y los avisos.
  const ASA = (y) => [-41, y, 41, y + 8.4], detrasMd = (TO, asa, A) => (x, y) => { const q = asa ? cajaR(x, y, asa, 4) : 9; return hueco(q, 2.2, 2.6) + hueco(Math.min(...TO.map(([a, b]) => Math.hypot(x - a, y - b))) - 3, 2.6, 0.5) + (A ? hueco(cajaR(x, y, [A[0] - 0.4, A[1] - 0.4, A[2] + 0.4, A[3] + 0.4], 1.6), 0.4) : 0); };
  function finMd(THREE, grp, mat, F, hh, TO, A, ys, jp) {
    for (const [x, y] of TO) cabeza(THREE, grp, x, y, -F + 2, -1, 2.3);
    if (ys != null) letras(THREE, grp, mat, -8, ys, 8, ys + 4.6, -F - 0.02, 'md-sega', (x) => SEGA(x, 1, 0.7, 14, 3.1), -1, 1);
    if (A && jp) avisos(THREE, grp, 'md-avisos-jp', A, -F + 0.36, '#121214', '#e9e9ec', (x, w, h) => { x.fillStyle = '#e4e4e2'; x.fillRect(0, h - 6, w, 6); x.fillStyle = '#16161a'; renglones(x, ['PATENTS: U.S. Nos. 4,442,486/4,454,594/4,462,076; Europe No. 80244;', 'Canada No. 1,183,276; Hong Kong No. 88-4302; Japan No. 82-205605'], 4, h - 3.6, 1.5, 2); x.fillStyle = '#e9e9ec'; x.font = '700 4.4px sans-serif'; ['お', '願', 'い'].forEach((t, i) => x.fillText(t, 3, 6.4 + i * 5)); x.font = '600 2px sans-serif'; ['カートリッジは精密機械です。次のことに注意してください。', '●高温や低温、水などで濡れる場所に置かないでください。', '●強い衝撃を与える、分解する、端子に触れるなどはしないでください。'].forEach((t, i) => x.fillText(t, 10, 6.4 + i * 3.6)); });
    else if (A) avisos(THREE, grp, 'md-avisos', A, -F + 0.36, '#b9bbc0', '#1a1b1f', (x, w) => { x.textAlign = 'center'; renglones(x, ['CAUTION'], w / 2, 2.9, 1.7, 2); x.textAlign = 'left'; renglones(x, ['• Avoid exposing cartridge to extreme', '   temperature.', '• Be careful not to immerse cartridge', '   in water.', '• For protection, when cartridge is not in', '   use, place cartridge inside protective case.'], 1.6, 5.4, 1.15, 1.85); });
    conector(THREE, grp, 34, -hh, -F + 5, F - 5);
  }
  M.md = {
    w: 108, h: 70, d: 17.6, col: '#151517', name: 'Cartucho', label: [-39.3, -28.3, 39.7, 34.6], tono: [[0.3, 0.935, 0.7, 0.97]],
    build(THREE, grp, mat, col, lab, op = {}) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, TO = [[-35, 1], [35, 1]], A = [-15.5, -3.5, 15.5, 12.5];
      cuerpoMd(THREE, grp, mat, { w, h, F, R: 5.5, X: [L[0] - 0.7, L[2] + 0.7, -35, 35, A[0], A[2]], Y: [L[1] - 0.7, A[1], A[3], 1, ...ASA(20).filter((_, i) => i % 2)], filo: (x) => (x > L[0] - 0.6 && x < L[2] + 0.6 ? 0.35 : 1.6),
        der: (y) => hw - 0.5 * suave((y - 10) / 30), aba: (x) => { const a = Math.abs(x) - (hw - 8); return -hh + (a > 0 ? 9 * (1 - Math.sqrt(Math.max(0, 1 - (a / 8) ** 2))) : 0); },
        hondo: (x, y) => hueco(cajaR(x, y, [L[0] - 0.7, L[1] - 0.7, L[2] + 0.7, 90], 2.4), 0.55), detras: detrasMd(TO, ASA(20), A) });
      addLabel(THREE, grp, lab, L[0], L[1], L[2], hh - 0.1, F - 0.55 + 0.06, [0.2, 0.2, 2, 2], 1, 0, 2); cantoMd(THREE, grp, lab, L[0], L[2], hh, F - 0.5, op.titulo); finMd(THREE, grp, mat, F, hh, TO, A, 14.6);
    },
  };
  M.mdjp = {
    w: 111.5, h: 70.7, d: 17.6, col: '#17181a', name: 'Cartucho', label: [-42.1, -26.4, 41.5, 33.6], tono: [[0.3, 0.93, 0.7, 0.97]],
    build(THREE, grp, mat, col, lab, op = {}) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, B = 48.6, a0 = -27.9, a1 = 33.8, n0 = -7.8, n1 = -3.1, TO = [[-44, -30], [44, -30]], A = [-37, -17.5, 37, 8];
      const asa = (y) => { if (y < a0 || y > a1) return B; const q = Math.min(y - a0, a1 - y); return q >= 6 ? hw : hw - 6 + Math.sqrt(Math.max(0, 36 - (6 - q) ** 2)); }, lado = (x, y) => (Math.abs(x) > B ? 2.2 * suave((Math.abs(x) - B) / 0.5) + (Math.abs(x) > 52.3 && y > -16 && y < 20.7 ? 0.5 * (0.5 + 0.5 * Math.cos((y * 2 * Math.PI) / 2.1)) * suave((Math.abs(x) - 52.3) / 0.4) : 0) : 0);
      cuerpoMd(THREE, grp, mat, { w, h, F, R: 2.2, X: [-B, B, L[0] - 0.7, L[2] + 0.7, -52.3, 52.3, A[0], A[2]], Y: [a0, a1, n0, n1, L[1] - 0.7, L[3] + 0.7, A[1], A[3], a0 + 2, a1 - 2], der: asa, izq: (y) => (y > n0 && y < n1 ? -B : -asa(y)), aba: (x) => (Math.abs(x) > B - 1.4 ? -hh + 1.4 * suave((Math.abs(x) - B + 1.4) / 1.4) : -hh), filo: () => 1,
        hondo: (x, y) => lado(x, y) + hueco(cajaR(x, y, [L[0] - 0.7, L[1] - 0.7, L[2] + 0.7, 90], 3.8), 0.6), detras: (x, y) => lado(x, y) + detrasMd(TO, ASA(20.5), A)(x, y) });
      addLabel(THREE, grp, lab, L[0], L[1], L[2], hh - 0.9, F - 0.6 + 0.06, [0.3, 0.3, 3.4, 3.4], 1, 0, 2); cantoMd(THREE, grp, lab, L[0], L[2], hh, F - 0.6, op.titulo); finMd(THREE, grp, mat, F, hh, TO, A, 12.4, true);
    },
  };
  M.mdea = {
    w: 108, h: 100, d: 18, col: '#151517', name: 'Cartucho', label: [-31.1, -32.6, 45.3, 49.6], tono: [[0.3, 0.9, 0.7, 0.97]],
    build(THREE, grp, mat, col, lab, op = {}) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, t0 = 12.6, t1 = 42, TO = [[-44, 2], [44, 2]], A = [-28, -14, 28, 20];
      cuerpoMd(THREE, grp, mat, { w, h, F, R: 3.4, X: [L[0] - 0.7, L[2] + 0.7, -33.6, -47.4, A[0], A[2], -44, 44], Y: [t0, t1, L[1] - 0.7, A[1], A[3], 2], izq: (y) => (y > t0 && y < t1 ? -hw + 2.2 : -hw), filo: (x) => (x > L[0] - 0.6 && x < L[2] + 0.6 ? 0.35 : 1.6), aba: (x) => -hh + (Math.abs(x) > hw - 2 ? 2 * (1 - Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - hw + 2) / 2) ** 2))) : 0),
        hondo: (x, y) => hueco(cajaR(x, y, [L[0] - 0.7, L[1] - 0.7, L[2] + 0.7, 120], 1), 0.55) + bisel(x + hw, 6.5, 2) + hueco(cajaR(x, y, [-90, t0, -33.6, t1], 2), 2.6, 0.5), detras: detrasMd(TO, null, A) });
      addLabel(THREE, grp, lab, L[0], L[1], L[2], hh - 0.1, F - 0.55 + 0.06, [0.2, 0.2, 4, 4], 1, 0, 2); cantoMd(THREE, grp, lab, L[0], L[2], hh, F - 0.5, op.titulo);
      // La pestaña amarilla, que atraviesa el cartucho, con el logo en relieve.
      const am = plastic(THREE, '#dca800'); am.envMapIntensity = 0.4; const sh = rr(new THREE.Shape(), -hw + 0.8, t0 + 0.9, -34.6, t1 - 0.9, [0.6, 2, 2, 0.6]); grp.add(slab(THREE, sh, -F + 0.9, F - 1.5, 0.8, am)); const re = rr(new THREE.Shape(), -45.6, 17.6, -38, 37, 0.8); re.holes.push(holeRR(THREE, -45, 18.2, -38.6, 36.4, 0.5)); grp.add(slab(THREE, re, F - 1.7, F - 1.3, 0.15, am, 2));
      const ea = new THREE.Group(); letras(THREE, ea, am, -8, -2.5, 8, 2.5, 0, 'md-ea', (x) => palabra(x, 'EA', 1, 1, 14, 3, { gordo: 0.6 })); ea.rotation.z = -Math.PI / 2; ea.position.set(-41.8, 27.3, F - 1.46); grp.add(ea); finMd(THREE, grp, mat, F, hh, TO, A, null);
    },
  };
  M.mdac = {
    w: 108, h: 98.3, d: 18, col: '#161719', name: 'Cartucho', label: [-39.7, -26.4, 40.3, 48.8], tono: [[0.3, 0.86, 0.7, 0.96]],
    build(THREE, grp, mat, col, lab, op = {}) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, TO = [[-35, 8], [35, 8]], A = [-15.5, -6, 15.5, 10], G = [23.4, 26.5, 29.6, 32.7, 35.8];
      cuerpoMd(THREE, grp, mat, { w, h, F, R: 2.6, X: [L[0] - 0.7, L[2] + 0.7, -44.5, 44.5, -49.5, 49.5, A[0], A[2]], Y: [L[1] - 0.7, ...G, A[1], A[3], 27, 35.4], filo: (x) => (x > L[0] - 0.6 && x < L[2] + 0.6 ? 0.35 : 1.6), arr: (x) => hh - 6 * Math.max(0, (Math.abs(x) - 45.5) / 8.5), aba: (x) => -hh + Math.max(0, Math.abs(x) - hw + 3) * 0.9,
        hondo: (x, y) => { const a = Math.abs(x); return hueco(cajaR(x, y, [L[0] - 0.7, L[1] - 0.7, L[2] + 0.7, 120], 3), 0.55) + 1.3 * suave((a - 44.5) / 1.6) + (a > 49.5 ? 1.3 * Math.max(...G.map((c) => hueco(Math.abs(y - c) - 0.95, 1, 0.5))) * suave((a - 49.5) / 0.6) : 0); }, detras: detrasMd(TO, ASA(27), A) });
      addLabel(THREE, grp, lab, L[0], L[1], L[2], hh - 0.1, F - 0.55 + 0.06, [0.2, 0.2, 2.6, 2.6], 1, 0, 2); cantoMd(THREE, grp, lab, L[0], L[2], hh, F - 0.5, op.titulo); finMd(THREE, grp, mat, F, hh, TO, A, null);
    },
  };
  // Codemasters: redondeado por arriba. Con «jcart», los dos puertos de mando de encima.
  const codemas = (jcart) => ({
    w: 108, h: 83, d: 18, col: '#1f2022', name: 'Cartucho', label: jcart ? [-34, -31.1, 34.9, 5] : [-34.4, -31, 34.9, 37], tono: [[0.3, 0.9, 0.7, 0.97]],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, r = (y) => hw - 19.6 * Math.max(0, (y + 4.5) / 46) ** 1.75, B = [-9.6, -18, -26.4], TO = [[-38, -2], [38, -2]], A = [-15.5, -12, 15.5, 4];
      // La pegatina se estrecha hacia arriba siguiendo los lados.
      const me = (y) => (jcart ? 0 : 11 * Math.max(0, (y + 20) / 57) ** 1.9), fl = (x, y) => (jcart ? cajaR(x, y, [L[0] - 0.7, L[1] - 0.7, L[2] + 0.7, L[3] + 0.7], 2.6) : cajaR(x > 0 ? x + me(y) : x - me(y), y, [L[0] - 0.7, L[1] - 0.7, L[2] + 0.7, L[3] + 0.7], 2.6));
      const jx = (y) => Math.min(L[2] + 0.7, r(y) - 14); // el panel de los puertos se estrecha con los lados
      const PU = [-16.5, 16.8], pu = (x, y) => Math.min(...PU.map((c) => cajaR(x - c, y, [-9.2 + (17.2 - y) * -0.12, 12.2, 9.2 - (17.2 - y) * -0.12, 22.2], 2)));
      cuerpoMd(THREE, grp, mat, { w, h, F, R: 4, tuerce: (x, y) => { const a = Math.abs(x), q = L[2] + 0.7, e = jcart ? jx(y) : q - me(y); return Math.sign(x) * (a <= q ? (a * e) / q : e + ((a - q) / (hw - q)) * (r(y) - e)); }, X: [L[0] - 0.7, L[2] + 0.7, -44, 44, -38, 38, A[0], A[2], ...(jcart ? [...PU.flatMap((c) => [c - 9.2, c + 9.2]), -34, 34, -34.7, 34.7] : [])], Y: [L[1] - 0.7, L[3] + 0.7, ...B.flatMap((b) => [b - 2, b + 2]), A[1], A[3], ...(jcart ? [12.2, 22.2, 8, 27] : [])], der: r,
        hondo: (x, y) => { const a = Math.abs(x), g = Math.min(...B.map((b) => cajaR(a, y, [41.5, b - 2, 52.4, b + 2], 2))); return bisel(r(y) - a, 11, 1.6) + hueco(fl(x, y), 0.55) + hueco(g, 1.5, 0.6) + (jcart ? hueco(cajaR((a * (L[2] + 0.7)) / jx(y), y, [-90, 8, 34, 27], 2.4), 1.5, 0.7) + hueco(pu(x, y), 5, 0.5) : 0); }, detras: detrasMd(TO, null, A) });
      if (jcart) {
        addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.55 + 0.06, 2, 1, 0, 2); const la = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, metalness: 1, roughness: 0.3 });
        for (const c of PU) for (let i = 0; i < 9; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 4, 10), la), a = i < 5; p.rotation.x = Math.PI / 2; p.position.set(c + (a ? (i - 2) * 2.77 : (i - 6.5) * 2.77), 17.2 + (a ? 1.5 : -1.5), F - 4.6); grp.add(p); }
        letras(THREE, grp, mat, -22, 29, 22, 38.5, F + 0.03, 'md-jcart', (x) => palabra(x, 'J-Cart', 1.5, 1.5, 41, 6.6), 1, 1); letras(THREE, grp, mat, -28, 22.8, 28, 26.4, F - 1.5 + 0.03, 'md-ports', (x) => { palabra(x, 'CONTROL 3', 2.6, 0.8, 18, 1.9, { f: MANROPE }); palabra(x, 'CONTROL 4', 35.6, 0.8, 18, 1.9, { f: MANROPE }); }, 1, 1);
      } else { const s = new THREE.Shape(), n = 24; s.moveTo(L[0] + 2, L[1]); s.lineTo(L[2] - 2, L[1]); s.quadraticCurveTo(L[2], L[1], L[2], L[1] + 2); for (let i = 0; i <= n; i++) { const y = L[1] + 2 + ((L[3] - L[1] - 4) * i) / n; s.lineTo(L[2] - me(y), y); } s.quadraticCurveTo(L[2] - me(L[3]), L[3], L[2] - me(L[3]) - 2, L[3]); s.lineTo(L[0] + me(L[3]) + 2, L[3]); s.quadraticCurveTo(L[0] + me(L[3]), L[3], L[0] + me(L[3] - 2), L[3] - 2); for (let i = n; i >= 0; i--) { const y = L[1] + 2 + ((L[3] - L[1] - 4) * i) / n; s.lineTo(L[0] + me(y), y); } s.quadraticCurveTo(L[0], L[1], L[0] + 2, L[1]); pegaForma(THREE, grp, lab, L, F - 0.55 + 0.06, s); }
      finMd(THREE, grp, mat, F, hh, TO, A, null);
    },
  });
  M.mdco = codemas(false); M.mdjc = codemas(true);
  // Sonic & Knuckles: la parte de arriba, más gruesa, con la tapa donde entraba otro cartucho.
  M.mdsk = {
    w: 108, h: 74.8, d: 25, col: '#131315', name: 'Cartucho', label: [-51, 7.1, 51, 17.9], tono: [[0.3, 0.9, 0.7, 0.97]],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, B = 47.5, s = 5.1, TO = [[-38, -8], [38, -8]], baja = (y) => 3.7 * suave((s + 0.3 - y) / 0.6);
      cuerpoMd(THREE, grp, mat, { w, h, F, R: 3, X: [-B, B, L[0], L[2], -26, 26], Y: [s, 18.4, 19, -8.5, -14.4, -23], der: (y) => (y < s ? B : hw - 1.4 * Math.max(0, (y - 20) / 18) ** 2), izq: (y) => (y < s ? (y < -8.5 && y > -14.4 ? -B + 2.7 : -B) : -hw + 1.4 * Math.max(0, (y - 20) / 18) ** 2), arr: (x) => hh - (Math.abs(x) > hw - 6 ? 6 - Math.sqrt(Math.max(0, 36 - (Math.abs(x) - hw + 6) ** 2)) : 0), aba: (x) => { const a = Math.abs(x) - (B - 6); return -hh + (a > 0 ? 3 * (1 - Math.sqrt(Math.max(0, 1 - (Math.min(a, 6) / 6) ** 2))) : 0); }, filo: () => 5,
        hondo: (x, y) => baja(y) + junta(y - 18.7, 0.5, 1) + hueco(cajaR(x, y, [L[0] - 0.5, L[1] - 0.5, L[2] + 0.5, L[3] + 0.5], 5.4), 0.5) + hueco(Math.max(Math.abs(x) - 29 + (y - 29) * 0.9, 29 - y, y - 90), -0.7, 3.4), detras: (x, y) => baja(y) + junta(y - 18.7, 0.5, 1) + detrasMd(TO, null, null)(x, y) });
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.5 + 0.06, 5, 1, 0, 2); chapaMd(THREE, grp, mat, [[-26, s - 0.6], [-20.5, -19], [-17, -22], [17, -22], [20.5, -19], [26, s - 0.6]], F - 3.7); grabado(THREE, grp, [-20, 22, 20, 36], F + 0.76, 'mdsk-flecha', (x) => { x.beginPath(); x.moveTo(-3, -24.6); x.lineTo(3, -24.6); x.lineTo(0, -27.6); x.closePath(); x.fill(); for (let i = 0; i < 13; i++) for (const y of [30.4, 32.6]) { x.beginPath(); x.arc(-9.6 + i * 1.6, -y, 0.28, 0, 7); x.fill(); } }, 1, { cuerpo: 0.14, luz: 0.5, sombra: 0.9 }); for (const [x, y] of TO) cabeza(THREE, grp, x, y, -F + 5.6, -1, 2.3); letras(THREE, grp, mat, -8, -12, 8, -7.4, -F + 3.68, 'md-sega', (x) => SEGA(x, 1, 0.7, 14, 3.1), -1, 1); conector(THREE, grp, 34, -hh, -F + 8, F - 8);
    },
  };
  // Virtua Racing: el del chip SVP, alto y con el asa arriba.
  M.mdvr = {
    w: 108, h: 111, d: 22, col: '#1b1c1f', name: 'Cartucho', label: [-43, -2.4, 42.7, 38.7], tono: [[0.3, 0.7, 0.7, 0.82]],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, TO = [[-44, -20], [44, -20]], A = [-15.5, -12, 15.5, 4], cur = (x) => 2.6 * (x / 43) ** 2;
      cuerpoMd(THREE, grp, mat, { w, h, F, R: 5, X: [L[0] - 0.7, L[2] + 0.7, -34, 34, A[0], A[2]], Y: [L[1] - 0.7, L[3] + 0.7, 40.8, 46.9, A[1], A[3], -2], arr: (x) => { const a = Math.abs(x); return hh - 0.0011 * a * a - (a > hw - 8 ? 8 - Math.sqrt(Math.max(0, 64 - (a - hw + 8) ** 2)) : 0); }, aba: (x) => { const a = Math.abs(x) - hw + 4; return -hh + (a > 0 ? 4 - Math.sqrt(Math.max(0, 16 - a * a)) : 0); }, filo: () => 3.4,
        hondo: (x, y) => 1.4 * suave((-3 - y + cur(x)) / 3) + hueco(cajaR(x, y - cur(x) * suave((14 - y) / 16), [L[0] - 0.7, L[1] - 0.7, L[2] + 0.7, L[3] + 0.7], 6.4), 0.6) + hueco(cajaR(x, y, [-26, 41.6, 26, 46.9], 2.6), 1.8, 1) + (y < -5 ? junta(Math.abs(x) - 34, 0.45, 0.7) : 0), detras: detrasMd(TO, ASA(30), A) });
      const s = new THREE.Shape(), n = 30, r = 6; s.moveTo(L[0] + r, L[3]); s.quadraticCurveTo(L[0], L[3], L[0], L[3] - r); s.lineTo(L[0], L[1] + 2.6 + r); s.quadraticCurveTo(L[0], L[1] + 2.6, L[0] + r, L[1] + cur(L[0] + r)); for (let i = 0; i <= n; i++) { const x = L[0] + r + ((L[2] - L[0] - 2 * r) * i) / n; s.lineTo(x, L[1] + cur(x)); } s.quadraticCurveTo(L[2], L[1] + 2.6, L[2], L[1] + 2.6 + r); s.lineTo(L[2], L[3] - r); s.quadraticCurveTo(L[2], L[3], L[2] - r, L[3]); s.closePath(); pegaForma(THREE, grp, lab, L, F - 0.6 + 0.06, s); chapaMd(THREE, grp, mat, [[-5, -39.6], [5, -39.6], [0, -43.9]], F - 1.4); grabado(THREE, grp, [-7, -46, 7, -37], F - 0.85, 'mdvr-flecha', (x) => { x.lineWidth = 0.35; x.beginPath(); x.moveTo(-5, 39.6); x.lineTo(5, 39.6); x.lineTo(0, 43.9); x.closePath(); x.stroke(); }, 1, { luz: 0.35, sombra: 0.9 });
      finMd(THREE, grp, mat, F, hh, TO, A, 8);
    },
  };
  // Cuál es: por el juego, por la forma de la foto o, si no hay, por la compañía y la edición de la portada.
  const amarilla = (v) => { const c = v.mediana([[0.02, 0.14, 0.1, 0.3]]).c; return !!c && c[0] - c[2] > 60; };
  function edicionMd(v, label, ed, titulo, marca) {
    const t = clave(titulo), a = v ? v.asp : 0, e = /electronic arts|ea sports|\bea\b/i.test(marca || ''), ac = /accolade|ballistic/i.test(marca || ''), co = /code ?masters/i.test(marca || ''), J = /^(micromachines(2|96|military|turbotournament)|petesampras|supersk?idmarks)/.test(t);
    if (/^virtuaracing/.test(t) && (!a || a < 1.02)) return 'mdvr'; if (/sonic.*knuckles/.test(t) && (!a || (a > 1.38 && a < 1.48))) return 'mdsk';
    if (a) return a > 1.02 && a < 1.2 ? (amarilla(v) ? 'mdea' : 'mdac') : a > 1.24 && a < 1.36 ? (J ? 'mdjc' : 'mdco') : a > 1.562 ? 'mdjp' : 'md';
    if (co && ed !== 'jp') return J ? 'mdjc' : 'mdco'; if (e) return 'mdea'; if (ac) return 'mdac'; return ed === 'jp' ? 'mdjp' : 'md';
  }

  // Tarjetas de DS y 3DS: la pegatina con la esquina cortada, el reborde de abajo, la esquina de abajo a la izquierda muy
  // redonda y, detrás, el peine de los contactos con su placa verde. La de 3DS lleva la pestaña arriba a la derecha.
  const card = (tab) => ({
    w: tab ? 34.8 : 33, h: 35, d: 3.8, col: tab ? '#d9dadc' : '#2d2e32', name: 'Tarjeta', fija: 1, tono: [[0.2, 0.935, 0.8, 0.98]],
    label: tab ? [-14.1, -14.6, 12.2, 14.5] : [-13.6, -13.4, 13.8, 16],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, b = 0.45, L = this.label, bx1 = tab ? hw - 1.9 : hw, YI = -12.2, YD = tab ? -12.2 : -14.4;
      const cx = (bx1 - hw) / 2, bw = bx1 + hw; // cuerpo sin la pestaña: centro y ancho
      // Contorno metido «k» mm; «low» = lo que se mete la parte de abajo; «mu» = las muescas del lado, que solo se ven por detrás.
      const outline = (k, low = 0, mu = 0) => { const s = new THREE.Shape(), x0 = -hw + k, x1 = bx1 - k, y0 = -hh + k + low, y1 = hh - k, r = 3.2, xt = hw - k, yt = 11.3 + k;
        s.moveTo(x0 + low + r, y0); s.lineTo(x1 - low - 0.7, y0); s.quadraticCurveTo(x1 - low, y0, x1 - low, y0 + 0.7); if (low) { s.lineTo(x1 - low, YD); s.lineTo(x1, YD); }
        if (tab) { s.lineTo(x1, yt - 0.8); s.quadraticCurveTo(x1, yt, x1 + 0.8, yt); s.lineTo(xt - 0.8, yt); s.quadraticCurveTo(xt, yt, xt, yt + 0.8); s.lineTo(xt, y1 - 1); s.quadraticCurveTo(xt, y1, xt - 1, y1); } else { s.lineTo(x1, y1 - 0.8); s.quadraticCurveTo(x1, y1, x1 - 0.8, y1); }
        s.lineTo(x0 + 0.8, y1); s.quadraticCurveTo(x0, y1, x0, y1 - 0.8); if (mu) for (const [a, c] of [[0.2 - k, -3.6 + k], [-9.8 - k, -11 + k]]) { s.lineTo(x0, a); s.lineTo(x0 + mu, a); s.lineTo(x0 + mu, c); s.lineTo(x0, c); } if (low) { s.lineTo(x0, YI); s.lineTo(x0 + low, YI); }
        s.lineTo(x0 + low, y0 + r); s.absarc(x0 + low + r, y0 + r, r, Math.PI, Math.PI * 1.5, false); s.closePath(); return s; };
      const yv = -hh + 1.1, yw = -hh + 11, vx = bw / 2 - 3.1; // ventana de los contactos: de yv a yw, media anchura vx
      const atras = outline(0.35, 0, 1.6); atras.holes.push(holeRR(THREE, cx - vx, yv, cx + vx, yw, 0.4)); grp.add(slab(THREE, atras, -d / 2, -0.3, 0.35, mat, 3));
      grp.add(slab(THREE, outline(b), -0.5, d / 2 - 0.35, b, mat, 3));
      const fr = outline(0.3, 0.4); fr.holes.push(cutRR(new THREE.Path(), L[0] - 0.4, L[1] - 0.4, L[2] + 0.4, L[3] + 0.4, 1, 2.1)); grp.add(slab(THREE, fr, d / 2 - 0.6, d / 2, 0.15, mat, 2));
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], d / 2 - 0.35 + 0.03, 0.8, 1, 2, 1);
      // Placa con los contactos y, por encima, el peine de plástico.
      const pl = new THREE.Mesh(new THREE.BoxGeometry(vx * 2, yw - yv, 0.2), new THREE.MeshStandardMaterial({ color: 0x1c6b45, roughness: 0.6 })); pl.position.set(cx, (yv + yw) / 2, -d / 2 + 1.3); grp.add(pl);
      const N = 17, p = (vx * 2) / N, oro = new THREE.InstancedMesh(new THREE.BoxGeometry(p * 0.6, 7.4, 0.12), new THREE.MeshStandardMaterial({ color: 0xa98a45, metalness: 1, roughness: 0.32 }), N), pe = new THREE.InstancedMesh(new THREE.BoxGeometry(p * 0.3, yw - yv, 1), mat, N - 1), M4 = new THREE.Matrix4();
      for (let i = 0; i < N; i++) { oro.setMatrixAt(i, M4.makeTranslation(cx - vx + p * (i + 0.5), yv + 3.9, -d / 2 + 1.16)); if (i) pe.setMatrixAt(i - 1, M4.makeTranslation(cx - vx + p * i, (yv + yw) / 2, -d / 2 + 0.7)); } grp.add(oro, pe);
      const bk = rr(new THREE.Shape(), -hw + 2.6, yw + 1.6, bx1 - 2.6, hh - 1, 1); bk.holes.push(holeRR(THREE, -hw + 2.9, yw + 1.9, bx1 - 2.9, hh - 1.3, 0.8)); grp.add(slab(THREE, bk, -d / 2 - 0.1, -d / 2 + 0.2, 0.05, mat, 1));
      letras(THREE, grp, mat, cx - 12, yw + 6, cx + 12, hh - 3.6, -d / 2 - 0.02, tab ? '3ds-sello' : 'ds-sello', (x) => { sello(x, 4.4, 1.2, 15.2, 3.8); if (!tab) { x.textAlign = 'center'; renglones(x, ['NTR-005  PAT. PEND.'], 12, 9.4, 1.9, 2); } }, -1);
    },
  });
  M.ds = card(false);
  M['3ds'] = card(true);

  // Tarjeta de Switch: marco ancho alrededor de la pegatina, la uña de arriba, la flecha de abajo y las muescas del lado; detrás,
  // cinco ventanas largas con los contactos.
  M.sw = {
    w: 21, h: 31, d: 3.3, col: '#232427', name: 'Tarjeta', fija: 1,
    label: [-8.85, -12.2, 8.85, 12.5],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label;
      const outline = (k) => { const s = new THREE.Shape(), x = hw - k, y0 = -hh + k, y1 = hh - k, r = 2.1, m = 0.55;
        s.moveTo(-x + r, y0); s.lineTo(x - r - m, y0); s.quadraticCurveTo(x - m, y0, x - m, y0 + r); s.lineTo(x - m, -12 + k); s.lineTo(x, -12 + k); s.lineTo(x, -9 - k); s.lineTo(x - m - 0.2, -8.7 - k); s.lineTo(x - m - 0.2, -6.5 + k); s.lineTo(x, -6.2 + k);
        s.lineTo(x, y1 - r); s.quadraticCurveTo(x, y1, x - r, y1); s.lineTo(-x + r, y1); s.quadraticCurveTo(-x, y1, -x, y1 - r); s.lineTo(-x, y0 + r); s.quadraticCurveTo(-x, y0, -x + r, y0); s.closePath(); return s; };
      const V = [[-8.6, 2.7], [-5.1, 2.7], [-1.6, 2.6], [1.8, 2.6], [5.2, 3.4]], yv = -hh + 1.6, yw = 2.2; // ventanas de detrás: x (visto por detrás) y ancho
      const at = outline(0.3); for (const [x, a] of V) at.holes.push(holeRR(THREE, -x - a, yv, -x, yw, 0.4)); grp.add(slab(THREE, at, -F, -0.2, 0.3, mat, 4)); grp.add(slab(THREE, outline(0.35), -0.4, F - 0.42, 0.35, mat, 3));
      const cara = outline(0.3); cara.holes.push(holeRR(THREE, L[0] - 0.4, L[1] - 0.4, L[2] + 0.4, L[3] + 0.7, 0.8), holeRR(THREE, -3.3, L[3] + 0.95, 3.3, hh - 1.35, 0.15), tri(new THREE.Path(), 0, -13.25, -14.6, 1.9, 0.2)); grp.add(slab(THREE, cara, F - 0.9, F, 0.2, mat, 3));
      const u = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 1), new THREE.MeshStandardMaterial({ color: 0x060607, roughness: 0.9 })); u.position.set(0, L[3] + 1.3, F - 0.4); grp.add(u);
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.42 + 0.04, 0.8, 1, 0, 1);
      const B = (x0, x1, y0, y1, z, c, o = {}) => { const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.1), new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, ...o })); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); grp.add(m); }, oro = { metalness: 1, roughness: 0.34 };
      for (const [x, a] of V) { B(-x - a, -x, yv, yw, -F + 0.62, 0x4fae5c); B(-x - a, -x, yv, -hh + 3.2, -F + 0.58, 0xb98a62, oro); B(-x - a / 2 + 0.12, -x - 0.1, -hh + 3.4, yw - 4.4, -F + 0.56, 0xa58136, oro); B(-x - a + 0.1, -x - a / 2 - 0.12, yv + 1, yw - 4.4, -F + 0.56, 0xa58136, oro); }
      const bk = rr(new THREE.Shape(), -hw + 1.2, yw + 0.8, hw - 1.2, hh - 1.6, 0.8); bk.holes.push(holeRR(THREE, -hw + 1.4, yw + 1, hw - 1.4, hh - 1.8, 0.6)); grp.add(slab(THREE, bk, -F - 0.08, -F + 0.2, 0.04, mat, 1));
      letras(THREE, grp, mat, -8.4, yw + 1.8, 8.4, hh - 2.4, -F - 0.015, 'sw-sello', (x) => { sello(x, 1.6, 0.5, 13, 3); renglones(x, ['HAC-008'], 0.8, 7.2, 1.5, 2); palabra(x, 'CE', 10.2, 5, 5.4, 3, { f: MANROPE }); }, -1);
    },
  };

  // Neo Geo AES (rehecho mirando fotos de uno de verdad): dos conchas con la junta alrededor y una acanaladura que baja por los lados;
  // la pegatina dobla por el canto de arriba; seis rayas abajo que dan la vuelta a las esquinas; detrás, las rejillas; y las dos placas.
  // La etiqueta: de frente, la foto; lo que dobla hacia arriba no sale en ninguna foto y se sigue con sus mismos colores.
  function etiquetaDoblada(THREE, grp, src, [x0, y0, x1], hh, z, R, atras) {
    if (!src || !src.img) return;
    const yt = hh, lh = yt - y0, top = z - R - atras, cv = labelCanvas(src, x1 - x0, lh), k = cv.height / lh, ex = Math.round(top * k), c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height + ex;
    const x = c.getContext('2d'), fr = Math.round(1.6 * k); x.save(); x.filter = `blur(${Math.round(k * 1.1)}px)`; x.translate(0, ex + fr * 0.5); x.scale(1, -1); x.drawImage(cv, 0, fr * 0.5, cv.width, fr, -6, 0, cv.width + 12, ex + fr); x.restore(); x.drawImage(cv, 0, ex);
    const g0 = x.createLinearGradient(0, ex - fr, 0, ex + fr); g0.addColorStop(0, 'rgba(0,0,0,0)'); g0.addColorStop(0.5, 'rgba(0,0,0,.22)'); g0.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g0; x.fillRect(0, ex - fr, c.width, fr * 2);
    if (!src.whole && sinLogo(cv)) { // en las de verdad el «NEO GEO» blanco cae justo en lo que dobla hacia arriba
      const an = cv.width * 0.232, al = ex - k * 0.6; x.fillStyle = '#0b0b0c'; x.fillRect(0, 0, an, al); x.fillStyle = '#d6d6d6'; const f = '700 40px Georgia, "Times New Roman", serif', X = an * 0.2, w = an * 0.66, h = al * 0.36;
      palabra(x, 'NEO', X, al * 0.1, w, h, { f }); palabra(x, 'GEO', X, al * 0.56, w, h, { f }); x.fillRect(X, al * 0.5, w, Math.max(1, k * 0.15));
    }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const H = lh + top, L = [], r = 3, pos = [], nor = [], uv = [], idx = []; // L: [y, z, ny, nz, v, cuánto se mete por la esquina redonda]
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; L.push([y0 + r * (1 - Math.cos(a)), z, 0, 1, (r * (1 - Math.cos(a))) / H, r * (1 - Math.sin(a))]); }
    for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI / 2, y = yt - R + Math.sin(a) * R; L.push([y, z - R + Math.cos(a) * R, Math.sin(a), Math.cos(a), (y - y0) / H, 0]); }
    L.push([yt, atras, 1, 0, 1, 0]);
    L.forEach(([y, zz, ny, nz, v, m], i) => { for (const X of [x0 + m, x1 - m]) { pos.push(X, y, zz); nor.push(0, ny, nz); uv.push((X - x0) / (x1 - x0), v); } if (i) { const q = i * 2; idx.push(q - 2, q - 1, q, q, q - 1, q + 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({ map: tex, color: 0xd2d2d2, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3 })); m.receiveShadow = true; grp.add(m);
  }
  // ¿Es la pegatina occidental (columna negra a la izquierda) y en la foto no se ve el «NEO GEO»?
  function sinLogo(cv) {
    try {
      const w = Math.round(cv.width * 0.2), h = Math.round(cv.height * 0.26), d = cv.getContext('2d').getImageData(Math.round(cv.width * 0.02), Math.round(cv.height * 0.03), w, h).data; let os = 0, bl = 0, n = 0, ra = 0, m = 0;
      for (let i = 0; i < d.length; i += 28) { const a = Math.max(d[i], d[i + 1], d[i + 2]), b = Math.min(d[i], d[i + 1], d[i + 2]); n++; if (a < 75) os++; else if (b > 120 && a - b < 45) bl++; if (i < w * h * 0.6) { m++; if (a >= 75 && a - b > 45) ra++; } }
      return os / n > 0.5 && bl / n < 0.03 && ra / m > 0.08; // las dos rayas de color llegan hasta arriba; en la japonesa no hay
    } catch (e) { return false; }
  }
  M.neogeo = {
    w: 190.5, h: 146, d: 31.75, col: '#19191b', name: 'Cartucho',
    label: [-43.8, 8.9, 44, 72.6], tono: [[0.08, 0.5, 0.92, 0.77]],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, R = 2.6, RT = 4.6, HU = 0.5, RA = [0, 1, 2, 3, 4, 5].map((i) => -46.6 - i * 4), G = [-66, 0, 66], BO = 74, BZ = F - 4.2, CAN = 3.3;
      const esq = (a, r) => (a > hw - r ? r - Math.sqrt(Math.max(0, r * r - (a - hw + r) ** 2)) : 0), alto = (x) => { const a = Math.abs(x); return hh - 5.2 * suave((a - 47) / 17) - 0.9 * suave((a - 64) / 26) - esq(a, 4); }, aba = (x) => -hh + esq(Math.abs(x), 3);
      const enEt = (x) => x > L[0] - 0.7 && x < L[2] + 0.7, arrF = (x) => alto(x) - (enEt(x) ? HU : 0), raya = (y) => (y > -44 ? 0 : Math.max(...RA.map((q) => hueco(Math.abs(y - q) - 1, 1.1, 0.5)))), der = (y) => hw - raya(y), izq = (y) => -der(y);
      const bordes = [hw - 4, hw - 3, hw - 2, hw - 1.3, hw - 0.7, hw - 0.3].flatMap((v) => [v, -v]), YR = lineas(-hh + 3, alto(hw - 4) - 4, 3, [], [[-69, -44, 0.35]]);
      // Contorno, metido «q» mm: abajo, lado derecho, arriba y lado izquierdo.
      const cont = (arr, q, conRaya, boca) => {
        const P = [], e = (x) => x * (1 - q / hw), ab = lineas(-hw, hw, 3, [...bordes, -BO, BO]), la = YR;
        for (const x of ab) { if (boca && Math.abs(x) < BO + 0.1) { if (Math.abs(x) > BO - 0.1) { const y = -hh + 27; P.push(x < 0 ? [x, aba(x) + q] : [x, y], x < 0 ? [x, y] : [x, aba(x) + q]); } } else P.push([e(x), aba(x) + q]); }
        for (const y of la) P.push([(conRaya ? der(y) : hw) - q, y]);
        for (const x of lineas(-hw, hw, 1.4, [...bordes, L[0] - 0.7, L[2] + 0.7]).reverse()) P.push([e(x), arr(x) - q]);
        for (const y of [...la].reverse()) P.push([-(conRaya ? der(y) : hw) + q, y]); return P;
      };
      const X = lineas(-hw, hw, 1.2, [-hw, hw, ...bordes, L[0] - 0.7, L[2] + 0.7, ...G.flatMap((g) => [g - 1.5, g + 1.5])]), Y = lineas(-hh, hh, 1, [-hh, hh, hh - 1, hh - 2, hh - 3, hh - 5.2, hh - 6.2, hh - 7.4, hh - 8.6, L[1] - 0.7, ...RA.flatMap((y) => [y - 0.9, y + 0.9]), -hh + 1.2]);
      const base = (arr) => ({ X, Y, izq, der, arr, aba, canto: (x, y) => Math.max(canto(hw - Math.abs(x), R), canto(arr(x) - y, RT), canto(y - aba(x), 1.4)) });
      const rayas = (x, y) => (y > -44 ? 0 : suave((Math.min(...G.map((q) => Math.abs(x - q))) - 1.3) / 0.5) * raya(y));
      const zf = piel(THREE, grp, mat, F, { ...base(arrF), hondo: (x, y) => rayas(x, y) + hueco(cajaR(x, y, [L[0] - 0.7, L[1] - 0.7, L[2] + 0.7, 120], 3.6), HU, 0.3) });
      etiquetaDoblada(THREE, grp, lab, L, hh - HU + 0.05, F - HU + 0.05, RT, -0.2);
      // Detrás: las mismas rayas y, en las esquinas de arriba, seis rejillas que se alargan hacia abajo.
      const RE = [19, 19, 20, 24, 31, 44].map((l, i) => [hh - 15 - i * 6.6, hw - 5.5 - l, hw - 5.5]), reja = (x, y) => Math.min(...RE.map(([q, a, b]) => { const u = Math.abs(x), m = Math.max(a + 1.5, Math.min(b - 1.5, u)); return Math.hypot(u - m, y - q); })) - 1.5;
      const zd = piel(THREE, grp, mat, F, { ...base(alto), X: lineas(-hw, hw, 1.2, [-hw, hw, ...bordes, ...G.flatMap((g) => [g - 1.5, g + 1.5]), ...RE.flatMap(([, a]) => [a, -a])]), Y: lineas(-hh, hh, 1, [...Y.filter((y) => y < -43 || y > hh - 9), ...RE.flatMap(([q]) => [q - 1.4, q - 0.9, q + 0.9, q + 1.4])]), hondo: (x, y) => rayas(x, y) + (y > 10 ? hueco(reja(x, y), 2.6, 0.4) : 0) }, -1);
      // Los cantos: la junta es una raja fina que se abre en acanaladura desde los hombros hasta encima de las rayas.
      const abre = (x, y) => { const s = Math.min(Math.abs(x) - 60, y + 41); return s <= 0 ? 0.14 : s < CAN ? Math.max(0.14, Math.sqrt(CAN * CAN - (CAN - s) ** 2)) : CAN; }, boca = (x, y) => y < -hh + 1 && Math.abs(x) < BO;
      paredes(THREE, grp, mat, cont(arrF, 0, true), (x, y) => (boca(x, y) ? BZ : abre(x, y)), zf, true); paredes(THREE, grp, mat, cont(alto, 0, true), zd, (x, y) => (boca(x, y) ? -BZ : -abre(x, y)), true);
      // Por dentro de la raja: el fondo de la acanaladura y el nervio de en medio.
      const nucleo = (q, z, m) => { const s = new THREE.Shape(); cont((X) => alto(X) - (Math.abs(X) < 46 ? 1.2 : 0), q, false, true).forEach((p, i) => (i ? s.lineTo(...p) : s.moveTo(...p))); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: z * 2, bevelEnabled: false }); g.translate(0, 0, -z); const o = new THREE.Mesh(g, m); o.receiveShadow = true; grp.add(o); };
      const hondo = mat.clone(); hondo.color.multiplyScalar(0.45); nucleo(1.7, CAN + 1.4, hondo); nucleo(0.45, 1.5, mat);
      const tope = new THREE.Mesh(new THREE.BoxGeometry(L[2] - L[0] + 1.4, 2, 0.3), mat); tope.position.set(0, hh - 1.02, -0.36); grp.add(tope);
      // La boca: dos placas con sus contactos.
      const dentro = new THREE.Mesh(new THREE.BoxGeometry(BO * 2, 27, BZ * 2), new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.9, side: THREE.BackSide })); dentro.position.set(0, -hh + 13.5 + 0.3, 0); grp.add(dentro);
      const crema = new THREE.MeshStandardMaterial({ color: 0xcfc7a6, roughness: 0.6 }), oro = new THREE.MeshStandardMaterial({ color: 0xd9ad4c, metalness: 1, roughness: 0.3 }), N = 60, M4 = new THREE.Matrix4(), pin = new THREE.InstancedMesh(new THREE.BoxGeometry(1.25, 9, 0.12), oro, N * 4); let n = 0;
      for (const [z, a] of [[4.6, 66], [-3.6, 69]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(a * 2, 22, 1.6), crema); b.position.set(0, -hh + 14.5, z); b.receiveShadow = true; grp.add(b); for (const s of [-1, 1]) for (let i = 0; i < N; i++) pin.setMatrixAt(n++, M4.makeTranslation(-a + 3 + ((a * 2 - 6) * i) / (N - 1), -hh + 8.4, z + s * 0.83)); }
      grp.add(pin);
    },
  };

  // ---------- Color de cada juego ----------
  // Lo normal es medir el plástico en la foto del cartucho. Esto es para los que se conocen: los transparentes y con
  // brillantina (que la foto sola no aclara), los más altos, y el color de todos ellos cuando aún no tienes su foto.
  const P = '(pokemon|pocket monsters?)\\b.*';
  const ESPECIALES = {
    gb: [[P + '(red|rojo|roja|rouge|rote|rossa)\\b', { col: '#d8260f' }], [P + '(blue|azul|bleue|blaue|blu)\\b', { col: '#2650b4' }], [P + '(yellow|amarill[ao]|jaune|gelbe|gialla|pikachu)\\b', { col: '#f0bd12' }], [P + '(green|verde|midori)\\b', { col: '#1e9a3a' }],
      [P + '(gold|oro|or|goldene|kin)\\b', { col: '#b8962e', brillo: 1 }], [P + '(silver|plata|argent|silberne|argento|gin)\\b', { col: '#b4b8bf', brillo: 1 }], [P + '(crystal|cristal|kristall|cristallo)\\b', { col: '#5690a2', brillo: 1, gbc: 1 }],
      ['donkey kong land( (2|ii|3|iii))?\\b', { col: '#f0b41c' }], ['kirby.*tilt|korokoro kirby', { col: '#b94a63', gbc: 1, ovalo: 1 }]],
    gba: [[P + '(ruby|rubi|rubis|rubin|rubino)\\b', { col: '#d3141c', trans: 1 }], [P + '(sapphire|zafiro|saphir|zaffiro)\\b', { col: '#1c4fd0', trans: 1 }], [P + '(emerald|esmeralda|emeraude|smaragd|smeraldo)\\b', { col: '#10a548', trans: 1 }],
      [P + '(fire ?red|rojo ?fuego|rouge ?feu|feuerrote?|rosso ?fuoco)\\b', { col: '#e8522a' }], [P + '(leaf ?green|verde ?hoja|vert ?feuille|blattgrune?|verde ?foglia)\\b', { col: '#35b04a' }],
      ['drill dozer|screw breaker', { col: '#7d4f3d', alto: 11.1, rayas: 1 }], ['wario ?ware.*twisted|mawaru made in wario', { col: '#54565c', alto: 19, trans: 1 }], ['boktai|bokura no taiyou', { col: '#b9c4bd', alto: 9.7, trans: 1 }], ['yoshi.*(topsy|universal gravitation)|yoshi no banyuuinryoku', { col: '#2f8f4a', alto: 9.2 }],
      ['famicom mini.*(2[1-9]|30)\\b', { col: '#e3b91c' }], ['famicom mini', { col: '#7a3036' }], ['classic nes series|nes classics', { col: '#96949b' }], ['game ?boy advance video', { col: '#c9c8c4' }]],
    n64: [['donkey kong 64', { col: '#f0ae12' }], ['zelda.*majora', { col: '#b99a35' }], ['(aidyn chronicles|armorines|battlezone)', { col: '#141526' }], ['army men', { col: '#0c6b36' }], ['bassmasters 2000', { col: '#1c2a92' }], ['earthworm jim', { col: '#e6a915' }],
      ['(all.star baseball 2001|nba jam 2000|nfl quarterback club 2001|jeremy mcgrath|rocket.*robot on wheels|spider.?man)', { col: '#c01f1d' }], ['(ecw hardcore|fighter destiny 2|madden nfl 2002|nuclear strike|power rangers|rally challenge 2000|road rash 64|rugrats in paris|tony hawk.*3|turok 2|wcw.*nwo)', { col: '#19191a' }],
      ['(hydro thunder|madden nfl 2001|wcw backstage)', { col: '#1233a6' }], ['tony hawk.*2', { col: '#dea81a' }], ['tony hawk', { col: '#1233a6' }], ['rayman 2', { col: '#1cb63a' }]],
    nes: [['(legend of )?zelda', { col: '#b8943a' }]], sfc: [['killer instinct', { col: '#17171a' }]],
    snesus: [['killer instinct', { col: '#17171a' }], ['doom$', { col: '#a5202a' }], ['maximum carnage', { col: '#b32024' }]],
  };
  const colorDe = (tabla, titulo) => especial(tabla, titulo).col;
  const especial = (tabla, titulo) => { const t = String(titulo || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), e = (ESPECIALES[tabla] || []).find(([r]) => new RegExp('(^|[^a-z])(' + r + ')', 'i').test(t)); return e ? e[1] : {}; };
  // Juegos solo para Game Boy Color (cartucho transparente, sin muesca), para cuando no hay foto que lo diga.
  const SOLO_GBC = new Set(
    '007theworldisnotenough 10pinbowling 1942 3dpocketpool actionmansearchforbasex airforcedelta akiradx alfredsadventure aliceinwonderland aliensthanatosencounter allstarbaseball2000 allstarbaseball2001 aloneinthedarkthenewnightmare austinpowerswhymakemillions austinpowersyeahbabyyeah battletanx benjaminblumcheneinverrucktertagimzoo bibiblocksbergimbannderhexenkugel blastermasterenemybelow bobetbobettelesdompteursdutemps bobthebuilderfixitfun bombermanmaxainversion bombermanselection bugsbunnyincrazycastle4 bulb cannonfodder capcomvssnkmillenniumfight2001 chaorentegongdui checkmate commanderkeen cosmocommand croc croc2 cruisnexotica crystalis cuthbertanthology cybertiger dancedancerevolutiongb dancedancerevolutiongb3 dancedancerevolutiongbdisneymix dangodash denshadego2 diemausverruckteolympiade dieoriginalmoorhuhnjagd disneys102dalmatianspuppiestotherescue disneysaladdin donkeykongcountry doraemonnostudyboygakushuukanjigame dragonballzlegendarysuperwarriors dragonwarrioriii dragonyhm earthwormjimmenace2thegalaxy finalfantasyxfantasywar fushiginodungeonfurainoshirengb2sabakunomajou gameboywars3 ganbaregoemonhoshizorashidynamitesarawaru gedoujianshensoulfalchion grandiaparalleltrippers grandtheftauto grandtheftauto2 gremlinsunleashed halloweenracer hamsterclubawasetechuu hamsterparadise3 harrypotterandthechamberofsecrets harrypotterandthephilosophersstone harrypotterandthesorcerersstone himesquest hiryunokenretsudengb hunterxhunterkindannohihou janoschdasgroepanamaspiel jetdego jleagueexcitestagegb kaptnblaubardieverruckteschatzsuche kengriffeyjrsslugfest kerokerocowboy kikanshathomassodortounonakamatachi kingofring kinnikubanzukegb3shinseikisurvivalretsuden kirbytiltntumble knightsofthezodiacthephoenixreturns krtljayunddiespielzeugdiebe lemmingsohnomorelemmings lesvisiteurs littlemagic lufiathelegendreturns mariogolf mariotennis mcdonaldsmonogatarihonobonotenchouikuseigame medarot3kabutoversion medarot3kuwagataversion metalgearsolid metalwalker metamode mickeysracingadventure micromachines1and2twinturbo missilecommand missionimpossible mobilegolf mobiletrainer monsterrancherexplorer moorhuhn2diejagdgehtweiter mortalkombat4 motocrossmaniacs2 mrnutz nintamarantarouninjutsugakuenninyuugakushiyounodan nisemonpuzzledamon ohasutadancedancerevolutiongb ottifantenkommandostortebeker oudoroboujingangelversion outrungb pachinkocrmouretsugenjint perfectchoroq perfectdark pocketcolorbilliards pocketprowrestlingperfectwrestler pocketpuyopuyon pokemoncardgb2grdansanjou pokemoncrystalversion pokemonpuzzlechallenge popnmusicgb popnmusicgbanimationmelody popnmusicgbdisneytunes projects11 puchicarat pumucklsabenteuerbeidenpiraten pumucklsabenteuerimgeisterschloss queenfighters2000 rayman rayman2 repugnantbounty residentevil residentevilgaiden roadrash roadsters98 roboponsunversion rpgtsukurugb samuraikid scrabble shantae shinmegamitenseidevilchildrenshironosho shinmegamitenseitradingcardcardsummoner snowboardchampion sonicadventure7 soreikeanpanman5tsunotounoousama spaceinvasionkaratejoe streethero superchinesefighterex supermariobrosdeluxe superrobotpinball swing taxi2 techdeckskateboarding testdrive2001 theadventuresofthesmurfs theemperorsnewgroove theflintstonesburgertimeinbedrock thegrinch thejunglebookmowgliswildadventure thelegendofzeldaoracleofages thelegendofzeldaoracleofseasons thesimpsonsnightofthelivingtreehouseofhorror tomandjerry tombraider tombraidercurseofthesword tonyhawksproskater uefa2000 ultimatepaintball warioland3 warlocked wendydertraumvonarizona wendyeverywitchway wormsarmageddon wwfbetrayal xenawarriorprincess xmenmutantacademy xmenmutantwars xmenwolverinesrage xtremesports xtremewheels yixingvstiexuezhanshi yogibeargreatballoonblast yugiohdarkduelstories yugiohduelmonsters4battleofgreatduelistjounouchideck yugiohduelmonsters4battleofgreatduelistkaibadeck zidanefootballgeneration zoboomafooplaytimeinzobooland zookhero2 zookheroz'.split(' '));
  const clave = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]|[(\[].*$/g, '').replace(/[^a-z0-9]/g, '');

  // Mira la foto de un cartucho portátil: dónde está dentro de la imagen, el color del plástico y si tiene la muesca.
  function mira(photo) {
    const W = 240, H = Math.max(8, Math.round((W * photo.naturalHeight) / photo.naturalWidth)), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(photo, 0, 0, W, H); let d; try { d = x.getImageData(0, 0, W, H).data; } catch (e) { return null; }
    const al = (i, j) => d[(j * W + i) * 4 + 3]; let x0 = W, x1 = -1, y0 = H, y1 = -1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (al(i, j) > 100) { x0 = Math.min(x0, i); x1 = Math.max(x1, i); y0 = Math.min(y0, j); y1 = Math.max(y1, j); }
    if (x1 - x0 < 20 || y1 - y0 < 20) return null;
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const mediana = (zonas) => { const c = [[], [], []]; let n = 0, tot = 0; for (const [a, b, e, f] of zonas) for (let j = Math.floor(y0 + b * h); j < y0 + f * h; j++) for (let i = Math.floor(x0 + a * w); i < x0 + e * w; i++) { tot++; if (al(i, j) < 200) continue; n++; const o = (j * W + i) * 4; for (let q = 0; q < 3; q++) c[q].push(d[o + q]); } return { lleno: n / Math.max(1, tot), c: n ? c.map((v) => v.sort((p, q) => p - q)[v.length >> 1]) : null }; };
    return { box: [x0 / W, y0 / H, (x1 + 1) / W, (y1 + 1) / H], asp: (w / W) * photo.naturalWidth / ((h / H) * photo.naturalHeight), mediana, punto: (a, b) => { const o = (Math.min(y1, Math.floor(y0 + b * h)) * W + Math.min(x1, Math.floor(x0 + a * w))) * 4; return [d[o], d[o + 1], d[o + 2]]; } };
  }

  const claro = (THREE, col) => { const c = new THREE.Color(col); return 0.3 * c.r + 0.6 * c.g + 0.1 * c.b; };

  // ---------- Montaje ----------
  // «titulo» y «consola» solo hacen falta en los cartuchos de Game Boy, Game Boy Color y Advance.
  function portatil(THREE, kind, { photo, label, cover, titulo, consola }) {
    const es = especial(kind, titulo), v = photo && mira(photo), cerca = (a, b, t) => Math.abs(a / b - 1) < t;
    const vibra = kind === 'gb' && (v ? v.asp < 0.79 : label ? asp(label) > 1.9 : consola === 'gbc' && VIBRA.test(clave(titulo)));
    let vivo = !!es.col, modelo = kind, alto = es.alto || 0, col = es.col, lab = null;
    if (kind === 'gb' && (consola === 'gbc' || es.gbc)) {
      let sin = es.gbc || SOLO_GBC.has(clave(titulo));
      if (v && !sin) { const q = v.mediana([[0.925, 0.02, 0.96, 0.042]]), l = v.mediana([[0.7, 0.02, 0.86, 0.042]]); sin = q.lleno > 0.4 && !!l.c && q.c.reduce((a, n, i) => a + Math.abs(n - l.c[i]), 0) < 100; }
      if (vibra) modelo = 'gbv'; else if (es.ovalo) modelo = 'gbk'; else if (sin) modelo = 'gbc'; else if (!col) col = '#3f4144';
    }
    if (kind === 'gba' && v && v.asp > 1 && v.asp < 1.5) alto = M.gba.w / v.asp - M.gba.h;
    const m = M[modelo], L = m.pega ? m.pega(alto) : m.label, clara = /^gb[ckv]$/.test(modelo), trans = !!es.trans || clara, h = m.h + alto, vale = v && cerca(v.asp, m.w / h, 0.08);
    if (v && !(es.col && (es.trans || es.brillo || es.gbc))) { const c = v.mediana(modelo === 'gbv' ? [[0.015, 0.6, 0.05, 0.95], [0.95, 0.6, 0.985, 0.95]] : kind === 'gba' ? [[0.055, 1 - 18 / h, 0.11, 1 - 3 / h], [0.89, 1 - 18 / h, 0.945, 1 - 3 / h], [0.1, 0.02, 0.9, 0.06]] : [[0.05, 0.3, 0.1, 0.95], [0.9, 0.3, 0.95, 0.95], [0.1, 0.02, 0.8, 0.05]]).c; if (c && vale) col = `rgb(${c.join(',')})`; }
    col = col || m.col;
    // El transparente es gris humo: de la foto solo se coge el tono, que lo que se ve es sobre todo la placa de dentro.
    if (clara && !es.col && col !== m.col) { const a = new THREE.Color(col), b = { h: 0, s: 0, l: 0 }; a.getHSL(b); vivo = b.s > (modelo === 'gbv' ? 0.35 : 0.5) && (b.h < 0.2 || b.h > 0.5); if (vivo) { const q = { h: 0, s: 0, l: 0 }; a.getHSL(q, THREE.SRGBColorSpace); a.setHSL(q.h, Math.max(0.75, q.s), Math.min(0.5, Math.max(0.42, q.l)), THREE.SRGBColorSpace); } col = '#' + (vivo ? a : new THREE.Color(m.col).lerp(a, 0.3)).getHexString(); }
    if (label) lab = { img: label };
    else if (vale) { const [a, b, c, d] = v.box, X = (mm) => a + ((mm + m.w / 2) / m.w) * (c - a), Y = (mm) => d - ((mm + m.h / 2) / h) * (d - b); lab = { img: photo, crop: [X(L[0] + 0.25), Y(L[3] - 0.25), X(L[2] - 0.25), Y(L[1] + 0.25)] }; }
    else if (photo) { const z = [(L[0] + m.w / 2) / m.w, (m.h / 2 - L[3]) / m.h, (L[2] + m.w / 2) / m.w, (m.h / 2 - L[1]) / m.h], f = findLabel(photo, z); lab = { img: photo, crop: f ? f.rect : z }; }
    else if (cover) lab = { img: cover, whole: true };
    const grp = new THREE.Group(), mat = plastic(THREE, shade(THREE, col, trans ? (clara ? (vivo ? 0.42 : 0.6) : 0.72) : 0.52 + 0.34 * Math.min(1, claro(THREE, col) / 0.3)), trans ? { transparent: true, opacity: clara ? (vivo ? 0.5 : modelo === 'gbv' ? 0.24 : 0.16) : 0.66, roughness: clara ? 0.16 : 0.3, clearcoat: clara ? 1 : 0.6, clearcoatRoughness: clara ? 0.12 : 0.25 } : {});
    if (es.brillo && !clara) { mat.map = unaVez('brillantina', () => brillantina(THREE)); mat.metalness = 0.12; }
    const size = m.build(THREE, grp, mat, col, lab, { trans, alto, vivo, brillo: es.brillo, rayas: es.rayas, sinNombre: consola && !/^gb[ac]?$/.test(consola) }) || [m.w, m.h, m.d];
    if (trans) transparente(THREE, grp, col, clara ? (vivo ? 0.12 : 0.55) : 0.25);
    grp.userData = { size, name: m.name, alto };
    return grp;
  }
  // Qué cartucho es el de cada edición: por la forma de la foto, por la de la pegatina o, si no hay, por la edición de la portada.
  const asp = (im) => im.naturalWidth / im.naturalHeight;
  function edicion(kind, v, label, ed, titulo, marca) {
    if (kind === 'md') return edicionMd(v, label, ed, titulo, marca);
    if (kind === 'nes') return (v ? v.asp > 0.95 : label ? asp(label) > 1.25 : ed === 'jp') ? 'fc' : 'nes';
    if (kind === 'sfc') return (v ? v.asp > 1.5 && v.asp < 1.75 : label ? asp(label) > 1.7 && asp(label) < 2.5 : ed === 'us') ? 'snesus' : 'sfc';
    return kind;
  }
  // Dónde está la pegatina de un cartucho de Famicom (cada compañía la ponía de un tamaño): lo que no es del color del plástico
  // dentro de los cantos en rampa. Un lado que se queda muy corto es dibujo del mismo color que el plástico: va donde siempre.
  function pegatinaFc(v, h, L, alto) {
    const w = 108, c = v.mediana([[0.12, 1 - 7.7 / h, 0.88, 1 - 2.8 / h]]).c, X = (mm) => mm / w + 0.5, Y = (mm) => 0.5 - mm / h, N = 72, x0 = X(-48), x1 = X(48), y0 = Y(h / 2 - 6), y1 = Y(-h / 2 + 11.5);
    const std = [X(L[0]), alto ? 9.2 / h : Y(L[3]), X(L[2]), alto ? 1 - 17 / h : Y(L[1])]; if (!c) return std;
    const D = []; for (let j = 0; j < N; j++) { const f = []; for (let i = 0; i < N; i++) { const p = v.punto(x0 + ((x1 - x0) * (i + 0.5)) / N, y0 + ((y1 - y0) * (j + 0.5)) / N); f.push(Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) + Math.abs(p[2] - c[2]) > 75 ? 1 : 0); } D.push(f); }
    const tramo = (n) => { const k = n.map((s) => s / N > 0.14); return [k.indexOf(true), k.lastIndexOf(true) + 1]; }, [a, b] = tramo(D[0].map((_, i) => D.reduce((s, f) => s + f[i], 0))), [e, g] = tramo(D.map((f) => f.reduce((s, n) => s + n, 0)));
    if (a < 0 || e < 0) return std;
    const r = [x0 + ((x1 - x0) * a) / N, y0 + ((y1 - y0) * e) / N, x0 + ((x1 - x0) * b) / N, y0 + ((y1 - y0) * g) / N], tx = 6 / w, ty = 6 / h;
    if (r[0] > std[0] + tx) r[0] = std[0]; if (r[2] < std[2] - tx) r[2] = std[2]; if (r[1] > std[1] + (alto ? 4 : 1) * ty) r[1] = std[1]; if (r[3] < std[3] - (alto ? 5 : 1) * ty) r[3] = std[3];
    return r;
  }
  function build(THREE, kind, op = {}) {
    if (kind === 'gb' || kind === 'gba') return portatil(THREE, kind, op);
    const { photo, label, cover, titulo, ed, marca } = op, v = photo && mira(photo);
    kind = edicion(kind, v, label, ed, titulo, marca);
    const m = M[kind];
    if (!m) return null;
    // Los cartuchos altos de Famicom, con la altura que tengan en la foto.
    const alto = kind === 'fc' && v && v.asp < 1.4 ? m.w / v.asp - m.h : 0, { w } = m, h = m.h + alto, L = m.label;
    // Con la foto de frente, la pegatina y el plástico están siempre en su sitio; si no cuadra, se buscan.
    const vale = v && Math.abs(v.asp / (w / h) - 1) < (kind === 'neogeo' ? 0.08 : 0.06), zone = [(L[0] + w / 2) / w, (m.h / 2 - L[3]) / h, (L[2] + w / 2) / w, (m.h / 2 - L[1]) / h];
    let col = m.col, lab = null, found = null;
    if (vale && m.tono) { const c = v.mediana(m.tono).c; if (c) col = `rgb(${c.join(',')})`; } else if (photo && kind !== 'sw') { found = findLabel(photo, zone); if (found && found.body) col = found.body; } else if (!photo) col = colorDe(kind, titulo) || col;
    if (label) lab = { img: label };
    else if (vale) { const [a, b, c, d] = v.box, X = (f) => a + f * (c - a), Y = (f) => b + f * (d - b), z = kind === 'fc' ? pegatinaFc(v, h, L, alto) : zone; lab = { img: photo, crop: [X(z[0]), Y(z[1]), X(z[2]), Y(z[3])] }; } else if (photo) lab = { img: photo, crop: (found || findLabel(photo, zone) || {}).rect || zone };
    else if (cover) lab = { img: cover, whole: true };
    // Famicom: cada compañía ponía la pegatina de un tamaño; se coloca donde la enseña la foto.
    if (kind === 'fc' && vale && !label) { const [a, b, c, d] = v.box, r = lab.crop, X = (f) => ((f - a) / (c - a) - 0.5) * w, Y = (f) => (0.5 - (f - b) / (d - b)) * h; lab.sitio = [Math.max(-47, X(r[0])), Math.max(-h / 2 + 4, Y(r[3])), Math.min(47, X(r[2])), Math.min(h / 2 - 4, Y(r[1]))]; }
    const grp = new THREE.Group(), tono = shade(THREE, col, 0.42 + 0.26 * Math.min(1, claro(THREE, col) / 0.5)), gris = claro(THREE, tono);
    for (const q of ['r', 'g', 'b']) tono[q] = Math.max(0, gris + (tono[q] - gris) * 1.2); // la luz de la escena aclara y apaga el color: así queda como en la foto
    const negro = /^md/.test(kind); if (negro) tono.multiplyScalar(0.5); const mat = plastic(THREE, tono); if (negro) mat.envMapIntensity = 0.6; // los de Mega Drive son negros de verdad
    const size = m.build(THREE, grp, mat, col, lab, { alto, titulo }) || [w, h, m.d];
    grp.userData = { size, name: m.name };
    return grp;
  }
  window.RelicarioCartuchos = { has: (k) => !!M[k], build, models: M };
})();
