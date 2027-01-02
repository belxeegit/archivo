// relicario — Cajas de disco con su forma de verdad, hechas aquí mismo (sin archivos): plástico con los cantos redondeados, el
// papel metido debajo del plástico, la línea por donde se abre, la muesca del dedo, las bisagras del lomo y, dentro, el hueco del
// disco con su botón y las pestañas del manual. Las usan «Ver en 3D» (visor3d.js), la estantería (estanteria3d.js), «Meter en la
// consola» y «Decora tu setup» (setup/cosas.js). Lo que no está en FORMAS sigue con su caja de siempre.
//
// La forma se calcula una vez por consola y la comparten todas sus cajas (geometry.userData.comun: no se tira con cada una).
(() => {
  // Medidas en mm. R: redondeo de los cantos del lomo · canto: el de los demás · esquina: las de fuera, vistas de frente ·
  // raja: dónde se juntan tapa y fondo (0 = mitad del grueso) · papel: [alto, margen por el lado que se abre,
  // cuánto sube].
  // cx: centro del disco · lomo: color del lomo que se dibuja cuando no hay foto · luz: lo que deja pasar el plástico de color.
  // esquinaL: las del lado del lomo · rajaL: la raja se ve también en el lomo · muesca: [largo, hondo] de la entrada para el dedo · surco: cuánta luz coge el filete de la cara (más de 1 = brilla)
  // · letras: las que lleva en relieve, en mm
  // desde la esquina de arriba a la izquierda: [logo, x, y, alto].
  // tipo 'cd': la de CD, con tapa transparente, bisagra a la vista y lomo a los dos lados. barra: dónde empieza y acaba la bisagra y
  // dónde empieza la portada, y sus colores (plástico, junta con la tapa) · entera: la bisagra no va debajo de la tapa: llega a los
  // bordes de la caja y la tapa empieza después · filo: cuánto se marcan los cantos de la tapa transparente.
  const DVD = { W: 135, H: 190, D: 14, R: 2, canto: 0.9, esquina: 4, esquinaL: 2.2, muesca: [38, 0.55], raja: 1, papel: [184.6, 3.2, 0], disco: 60, cx: 0 }, BLU = { ...DVD, H: 170, esquina: 5 };
  const CD = { tipo: 'cd', W: 142, H: 125, D: 11, R: 0.5, canto: 0.7, esquina: 1.6, papel: [119, 2.6, 0], disco: 60, cx: 4.4 };
  const FORMAS = {
    wii: { ...DVD, color: '#eceded', luz: 0.1 }, gc: { ...DVD, color: '#1c1c1e', disco: 40, surco: 3.4 }, ps2: { ...DVD, color: '#1c1c1e', surco: 3.4 },
    x360: { ...DVD, color: '#5c9e2a', luz: 0.06, lomo: '#e9ebea', esquina: 5, papel: [182.8, 4.6, -0.6] }, xbox: { ...DVD, color: '#3da52a', luz: 0.06, lomo: '#101013', esquina: 5, papel: [182.8, 4.6, -0.6] },
    ps3: { ...BLU, color: '#dcdde0', luz: 0.1, esquina: 8, esquinaL: 5, rajaL: 1, muesca: [92, 0.6], papel: [151.8, 4, -5.6], lomo: '#111214', letras: [['bluray', 7.4, 3.3, 8.8], ['playstation3', 56.4, 6.8, 2.6]] },
    ps4: { ...BLU, color: '#0a5ce2', luz: 0.06, papel: [160.8, 3.6, 0] },
    ps1: { ...CD, color: '#26272b', papel: [121.2, 1.8, 0.65], D: 12.6, barra: [0.9, 11.9, 14.4, '#1f2529', '#3c3d40'], filo: 0.45 },
    dc: { ...CD, D: 16, color: '#7c8894', papel: [117.4, 3.4, 0], barra: [0, 14.6, 17.5, '#376dbb', '#8c98a6'], entera: true, lomo: '#2f62a5' },
  };
  // Las de tarjeta. ranura: [ancho, alto, x, y] del hueco de dentro. Las de DS y 3DS son blancas; la de Switch, transparente y muy fina.
  Object.assign(FORMAS, {
    nds: { ...DVD, W: 137, H: 125, D: 19, R: 1.8, color: '#ebecee', luz: 0.1, esquina: 3, esquinaL: 1.6, muesca: [34, 0.5], raja: 0.6, papel: [120.2, 2.4, 0], lomo: '#f3f3f4', ranura: [33, 35, 34, -8] },
    '3ds': { ...DVD, W: 137, H: 125, D: 13, R: 1.8, color: '#eeeff1', luz: 0.12, esquina: 4, esquinaL: 2.6, rajaL: 0.7, muesca: [34, 0.5], raja: 0.4, papel: [119.4, 2.6, 0], lomo: '#f3f3f4', ranura: [33, 35, 34, -8] },
    switch: { ...DVD, W: 105, H: 170, D: 11, R: 1.8, color: '#aeb2b8', luz: 0.05, esquina: 5, esquinaL: 3.4, rajaL: 0.7, muesca: [40, 0.5], raja: 0.4, papel: [161, 3.4, 0], lomo: '#d62a1f', ranura: [21, 31, 24, 38] },
  });
  // Neo Geo AES (5.23.0): el estuche negro de cierre a presión, con el cartucho de pie dentro. «estira»: las portadas que hay son de ediciones
  // algo distintas de ancho, y recortadas perdían las letras de los lados. cierre: ancho de la tira negra del lado que se abre.
  // canal: el hundido de arriba y abajo (de dónde a dónde, hondura y cuánto asoman los labios).
  FORMAS.neogeo = { ...DVD, W: 182, H: 249, D: 44, R: 3, canto: 1.4, color: '#17171a', esquina: 8, esquinaL: 2.4, muesca: [51, 2.4, 1.2], raja: 0, surco: 1, canal: [7, 17, 2, 3], papel: [243, 23, 0], lomo: '#101013', ranura: [146, 190.5, 2, -1], estira: 0.25, cierre: 16.5, tumbado: true };
  // Mega Drive: estuche negro de esquinas vivas, con la percha de colgarlo en la tienda arriba.
  FORMAS.md = { ...DVD, W: 132, H: 182, D: 26, R: 1, canto: 0.8, esquina: 1.8, esquinaL: 1.4, muesca: [34, 0.5], raja: 0, papel: [178.2, 2.8, 0], lomo: '#101013', color: '#17171a', ranura: [111.5, 71, 0, 0], percha: [46, 12.5], estira: 0.12 };
  FORMAS.megadrive = FORMAS.genesis = FORMAS.md; FORMAS.n3ds = FORMAS['3ds']; FORMAS.psx = FORMAS.ps1;
  const E = 1.3; // grueso del plástico
  const hechas = new Map();

  // ---------- Formas ----------
  // Contorno de frente, en sentido contrario al reloj. Cada punto: [x, y, nx, ny (hacia fuera), radio del canto, hondo de la raja].
  function contorno(F, izq, suelta) {
    const P = [], h = F.H / 2, d = F.W / 2, r = F.esquina, c = F.canto, q = F.esquinaL, rl = suelta ? c : F.R, [ml, mh] = F.muesca, lom = suelta ? 1 : F.rajaL || 0;
    const arco = (x, y, r, a0, n, ca, ra) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2, u = i / n; P.push([x + Math.cos(a) * r, y + Math.sin(a) * r, Math.cos(a), Math.sin(a), ca[0] + (ca[1] - ca[0]) * u, ra[0] + (ra[1] - ra[0]) * u]); } };
    const recta = (x, y, nx, ny) => P.push([x, y, nx, ny, c, 1]);
    arco(izq + q, -h + q, q, Math.PI, 5, [rl, c], [lom, 1]);
    // Bisagra: un corte fino arriba y abajo, donde el lomo se dobla.
    const bx = izq + Math.max(3.4, q + 0.6), bis = suelta ? [] : [[bx, 0], [bx + 0.1, 0.8], [bx + 0.7, 0.8], [bx + 0.8, 0]];
    const ca = F.canal ? [[izq + F.canal[0], 0], [izq + F.canal[0] + 0.1, 1], [d - F.canal[1] - 0.1, 1], [d - F.canal[1], 0]] : [], pon = (x, s, k) => P.push([x, s * h, 0, s, c, 1, k]);
    for (const [x, p] of bis) recta(x, -h + p, 0, -1); for (const [x, k] of ca) pon(x, -1, k);
    arco(d - r, -h + r, r, -Math.PI / 2, 8, [c, c], [1, 1]);
    // Muesca para el dedo, en medio del lado que se abre.
    const pm = F.muesca[2], tm = Array.from({ length: 15 }, (_, i) => (!pm ? i / 14 : i < 7 ? (i / 6) * (pm / ml) : i > 7 ? 1 - ((14 - i) / 6) * (pm / ml) : 0.5));
    for (const t of tm) { const y = (t - 0.5) * ml, fl = pm ? pm / ml : Math.min(0.22, 7 / ml), k = Math.min(1, Math.min(t, 1 - t) / fl), s = k * k * (3 - 2 * k), pe = k < 1 ? (6 * k * (1 - k) * mh) / (fl * ml) * (t < 0.5 ? 1 : -1) : 0, m = Math.hypot(1, pe); P.push([d - mh * s, y, 1 / m, pe / m, c, 1]); }
    arco(d - r, h - r, r, 0, 8, [c, c], [1, 1]);
    for (const [x, k] of [...ca].reverse()) pon(x, 1, k); for (const [x, p] of [...bis].reverse()) recta(x, h - p, 0, 1);
    arco(izq + q, h - q, q, Math.PI / 2, 5, [c, rl], [1, lom]);
    return P;
  }
  // Va levantando el contorno por capas y tapa los dos extremos. Capa: (punto) → [cuánto se mete, z, cuánto mira hacia fuera, cuánto mira en z, sombra (1 = nada)].
  function levanta(T, P, capas) {
    const pos = [], nor = [], col = [], idx = [], n = P.length;
    for (const f of capas) for (const p of P) { const [m, z, u, w, s = 1] = f(p); col.push(s, s, s); pos.push(p[0] - p[2] * m, p[1] - p[3] * m, z); const l = Math.hypot(u, w) || 1; nor.push((p[2] * u) / l, (p[3] * u) / l, w / l); }
    for (let c = 0; c + 1 < capas.length; c++) { for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = c * n + i, b = c * n + j, a2 = a + n, b2 = b + n; idx.push(a, a2, b, b, a2, b2); } }
    const tapa = (c, delante) => { const b = pos.length / 3, v = []; for (let i = 0; i < n; i++) { const k = (c * n + i) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); nor.push(0, 0, delante ? 1 : -1); const s = col[k]; col.push(s, s, s); v.push(new T.Vector2(pos[k], pos[k + 1])); } for (const [x, y, z] of T.ShapeUtils.triangulateShape(v, [])) delante ? idx.push(b + x, b + y, b + z) : idx.push(b + x, b + z, b + y); };
    tapa(0, true); tapa(capas.length - 1, false);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
  }
  const ARCO = [0, 1, 2, 3, 4].map((i) => (i / 4) * Math.PI / 2);
  const delante = (z) => ARCO.map((a) => (p) => [p[4] * (1 - Math.sin(a)), z - p[4] * (1 - Math.cos(a)), Math.sin(a), Math.cos(a)]);
  const detras = (z) => [...ARCO].reverse().map((a) => (p) => [p[4] * (1 - Math.sin(a)), z + p[4] * (1 - Math.cos(a)), Math.sin(a), -Math.cos(a)]);
  // El hundido de arriba y abajo: las capas que bajan desde el labio hasta el fondo del canal (solo en las cajas que lo tienen).
  const canal = (F, z, s, n = 1) => (F.canal ? [(p) => [0, z - s * F.canal[3], 1, 0], (p) => [0, z - s * F.canal[3], p[6] ? 0 : 1, p[6] ? -s * n : 0, p[6] ? 0.7 : 1], (p) => [(p[6] || 0) * F.canal[2], z - s * F.canal[3], p[6] ? 0 : 1, p[6] ? -s * n : 0, p[6] ? 0.5 : 1], (p) => [(p[6] || 0) * F.canal[2], z - s * F.canal[3], 1, 0, p[6] ? 0.7 : 1]] : []);
  const baja = (F, f) => (F.canal ? (p) => { const c = f(p); c[0] += (p[6] || 0) * F.canal[2]; return c; } : f);
  // Media caja hueca (el fondo; la tapa es la misma dada la vuelta): de la boca, en z1, al dorso, en z0.
  function cuenco(T, F, z0, z1) {
    const b = 0.35, i = F.canto + E, P = contorno(F, -F.W / 2 + F.R * 0.6, true);
    return levanta(T, P, [() => [i, z0 + E, 0, 1, 0.8], () => [i, z0 + E, -1, 0, 0.8], () => [i, z1 - b, -1, 0], () => [i - b, z1, 0, 1], baja(F, () => [b, z1, 0, 1]), baja(F, () => [0, z1 - b, 1, 0]), ...canal(F, z0, -1).reverse(), ...detras(z0)]);
  }
  // Junta varias piezas en una sola, para que la gráfica dibuje de una vez todo el plástico.
  function junta(T, piezas) {
    const pos = [], nor = [], col = [], idx = [];
    for (const g of piezas) { const b = pos.length / 3, p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color; for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); c ? col.push(c.getX(i), c.getY(i), c.getZ(i)) : col.push(1, 1, 1); } if (g.index) for (const i of g.index.array) idx.push(b + i); else for (let i = 0; i < p.count; i++) idx.push(b + i); g.dispose(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
  }
  // El papel del lomo, que dobla los dos cantos: de la trasera (izquierda de la foto) a la portada.
  function papelLomo(T, F) {
    const s = 0.12, R = F.R + s, x = -F.W / 2 + F.R, z = F.D / 2 - F.R, L = [], alto = F.papel[0] / 2, sube = F.papel[2], n = 6;
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; L.push([x - Math.sin(a) * R, -z - Math.cos(a) * R, -Math.sin(a), -Math.cos(a)]); }
    for (let i = n; i >= 0; i--) { const a = (i / n) * Math.PI / 2; L.push([x - Math.sin(a) * R, z + Math.cos(a) * R, -Math.sin(a), Math.cos(a)]); }
    const pos = [], nor = [], uv = [], idx = [], d = [0]; for (let i = 1; i < L.length; i++) d.push(d[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]));
    L.forEach(([a, b, nx, nz], i) => { const u = d[i] / d[d.length - 1]; pos.push(a, sube - alto, b, a, sube + alto, b); nor.push(nx, 0, nz, nx, 0, nz); uv.push(u, 0, u, 1); if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }
  // Fondo del disco: una meseta con el hueco redondo y cuatro entradas para los dedos, el escalón donde apoya y el botón que lo sujeta.
  function bandeja(T, F, suelo) {
    const cd = F.tipo === 'cd', r = F.disco, m = cd ? 0.5 : F.canto + E - 0.05, x0 = -F.W / 2 + (cd ? 1.6 : F.R * 0.6 + m) - F.cx, x1 = F.W / 2 - (cd ? 1.6 : m + 1.9) - F.cx, y = F.H / 2 - m, hol = cd ? 0.9 : 1.4, s = new T.Shape(), hu = [], N = 144;
    s.moveTo(x0, -y); s.lineTo(x1, -y); s.lineTo(x1, y); s.lineTo(x0, y); s.closePath();
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, d = Math.abs(((a / (Math.PI / 2)) % 1) - 0.5) * 90, k = Math.min(1, Math.max(0, (19 - d) / 6)); const q = r + hol + 6 * k * k * (3 - 2 * k); hu.push(new T.Vector2(Math.cos(a) * q, Math.sin(a) * q)); }
    s.holes.push(new T.Path(hu)); const pl = [], ex = (sh, d, z, b = 0.4, cs = 24) => { const g = new T.ExtrudeGeometry(sh, { depth: d - b, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2, curveSegments: cs }); g.translate(F.cx, 0, z); pl.push(g); };
    ex(s, 4.4, suelo, 0.5);
    const aro = (a, b) => { const q = new T.Shape(); q.absarc(0, 0, a, 0, Math.PI * 2); const w = new T.Path(); w.absarc(0, 0, b, 0, Math.PI * 2, true); q.holes.push(w); return q; };
    ex(aro(17, 9.6), 2, suelo, 0.4, 40); ex(aro(r - 2, r - 3.4), 0.7, suelo, 0.25, 60);
    // El botón: ocho dientes en corro, que son los que ceden al apretar.
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, w = Math.PI / 8 - 0.09, q = new T.Shape(); q.absarc(0, 0, 7, a - w, a + w); q.absarc(0, 0, 2.6, a + w, a - w, true); ex(q, 5, suelo, 0.5, 5); }
    return pl;
  }
  // Hueco de la tarjeta: un marco con sitio para el dedo a un lado y, en las esquinas, las pestañas que la sujetan.
  function ranura(T, F, suelo) {
    const [w, h, cx, cy] = F.ranura, a = w / 2 + 0.7, b = h / 2 + 0.7, l = [], ex = (x0, y0, x1, y1, d) => l.push(bloque(T, x1 - x0, y1 - y0, suelo, suelo + d, 0.8, 0.35).translate(cx + (x0 + x1) / 2, cy + (y0 + y1) / 2, 0));
    ex(-a - 2.4, -b - 2.4, a + 2.4, -b, 2.6); ex(-a - 2.4, b, a + 2.4, b + 2.4, 2.6); ex(-a - 2.4, -b, -a, b, 2.6);
    for (const s of [-1, 1]) ex(a, s < 0 ? -b : b * 0.42, a + 2.4, s < 0 ? -b * 0.42 : b, 2.6);
    return l;
  }
  // Lado que se abre del estuche de Neo Geo, mirando uno de verdad: la soldadura en diagonal de la funda y dos asas con su panel de
  // estrías en cada cara, y la pestaña de en medio. «cara»: 1 delante, -1 detrás; «fino»: con la soldadura (de lomo en la balda no se ve).
  function cierre(T, F, cara, fino) {
    const z = F.D / 2, x1 = F.W / 2 - 0.5, w = F.cierre - 4.2, cx = x1 - w / 2, l = [];
    const pas = (q, x, y, a, b) => { const r = Math.min(a, b) / 2; q.moveTo(x - a / 2, y - b / 2 + r); q.absarc(x, y - b / 2 + r, r, Math.PI, Math.PI * 2, false); q.lineTo(x + a / 2, y + b / 2 - r); q.absarc(x, y + b / 2 - r, r, 0, Math.PI, false); q.closePath(); return q; };
    const sube = (q, z0, alto, v) => { const g = new T.ExtrudeGeometry(q, { depth: alto - v, bevelEnabled: true, bevelThickness: v, bevelSize: v, bevelOffset: -v, bevelSegments: fino ? 2 : 1, curveSegments: fino ? 8 : 3 }); g.translate(0, 0, z0); l.push(g); };
    for (const s of [-1, 1]) {
      const y = s * 68, al = 83, q = new T.Shape(), a = w / 2, b = al / 2, r = 1.6; q.moveTo(cx - a + r, y - b); q.lineTo(cx + a - r, y - b); q.quadraticCurveTo(cx + a, y - b, cx + a, y - b + r); q.lineTo(cx + a, y + b - r); q.quadraticCurveTo(cx + a, y + b, cx + a - r, y + b); q.lineTo(cx - a + r, y + b); q.quadraticCurveTo(cx - a, y + b, cx - a, y + b - r); q.lineTo(cx - a, y - b + r); q.quadraticCurveTo(cx - a, y - b, cx - a + r, y - b);
      q.holes.push(pas(new T.Path(), cx, y, 8.6, 76)); sube(q, z - 0.3, 1.5, 0.35);
      const e = pas(new T.Shape(), cx, y, 7.2, 74.6); if (fino) for (const k of [-1, 0, 1]) e.holes.push(pas(new T.Path(), cx + k * 1.85, y, 0.75, 67)); sube(e, z - 0.3, 1.4, 0.35);
    }
    if (fino) { // la soldadura: dientes en diagonal, a dos aguas
      const pos = [], nor = [], col = [], x0 = F.W / 2 - F.cierre - 5.2, an = 3.9, p = 2.1, H = F.papel[0] / 2 - 1, in_ = 1.5, n = Math.floor((H * 2 - in_) / p);
      for (let i = 0; i < n; i++) { const y = -H + i * p, A = [x0, y + in_, 0], B = [x0 + an, y, 0], C = [x0 + an, y + p * 0.45, 0.55], D = [x0, y + in_ + p * 0.45, 0.55], E1 = [x0 + an, y + p * 0.9, 0], G = [x0, y + in_ + p * 0.9, 0]; for (const [v, ny, c] of [[[A, B, C, A, C, D], -0.55, 0.5], [[D, C, E1, D, E1, G], 0.55, 2.6]]) for (const k of v) { pos.push(k[0], k[1], k[2] + z + 0.05); nor.push(0, ny, 0.83); col.push(c, c, c); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); l.push(g);
    }
    if (cara < 0) for (const g of l) g.rotateX(Math.PI); return l;
  }
  // Percha: la lengüeta de arriba, del fondo de la caja, con el agujero en forma de sombrero.
  function percha(T, F) {
    const [w, h] = F.percha, a = w / 2, y = F.H / 2 - 0.6, s = new T.Shape(); s.moveTo(-a, y); s.lineTo(a, y); s.lineTo(a - 1, y + h - 2.5); s.quadraticCurveTo(a - 1.2, y + h, a - 3.6, y + h); s.lineTo(3.6 - a, y + h); s.quadraticCurveTo(1.2 - a, y + h, 1 - a, y + h - 2.5); s.closePath();
    const q = new T.Path(), b = y + 2.2; q.moveTo(-14, b); q.lineTo(-14, b + 1.6); q.quadraticCurveTo(-14, b + 3, -12.6, b + 3); q.lineTo(-4.2, b + 3); q.quadraticCurveTo(-4.2, b + 7.2, 0, b + 7.2); q.quadraticCurveTo(4.2, b + 7.2, 4.2, b + 3); q.lineTo(12.6, b + 3); q.quadraticCurveTo(14, b + 3, 14, b + 1.6); q.lineTo(14, b); q.closePath(); s.holes.push(q);
    const g = new T.ExtrudeGeometry(s, { depth: 1.4, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelSegments: 2, curveSegments: 8 }); g.translate(0, 0, -3.2); return g;
  }
  // La pestaña va cogida a la tapa por delante y abraza el canto; lleva cuatro rayas y una flechita.
  const pestana = (T, F) => { const z = F.D / 2, x = F.W / 2, b = (y, w, h, d = 0.9) => bloque(T, d, w, y - h / 2, y + h / 2, 0.3, 0.2).translate(x - 0.35, 0, 0); return [bloque(T, 2.6, 43, -z + 3.4, z - 3, 0.6, 0.5).translate(x - 1.9, 0, 0), ...[0, 1, 2, 3].map((i) => b(-z + 7 + i * 2, 36, 0.9)), b(z - 6.5, 36, 1.4), ...[13, 8, 3].map((w, i) => b(-z + 18 + i * 3, w, 0.7))]; };
  // Por dentro, mirando una original de SNK: la cubeta honda del cartucho con el rebaje para los dedos, el reborde que la une al
  // marco y las letras en relieve del fondo, que se leen de abajo arriba.
  function cubeta(T, F, suelo) {
    const { W, H } = F, E1 = F.canto + E, x0 = -W / 2 + 11.5, x1 = W / 2 - 7, y0 = -H / 2 + 11, y1 = H / 2 - 13, g = 1.5, top = 5, l = [], rec = (q, a, b, c, d) => { q.moveTo(a, b); q.lineTo(c, b); q.lineTo(c, d); q.lineTo(a, d); q.closePath(); return q; };
    const ex = (q, z, d, v = 0.3) => { const o = new T.ExtrudeGeometry(q, { depth: d - v, bevelEnabled: true, bevelThickness: v, bevelSize: v, bevelOffset: -v, bevelSegments: 1, curveSegments: 10 }); o.translate(0, 0, z); l.push(o); };
    const muro = (a, b, c, d, alto = top) => ex(rec(new T.Shape(), a, b, c, d), suelo, alto - suelo);
    muro(x0, y0 - g, x1 + g, y0); muro(x0, y1, x1 + g, y1 + g); muro(x1, y0, x1 + g, y1);
    const ys = [y0 - g, -78, -34, 34, 78, y1 + g]; for (let i = 0; i < 5; i++) muro(x0 - g - (i % 2 ? 1.6 : 0), ys[i], x0 - (i % 2 ? 1.6 : 0), ys[i + 1], i % 2 ? -3 : top);
    const m = rec(new T.Shape(), -W / 2 + F.R, -H / 2 + E1 - 0.2, W / 2 - E1 + 0.2, H / 2 - E1 + 0.2); m.holes.push(rec(new T.Path(), x0 - 1, y0 - 1, x1 + 1, y1 + 1)); ex(m, -2.4, 1.2, 0.2);
    for (const y of [-92, 92]) ex(rec(new T.Shape(), x0, y - 0.5, x0 + 32, y + 0.5), suelo, 1.6, 0.2); for (const y of [-92, -34, 34, 92]) ex(rec(new T.Shape(), x1 - 18, y - 0.5, x1, y + 0.5), suelo, 1.6, 0.2);
    // Las letras: «u» a lo largo de la palabra (hacia arriba en la caja) y «v» su alto (hacia el lomo).
    const ps = (L) => { const q = new T.Shape(); L.forEach(([u, v], i) => q[i ? 'lineTo' : 'moveTo'](W / 2 - 44.5 - v, -H / 2 + 32.5 + u)); q.closePath(); ex(q, suelo, 1.3, 0.35); const g = l[l.length - 1]; g.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1.9), 3)); };
    const c = [], arco = (u, v, r, de, a) => { for (let i = 0; i <= 10; i++) { const t = de + ((a - de) * i) / 10; c.push([u + Math.cos(t) * r, v + Math.sin(t) * r]); } }, P = Math.PI, r1 = 7.75, an = 6.75;
    c.push([62, 38]); arco(16, 38 - r1, r1, P / 2, P * 1.5); arco(53, 22.5 - r1, r1, P / 2, -P / 2); c.push([0, 7]);
    const iz = [], de = []; c.forEach((p, i) => { const q = c[Math.max(0, i - 1)], n = c[Math.min(c.length - 1, i + 1)], x = n[0] - q[0], y = n[1] - q[1], k = Math.hypot(x, y); iz.push([p[0] - (y / k) * an, p[1] + (x / k) * an]); de.push([p[0] + (y / k) * an, p[1] - (x / k) * an]); });
    ps([...iz, ...de.reverse()]); ps([[64.5, 0], [64.5, 44.7], [79, 44.7], [107.5, 16], [107.5, 44.7], [122, 44.7], [122, 0], [108.5, 0], [79, 29.5], [79, 0]]); ps([[126, 0], [126, 44.7], [140.5, 44.7], [140.5, 0]]); ps([[143, 22.4], [165, 44.7], [184.5, 44.7], [162.5, 22.4], [184.5, 0], [165, 0]]);
    return l;
  }
  // La tapa es más baja: un escalón alrededor del hueco del manual y el reborde.
  function tapaNg(T, F) {
    const { W, H, D } = F, zt = D / 2 - E, E1 = F.canto + E, rec = (q, a, b, c, d) => { q.moveTo(a, b); q.lineTo(c, b); q.lineTo(c, d); q.lineTo(a, d); q.closePath(); return q; }, l = [];
    for (const [a, b, c, d, z, h] of [[9, 9, 8, 11, 9, zt - 9], [11, 11, 10, 13, 10.5, zt - 10.5]]) { const m = rec(new T.Shape(), -W / 2 + F.R, -H / 2 + E1 - 0.2, W / 2 - E1 + 0.2, H / 2 - E1 + 0.2); m.holes.push(rec(new T.Path(), -W / 2 + a, -H / 2 + b, W / 2 - c, H / 2 - d)); const o = new T.ExtrudeGeometry(m, { depth: h, bevelEnabled: false }); o.translate(0, 0, z); l.push(o); }
    return l;
  }
  const nervios = (T, F) => [bloque(T, 1.6, F.H - 8, -0.5, 0.5, 0.3, 0.2).translate(-F.W / 2 + 1.7, 0, 0), ...[-4, -3, -2, -1, 0, 1, 2, 3, 4].map((i) => bloque(T, 1.6, 0.9, -F.D / 2 + 3, F.D / 2 - 3, 0.3, 0.2).translate(-F.W / 2 + 1.7, i * 29, 0))];
  function forma(T, p, ancha = false) {
    const k = p + (ancha ? '+' : ''); let G = hechas.get(k); if (G) return G; const F = FORMAS[p]; if (!F) return null; if (F.tipo === 'cd') { hechas.set(k, (G = formaCd(T, F, ancha))); return G; }
    const { W, H, D, R } = F, z = D / 2, g = 0.45, comun = (x) => { x.userData.comun = true; return x; }, P = contorno(F, -W / 2, false);
    // Cerrada: una sola pieza con la raja marcada alrededor (menos en el lomo).
    const os = (p) => 1 - 0.5 * p[5], raja = [(p) => [0, F.raja + g * p[5], 1, 0], (p) => [0, F.raja + g * p[5], 1, -p[5], os(p)], (p) => [0.9 * p[5], F.raja, 1, -p[5], os(p)], (p) => [0.9 * p[5], F.raja, 1, p[5], os(p)], (p) => [0, F.raja - g * p[5], 1, p[5], os(p)], (p) => [0, F.raja - g * p[5], 1, 0]];
    // El filete que rodea la cara por dentro del canto: un surco muy fino.
    const surco = (z, s) => [[2, 0, 1], [1.82, 0.26, F.surco || 0.6], [1.62, 0.26, F.surco || 0.6], [1.45, 0, 1]].map(([m, k, l], i) => (p) => [Math.max(m, p[4]), z - s * k, i ? (i - 1.5) * 0.9 : 0, s, l]);
    const cu = (F.percha ? (g) => junta(T, [g, percha(T, F)]) : (g) => g)(levanta(T, P, [...surco(z, 1), ...delante(z), ...canal(F, z, 1), ...raja.map((f) => baja(F, f)), ...canal(F, -z, -1).reverse(), ...detras(-z), ...surco(-z, -1).reverse()])), cuerpo = comun(F.cierre ? junta(T, [cu.clone(), ...cierre(T, F, 1, true), ...cierre(T, F, -1, true), ...pestana(T, F)]) : cu), lomo = comun(papelLomo(T, F));
    // Portada y trasera van del lomo hasta el margen del lado que se abre.
    const [ph, mg] = F.papel, pw = W - R - mg, cara = comun(new T.PlaneGeometry(pw, ph)), cx = R - W / 2 + pw / 2;
    G = { F, cuerpo, lomo, cara, pw, ph, cx, cy: F.papel[2] };
    // De lomo en la balda: lo mismo, de lado y apoyada, con el papel del lomo como segundo material.
    const ba = F.cierre ? junta(T, [cu, ...cierre(T, F, 1), ...cierre(T, F, -1), ...pestana(T, F)]) : cuerpo, n = ba.attributes.position.count, b = junta(T, [ba.clone(), lomo.clone()]), uv = new Float32Array(b.attributes.position.count * 2); uv.set(lomo.attributes.uv.array, n * 2);
    b.setAttribute('uv', new T.BufferAttribute(uv, 2)); b.addGroup(0, ba.index.count, 0); b.addGroup(ba.index.count, lomo.index.count, 1); b.rotateY(Math.PI / 2); b.translate(0, H / 2, -W / 2); G.balda = comun(b);
    hechas.set(k, G); return G;
  }
  // ---------- Caja de CD ----------
  // Rectángulo de esquinas redondas, para levantarlo por capas.
  function liso(W, H, r, c) {
    const P = [], x = W / 2 - r, y = H / 2 - r; for (const [sx, sy, a0] of [[1, -1, -1], [1, 1, 0], [-1, 1, 1], [-1, -1, 2]]) for (let i = 0; i <= 4; i++) { const a = (a0 + i / 4) * Math.PI / 2; P.push([sx * x + Math.cos(a) * r, sy * y + Math.sin(a) * r, Math.cos(a), Math.sin(a), c, 1]); } return P;
  }
  const bloque = (T, W, H, z0, z1, r = 1, c = 0.4) => levanta(T, liso(W, H, r, c), [...delante(z1), ...detras(z0)]);
  const tinta = (T, g, color) => { const c = new T.Color(color), n = g.attributes.position.count, a = g.attributes.color, o = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const s = a ? a.getX(i) : 1; o[i * 3] = c.r * s; o[i * 3 + 1] = c.g * s; o[i * 3 + 2] = c.b * s; } g.setAttribute('color', new T.BufferAttribute(o, 3)); return g; };
  // Plástico transparente: casi invisible de frente, con los cantos y el marco marcados. La sombra de cada capa es aquí cuánto se ve.
  function cristal(T, W, H, z0, z1, raja, filo = 1) {
    const c = 0.7, L = [() => [2.6, z1, 0, 1, 0.02], () => [2.1, z1, 0, 1, 0.34], () => [1.7, z1, 0, 1, 0.1], ...delante(z1).map((f, i) => (p) => [...f(p), 0.6 - i * 0.09])];
    if (raja != null) { const v = (a) => (p) => (p[2] < -0.5 ? 0.06 : a); for (const [d, a] of [[0.35, v(0.16)], [0, v(0.6)], [-0.35, v(0.16)]]) L.push((p) => [0, raja + d, 1, 0, a(p)]); }
    L.push(...detras(z0).map((f, i) => (p) => [...f(p), 0.24 + i * 0.09]), () => [1.7, z0, 0, -1, 0.1], () => [2.1, z0, 0, -1, 0.34], () => [2.6, z0, 0, -1, 0.02]);
    const g = levanta(T, liso(W, H, 1.6, c), L), a = g.attributes.color, o = new Float32Array(a.count * 4); for (let i = 0; i < a.count; i++) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = 1; o[i * 4 + 3] = a.getX(i) * filo; } g.setAttribute('color', new T.BufferAttribute(o, 4)); return g;
  }
  // Junta piezas de cristal en una sola, sin perder cuánto se ve cada punto.
  function pega(T, piezas) {
    const pos = [], nor = [], col = [], idx = []; for (const g of piezas) { const b = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); for (const i of g.index.array) idx.push(b + i); }
    const v = new T.BufferGeometry(); v.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); v.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); v.setAttribute('color', new T.Float32BufferAttribute(col, 4)); v.setIndex(idx); return v;
  }
  // Las cuatro pestañas de la tapa, arriba y abajo, que sujetan el libreto.
  const grapas = (T, F, z) => [-38, 48].flatMap((x) => [-1, 1].map((s) => { const g = bloque(T, 12, 2.3, z, z + 0.12, 0.5, 0.06), n = g.attributes.position.count; g.setAttribute('color', new T.Float32BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? 0.34 * (F.filo || 1) : 1)), 4)); return g.translate(x, s * (F.H / 2 - 1.6), 0); }));
  // La bisagra que se ve por delante (su cara lleva dibujado el grano del plástico y el logo: ver «cara de la bisagra») y, a su
  // lado, el canto de la tapa transparente, que la separa de la portada.
  function barra(T, F, z, junto = true) {
    const [x0, x1, x2, col, filo] = F.barra, X = (x) => x - F.W / 2, w = x1 - x0, l = [tinta(T, (F.entera ? bloque(T, w, F.H, -F.D / 2, z + 0.35, 1.6, 1.2) : bloque(T, w, F.H - 3, -z, z + 0.35, 0.8, 0.4)).translate(X(x0 + w / 2), 0, 0), col)];
    if (junto) l.push(tinta(T, bloque(T, x2 - x1 - 0.7, F.H - 3, z - 0.5, z + 0.75, 0.6, 0.55).translate(X((x1 + x2) / 2), 0, 0), filo)); return junta(T, l);
  }
  // ancha: la portada trae ya la tira de la izquierda (las de más de un disco y las americanas) y ocupa todo el frente.
  function formaCd(T, F, ancha) {
    const { W, H, D } = F, z = D / 2, zi = z - (F.entera ? 0.4 : 1.1), wi = W - 1.8, wv = F.entera && !ancha ? W - F.barra[1] - 0.2 : W, comun = (x) => { x.userData.comun = true; return x; }, [ph, mg, cy] = F.papel, pw = ancha ? W - 2 * mg : W - mg - F.barra[2], cx = W / 2 - mg - pw / 2;
    const nucleo = tinta(T, bloque(T, wi, H - 1.8, -zi, zi), F.color), cuerpo = comun(ancha ? nucleo : junta(T, [nucleo, barra(T, F, zi)])), lomo = comun(new T.PlaneGeometry(D - (F.entera ? 2.6 : 1.8), ph));
    const G = { F, ancha, cuerpo, lomo, cara: comun(new T.PlaneGeometry(pw, ph)), dorso: comun(new T.PlaneGeometry(W - 4, ph)), vidrio: comun(pega(T, [cristal(T, wv, H, -z, z, z * 0.35, F.filo).translate((W - wv) / 2, 0, 0), ...grapas(T, F, z)])), pw, ph, cx, cy, zi, wi };
    const a = levanta(T, liso(W, H, 1.6, 0.7), [...delante(z), ...detras(-z)]), l = new T.PlaneGeometry(D - 1.2, ph).rotateY(-Math.PI / 2).translate(-W / 2 - 0.1, 0, 0), n = a.attributes.position.count, b = junta(T, [a.clone(), l.clone()]), uv = new Float32Array(b.attributes.position.count * 2); uv.set(l.attributes.uv.array, n * 2);
    b.setAttribute('uv', new T.BufferAttribute(uv, 2)); b.addGroup(0, a.index.count, 0); b.addGroup(a.index.count, l.index.count, 1); b.rotateY(Math.PI / 2); b.translate(0, H / 2, -W / 2); G.balda = comun(b); return G;
  }
  function abiertaCd(T, G) {
    if (G.fondo) return G; const { F } = G, { W, H, D } = F, z = D / 2, suelo = -z + 2.4, comun = (x) => { x.userData.comun = true; return x; }, l = [bloque(T, W - 0.8, H - 0.8, -z + 0.4, suelo, 1.4), ...bandeja(T, F, suelo)];
    for (const s of [-1, 1]) l.push(bloque(T, 1, H - 3, -z + 0.6, z - 1.4, 0.4, 0.3).translate(s * (W / 2 - 0.9), 0, 0));
    G.suelo = suelo; const piezas = tinta(T, junta(T, l), F.color); G.fondo = comun(G.ancha ? piezas : junta(T, [piezas, barra(T, F, z - 1.8, false)]));
    // La tapa: la placa y sus dos alas, todo transparente. En una sola pieza.
    const t = cristal(T, W, H, z - 1.3, z, null, F.filo), un = [t, ...[-1, 1].map((s) => { const g = cristal(T, W - 16, 1.2, -1.2, z - 1.3, null, F.filo); return g.translate(4, s * (H / 2 - 0.6), 0); }), ...grapas(T, F, z)];
    G.tapa = comun(pega(T, un)); return G;
  }
  // Abierta: solo se calcula la primera vez que se abre una caja de esa consola.
  function abierta(T, G) {
    if (G.fondo) return G; const { F } = G, { W, H, D } = F, z = D / 2, comun = (x) => { x.userData.comun = true; return x; };
    G.fondo = comun(junta(T, [cuenco(T, F, -z, F.raja), ...(F.cierre ? cubeta(T, F, -z + E) : F.ranura ? ranura(T, F, -z + E) : bandeja(T, F, -z + E)), ...(F.cierre ? cierre(T, F, -1, true) : []), ...(F.percha ? [percha(T, F)] : [])]));
    // La tapa se hace boca arriba y se gira sobre el eje vertical… con el lado que se abre a la derecha, como el fondo.
    const t = cuenco(T, F, -z, -F.raja); t.scale(1, 1, -1); { const i = t.index.array; for (let k = 0; k < i.length; k += 3) { const a = i[k]; i[k] = i[k + 1]; i[k + 1] = a; } }
    // Pestañas que sujetan el manual, pegadas al lado que se abre.
    const pes = [-1, 1].map((s) => { const q = new T.Shape(), x = W / 2 - F.canto - E - 1.7, y = s * H * 0.27; q.moveTo(x, y - 13); q.lineTo(x, y + 13); q.bezierCurveTo(x - 9, y + 11, x - 9, y - 11, x, y - 13); const g = new T.ExtrudeGeometry(q, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.3, bevelSegments: 1, curveSegments: 14 }); g.translate(0, 0, z - E - 3.6); return g; });
    G.tapa = comun(junta(T, [t, ...(F.cierre ? [...cierre(T, F, 1, true), ...tapaNg(T, F)] : pes)]));
    // El lomo suelto: una tira fina con los cantos doblados.
    const s = new T.Shape(), R = F.R, x = -W / 2, i = R - 1; s.moveTo(x + R, z); s.absarc(x + R, z - R, R, Math.PI / 2, Math.PI, false); s.absarc(x + R, -z + R, R, Math.PI, Math.PI * 1.5, false); s.lineTo(x + R, -z + 1); s.absarc(x + R, -z + R, i, Math.PI * 1.5, Math.PI, true); s.absarc(x + R, z - R, i, Math.PI, Math.PI / 2, true); s.closePath();
    const al = Math.max(0.6, F.esquinaL - 1.6), l = new T.ExtrudeGeometry(s, { depth: H - 2 * al, bevelEnabled: false, curveSegments: 6 }); l.rotateX(Math.PI / 2); l.translate(0, H / 2 - al, 0); G.tira = comun(junta(T, F.cierre ? [l, ...nervios(T, F)] : [l])); if (F.cierre) G.pestana = comun(junta(T, pestana(T, F)));
    return G;
  }

  // ---------- Montaje ----------
  // La foto llena el papel; si no tiene sus proporciones, se recorta por el centro en vez de estirarse.
  function encaja(t, w, h, estira = 0) { const im = t.image; if (!im || !im.width) return; const k = (im.width / im.height) / (w / h); if (Math.abs(k - 1) < estira) return; if (k > 1.06) { t.repeat.x = 1 / k; t.offset.x = (1 - 1 / k) / 2; } else if (k < 0.94) { t.repeat.y = k; t.offset.y = (1 - k) / 2; } }
  const pieza = (T, g, m, en, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; en.add(o); return o; };
  // El tono de cine de las escenas apaga los colores fuertes (el amarillo sale crema): la portada los sube antes para que salgan
  // como en la foto. Sin cortar en cero: ese resto es justo lo que el tono le quita.
  const viva = (m) => { m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))), diffuseColor.rgb, 1.22);'); }; m.customProgramCacheKey = () => 'caja-viva'; return m; };
  const plastico = (T, F) => new T.MeshStandardMaterial(F.tipo === 'cd' ? { roughness: 0.4, vertexColors: true } : { color: new T.Color(F.color), roughness: F.luz ? 0.24 : 0.28, vertexColors: true, ...(F.luz ? { emissive: new T.Color(F.color), emissiveIntensity: F.luz } : {}) });
  // ---------- Letras del plástico ----------
  // Un lienzo de w × h mm a k píxeles por mm. «logo» dibuja uno de RelicarioLogos con su esquina en (x, y) y ese alto.
  function lienzo(w, h, k) { const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.scale(k, k); return [c, x]; }
  const trazos = new Map();
  function logo(x, n, px, py, alto, pinta) { const L = window.RelicarioLogos[n]; if (!trazos.has(n)) trazos.set(n, new Path2D(L[2])); const e = alto / L[1]; x.save(); x.translate(px, py); x.scale(e, e); pinta(trazos.get(n), 1 / e); x.restore(); }
  function textura(T, c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
  // Letras sueltas en relieve, del color del plástico: solo se ven su filo de luz y su filo de sombra.
  const relieves = new Map();
  function relieve(T, F) {
    let r = relieves.get(F); if (r) return r; const alto = 14, k = 14, [c, x] = lienzo(F.W, alto, k);
    for (const [n, px, py, h] of F.letras) logo(x, n, px, py, h, (tr, mm) => {
      const raya = (col, d, w) => { x.save(); x.translate(d * mm, d * mm); x.strokeStyle = col; x.lineWidth = w * mm; x.stroke(tr); x.restore(); };
      x.lineJoin = 'round'; raya('rgba(255,255,255,.95)', 0.11, 0.16); raya('rgba(58,62,74,.72)', 0, 0.14); x.fillStyle = 'rgba(236,237,240,.55)'; x.fill(tr);
    });
    // Detrás se adivina el borde de dentro: el plástico es blanco pero algo de luz deja pasar.
    x.strokeStyle = 'rgba(90,95,108,.16)'; x.lineWidth = 0.14; x.beginPath(); x.roundRect(4.6, 3.6, F.W - 12.6, 40, 5); x.stroke(); x.strokeStyle = 'rgba(255,255,255,.5)'; x.beginPath(); x.roundRect(4.8, 3.8, F.W - 13, 40, 5); x.stroke();
    const g = new T.PlaneGeometry(F.W, alto); g.userData.comun = true; r = { t: textura(T, c), g, y: F.H / 2 - alto / 2 }; relieves.set(F, r); return r;
  }
  // Cara de la bisagra: el grano del plástico, el logo y, en la de Dreamcast, su etiqueta hundida. Se lee de abajo arriba.
  function bisagra(T, F) {
    let r = relieves.get(F); if (r) return r; const [x0, x1, , col] = F.barra, w = F.H - 3.6, h = x1 - x0 - 0.6, k = 12, [c, x] = lienzo(w, h, k), dc = F === FORMAS.dc; x.fillStyle = col; x.fillRect(0, 0, w, h);
    // Grano: un ruido fijo, con la luz por un lado y la sombra por el otro.
    const n = document.createElement('canvas'); n.width = 512; n.height = 64; const nx = n.getContext('2d'), im = nx.createImageData(512, 64); let q = 7; const al = () => (q = (q * 16807) % 2147483647) / 2147483647, v = Float32Array.from({ length: 512 * 64 }, al);
    for (let i = 0; i < v.length; i++) { const d = v[i] - v[(i + 513) % v.length]; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = d > 0 ? 255 : 0; im.data[i * 4 + 3] = Math.abs(d) * (dc ? 20 : 34); } nx.putImageData(im, 0, 0);
    for (let a = 0; a < w; a += 85) x.drawImage(n, a, 0, 85, 10.7);  if (h > 10.7) x.drawImage(n, 0, 10.7, 512, 64, 0, 10.7, 85, 10.7);
    // Los bordes largos, algo hundidos.
    for (const [y, a, s] of [[0, 0.5, dc ? 0.1 : 0.4], [h, -0.7, dc ? 0.25 : 0.6]]) { const g = x.createLinearGradient(0, y, 0, y + a); g.addColorStop(0, `rgba(0,0,0,${s})`); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, Math.min(y, y + a), w, Math.abs(a)); }
    if (dc) {
      const X = 43, Y = 1.5, A = 36.4, B = 9.9, e = new Path2D(); e.roundRect(X, Y, A, B, [3.4, 0.3, 3.4, 0.3]);
      x.save(); x.translate(0.12, 0.14); x.strokeStyle = 'rgba(190,215,255,.55)'; x.lineWidth = 0.22; x.stroke(e); x.restore(); x.fillStyle = '#3263ae'; x.fill(e); x.strokeStyle = 'rgba(16,44,96,.75)'; x.lineWidth = 0.2; x.stroke(e);
      logo(x, 'dreamcast', X + 3.7, Y + 2.5, 4.45, (tr) => { x.fillStyle = '#0a0f1c'; x.fill(tr); });
      x.fillStyle = '#0a0f1c'; x.font = '600 1.25px sans-serif'; x.fillText('TM', X + 30.4, Y + 6.9);
    } else logo(x, 'playstation', (w - 36.1) / 2, 2, 7.25, (tr, mm) => {
      const en = (col, d, a) => { x.save(); x.translate(d * mm, d * mm); x.strokeStyle = col; x.lineWidth = a * mm; x.lineJoin = 'round'; x.stroke(tr); x.restore(); };
      en('rgba(120,130,138,.3)', 0.16, 0.3); en('rgba(0,0,0,.8)', -0.05, 0.36); x.fillStyle = '#1a1e21'; x.fill(tr);
    });
    const g = new T.PlaneGeometry(w, h).rotateZ(Math.PI / 2); g.userData.comun = true; r = { t: textura(T, c), g, x: (x0 + x1) / 2 - F.W / 2 }; relieves.set(F, r); return r;
  }
  const ponLetras = (T, r, en, x, y, z, claro) => { const o = pieza(T, r.g, new T.MeshStandardMaterial({ map: r.t, roughness: 0.45, ...(claro ? { transparent: true, depthWrite: false } : {}) }), en, x, y, z); o.castShadow = false; return o; };
  const ponBisagra = (T, F, en, z) => { const r = bisagra(T, F); ponLetras(T, r, en, r.x, 0, z + 0.37); };
  const vidrio = (T) => new T.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.08, vertexColors: true, transparent: true, depthWrite: false, envMapIntensity: 1.6 });
  const ponVidrio = (T, G, g, m, en) => { const o = pieza(T, g, m.cr, en); o.castShadow = o.receiveShadow = false; o.renderOrder = 2; return o; };
  const lomosCd = (T, G, m, en) => { const x = G.F.W / 2 - 0.2, iz = G.F.entera ? x + 0.36 : x; pieza(T, G.lomo, m.lo, en, -iz, G.cy, 0).rotation.y = -Math.PI / 2; pieza(T, G.lomo, m.lo, en, x, G.cy, 0).rotation.y = Math.PI / 2; };

  // ---------- Cajas de cartón ----------
  // Un prisma con las aristas un pelo redondeadas, como el cartón doblado; el dibujo de cada cara llega hasta la mitad del pliegue.
  // Las caras van en el orden de BoxGeometry: derecha, izquierda, arriba, abajo, delante, detrás.
  // eje: el de las solapas (y arriba y abajo, x a los lados), que quedan un poco abombadas, como en las de verdad.
  function prisma(T, W, H, D, eje, r = 0.55) {
    const g = new T.BufferGeometry(), pos = [], nor = [], uv = [], idx = [], S = [[-1, -1], [-1, -0.5], [-1, 0], [-0.6, 0], [0, 0], [0.6, 0], [1, 0], [1, 0.5], [1, 1]], N = S.length, q = r * (1 - Math.SQRT1_2);
    [['z', 'y', 'x', -1, 1, 1], ['z', 'y', 'x', 1, 1, -1], ['x', 'z', 'y', 1, -1, 1], ['x', 'z', 'y', 1, 1, -1], ['x', 'y', 'z', 1, 1, 1], ['x', 'y', 'z', -1, 1, -1]].forEach(([a, b, c, sa, sb, sc], n) => {
      const M = { x: W, y: H, z: D }, base = pos.length / 3; for (const [lb, tb] of S) for (const [la, ta] of S) {
        const l = Math.hypot(ta, tb, 1), v = { [a]: (sa * ta) / l, [b]: (sb * tb) / l, [c]: sc / l }, p = { [a]: sa * la * (M[a] / 2 - r) + v[a] * r, [b]: sb * lb * (M[b] / 2 - r) + v[b] * r, [c]: sc * (M[c] / 2 - r) + v[c] * r };
        const lado = Math.sign(p[eje]) * Math.max(0, (Math.abs(p[eje]) - M[eje] / 2 + 6) / 6), k = p.z / (D / 2); p[eje] += lado * 0.9 * (1 - k * k); if (c === eje) v.z += k * 0.12;
        pos.push(p.x, p.y, p.z); nor.push(v.x, v.y, v.z); uv.push(Math.min(1, Math.max(0, 0.5 + (sa * p[a]) / (M[a] - 2 * q))), Math.min(1, Math.max(0, 0.5 + (sb * p[b]) / (M[b] - 2 * q))));
      }
      const ini = idx.length; for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const k = base + j * N + i; idx.push(k, k + 1, k + N, k + N, k + 1, k + N + 1); } g.addGroup(ini, idx.length - ini, n);
    });
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
  }

  const F_ = (F, normal, ng) => (F.cierre ? ng : normal);
  window.RelicarioCajas = {
    // c: lo que devuelve boxFaces de visor3d.js · tex: [portada, trasera, lomo, solapa si la hay]. Barniz: brilla algo más que el papel.
    cartonMats(T, c, [fr, ba, lo, so]) {
      const m = (o) => new T.MeshStandardMaterial({ roughness: 0.5, ...o }), f = (map) => viva(m({ map })), col = Array.isArray(c.col) ? c.col : [c.right, c.left, c.top, c.bottom], p = (i) => m({ color: new T.Color(col[i]) }), l = f(lo), s = so && f(so);
      return c.land ? [s || p(0), s || p(1), l, c.dos ? l : p(3), f(fr), f(ba)] : [c.dos ? l : p(0), l, s || p(2), s || p(3), f(fr), f(ba)];
    },
    carton(T, c, mats) { const o = new T.Mesh(prisma(T, c.W, c.H, c.depth, c.land ? 'x' : 'y'), mats); o.castShadow = o.receiveShadow = true; return o; },
    has: (p) => !!FORMAS[p],
    tumbado: (p) => !!(FORMAS[p] && FORMAS[p].tumbado), // dentro de la caja el cartucho va girado (Neo Geo)
    // Para visor3d.js: [ancho, alto, grueso].
    mide: (p) => { const F = FORMAS[p]; return F && [F.W, F.H, F.D]; },
    color: (p) => FORMAS[p].color,
    // Para dibujar el lomo cuando no hay foto, y las proporciones del papel del lomo (ancho entre alto).
    lomo: (p) => FORMAS[p].lomo || FORMAS[p].color,
    justo: (p) => { const F = FORMAS[p]; return (F.tipo === 'cd' ? F.D - 1.2 : F.D - 2 * F.R + Math.PI * F.R) / F.papel[0]; },
    // El disco de GameCube es de 8 cm: tamaño respecto a uno de 12.
    disco: (p) => (FORMAS[p].ranura ? 1 : FORMAS[p].disco / 60),
    balda: (T, p) => { const G = forma(T, p); return G && G.balda; },
    // m = { fr, ba, lo }: portada, trasera y lomo, ya como materiales.
    materiales(T, p, tex) {
      const im = tex[0].image, G = forma(T, p, FORMAS[p].tipo === 'cd' && !!im && im.width / im.height > 1.08), m = (map) => new T.MeshStandardMaterial({ map, roughness: 0.2 }); encaja(tex[0], G.pw, G.ph, G.F.estira); encaja(tex[1], G.dorso ? G.F.W - 4 : G.pw, G.ph, G.F.estira);
      return { G, fr: viva(m(tex[0])), ba: viva(m(tex[1])), lo: m(tex[2]), pl: plastico(T, G.F), ...(G.vidrio ? { cr: vidrio(T) } : {}) };
    },
    cerrada(T, p, m) {
      const G = m.G, o = new T.Group(), z = G.F.D / 2 + 0.12; pieza(T, G.cuerpo, m.pl, o);
      if (G.vidrio) { pieza(T, G.cara, m.fr, o, G.cx, G.cy, G.zi + 0.1); pieza(T, G.dorso, m.ba, o, 0, G.cy, -G.zi - 0.1).rotation.y = Math.PI; lomosCd(T, G, m, o); if (!G.ancha) ponBisagra(T, G.F, o, G.zi); ponVidrio(T, G, G.vidrio, m, o); return o; }
      if (G.F.letras) { const r = relieve(T, G.F); ponLetras(T, r, o, 0, r.y, z - 0.08, true); }
      pieza(T, G.cara, m.fr, o, G.cx, G.cy, z); pieza(T, G.cara, m.ba, o, G.cx, G.cy, -z).rotation.y = Math.PI; pieza(T, G.lomo, m.lo, o);
      return o;
    },
    // Devuelve { o, abre(0-1), suelo (z donde apoya el disco), manual ({ malla, mas, w, h }: el de la tapa, para sacarlo) }. El lomo gira sobre el fondo y la tapa sobre el lomo.
    abierta(T, p, m) {
      if (m.G.vidrio) {
        const G = abiertaCd(T, m.G), { W, D } = G.F, z = D / 2, o = new T.Group(), b = new T.Group(), px = -W / 2 + 1, pz = z - 1, papel = new T.MeshStandardMaterial({ color: 0xe8e6e0 });
        pieza(T, G.fondo, m.pl, o); pieza(T, G.dorso, m.ba, o, 0, G.cy, -z + 0.3).rotation.y = Math.PI; lomosCd(T, G, m, o); if (!G.ancha) ponBisagra(T, G.F, o, z - 1.8); b.position.set(px, 0, pz); o.add(b);
        ponVidrio(T, G, G.tapa, m, b).position.set(-px, 0, -pz); const libreto = pieza(T, new T.BoxGeometry(G.pw, G.ph, 1.4), [papel, papel, papel, papel, m.fr, papel], b, G.cx - px, G.cy, z - 2.2 - pz);
        const dentro = pieza(T, G.cara, new T.MeshStandardMaterial({ map: m.fr.map, roughness: 0.5 }), b, G.cx - px, G.cy, z - 3 - pz); dentro.rotation.y = Math.PI;
        return { o, abre: (k) => { b.rotation.y = -k * 2.55; }, suelo: G.suelo + 2, cx: G.F.cx, manual: { malla: dentro, mas: [libreto], w: G.pw, h: G.ph } }; // en las de CD la portada es el propio manual
      }
      const G = abierta(T, m.G), { W, H, D } = G.F, z = D / 2, px = -W / 2 + 0.7, pz = z - 0.7, o = new T.Group(), a = new T.Group(), b = new T.Group();
      pieza(T, G.fondo, m.pl, o); pieza(T, G.cara, m.ba, o, G.cx, G.cy, -z - 0.12).rotation.y = Math.PI;
      a.position.set(px, 0, -pz); o.add(a); pieza(T, G.tira, m.pl, a, -px, 0, pz); pieza(T, G.lomo, m.lo, a, -px, 0, pz);
      if (G.F.letras) { const r = relieve(T, G.F); ponLetras(T, r, b, -px, r.y, z + 0.06 - pz, true); }
      b.position.set(0, 0, 2 * pz); a.add(b); pieza(T, G.tapa, m.pl, b, -px, 0, -pz); pieza(T, G.cara, m.fr, b, G.cx - px, G.cy, z + 0.12 - pz);
      let gira = null; if (G.pestana) { gira = new T.Group(); gira.position.set(W / 2 - 1 - px, 0, z - 3 - pz); b.add(gira); pieza(T, G.pestana, m.pl, gira, -W / 2 + 1, 0, -z + 3); } // la pestaña se abre hacia fuera
      const papel = new T.MeshStandardMaterial({ color: 0xe8e6e0 }), mw = F_(G.F, W * 0.88, 150), mh = F_(G.F, Math.min(H * 0.93, G.ph), 212), man = pieza(T, new T.BoxGeometry(mw, mh, 1.6), [papel, papel, papel, papel, new T.MeshStandardMaterial({ map: m.fr.map, roughness: 0.5 }), papel], b, F_(G.F, W / 2 - 4.6 - mw / 2, 0.5) - px, F_(G.F, G.cy, -1), z - E - 1 - pz); man.rotation.y = Math.PI;
      return { o, abre: (k) => { a.rotation.y = -k * 1.27; b.rotation.y = -k * 1.28; if (gira) gira.rotation.y = -Math.min(1, k * 2.5) * 1.45; }, suelo: -z + E + (G.F.ranura ? 0.4 : 2), cx: G.F.ranura ? G.F.ranura[2] : 0, cy: G.F.ranura ? G.F.ranura[3] : 0, manual: { malla: man, w: mw, h: mh } };
    },
  };
})();
