// relicario 1.15.0 — Cartuchos modelados en 3D para el visor «Ver en 3D» (visor3d.js).
// Pedido de Juanjo: el cartucho con su forma real, no un bloque plano con la foto encima. Cada consola tiene su
// modelo hecho con geometría propia (three.js, sin modelos ni arte de nadie): carcasa con cantos redondeados, el hueco
// de la pegatina, estrías, tornillos y la ranura del conector. La pegatina sale, por este orden, de la «Carátula del
// soporte» de Skraper, recortada de la foto «Cartucho / disco» (busca sola dónde está la pegatina en la foto) o de la
// portada. El color del plástico se mide en la foto (hay cartuchos de colores); si no hay foto, el de la consola.
// Medidas en milímetros: x a la derecha, y hacia arriba, z hacia delante (la cara de la pegatina). Centro en el medio.
// Expone window.RelicarioCartuchos = { has(tipo), build(THREE, tipo, { photo, label, cover, titulo, consola }) }.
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
    const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map: tex, color: mate ? 0xd2d2d2 : 0xffffff, roughness: mate ? 0.5 : 0.42, clearcoat: mate ? 0.15 : 0.25, clearcoatRoughness: 0.35 }));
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
  function letras(THREE, grp, mat, x0, y0, x1, y1, z, clave, dibuja, side = 1) {
    const m2 = mat.clone(); m2.bumpMap = null; m2.normalMap = unaVez(clave, () => relieve(THREE, x1 - x0, y1 - y0, dibuja));
    const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), m2); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); if (side < 0) m.rotation.y = Math.PI; m.receiveShadow = true; grp.add(m);
  }
  const tri = (sh, x, yt, yb, a, r = 0.5) => { // flecha: triángulo hacia abajo con las puntas de arriba redondeadas
    sh.moveTo(x - a + r, yt); sh.lineTo(x + a - r, yt); sh.quadraticCurveTo(x + a, yt, x + a - r * 0.5, yt - r * 0.7); sh.lineTo(x + 0.35, yb + 0.25); sh.quadraticCurveTo(x, yb, x - 0.35, yb + 0.25); sh.lineTo(x - a + r * 0.5, yt - r * 0.7); sh.quadraticCurveTo(x - a, yt, x - a + r, yt); sh.closePath(); return sh; };
  // Dibujo de la placa: verde oscuro con sus pistas y agujeritos.
  function pistas(THREE) {
    const W = 512, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d'); x.fillStyle = '#17513a'; x.fillRect(0, 0, W, H);
    let q = 7; const az = () => (q = (q * 16807) % 2147483647) / 2147483647; x.lineWidth = 3; x.strokeStyle = '#2c7a55';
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
    if (pila) { const p = mk(new THREE.CylinderGeometry(pila[2], pila[2], 1.5, 40), 0xc9ccd0, pila[0], pila[1], z + 1.2, { metalness: 0.95, roughness: 0.28 }); p.rotation.x = Math.PI / 2; }
  }
  // Plástico transparente: se ve una sola capa (primero se apunta la hondura y luego se pinta), con la placa detrás.
  function transparente(THREE, grp, col) {
    const tinte = new THREE.Color(col).lerp(new THREE.Color(1, 1, 1), 0.25); // lo de dentro se ve teñido del color del plástico
    const hondura = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }), nuevos = [];
    grp.traverse((o) => { if (!o.isMesh) return; if (!o.material.transparent) { if (o.userData.dentro) o.material.color.multiply(tinte); return; } o.castShadow = false; o.renderOrder = 2; const p = new THREE.Mesh(o.geometry, hondura); p.position.copy(o.position); p.rotation.copy(o.rotation); p.renderOrder = 1; nuevos.push(p); });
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

  // Game Boy Color: el transparente de los juegos que solo van en ella. Sin muesca, con el hueco recto arriba.
  M.gbc = {
    w: 57, h: 64.4, d: 8, col: '#a9b4b3', name: 'Cartucho', fija: 1,
    label: [-20.8, -26, 21.2, 10.5],
    build(THREE, grp, mat, col, lab, op = {}) {
      const { w, h, d } = this, hw = w / 2, hh = h / 2, F = d / 2, L = this.label, k = BIS;
      const cont = (q) => { const s = new THREE.Shape(), X = hw - q, y0 = -hh + q, y1 = hh - q, g = 0.42 + q * 0.6, xi = X - 0.6, D = [23.8, 22, 20.2, 18.4, 16.6];
        s.moveTo(-X + 1, y0); s.lineTo(X - 1, y0); s.quadraticCurveTo(X, y0, X, y0 + 1); for (const y of [...D].reverse()) { s.lineTo(X, y - g); s.lineTo(xi, y - g); s.lineTo(xi, y + g); s.lineTo(X, y + g); }
        s.lineTo(X, y1 - 2.6); s.quadraticCurveTo(X, y1, X - 2.6, y1); s.quadraticCurveTo(0, y1 + q * 0.6, -X + 2.6, y1); s.quadraticCurveTo(-X, y1, -X, y1 - 2.6);
        for (const y of D) { s.lineTo(-X, y + g); s.lineTo(-xi, y + g); s.lineTo(-xi, y - g); s.lineTo(-X, y - g); } s.lineTo(-X, y0 + 1); s.quadraticCurveTo(-X, y0, -X + 1, y0); s.closePath(); return s; };
      // Hueco del dedo: lados curvados hacia dentro.
      const X = 21.7, yt = 27.9, yb = 13.2, P = [], S = []; const lado = (a, b, n, c = 0) => { for (let i = 0; i < n; i++) { const f = i / n, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f; P.push([x - Math.sign(x) * c * Math.sin(Math.PI * f), y]); } };
      lado([-X, yb], [X, yb], 40); lado([X, yb], [X, yt], 14, 0.9); lado([X, yt], [-X, yt], 40); lado([-X, yt], [-X, yb], 14, 0.9); const cy = (yt + yb) / 2, a = X - 6.5; for (const p of P) S.push([Math.max(-a, Math.min(a, p[0])), cy]);
      const gr = (q) => trazo(new THREE.Path(), P.map(([x, y]) => [x + Math.sign(x) * q * Math.min(1, Math.abs(x) / 15), y + (y > cy ? q : -q)]));
      grp.add(slab(THREE, cont(0.9), -F, -0.02, 0.9, mat, 5));
      const base = cont(0.9); base.holes.push(gr(0.3)); grp.add(slab(THREE, base, 0, F - 0.5, 0.9, mat, 5));
      const marco = rr(new THREE.Shape(), -hw + 2.1, -hh + 1.9, hw - 2.1, hh - 1.9, [2, 2, 0.8, 0.8]); marco.holes.push(gr(k), holeRR(THREE, L[0] - 1 - k, L[1] - 0.6 - k, L[2] + 0.8 + k, L[3] + 0.6 + k, 1.2)); grp.add(slab(THREE, marco, F - 1.2, F, k, mat, 4));
      addLabel(THREE, grp, lab, L[0], L[1], L[2], L[3], F - 0.5 + 0.03, 1.1, 1, 0, 1);
      const nom = unaVez('gbc', () => relieve(THREE, X * 2, yt - yb, (x, W) => { palabra(x, 'GAME BOY', 3.6, 3.9, 21, 3, { f: MANROPE, incl: 0.2 }); palabra(x, 'COLOR', 26.2, 3.9, 13, 3); x.fillRect(6.5, 11.3, W - 13, 0.3); x.fillRect(5, 13, W - 10, 0.3); }));
      cuenco(THREE, grp, mat, P, S, F - 0.16, (x, y, q) => (0.7 + 0.6 * (y - yb) / (yt - yb)) * (1 - q ** 6), nom);
      const at = rr(new THREE.Shape(), -21.5, -22, 21.5, 14, 1.2); at.holes.push(holeRR(THREE, -20.6, -21.1, 20.6, 13.1, 0.8)); grp.add(slab(THREE, at, -F - 0.22, -F + 0.2, 0.12, mat, 2));
      screw(THREE, grp, col, 0, 7.5, -F, 1.9, -1); conector(THREE, grp, 21.5, -hh, -F + 1.6, F - 2.4);
      if (op.trans) placa(THREE, grp, { x: 23, y0: -hh + 1, y1: 28.5, z: -1.6, pila: op.pila === false ? null : [12.5, 15.5, 7.6] });
    },
  };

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

  // ---------- Color de cada juego ----------
  // Lo normal es medir el plástico en la foto del cartucho. Esto es para los que se conocen: los transparentes y con
  // brillantina (que la foto sola no aclara), los más altos, y el color de todos ellos cuando aún no tienes su foto.
  const P = '(pokemon|pocket monsters?)\\b.*';
  const ESPECIALES = {
    gb: [[P + '(red|rojo|roja|rouge|rote|rossa)\\b', { col: '#d8260f' }], [P + '(blue|azul|bleue|blaue|blu)\\b', { col: '#2650b4' }], [P + '(yellow|amarill[ao]|jaune|gelbe|gialla|pikachu)\\b', { col: '#f0bd12' }], [P + '(green|verde|midori)\\b', { col: '#1e9a3a' }],
      [P + '(gold|oro|or|goldene|kin)\\b', { col: '#b8962e', brillo: 1 }], [P + '(silver|plata|argent|silberne|argento|gin)\\b', { col: '#b4b8bf', brillo: 1 }], [P + '(crystal|cristal|kristall|cristallo)\\b', { col: '#6fa6b4', brillo: 1, gbc: 1 }],
      ['donkey kong land( (2|ii|3|iii))?\\b', { col: '#f0b41c' }], ['kirby.*tilt|korokoro kirby', { col: '#e58fb0', gbc: 1 }]],
    gba: [[P + '(ruby|rubi|rubis|rubin|rubino)\\b', { col: '#d3141c', trans: 1 }], [P + '(sapphire|zafiro|saphir|zaffiro)\\b', { col: '#1c4fd0', trans: 1 }], [P + '(emerald|esmeralda|emeraude|smaragd|smeraldo)\\b', { col: '#10a548', trans: 1 }],
      [P + '(fire ?red|rojo ?fuego|rouge ?feu|feuerrote?|rosso ?fuoco)\\b', { col: '#e8522a' }], [P + '(leaf ?green|verde ?hoja|vert ?feuille|blattgrune?|verde ?foglia)\\b', { col: '#35b04a' }],
      ['drill dozer|screw breaker', { col: '#7d4f3d', alto: 11.1, rayas: 1 }], ['wario ?ware.*twisted|mawaru made in wario', { col: '#54565c', alto: 19, trans: 1 }], ['boktai|bokura no taiyou', { col: '#b9c4bd', alto: 9.7, trans: 1 }], ['yoshi.*(topsy|universal gravitation)|yoshi no banyuuinryoku', { col: '#2f8f4a', alto: 9.2 }],
      ['famicom mini.*(2[1-9]|30)\\b', { col: '#e3b91c' }], ['famicom mini', { col: '#7a3036' }], ['classic nes series|nes classics', { col: '#96949b' }], ['game ?boy advance video', { col: '#c9c8c4' }]],
  };
  const especial = (tabla, titulo) => { const t = String(titulo || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), e = (ESPECIALES[tabla] || []).find(([r]) => new RegExp('(^|[^a-z])(' + r + ')', 'i').test(t)); return e ? e[1] : {}; };
  // Juegos solo para Game Boy Color (cartucho transparente, sin muesca), para cuando no hay foto que lo diga.
  const SOLO_GBC = new Set(
    '007theworldisnotenough 10pinbowling 1942 3dpocketpool actionmansearchforbasex airforcedelta akiradx aliceinwonderland aliensthanatosencounter allstarbaseball2000 allstarbaseball2001 aloneinthedarkthenewnightmare austinpowerswhymakemillions austinpowersyeahbabyyeah battletanx benjaminblumcheneinverrucktertagimzoo bibiblocksbergimbannderhexenkugel blastermasterenemybelow bobetbobettelesdompteursdutemps bobthebuilderfixitfun bombermanmaxainversion bombermanselection bugsbunnyincrazycastle4 bulb capcomvssnkmillenniumfight2001 chaorentegongdui checkmate commanderkeen cosmocommand croc croc2 cruisnexotica crystalis cuthbertanthology dancedancerevolutiongb dancedancerevolutiongb3 dancedancerevolutiongbdisneymix denshadego2 diemausverruckteolympiade dieoriginalmoorhuhnjagd disneys102dalmatianspuppiestotherescue disneysaladdin donkeykongcountry doraemonnostudyboygakushuukanjigame dragonballzlegendarysuperwarriors dragonyhm earthwormjimmenace2thegalaxy finalfantasyxfantasywar fushiginodungeonfurainoshirengb2sabakunomajou gameboywars3 ganbaregoemonhoshizorashidynamitesarawaru gedoujianshensoulfalchion grandiaparalleltrippers gremlinsunleashed halloweenracer hamsterclubawasetechuu hamsterparadise3 himesquest hiryunokenretsudengb hunterxhunterkindannohihou janoschdasgroepanamaspiel jetdego jleagueexcitestagegb kaptnblaubardieverruckteschatzsuche kengriffeyjrsslugfest kerokerocowboy kikanshathomassodortounonakamatachi kingofring kinnikubanzukegb3shinseikisurvivalretsuden kirbytiltntumble knightsofthezodiacthephoenixreturns krtljayunddiespielzeugdiebe lemmingsohnomorelemmings lesvisiteurs littlemagic mcdonaldsmonogatarihonobonotenchouikuseigame medarot3kabutoversion medarot3kuwagataversion metalgearsolid metamode mickeysracingadventure micromachines1and2twinturbo missilecommand missionimpossible mobilegolf mobiletrainer monsterrancherexplorer moorhuhn2diejagdgehtweiter mortalkombat4 motocrossmaniacs2 nintamarantarouninjutsugakuenninyuugakushiyounodan nisemonpuzzledamon ohasutadancedancerevolutiongb ottifantenkommandostortebeker oudoroboujingangelversion outrungb pachinkocrmouretsugenjint perfectchoroq pocketcolorbilliards pocketprowrestlingperfectwrestler pocketpuyopuyon popnmusicgb popnmusicgbanimationmelody popnmusicgbdisneytunes projects11 puchicarat pumucklsabenteuerbeidenpiraten pumucklsabenteuerimgeisterschloss rayman rayman2 repugnantbounty residentevil residentevilgaiden roadrash roadsters98 roboponsunversion rpgtsukurugb samuraikid scrabble shantae shinmegamitenseidevilchildrenshironosho shinmegamitenseitradingcardcardsummoner snowboardchampion sonicadventure7 soreikeanpanman5tsunotounoousama spaceinvasionkaratejoe streethero superchinesefighterex supermariobrosdeluxe superrobotpinball swing taxi2 techdeckskateboarding testdrive2001 theadventuresofthesmurfs theemperorsnewgroove theflintstonesburgertimeinbedrock thegrinch thejunglebookmowgliswildadventure thelegendofzeldaoracleofages thelegendofzeldaoracleofseasons thesimpsonsnightofthelivingtreehouseofhorror tomandjerry tombraidercurseofthesword tonyhawksproskater uefa2000 ultimatepaintball warlocked wendydertraumvonarizona wendyeverywitchway wwfbetrayal xenawarriorprincess xmenmutantacademy xmenmutantwars xmenwolverinesrage xtremesports yixingvstiexuezhanshi yogibeargreatballoonblast yugiohdarkduelstories yugiohduelmonsters4battleofgreatduelistjounouchideck yugiohduelmonsters4battleofgreatduelistkaibadeck zidanefootballgeneration zoboomafooplaytimeinzobooland zookhero2 zookheroz'.split(' '));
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
    return { box: [x0 / W, y0 / H, (x1 + 1) / W, (y1 + 1) / H], asp: (w / W) * photo.naturalWidth / ((h / H) * photo.naturalHeight), mediana };
  }

  const claro = (THREE, col) => { const c = new THREE.Color(col); return 0.3 * c.r + 0.6 * c.g + 0.1 * c.b; };

  // ---------- Montaje ----------
  // «titulo» y «consola» solo hacen falta en los cartuchos de Game Boy, Game Boy Color y Advance.
  function portatil(THREE, kind, { photo, label, cover, titulo, consola }) {
    const es = especial(kind, titulo), v = photo && mira(photo), cerca = (a, b, t) => Math.abs(a / b - 1) < t;
    let modelo = kind, alto = es.alto || 0, col = es.col, lab = null;
    if (kind === 'gb' && (consola === 'gbc' || es.gbc)) {
      let sin = es.gbc || SOLO_GBC.has(clave(titulo));
      if (v && !sin) { const q = v.mediana([[0.925, 0.02, 0.96, 0.042]]), l = v.mediana([[0.7, 0.02, 0.86, 0.042]]); sin = q.lleno > 0.4 && !!l.c && q.c.reduce((a, n, i) => a + Math.abs(n - l.c[i]), 0) < 100; }
      if (sin) modelo = 'gbc'; else if (!col) col = '#3f4144';
    }
    if (kind === 'gba' && v && v.asp > 1 && v.asp < 1.5) alto = M.gba.w / v.asp - M.gba.h;
    const m = M[modelo], L = m.pega ? m.pega(alto) : m.label, trans = !!es.trans || modelo === 'gbc', h = m.h + alto, vale = v && cerca(v.asp, m.w / h, 0.08);
    if (v && !(es.col && (es.trans || es.brillo || es.gbc))) { const c = v.mediana(kind === 'gba' ? [[0.055, 1 - 18 / h, 0.11, 1 - 3 / h], [0.89, 1 - 18 / h, 0.945, 1 - 3 / h], [0.1, 0.02, 0.9, 0.06]] : [[0.05, 0.3, 0.1, 0.95], [0.9, 0.3, 0.95, 0.95], [0.1, 0.02, 0.8, 0.05]]).c; if (c && vale) col = `rgb(${c.join(',')})`; }
    col = col || m.col;
    if (label) lab = { img: label };
    else if (vale) { const [a, b, c, d] = v.box, X = (mm) => a + ((mm + m.w / 2) / m.w) * (c - a), Y = (mm) => d - ((mm + m.h / 2) / h) * (d - b); lab = { img: photo, crop: [X(L[0] + 0.25), Y(L[3] - 0.25), X(L[2] - 0.25), Y(L[1] + 0.25)] }; }
    else if (photo) { const z = [(L[0] + m.w / 2) / m.w, (m.h / 2 - L[3]) / m.h, (L[2] + m.w / 2) / m.w, (m.h / 2 - L[1]) / m.h], f = findLabel(photo, z); lab = { img: photo, crop: f ? f.rect : z }; }
    else if (cover) lab = { img: cover, whole: true };
    const grp = new THREE.Group(), mat = plastic(THREE, shade(THREE, col, trans ? 0.72 : 0.52 + 0.34 * Math.min(1, claro(THREE, col) / 0.3)), trans ? { transparent: true, opacity: 0.66, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25 } : {});
    if (es.brillo) { mat.map = unaVez('brillantina', () => brillantina(THREE)); mat.metalness = 0.12; }
    const size = m.build(THREE, grp, mat, col, lab, { trans, alto, rayas: es.rayas, sinNombre: consola && !/^gb[ac]?$/.test(consola) }) || [m.w, m.h, m.d];
    if (trans) transparente(THREE, grp, col);
    grp.userData = { size, name: m.name, alto };
    return grp;
  }
  function build(THREE, kind, op = {}) {
    if (kind === 'gb' || kind === 'gba') return portatil(THREE, kind, op);
    const { photo, label, cover } = op;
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
