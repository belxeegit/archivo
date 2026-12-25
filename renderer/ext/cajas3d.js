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
  // claro: altura desde la que el plástico es transparente (la franja de arriba de PS3) · letras: las que lleva en relieve.
  // tipo 'cd': la de CD, con tapa transparente, bisagra a la vista (barra: su ancho y su color) y lomo a los dos lados.
  const DVD = { W: 135, H: 190, D: 14, R: 2, canto: 0.9, esquina: 3.2, raja: 1, papel: [183, 4.6, 0], disco: 60, cx: 0 }, BLU = { ...DVD, H: 170, esquina: 5 };
  const CD = { tipo: 'cd', W: 142, H: 125, D: 11, R: 0.5, canto: 0.7, esquina: 1.6, papel: [119, 2.6, 0], disco: 60, cx: 4.4 };
  const FORMAS = {
    wii: { ...DVD, color: '#e1e3e5' }, gc: { ...DVD, color: '#292b2f', disco: 40 }, ps2: { ...DVD, color: '#292b2f' },
    x360: { ...DVD, color: '#7fc241', luz: 0.12, lomo: '#e9ebea' }, xbox: { ...DVD, color: '#6fb53a', luz: 0.12 },
    ps3: { ...BLU, color: '#d3d8dc', luz: 0.06, esquina: 6.5, papel: [151.5, 3, -5.2], lomo: '#111214', claro: 70.55, letras: 'franja' }, ps4: { ...BLU, color: '#1766d6', luz: 0.16, papel: [160.5, 4.2, -0.8] },
    ps1: { ...CD, color: '#26272b', papel: [121.4, 1.7, 0], barra: [12.8, '#484c53', '#a3a9b0'], letras: 'PlayStation' }, dc: { ...CD, D: 14, color: '#c3ccd6', barra: [14.5, '#2f62a5', '#b9cbe2'], letras: 'Dreamcast', lomo: '#2f62a5' },
  };
  FORMAS.psx = FORMAS.ps1;
  const E = 1.3; // grueso del plástico
  const hechas = new Map();

  // ---------- Formas ----------
  // Contorno de frente, en sentido contrario al reloj. Cada punto: [x, y, nx, ny (hacia fuera), radio del canto, hondo de la raja].
  function contorno(F, izq, suelta) {
    const P = [], h = F.H / 2, d = F.W / 2, r = F.esquina, c = F.canto, q = 0.8, rl = suelta ? c : F.R;
    const arco = (x, y, r, a0, n, ca, ra) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * Math.PI / 2, u = i / n; P.push([x + Math.cos(a) * r, y + Math.sin(a) * r, Math.cos(a), Math.sin(a), ca[0] + (ca[1] - ca[0]) * u, ra[0] + (ra[1] - ra[0]) * u]); } };
    const recta = (x, y, nx, ny) => P.push([x, y, nx, ny, c, 1]);
    arco(izq + q, -h + q, q, Math.PI, 3, [rl, c], [suelta ? 1 : 0, suelta ? 1 : 0]);
    // Bisagra: un corte fino arriba y abajo, donde el lomo se dobla.
    const bis = suelta ? [] : [[izq + 3.4, 0], [izq + 3.5, 0.8], [izq + 4.1, 0.8], [izq + 4.2, 0]];
    for (const [x, p] of bis) recta(x, -h + p, 0, -1);
    arco(d - r, -h + r, r, -Math.PI / 2, 6, [c, c], [1, 1]);
    // Muesca para el dedo, en medio del lado que se abre.
    for (let i = 0; i <= 14; i++) { const t = i / 14, y = -19 + t * 38, k = Math.min(1, Math.min(t, 1 - t) / 0.22), s = k * k * (3 - 2 * k), pe = k < 1 ? (6 * k * (1 - k) * 1.9) / (0.22 * 38) * (t < 0.5 ? 1 : -1) : 0, m = Math.hypot(1, pe); P.push([d - 1.9 * s, y, 1 / m, pe / m, c, 1]); }
    arco(d - r, h - r, r, 0, 6, [c, c], [1, 1]);
    for (const [x, p] of [...bis].reverse()) recta(x, h - p, 0, 1);
    arco(izq + q, h - q, q, Math.PI / 2, 3, [c, rl], [suelta ? 1 : 0, suelta ? 1 : 0]);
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
  // Media caja hueca (el fondo; la tapa es la misma dada la vuelta): de la boca, en z1, al dorso, en z0.
  function cuenco(T, F, z0, z1) {
    const b = 0.35, i = F.canto + E, P = contorno(F, -F.W / 2 + F.R * 0.6, true);
    return levanta(T, P, [() => [i, z0 + E, 0, 1, 0.8], () => [i, z0 + E, -1, 0, 0.8], () => [i, z1 - b, -1, 0], () => [i - b, z1, 0, 1], () => [b, z1, 0, 1], () => [0, z1 - b, 1, 0], ...detras(z0)]);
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
  function forma(T, p, ancha = false) {
    const k = p + (ancha ? '+' : ''); let G = hechas.get(k); if (G) return G; const F = FORMAS[p]; if (!F) return null; if (F.tipo === 'cd') { hechas.set(k, (G = formaCd(T, F, ancha))); return G; }
    const { W, H, D, R } = F, z = D / 2, g = 0.45, comun = (x) => { x.userData.comun = true; return x; }, P = contorno(F, -W / 2, false);
    // Cerrada: una sola pieza con la raja marcada alrededor (menos en el lomo).
    const os = (p) => 1 - 0.5 * p[5], raja = [(p) => [0, F.raja + g * p[5], 1, 0], (p) => [0, F.raja + g * p[5], 1, -p[5], os(p)], (p) => [0.9 * p[5], F.raja, 1, -p[5], os(p)], (p) => [0.9 * p[5], F.raja, 1, p[5], os(p)], (p) => [0, F.raja - g * p[5], 1, p[5], os(p)], (p) => [0, F.raja - g * p[5], 1, 0]];
    const cuerpo = comun(levanta(T, P, [...delante(z), ...raja, ...detras(-z)])), lomo = comun(papelLomo(T, F));
    // Portada y trasera van del lomo hasta el margen del lado que se abre.
    const [ph, mg] = F.papel, pw = W - R - mg, cara = comun(new T.PlaneGeometry(pw, ph)), cx = R - W / 2 + pw / 2;
    G = { F, cuerpo, lomo, cara, pw, ph, cx, cy: F.papel[2] };
    // De lomo en la balda: lo mismo, de lado y apoyada, con el papel del lomo como segundo material.
    const n = cuerpo.attributes.position.count, b = junta(T, [cuerpo.clone(), lomo.clone()]), uv = new Float32Array(b.attributes.position.count * 2); uv.set(lomo.attributes.uv.array, n * 2);
    b.setAttribute('uv', new T.BufferAttribute(uv, 2)); b.addGroup(0, cuerpo.index.count, 0); b.addGroup(cuerpo.index.count, lomo.index.count, 1); b.rotateY(Math.PI / 2); b.translate(0, H / 2, -W / 2); G.balda = comun(b);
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
  function cristal(T, W, H, z0, z1, raja) {
    const c = 0.7, L = [() => [2.6, z1, 0, 1, 0.05], () => [2.1, z1, 0, 1, 0.34], () => [1.7, z1, 0, 1, 0.1], ...delante(z1).map((f, i) => (p) => [...f(p), 0.6 - i * 0.09])];
    if (raja != null) L.push(() => [0, raja + 0.35, 1, 0, 0.16], () => [0, raja, 1, 0, 0.6], () => [0, raja - 0.35, 1, 0, 0.16]);
    L.push(...detras(z0).map((f, i) => (p) => [...f(p), 0.24 + i * 0.09]), () => [1.7, z0, 0, -1, 0.1], () => [2.1, z0, 0, -1, 0.34], () => [2.6, z0, 0, -1, 0.05]);
    const g = levanta(T, liso(W, H, 1.6, c), L), a = g.attributes.color, o = new Float32Array(a.count * 4); for (let i = 0; i < a.count; i++) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = 1; o[i * 4 + 3] = a.getX(i); } g.setAttribute('color', new T.BufferAttribute(o, 4)); return g;
  }
  // La bisagra que se ve por delante, con sus estrías.
  function barra(T, F, z) {
    const [w, col, filo] = F.barra, x = -F.W / 2 + 1.6 + w / 2, l = [bloque(T, w - 1.4, F.H - 3.6, z - 1, z + 0.25, 0.6, 0.25).translate(-0.7, 0, 0)]; l.push(bloque(T, 0.8, F.H - 5, z, z + 0.6, 0.35, 0.3).translate(-w * 0.36, 0, 0)); l.push(bloque(T, w * 0.5, F.H * 0.46, z, z + 0.6, 1.2, 0.3));
    // El filo claro que la separa de la portada: es el canto de la tapa transparente.
    return junta(T, [tinta(T, junta(T, l).translate(x, 0, 0), col), tinta(T, bloque(T, 0.7, F.H - 3, z - 0.5, z + 0.7, 0.3, 0.25).translate(x + w / 2 - 0.45, 0, 0), filo)]);
  }
  // ancha: la portada trae ya la tira de la izquierda (las de más de un disco y las americanas) y ocupa todo el frente.
  function formaCd(T, F, ancha) {
    const { W, H, D } = F, z = D / 2, zi = z - 1.1, wi = W - 1.8, comun = (x) => { x.userData.comun = true; return x; }, [ph, mg, cy] = F.papel, pw = ancha ? W - 2 * mg : W - mg - 1.8 - F.barra[0], cx = W / 2 - mg - pw / 2;
    const nucleo = tinta(T, bloque(T, wi, H - 1.8, -zi, zi), F.color), cuerpo = comun(ancha ? nucleo : junta(T, [nucleo, barra(T, F, zi)])), lomo = comun(new T.PlaneGeometry(D - 2.4, ph));
    const G = { F, ancha, cuerpo, lomo, cara: comun(new T.PlaneGeometry(pw, ph)), dorso: comun(new T.PlaneGeometry(W - 4, ph)), vidrio: comun(cristal(T, W, H, -z, z, z * 0.35)), pw, ph, cx, cy, zi, wi };
    const a = levanta(T, liso(W, H, 1.6, 0.7), [...delante(z), ...detras(-z)]), l = new T.PlaneGeometry(D - 1.2, ph).rotateY(-Math.PI / 2).translate(-W / 2 - 0.1, 0, 0), n = a.attributes.position.count, b = junta(T, [a.clone(), l.clone()]), uv = new Float32Array(b.attributes.position.count * 2); uv.set(l.attributes.uv.array, n * 2);
    b.setAttribute('uv', new T.BufferAttribute(uv, 2)); b.addGroup(0, a.index.count, 0); b.addGroup(a.index.count, l.index.count, 1); b.rotateY(Math.PI / 2); b.translate(0, H / 2, -W / 2); G.balda = comun(b); return G;
  }
  function abiertaCd(T, G) {
    if (G.fondo) return G; const { F } = G, { W, H, D } = F, z = D / 2, suelo = -z + 2.4, comun = (x) => { x.userData.comun = true; return x; }, l = [bloque(T, W - 0.8, H - 0.8, -z + 0.4, suelo, 1.4), ...bandeja(T, F, suelo)];
    for (const s of [-1, 1]) l.push(bloque(T, 1, H - 3, -z + 0.6, z - 1.4, 0.4, 0.3).translate(s * (W / 2 - 0.9), 0, 0));
    G.suelo = suelo; G.fondo = comun(tinta(T, junta(T, l), F.color));
    // La tapa: la placa y sus dos alas, todo transparente. En una sola pieza.
    const t = cristal(T, W, H, z - 1.3, z), un = [t, ...[-1, 1].map((s) => { const g = cristal(T, W - 16, 1.2, -1.2, z - 1.3); return g.translate(4, s * (H / 2 - 0.6), 0); })], pos = [], nor = [], col = [], idx = [];
    for (const g of un) { const b = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); for (const i of g.index.array) idx.push(b + i); }
    const v = new T.BufferGeometry(); v.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); v.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); v.setAttribute('color', new T.Float32BufferAttribute(col, 4)); v.setIndex(idx); G.tapa = comun(v); return G;
  }
  // Abierta: solo se calcula la primera vez que se abre una caja de esa consola.
  function abierta(T, G) {
    if (G.fondo) return G; const { F } = G, { W, H, D } = F, z = D / 2, comun = (x) => { x.userData.comun = true; return x; };
    G.fondo = comun(junta(T, [cuenco(T, F, -z, F.raja), ...bandeja(T, F, -z + E)]));
    // La tapa se hace boca arriba y se gira sobre el eje vertical… con el lado que se abre a la derecha, como el fondo.
    const t = cuenco(T, F, -z, -F.raja); t.scale(1, 1, -1); { const i = t.index.array; for (let k = 0; k < i.length; k += 3) { const a = i[k]; i[k] = i[k + 1]; i[k + 1] = a; } }
    // Pestañas que sujetan el manual, pegadas al lado que se abre.
    const pes = [-1, 1].map((s) => { const q = new T.Shape(), x = W / 2 - F.canto - E - 1.7, y = s * H * 0.27; q.moveTo(x, y - 13); q.lineTo(x, y + 13); q.bezierCurveTo(x - 9, y + 11, x - 9, y - 11, x, y - 13); const g = new T.ExtrudeGeometry(q, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.3, bevelSegments: 1, curveSegments: 14 }); g.translate(0, 0, z - E - 3.6); return g; });
    G.tapa = comun(junta(T, [t, ...pes]));
    // El lomo suelto: una tira fina con los cantos doblados.
    const s = new T.Shape(), R = F.R, x = -W / 2, i = R - 1; s.moveTo(x + R, z); s.absarc(x + R, z - R, R, Math.PI / 2, Math.PI, false); s.absarc(x + R, -z + R, R, Math.PI, Math.PI * 1.5, false); s.lineTo(x + R, -z + 1); s.absarc(x + R, -z + R, i, Math.PI * 1.5, Math.PI, true); s.absarc(x + R, z - R, i, Math.PI, Math.PI / 2, true); s.closePath();
    const l = new T.ExtrudeGeometry(s, { depth: H - 1.2, bevelEnabled: false, curveSegments: 6 }); l.rotateX(Math.PI / 2); l.translate(0, H / 2 - 0.6, 0); G.tira = comun(junta(T, [l]));
    return G;
  }

  // ---------- Montaje ----------
  // La foto llena el papel; si no tiene sus proporciones, se recorta por el centro en vez de estirarse.
  function encaja(t, w, h) { const im = t.image; if (!im || !im.width) return; const k = (im.width / im.height) / (w / h); if (k > 1.06) { t.repeat.x = 1 / k; t.offset.x = (1 - 1 / k) / 2; } else if (k < 0.94) { t.repeat.y = k; t.offset.y = (1 - k) / 2; } }
  const pieza = (T, g, m, en, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; en.add(o); return o; };
  const plastico = (T, F) => new T.MeshStandardMaterial(F.tipo === 'cd' ? { roughness: 0.4, vertexColors: true } : { color: new T.Color(F.color), roughness: F.luz ? 0.24 : 0.36, vertexColors: true, ...(F.luz ? { emissive: new T.Color(F.color), emissiveIntensity: F.luz } : {}) });
  // Desde F.claro hacia arriba el plástico deja ver lo de detrás; de canto se nota más, como en el de verdad. «sube»: dónde queda el centro.
  function aclara(T, m, F, sube = 0) {
    if (F.claro == null) return m; m.transparent = true;
    m.onBeforeCompile = (s) => {
      s.uniforms.uClaro = { value: F.claro + sube };
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vAlto;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAlto = position.y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAlto; uniform float uClaro;')
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (vAlto > uClaro) { float canto = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition))); gl_FragColor.a *= 0.2 + 0.6 * canto * canto; }');
    };
    m.customProgramCacheKey = () => 'caja-clara'; return m;
  }
  // Letras y filetes en relieve: una luz y una sombra corridas, sin color. Se dibujan una vez por consola.
  const relieves = new Map();
  function relieve(T, F) {
    let R = relieves.get(F); if (R) return R; const franja = F.letras === 'franja', w = franja ? F.W - 10 : F.H * 0.42, h = franja ? 11.4 : F.barra[0] * 0.46, k = franja ? 9 : 12, c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d');
    const pinta = (col, d) => { x.save(); x.translate(d, d); x.fillStyle = x.strokeStyle = col; x.textBaseline = 'middle';
      if (franja) { x.lineWidth = 3; x.beginPath(); x.roundRect(5, 5, c.width - 14, c.height - 14, 26); x.stroke(); x.font = `600 ${3.3 * k}px sans-serif`; x.letterSpacing = `${1.1 * k}px`; x.textAlign = 'right'; x.fillText('PLAYSTATION 3', c.width - 3 * k, c.height / 2); x.letterSpacing = '0px'; x.textAlign = 'left'; x.font = `italic 600 ${3.1 * k}px sans-serif`; x.fillText('Blu-ray Disc', 4 * k, c.height / 2); }
      else { x.font = `600 ${h * 0.8 * k}px sans-serif`; x.textAlign = 'center'; x.fillText(F.letras, c.width / 2, c.height * 0.53, c.width * 0.94); } x.restore(); };
    pinta('rgba(0,0,0,.5)', 2); pinta(franja ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.34)', 0);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const g = new T.PlaneGeometry(w, h); g.userData.comun = true; if (!franja) g.rotateZ(Math.PI / 2); R = { t, g }; relieves.set(F, R); return R;
  }
  const ponRelieve = (T, F, en, x, y, z) => { const { t, g } = relieve(T, F), o = pieza(T, g, new T.MeshStandardMaterial({ map: t, roughness: 0.4, transparent: true, depthWrite: false }), en, x, y, z); o.castShadow = o.receiveShadow = false; o.renderOrder = 1; return o; };
  const altoFranja = (F) => (F.claro + F.H / 2) / 2 - 0.3;
  const vidrio = (T) => new T.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.08, vertexColors: true, transparent: true, depthWrite: false, envMapIntensity: 1.6 });
  const ponVidrio = (T, G, g, m, en) => { const o = pieza(T, g, m.cr, en); o.castShadow = o.receiveShadow = false; o.renderOrder = 2; return o; };
  const lomosCd = (T, G, m, en) => { const x = G.F.W / 2 - 0.2; pieza(T, G.lomo, m.lo, en, -x, G.cy, 0).rotation.y = -Math.PI / 2; pieza(T, G.lomo, m.lo, en, x, G.cy, 0).rotation.y = Math.PI / 2; };

  window.RelicarioCajas = {
    has: (p) => !!FORMAS[p],
    // Para visor3d.js: [ancho, alto, grueso].
    mide: (p) => { const F = FORMAS[p]; return F && [F.W, F.H, F.D]; },
    color: (p) => FORMAS[p].color,
    // El plástico de la caja vista de lomo, si no es liso.
    canto: (T, p) => { const F = FORMAS[p]; return F && F.claro != null ? aclara(T, new T.MeshStandardMaterial({ color: new T.Color(F.color), roughness: 0.3 }), F, F.H / 2) : null; },
    // Para dibujar el lomo cuando no hay foto, y las proporciones del papel del lomo (ancho entre alto).
    lomo: (p) => FORMAS[p].lomo || FORMAS[p].color,
    justo: (p) => { const F = FORMAS[p]; return (F.tipo === 'cd' ? F.D - 1.2 : F.D - 2 * F.R + Math.PI * F.R) / F.papel[0]; },
    // El disco de GameCube es de 8 cm: tamaño respecto a uno de 12.
    disco: (p) => FORMAS[p].disco / 60,
    balda: (T, p) => { const G = forma(T, p); return G && G.balda; },
    // m = { fr, ba, lo }: portada, trasera y lomo, ya como materiales.
    materiales(T, p, tex) {
      const im = tex[0].image, G = forma(T, p, FORMAS[p].tipo === 'cd' && !!im && im.width / im.height > 1.08), m = (map) => new T.MeshStandardMaterial({ map, roughness: 0.2 }); encaja(tex[0], G.pw, G.ph); encaja(tex[1], G.dorso ? G.F.W - 4 : G.pw, G.ph);
      return { G, fr: m(tex[0]), ba: m(tex[1]), lo: m(tex[2]), pl: aclara(T, plastico(T, G.F), G.F), ...(G.vidrio ? { cr: vidrio(T) } : {}) };
    },
    cerrada(T, p, m) {
      const G = m.G, o = new T.Group(), z = G.F.D / 2 + 0.12; pieza(T, G.cuerpo, m.pl, o);
      if (G.vidrio) { pieza(T, G.cara, m.fr, o, G.cx, G.cy, G.zi + 0.1); pieza(T, G.dorso, m.ba, o, 0, G.cy, -G.zi - 0.1).rotation.y = Math.PI; lomosCd(T, G, m, o); if (!G.ancha) ponRelieve(T, G.F, o, -G.F.W / 2 + 1.6 + G.F.barra[0] / 2, 0, G.zi + 0.68); ponVidrio(T, G, G.vidrio, m, o); return o; }
      if (G.F.claro != null) ponRelieve(T, G.F, o, 0, altoFranja(G.F), z + 0.05);
      pieza(T, G.cara, m.fr, o, G.cx, G.cy, z); pieza(T, G.cara, m.ba, o, G.cx, G.cy, -z).rotation.y = Math.PI; pieza(T, G.lomo, m.lo, o);
      return o;
    },
    // Devuelve { o, abre(0-1), suelo (z donde apoya el disco) }. El lomo gira sobre el fondo y la tapa sobre el lomo.
    abierta(T, p, m) {
      if (m.G.vidrio) {
        const G = abiertaCd(T, m.G), { W, D } = G.F, z = D / 2, o = new T.Group(), b = new T.Group(), px = -W / 2 + 1, pz = z - 1, papel = new T.MeshStandardMaterial({ color: 0xe8e6e0 });
        pieza(T, G.fondo, m.pl, o); pieza(T, G.dorso, m.ba, o, 0, G.cy, -z + 0.3).rotation.y = Math.PI; lomosCd(T, G, m, o); b.position.set(px, 0, pz); o.add(b);
        ponVidrio(T, G, G.tapa, m, b).position.set(-px, 0, -pz); pieza(T, new T.BoxGeometry(G.pw, G.ph, 1.4), [papel, papel, papel, papel, m.fr, papel], b, G.cx - px, G.cy, z - 2.2 - pz);
        const dentro = pieza(T, G.cara, new T.MeshStandardMaterial({ map: m.fr.map, roughness: 0.5 }), b, G.cx - px, G.cy, z - 3 - pz); dentro.rotation.y = Math.PI;
        return { o, abre: (k) => { b.rotation.y = -k * 2.55; }, suelo: G.suelo + 2, cx: G.F.cx };
      }
      const G = abierta(T, m.G), { W, H, D } = G.F, z = D / 2, px = -W / 2 + 0.7, pz = z - 0.7, o = new T.Group(), a = new T.Group(), b = new T.Group();
      pieza(T, G.fondo, m.pl, o); pieza(T, G.cara, m.ba, o, G.cx, G.cy, -z - 0.12).rotation.y = Math.PI;
      a.position.set(px, 0, -pz); o.add(a); pieza(T, G.tira, m.pl, a, -px, 0, pz); pieza(T, G.lomo, m.lo, a, -px, 0, pz);
      if (G.F.claro != null) ponRelieve(T, G.F, b, -px, altoFranja(G.F), z + 0.17 - pz);
      b.position.set(0, 0, 2 * pz); a.add(b); pieza(T, G.tapa, m.pl, b, -px, 0, -pz); pieza(T, G.cara, m.fr, b, G.cx - px, G.cy, z + 0.12 - pz);
      const papel = new T.MeshStandardMaterial({ color: 0xe8e6e0 }), mw = W * 0.88, mh = Math.min(H * 0.93, G.ph), man = pieza(T, new T.BoxGeometry(mw, mh, 1.6), [papel, papel, papel, papel, new T.MeshStandardMaterial({ map: m.fr.map, roughness: 0.5 }), papel], b, W / 2 - 4.6 - mw / 2 - px, G.cy, z - E - 1 - pz); man.rotation.y = Math.PI;
      return { o, abre: (k) => { a.rotation.y = -k * 1.27; b.rotation.y = -k * 1.28; }, suelo: -z + E + 2, cx: 0 };
    },
  };
})();
