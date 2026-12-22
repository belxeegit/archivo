// relicario 1.15.0 — Cartuchos modelados en 3D para el visor «Ver en 3D» (visor3d.js).
// Pedido de Juanjo: el cartucho con su forma real, no un bloque plano con la foto encima. Cada consola tiene su
// modelo hecho con geometría propia (three.js, sin modelos ni arte de nadie): carcasa con cantos redondeados, el hueco
// de la pegatina, estrías, tornillos y la ranura del conector. La pegatina sale, por este orden, de la «Carátula del
// soporte» de Skraper, recortada de la foto «Cartucho / disco» (busca sola dónde está la pegatina en la foto) o de la
// portada. El color del plástico se mide en la foto (hay cartuchos de colores); si no hay foto, el de la consola.
// Medidas en milímetros: x a la derecha, y hacia arriba, z hacia delante (la cara de la pegatina). Centro en el medio.
// Expone window.RelicarioCartuchos = { has(tipo), build(THREE, tipo, { photo, label, cover }) }.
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
  function addLabel(THREE, grp, src, x0, y0, x1, y1, z, r = 1.2, side = 1, cut = 0) {
    if (!src || !src.img) return;
    const lw = x1 - x0, lh = y1 - y0;
    const tex = new THREE.CanvasTexture(labelCanvas(src, lw, lh)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const sh = cut ? cutRR(new THREE.Shape(), x0, y0, x1, y1, r, cut) : rr(new THREE.Shape(), x0, y0, x1, y1, r), geo = new THREE.ShapeGeometry(sh, 12);
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - x0) / lw, (p.getY(i) - y0) / lh);
    const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: tex, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.35 }));
    m.position.z = z; if (side < 0) { m.rotation.y = Math.PI; m.position.z = z; }
    m.receiveShadow = true; grp.add(m);
  }

  // ---------- Modelos ----------
  // Cada uno: medidas, zona de la pegatina en mm (para buscarla en la foto) y cómo se monta.
  const M = {};

  // Nintendo 64: canal central para la pegatina abierto por abajo, paneles laterales, muescas abajo a los lados,
  // estrías arriba detrás, dos tornillos y la ranura del conector.
  M.n64 = {
    w: 116, h: 75, d: 18, col: '#8f9196', name: 'Cartucho',
    label: [-24.5, -29, 24.5, 26],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, b = 2.4;
      // Contorno visto de frente (con las muescas de abajo), metido hacia dentro «k» mm.
      const outline = (k, sh = new THREE.Shape()) => {
        const x1 = hw - k, y0 = -hh + k, y1 = hh - k, nx = 4.5, ny = 11, f = 3.5;
        sh.moveTo(-x1 + nx, y0); sh.lineTo(x1 - nx, y0); sh.lineTo(x1 - nx, y0 + ny - f); sh.quadraticCurveTo(x1 - nx, y0 + ny, x1 - nx + f, y0 + ny);
        sh.lineTo(x1 - 1, y0 + ny); sh.quadraticCurveTo(x1, y0 + ny, x1, y0 + ny + 1);
        sh.lineTo(x1, y1 - 9); sh.quadraticCurveTo(x1, y1, x1 - 9, y1); sh.lineTo(-x1 + 9, y1); sh.quadraticCurveTo(-x1, y1, -x1, y1 - 9);
        sh.lineTo(-x1, y0 + ny + 1); sh.quadraticCurveTo(-x1, y0 + ny, -x1 + 1, y0 + ny); sh.lineTo(-x1 + nx - f, y0 + ny);
        sh.quadraticCurveTo(-x1 + nx, y0 + ny, -x1 + nx, y0 + ny - f); sh.closePath();
        return sh;
      };
      // Concha de atrás (casi todo el grosor).
      grp.add(slab(THREE, outline(b), -d / 2, d / 2 - 2.2, b, mat, 6));
      // Concha de delante: paneles laterales y franja de arriba, con el canal central abierto por abajo.
      const cw = 29.5, ct = 29.5, k = 0.9, front = new THREE.Shape();
      {
        const x1 = hw - b * 0.55, y0 = -hh + b * 0.55, y1 = hh - b * 0.55, nx = 4.5, ny = 11, f = 3.5;
        front.moveTo(-cw, y0); front.lineTo(-cw, ct - 3); front.quadraticCurveTo(-cw, ct, -cw + 3, ct); front.lineTo(cw - 3, ct); front.quadraticCurveTo(cw, ct, cw, ct - 3);
        front.lineTo(cw, y0); front.lineTo(x1 - nx, y0); front.lineTo(x1 - nx, y0 + ny - f); front.quadraticCurveTo(x1 - nx, y0 + ny, x1 - nx + f, y0 + ny);
        front.lineTo(x1 - 1, y0 + ny); front.quadraticCurveTo(x1, y0 + ny, x1, y0 + ny + 1);
        front.lineTo(x1, y1 - 9); front.quadraticCurveTo(x1, y1, x1 - 9, y1); front.lineTo(-x1 + 9, y1); front.quadraticCurveTo(-x1, y1, -x1, y1 - 9);
        front.lineTo(-x1, y0 + ny + 1); front.quadraticCurveTo(-x1, y0 + ny, -x1 + 1, y0 + ny); front.lineTo(-x1 + nx - f, y0 + ny);
        front.quadraticCurveTo(-x1 + nx, y0 + ny, -x1 + nx, y0 + ny - f); front.lineTo(-x1 + nx, y0); front.closePath();
      }
      grp.add(slab(THREE, front, d / 2 - 3.8, d / 2, k, mat, 4));
      addLabel(THREE, grp, lab, this.label[0], this.label[1], this.label[2], this.label[3], d / 2 - 2.2 + 0.06, 1.6);
      // Detrás: estrías arriba, tornillos abajo y un rebaje donde va la pegatina trasera (sin pegatina).
      ribs(THREE, grp, mat, { x0: -34, x1: 34, y0: hh - 15, y1: hh - 5, n: 7, z: -d / 2, side: -1, thick: 0.9, out: 0.55 });
      const rec = new THREE.Shape(); rr(rec, -38, -hh + 16, 38, hh - 20, 3); rec.holes.push(holeRR(THREE, -35, -hh + 19, 35, hh - 23, 2));
      grp.add(slab(THREE, rec, -d / 2 - 0.35, -d / 2 + 0.3, 0.3, mat, 3));
      for (const s of [-1, 1]) screw(THREE, grp, col, s * 46, -hh + 21, -d / 2, 2, -1);
      slot(THREE, grp, w - 26, -hh, d - 7);
    },
  };

  // Placa de delante: rectángulo con cantos redondeados que se apoya en la concha de atrás.
  const plate = (THREE, grp, mat, x0, y0, x1, y1, z0, z1, r = 0.8, bev = 0.5) => grp.add(slab(THREE, rr(new THREE.Shape(), x0 + bev, y0 + bev, x1 - bev, y1 - bev, r), z0, z1, bev, mat, 3));

  // Super Nintendo (Europa / Super Famicom), rehecho en la 2.26.2 con las proporciones reales: pegatina apaisada arriba,
  // dos juntas verticales, ranura hundida en el centro, muescas arriba a los lados y tornillos delante.
  M.sfc = {
    w: 128, h: 90, d: 20, col: '#a9aaae', name: 'Cartucho',
    label: [-54, 2.1, 54, 40.2],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, L = this.label, z0 = d / 2 - 2.2, z1 = d / 2, k = 0.5;
      grp.add(slab(THREE, rr(new THREE.Shape(), -hw + 1.6, -hh + 1.6, hw - 1.6, hh - 1.6, [3, 3, 1.5, 1.5]), -d / 2, d / 2 - 1.4, 1.6, mat, 5));
      // Centro (con el hueco de la pegatina y la ranura) y los dos lados, separados por las juntas de abajo.
      const c = new THREE.Shape(), y0 = -hh + k, yt = L[1] - 2, x1 = hw - k, gx = 44;
      c.moveTo(-gx + k, y0); c.lineTo(gx - k, y0); c.lineTo(gx - k, yt); c.lineTo(x1, yt); c.lineTo(x1, hh - 3); c.quadraticCurveTo(x1, hh - k, x1 - 3, hh - k);
      c.lineTo(-x1 + 3, hh - k); c.quadraticCurveTo(-x1, hh - k, -x1, hh - 3); c.lineTo(-x1, yt); c.lineTo(-gx + k, yt); c.closePath();
      c.holes.push(holeRR(THREE, L[0] - 0.7, L[1] - 0.7, L[2] + 0.7, L[3] + 0.7, 4)); c.holes.push(holeRR(THREE, -38, -18.2, 38, -9.2, 2.5));
      grp.add(slab(THREE, c, z0, z1, k, mat, 3));
      for (const s of [-1, 1]) plate(THREE, grp, mat, s < 0 ? -hw : gx + 0.5, -hh, s < 0 ? -gx - 0.5 : hw, yt - 0.1, z0, z1, 1);
      ribs(THREE, grp, mat, { x0: -36, x1: 36, y0: -16, y1: -11.4, n: 2, z: d / 2 - 1.4, thick: 1.6, out: 0.6 });
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], d / 2 - 1.4 + 0.06, 3.4);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const g = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, d - 5), new THREE.MeshStandardMaterial({ color: shade(THREE, col, 0.35), roughness: 0.9 })); g.position.set(s * (hw - 0.35), 38 - i * 5.4, 0); grp.add(g); }
      for (const s of [-1, 1]) screw(THREE, grp, col, s * 56.5, -hh + 6, d / 2, 2.1, 1);
      ribs(THREE, grp, mat, { x0: -40, x1: 40, y0: hh - 18, y1: hh - 7, n: 6, z: -d / 2, side: -1, thick: 1, out: 0.6 });
      slot(THREE, grp, w - 34, -hh, d - 8);
    },
  };
  // Super Nintendo americano: panel central más alto con la pegatina hasta el borde de arriba, hueco para el dedo abajo
  // y los lados en bloques. Se usa cuando la foto o la pegatina son de ese modelo (ver build).
  M.snesus = {
    w: 136, h: 87, d: 20, col: '#a9a7ac', name: 'Cartucho',
    label: [-41.7, 5.6, 41.7, 42.9],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, L = this.label, z0 = d / 2 - 3, z1 = d / 2, px = 46, k = 0.6;
      grp.add(slab(THREE, rr(new THREE.Shape(), -hw + 2, -hh + 1.2, hw - 2, hh - 4.4, 1), -d / 2, d / 2 - 2.4, 1.2, mat, 4));
      grp.add(slab(THREE, rr(new THREE.Shape(), -px + k, -hh + k, px - k, hh - k, [1.5, 1.5, 1, 1]), -d / 2 + 0.4, d / 2 - 1.2, k, mat, 4));
      // Panel central, con la pegatina abierta por arriba y el hueco del dedo abierto por abajo.
      const c = new THREE.Shape(), x1 = px - k, y0 = -hh + k, y1 = hh - k, lx = L[2] + 1, ly = L[1] - 1, fx = 42, fy = -8.5;
      c.moveTo(-x1, y0); c.lineTo(-fx, y0); c.lineTo(-fx, fy - 2); c.quadraticCurveTo(-fx, fy, -fx + 2, fy); c.lineTo(fx - 2, fy); c.quadraticCurveTo(fx, fy, fx, fy - 2); c.lineTo(fx, y0); c.lineTo(x1, y0);
      c.lineTo(x1, y1); c.lineTo(lx, y1); c.lineTo(lx, ly + 3); c.quadraticCurveTo(lx, ly, lx - 3, ly); c.lineTo(-lx + 3, ly); c.quadraticCurveTo(-lx, ly, -lx, ly + 3); c.lineTo(-lx, y1); c.lineTo(-x1, y1); c.closePath();
      grp.add(slab(THREE, c, z0, z1, k, mat, 3));
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], d / 2 - 1.2 + 0.06, [0.3, 0.3, 2.5, 2.5]);
      for (const s of [-1, 1]) {
        plate(THREE, grp, mat, s < 0 ? -fx + 1 : 13, -hh, s < 0 ? -13 : fx - 1, fy - 1, d / 2 - 1.6, d / 2 - 0.7, 1, 0.4);
        const ys = [hh - 3.4, 27.5, 13.9, 0.2, -13.4, -27, -hh];
        for (let i = 0; i < 6; i++) plate(THREE, grp, mat, s < 0 ? -hw : px + 0.5, ys[i + 1] + 0.4, s < 0 ? -px - 0.5 : hw, ys[i] - 0.4, d / 2 - 3.2, d / 2 - 1.4, 0.8);
        screw(THREE, grp, col, s * 56.8, -hh + 7, d / 2 - 1.4, 2.1, 1);
      }
      ribs(THREE, grp, mat, { x0: -36, x1: 36, y0: hh - 20, y1: hh - 9, n: 6, z: -d / 2, side: -1, thick: 1, out: 0.6 });
      slot(THREE, grp, w - 40, -hh, d - 8);
    },
  };

  // NES, rehecho en la 2.26.2 como el cartucho gris de verdad: pegatina vertical arriba a la derecha hasta el borde,
  // columna de estrías a la izquierda (hundida arriba y con un taco liso abajo), flecha y la parte de abajo más estrecha.
  M.nes = {
    w: 120, h: 133, d: 17, col: '#8e8e8e', name: 'Cartucho',
    label: [-11.7, -23.8, 43.9, 65.6],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, L = this.label, sx = hw - 7, sy = -42, k = 0.6, z0 = d / 2 - 2.6, z1 = d / 2, base = d / 2 - 1.5;
      const cx0 = -41.3, cx1 = -15.2;
      const outline = (b) => { const s = new THREE.Shape(); // contorno con los hombros de abajo
        s.moveTo(-sx + b + 1.2, -hh + b); s.lineTo(sx - b - 1.2, -hh + b); s.quadraticCurveTo(sx - b, -hh + b, sx - b, -hh + b + 1.2); s.lineTo(sx - b, sy + b);
        s.lineTo(hw - b - 1, sy + b); s.quadraticCurveTo(hw - b, sy + b, hw - b, sy + b + 1); s.lineTo(hw - b, hh - b); s.lineTo(-hw + b, hh - b);
        s.lineTo(-hw + b, sy + b + 1); s.quadraticCurveTo(-hw + b, sy + b, -hw + b + 1, sy + b); s.lineTo(-sx + b, sy + b); s.lineTo(-sx + b, -hh + b + 1.2); s.quadraticCurveTo(-sx + b, -hh + b, -sx + b + 1.2, -hh + b); s.closePath(); return s; };
      grp.add(slab(THREE, outline(0.8), -d / 2 + 1.5, base, 0.8, mat, 4));
      // Placas de un lado (z0–z1): la estrecha junto a las estrías y la grande; «lbl» abre el hueco de la pegatina.
      const faces = (za, zb, lbl) => {
        const a = new THREE.Shape(), t = hh - k, bo = -hh + k;
        a.moveTo(-sx + k, bo); a.lineTo(cx0 - k, bo); a.lineTo(cx0 - k, t); a.lineTo(-hw + k, t); a.lineTo(-hw + k, sy + k); a.lineTo(-sx + k, sy + k); a.closePath();
        const g = new THREE.Shape(), lx0 = L[0] - 1, lx1 = L[2] + 1, ly = L[1] - 1;
        g.moveTo(cx1 + k, bo); g.lineTo(sx - k, bo); g.lineTo(sx - k, sy + k); g.lineTo(hw - k, sy + k); g.lineTo(hw - k, t);
        if (lbl) { g.lineTo(lx1, t); g.lineTo(lx1, ly + 1.6); g.quadraticCurveTo(lx1, ly, lx1 - 1.6, ly); g.lineTo(lx0 + 1.6, ly); g.quadraticCurveTo(lx0, ly, lx0, ly + 1.6); g.lineTo(lx0, t); }
        g.lineTo(cx1 + k, t); g.closePath();
        grp.add(slab(THREE, a, za, zb, k, mat, 3)); grp.add(slab(THREE, g, za, zb, k, mat, 3));
      };
      faces(z0, z1, true); faces(-d / 2, -d / 2 + 2.6, false);
      // Columna de estrías: 3 hundidas arriba, 20 a ras y el taco liso de abajo. Igual por detrás.
      const bar = (y0, y1, za, zb) => plate(THREE, grp, mat, cx0 + 0.2, y0, cx1 - 0.2, y1, za, zb, 0.4, 0.4);
      const step = 5.02;
      for (let i = 0; i < 23; i++) {
        const yt = hh - 1.6 - i * step - (i > 2 ? 1.6 : 0), yb = yt - 3.7, low = i < 3 ? 1.1 : 0;
        if (low) bar(yb, yt, base - 0.4, base + 0.5); else { bar(yb, yt, base - 0.4, z1 - 0.3); }
        bar(yb, yt, -d / 2 + 0.3 + low, -d / 2 + 2.2);
      }
      const yEnd = hh - 1.6 - 23 * step - 1.6;
      bar(-hh + 0.3, yEnd, base - 0.4, z1 - 0.1); bar(-hh + 0.3, yEnd, -d / 2 + 0.1, -d / 2 + 2.2);
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], base + 0.06, [0.2, 0.2, 1.2, 1.2]);
      // Flecha hundida: un triángulo un poco más oscuro.
      const tr = new THREE.Shape(); tr.moveTo(-5, -32); tr.lineTo(5.6, -32); tr.lineTo(0.3, -41.2); tr.closePath();
      const tm = new THREE.Mesh(new THREE.ShapeGeometry(tr), new THREE.MeshStandardMaterial({ color: shade(THREE, col, 0.62), roughness: 0.75 })); tm.position.z = z1 + 0.03; tm.receiveShadow = true; grp.add(tm);
      for (const [x, y] of [[-50, 52], [52, 52], [-47, -54], [47, -54], [14, -8]]) screw(THREE, grp, col, x, y, -d / 2, 2.1, -1);
      slot(THREE, grp, sx * 2 - 12, -hh, d - 6);
    },
  };

  // Game Boy / Game Boy Color: esquina de arriba a la derecha cortada, franja de arriba con la flecha, pegatina abajo.
  M.gb = {
    w: 57, h: 65, d: 8, col: '#9c9da1', name: 'Cartucho',
    label: [-23, -27.5, 23, 15],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, b = 1;
      const outline = (k) => { const s = new THREE.Shape(), x1 = hw - k, y0 = -hh + k, y1 = hh - k;
        s.moveTo(-x1 + 1, y0); s.lineTo(x1 - 1, y0); s.quadraticCurveTo(x1, y0, x1, y0 + 1); s.lineTo(x1, y1 - 6.5); s.quadraticCurveTo(x1, y1 - 5, x1 - 1.2, y1 - 4);
        s.lineTo(x1 - 4.5, y1 - 0.6); s.quadraticCurveTo(x1 - 5.2, y1, x1 - 6.5, y1); s.lineTo(-x1 + 1.5, y1); s.quadraticCurveTo(-x1, y1, -x1, y1 - 1.5); s.lineTo(-x1, y0 + 1); s.quadraticCurveTo(-x1, y0, -x1 + 1, y0); s.closePath(); return s; };
      grp.add(slab(THREE, outline(b), -d / 2, d / 2 - 0.7, b, mat, 4));
      const L = this.label, fr = new THREE.Shape(); rr(fr, -hw + 2.5, -hh + 2.5, hw - 2.5, L[3] + 3, 1.2); fr.holes.push(holeRR(THREE, L[0] - 0.5, L[1] - 0.5, L[2] + 0.5, L[3] + 0.5, 1));
      grp.add(slab(THREE, fr, d / 2 - 1, d / 2, 0.3, mat, 2));
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], d / 2 - 0.7 + 0.04, 0.8);
      // Arriba delante: raya en relieve y la flecha hacia abajo.
      ribs(THREE, grp, mat, { x0: -22, x1: 16, y0: hh - 6, y1: hh - 6, n: 1, z: d / 2 - 0.7, thick: 0.7, out: 0.4 });
      arrow(THREE, grp, mat, 0, L[3] + 6, d / 2 - 0.7, 2.4);
      ribs(THREE, grp, mat, { x0: -20, x1: 20, y0: hh - 14, y1: hh - 5, n: 6, z: -d / 2, side: -1, thick: 0.7, out: 0.4 });
      screw(THREE, grp, col, 0, -hh + 22, -d / 2, 1.4, -1);
      slot(THREE, grp, w - 12, -hh, d - 3);
    },
  };

  // Game Boy Advance: apaisado, esquinas de arriba muy redondas, labio de agarre arriba detrás.
  M.gba = {
    w: 57, h: 35, d: 8, col: '#3d3f45', name: 'Cartucho',
    label: [-24, -13, 24, 12],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, b = 1;
      const body = new THREE.Shape(); rr(body, -hw + b, -hh + b, hw - b, hh - b, [6.5, 6.5, 1, 1]);
      grp.add(slab(THREE, body, -d / 2 + 1.2, d / 2 - 0.6, b, mat, 4));
      // Labio de arriba: más grueso por detrás.
      const lip = new THREE.Shape(); rr(lip, -hw + b, hh - 9, hw - b, hh - b, [6.5, 6.5, 1.5, 1.5]);
      grp.add(slab(THREE, lip, -d / 2, d / 2 - 2, b, mat, 4));
      const L = this.label, fr = new THREE.Shape(); rr(fr, -hw + 2, -hh + 2, hw - 2, hh - 3.5, [5, 5, 0.8, 0.8]); fr.holes.push(holeRR(THREE, L[0] - 0.4, L[1] - 0.4, L[2] + 0.4, L[3] + 0.4, 1));
      grp.add(slab(THREE, fr, d / 2 - 1, d / 2, 0.3, mat, 2));
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], d / 2 - 0.6 + 0.04, 0.9);
      ribs(THREE, grp, mat, { x0: -18, x1: 18, y0: hh - 7.5, y1: hh - 3, n: 4, z: -d / 2, side: -1, thick: 0.6, out: 0.35 });
      screw(THREE, grp, col, 0, -hh + 9, -d / 2 + 1.2, 1.3, -1);
      slot(THREE, grp, w - 10, -hh, d - 4);
    },
  };

  // Tarjeta de DS y 3DS, con las medidas reales: fina, más alta que ancha, la pegatina con la esquina de abajo a la
  // izquierda cortada y los contactos dorados detrás. La de 3DS lleva la pestaña arriba a la derecha, a ras del borde de
  // arriba, y la esquina de abajo a la izquierda muy redonda, con un reborde alrededor (2.26.3, de la foto de Juanjo).
  const card = (tab) => ({
    w: tab ? 34.8 : 33, h: 35, d: 3.8, col: tab ? '#d9dadc' : '#2d2e32', name: 'Tarjeta', fija: tab,
    label: tab ? [-14.1, -14.6, 12.2, 14.5] : [-13.6, -13.1, 13.6, 15.4],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, b = 0.45, L = this.label;
      const bx1 = tab ? hw - 1.9 : hw, cx = (bx1 - hw) / 2, bw = bx1 + hw; // cuerpo sin la pestaña: borde derecho, centro y ancho
      // Contorno metido «k» mm; «low» = lo que se mete de más la parte de abajo (el reborde de la de 3DS).
      const outline = (k, low = 0) => { const s = new THREE.Shape(), x0 = -hw + k, x1 = bx1 - k, y0 = -hh + k + low, y1 = hh - k;
        if (tab) {
          const yl = -12.2, r = 3.2, xt = hw - k, yt = 11.3 + k;
          s.moveTo(x0 + low + r, y0); s.lineTo(x1 - low - 0.7, y0); s.quadraticCurveTo(x1 - low, y0, x1 - low, y0 + 0.7);
          if (low) { s.lineTo(x1 - low, yl); s.lineTo(x1, yl); }
          s.lineTo(x1, yt - 0.8); s.quadraticCurveTo(x1, yt, x1 + 0.8, yt); s.lineTo(xt - 0.8, yt); s.quadraticCurveTo(xt, yt, xt, yt + 0.8);
          s.lineTo(xt, y1 - 1); s.quadraticCurveTo(xt, y1, xt - 1, y1); s.lineTo(x0 + 0.9, y1); s.quadraticCurveTo(x0, y1, x0, y1 - 0.9);
          if (low) { s.lineTo(x0, yl); s.lineTo(x0 + low, yl); }
          s.lineTo(x0 + low, y0 + r); s.absarc(x0 + low + r, y0 + r, r, Math.PI, Math.PI * 1.5, false); s.closePath();
          return s;
        }
        s.moveTo(x0 + 2.6, y0); s.lineTo(x1 - 1, y0); s.quadraticCurveTo(x1, y0, x1, y0 + 1);
        s.lineTo(x1, y1 - 1); s.quadraticCurveTo(x1, y1, x1 - 1, y1); s.lineTo(x0 + 1, y1); s.quadraticCurveTo(x0, y1, x0, y1 - 1);
        s.lineTo(x0, y0 + 4); s.quadraticCurveTo(x0, y0 + 2.6, x0 + 0.8, y0 + 1.8); s.lineTo(x0 + 1.4, y0 + 0.6); s.quadraticCurveTo(x0 + 1.8, y0, x0 + 2.6, y0); s.closePath(); return s; };
      grp.add(slab(THREE, outline(b), -d / 2, d / 2 - 0.35, b, mat, 3));
      const hole = cutRR(new THREE.Path(), L[0] - 0.35, L[1] - 0.35, L[2] + 0.35, L[3] + 0.35, 0.9, 2.1);
      const fr = tab ? outline(0.3, 0.35) : rr(new THREE.Shape(), -hw + 1.2, -hh + 2.8, hw - 1.2, hh - 1, 0.8); fr.holes.push(hole);
      grp.add(slab(THREE, fr, d / 2 - 0.6, d / 2, 0.15, mat, 2));
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], d / 2 - 0.35 + 0.03, 0.7, 1, 2);
      if (!tab) arrow(THREE, grp, mat, 0, -hh + 1.7, d / 2 - 0.35, 0.8);
      // Detrás: ventanas de los contactos, abajo.
      const win = new THREE.Mesh(new THREE.BoxGeometry(bw - 8, 4.2, 0.3), new THREE.MeshStandardMaterial({ color: shade(THREE, col, 0.4), roughness: 0.9 }));
      win.position.set(cx, -hh + 3.8, -d / 2 + 0.1); grp.add(win);
      const gold = new THREE.MeshStandardMaterial({ color: 0xd4a94a, metalness: 1, roughness: 0.28 });
      for (let i = 0; i < 17; i++) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.98, 3.6, 0.2), gold); p.position.set(cx - bw / 2 + 4.8 + i * ((bw - 9.6) / 16), -hh + 3.8, -d / 2 + 0.02); grp.add(p); }
      const bk = new THREE.Shape(); rr(bk, -hw + 2, -hh + 7.4, bx1 - 2, hh - 3, 1); bk.holes.push(holeRR(THREE, -hw + 3, -hh + 8.4, bx1 - 3, hh - 4, 0.6));
      grp.add(slab(THREE, bk, -d / 2 - 0.15, -d / 2 + 0.2, 0.1, mat, 2));
    },
  });
  M.ds = card(false);
  M['3ds'] = card(true);

  // 2.21.2 · Tarjeta de Switch (21 × 31 × 3,3 mm): negra, cantos redondeados, muesca en el lado derecho arriba, labio
  // de agarre arriba algo más grueso, pegatina casi entera delante y, detrás, la ventana con dos filas de contactos.
  M.sw = {
    w: 21, h: 31, d: 3.3, col: '#232427', name: 'Tarjeta',
    label: [-9, -13, 9, 11],
    build(THREE, grp, mat, col, lab) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, b = 0.4;
      const outline = (k) => { const s = new THREE.Shape(), x1 = hw - k, y0 = -hh + k, y1 = hh - k;
        s.moveTo(-x1 + 1.2, y0); s.lineTo(x1 - 1.2, y0); s.quadraticCurveTo(x1, y0, x1, y0 + 1.2);
        // Muesca del lado derecho, cerca de arriba (la que impide meterla al revés).
        s.lineTo(x1, y1 - 7.2); s.lineTo(x1 - 0.9, y1 - 6.6); s.lineTo(x1 - 0.9, y1 - 4.6); s.lineTo(x1, y1 - 4);
        s.lineTo(x1, y1 - 1.6); s.quadraticCurveTo(x1, y1, x1 - 1.6, y1);
        s.lineTo(-x1 + 1.6, y1); s.quadraticCurveTo(-x1, y1, -x1, y1 - 1.6); s.lineTo(-x1, y0 + 1.2); s.quadraticCurveTo(-x1, y0, -x1 + 1.2, y0); s.closePath(); return s; };
      grp.add(slab(THREE, outline(b), -d / 2 + 0.25, d / 2 - 0.3, b, mat, 3));
      // Labio de arriba: sobresale un poco por delante y por detrás.
      const lip = new THREE.Shape(); rr(lip, -hw + 0.5, hh - 3.6, hw - 1.4, hh - 0.5, [1.2, 1.2, 0.4, 0.4]);
      grp.add(slab(THREE, lip, -d / 2, d / 2, 0.3, mat, 3));
      ribs(THREE, grp, mat, { x0: -6, x1: 6, y0: hh - 2.6, y1: hh - 1.4, n: 2, z: d / 2, thick: 0.35, out: 0.15 });
      // Marco de la pegatina, un pelo hundida.
      const L = this.label, fr = new THREE.Shape(); rr(fr, -hw + 0.9, -hh + 0.9, hw - 0.9, hh - 3.8, 0.9); fr.holes.push(holeRR(THREE, L[0] - 0.25, L[1] - 0.25, L[2] + 0.25, L[3] + 0.25, 0.7));
      grp.add(slab(THREE, fr, d / 2 - 0.55, d / 2 - 0.15, 0.12, mat, 2));
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], d / 2 - 0.3 + 0.03, 0.7);
      // Detrás: ventana hundida abajo con dos filas de contactos dorados.
      const win = new THREE.Mesh(new THREE.BoxGeometry(w - 4.4, 6.4, 0.3), new THREE.MeshStandardMaterial({ color: shade(THREE, col, 0.45), roughness: 0.9 }));
      win.position.set(0, -hh + 4.4, -d / 2 + 0.12); grp.add(win);
      const gold = new THREE.MeshStandardMaterial({ color: 0xd4a94a, metalness: 1, roughness: 0.28 });
      for (const [row, n] of [[-hh + 2.6, 9], [-hh + 5.8, 8]]) for (let i = 0; i < n; i++) {
        const pad = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, 0.2), gold);
        pad.position.set(-hw + 3.4 + (i + (n === 8 ? 0.5 : 0)) * ((w - 6.8) / 8), row, -d / 2 + 0.03); grp.add(pad);
      }
      // Rebaje de la parte de atrás, encima de la ventana.
      const bk = new THREE.Shape(); rr(bk, -hw + 1.4, -hh + 8.4, hw - 1.4, hh - 4.4, 0.8); bk.holes.push(holeRR(THREE, -hw + 2.2, -hh + 9.2, hw - 2.2, hh - 5.2, 0.5));
      grp.add(slab(THREE, bk, -d / 2 - 0.1, -d / 2 + 0.35, 0.08, mat, 2));
    },
  };

  // ---------- Montaje ----------
  function build(THREE, kind, { photo, label, cover } = {}) {
    // Super Nintendo: el modelo americano si la foto (más apaisada) o la pegatina (menos apaisada) son las suyas.
    const asp = (im) => im.naturalWidth / im.naturalHeight;
    if (kind === 'sfc' && (photo ? asp(photo) > 1.5 && asp(photo) < 1.75 : label && asp(label) > 1.7 && asp(label) < 2.5)) kind = 'snesus';
    const m = M[kind];
    if (!m) return null;
    const { w, h } = m, L = m.label;
    const zone = [(L[0] + w / 2) / w, (h / 2 - L[3]) / h, (L[2] + w / 2) / w, (h / 2 - L[1]) / h];
    let col = m.col, lab = null;
    const found = photo ? findLabel(photo, zone) : null;
    if (found && found.body) col = found.body;
    // 3DS: las franjas blancas de la pegatina se confunden con el plástico claro; si la foto tiene la proporción de la
    // tarjeta, la pegatina está siempre en el mismo sitio.
    if (found && m.fija && Math.abs(asp(photo) / (w / h) - 1) < 0.06) found.rect = zone;
    // Pegatina: la de Skraper; si no, recortada de la foto; si no, la portada.
    if (label) lab = { img: label };
    else if (found) lab = { img: photo, crop: found.rect };
    else if (cover) lab = { img: cover, whole: true };
    const grp = new THREE.Group(), mat = plastic(THREE, shade(THREE, col, 0.8));
    m.build(THREE, grp, mat, col, lab);
    grp.userData = { size: [w, h, m.d], name: m.name };
    return grp;
  }
  window.RelicarioCartuchos = { has: (k) => !!M[k], build, models: M };
})();
