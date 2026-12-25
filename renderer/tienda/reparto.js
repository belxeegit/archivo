// Qué juegos van en cada estante. Un estante enseña una tanda: la primera, los más conocidos; las demás, el archivo entero por orden
// alfabético. Los que tienen portada van de frente y los que no, de canto. Todo sale de las medidas, sin cargar ni una imagen.
const K = 1.6, HOJA = 2048; // píxeles por milímetro y ancho de la lámina
const pila = (p) => p === 'snes' || p === 'n64'; // cajas apaisadas: de canto van tumbadas, en montones
const az = (i) => { const x = Math.sin(i * 91.7 + 3.1) * 43758.5; return x - Math.floor(x); };

// L: [{ W, H, D, land, tiene }], ya en su orden. Devuelve dónde va cada una ([juego, balda, x, y] en mm) y cuántas no han cabido.
function coloca(b, L, famosos) {
  const iw = (b.w - 0.05) * 1000, ojo = b.gon ? 1000 : 1420, caras = b.t.map((t, i) => [t, i]).filter(([t]) => !t.sp).map(([, i]) => i), hueco = (b.t[2].y - b.t[1].y) * 1000 - 22, sp = b.t.findIndex((t) => t.sp), alto = (b.t[1].y - b.t[0].y) * 1000 - 30, pos = [];
  const orden = famosos ? caras.sort((x, y) => Math.abs(b.t[x].y * 1000 + 90 - ojo) - Math.abs(b.t[y].y * 1000 + 90 - ojo)) : caras.sort((x, y) => b.t[y].y - b.t[x].y);
  // Primero las que tienen portada; si sobran huecos, también las que no.
  const llena = (cola, pon) => { const fuera = []; let f = 0, w = 0, fila = []; const cierra = () => { if (pon && fila.length) pon(orden[f], fila); f++; w = 0; fila = []; };
    for (const i of cola) { const q = L[i]; if (q.H * 0.99 > hueco || q.W > iw || f >= orden.length) { fuera.push(i); continue; } if (w + q.W + 13 > iw) { cierra(); if (f >= orden.length) { fuera.push(i); continue; } } fila.push(i); w += q.W + 13; } cierra(); return fuera; };
  const con = [], sin = []; L.forEach((q, i) => (q.tiene ? con : sin).push(i));
  let fuera = new Set(llena([...con, ...sin])); const dentro = L.map((_, i) => i).filter((i) => !fuera.has(i));
  fuera = new Set([...fuera, ...llena(dentro, (t, fila) => { const sob = (iw - fila.reduce((n, i) => n + L[i].W, 0)) / Math.max(1, fila.length); let x = -iw / 2 + sob / 2; if (famosos) fila = fila.map((i) => [az(i + t), i]).sort((p, q) => p[0] - q[0]).map((q) => q[1]); if (sob > 90) { x += (sob - 90) * fila.length / 2; } const s = Math.min(sob, 90); for (const i of fila) { pos.push([i, t, x + L[i].W / 2, 0]); x += L[i].W + s; } })]);
  const resto = [...fuera].sort((x, y) => x - y); let sobran = 0; const delante = pos.map((q) => q[0]);
  if (pila(b.p)) {
    const paso = b.p === 'snes' ? 178 : 190, copias = resto.length ? [...resto, ...resto, ...resto] : delante; let x = -iw / 2, k = 0, m = 0;
    while (k < copias.length) { let w = Math.max(paso, ...copias.slice(k, k + 1).map((i) => (L[i].land ? L[i].W : L[i].H))) + 12; if (x + w > iw / 2) break; let y = 0; const top = alto - Math.floor(az(m + L.length) * 3) * 31; while (k < copias.length && y + L[copias[k]].D + 0.5 < top) { pos.push([copias[k], sp, x + w / 2 + (az(k) - 0.5) * 8, y]); y += L[copias[k]].D + 0.6; k++; } x += w; m++; }
    sobran = Math.max(0, resto.length - k);
  } else {
    const an = resto.reduce((n, i) => n + L[i].D + 0.6, 0), cop = resto.length ? Math.max(1, Math.min(3, Math.round(iw / an))) : 0, cola = [...resto.flatMap((i) => Array(cop).fill(i))]; for (const i of [...delante, ...delante]) cola.push(i); const caben = new Set(); let x = -iw / 2, k = 0;
    for (const i of cola) { const d = L[i].D + 0.6 + (az(k++) < 0.03 ? 9 : 0); if ((L[i].land ? L[i].W : L[i].H) > alto) { caben.add(i); continue; } if (x + d > iw / 2) break; pos.push([i, sp, x + L[i].D / 2, 0]); caben.add(i); x += d; }
    sobran = resto.filter((i) => !caben.has(i)).length;
  }
  return { pos, sobran };
}

// Dónde cae cada portada y cada lomo en la lámina.
function lamina(L, pos, sp) {
  const f = new Set(pos.filter((q) => q[1] !== sp).map((q) => q[0])), todas = new Set(pos.map((q) => q[0])), R = [], n = (v) => Math.max(8, Math.round(v * K));
  for (const i of todas) { const q = L[i]; if (f.has(i)) R.push([i, 'f', n(q.W), n(q.H)]); R.push(q.land ? [i, 's', n(q.W), n(q.D)] : [i, 's', n(q.D), n(q.H)]); }
  R.sort((a, b) => b[3] - a[3] || b[2] - a[2]); let x = 2, y = 2, fh = 0; const cel = {};
  for (const [i, k, w, h] of R) { if (x + w + 4 > HOJA) { x = 2; y += fh + 4; fh = 0; } (cel[i] = cel[i] || {})[k] = [x, y, w, h]; x += w + 4; fh = Math.max(fh, h); }
  return { cel, tam: [HOJA, Math.ceil((y + fh + 4) / 8) * 8] };
}

// Los juegos de una consola en tandas. juegos: [{ g, n (nombre para ordenar), W, H, D, land, tiene, fama }].
export function tandas(b, juegos) {
  const T = [], hace = (L, famosos) => { // cuántos caben seguidos
    let n = Math.min(L.length, 420), r; for (let k = 0; k < 12; k++) { r = coloca(b, L.slice(0, n), famosos); if (!r.sobran) break; n = Math.max(1, n - r.sobran); } return { L: L.slice(0, n), pos: r.pos, famosos };
  };
  const orden = juegos.slice().sort((x, y) => (x.n < y.n ? -1 : x.n > y.n ? 1 : 0)); let i = 0; const abc = []; while (i < orden.length) { const t = hace(orden.slice(i, i + 420)); abc.push(t); i += t.L.length; }
  // La primera tanda: los más conocidos, con cuatro de una misma saga como mucho.
  if (abc.length > 1) { const vistos = new Set(); let top = juegos.filter((q) => q.tiene && q.fama > 0).sort((x, y) => y.fama - x.fama).filter((q) => !vistos.has(q.n) && vistos.add(q.n)); const saga = new Map(), otras = []; top = [...top.filter((q) => { const k = q.n.replace(/^(the|super|new) /, '').split(/[^a-z0-9]/)[0], n = (saga.get(k) || 0) + 1; saga.set(k, n); return n <= 4 || (otras.push(q), false); }), ...otras].slice(0, 420); if (top.length > 30) T.push(hace(top, true)); }
  T.push(...abc); if (!T.length) T.push({ L: [], pos: [] });
  const sp = b.t.findIndex((t) => t.sp), dos = (q) => (/^[a-z]/.test(q.n) ? q.n.slice(0, 2).trim().replace(/^./, (c) => c.toUpperCase()) : /^\d/.test(q.n) ? '0-9' : '#');
  for (const t of T) { t.lamina = () => (t._l = t._l || lamina(t.L, t.pos, sp)); const a = t.L[0], z = t.L[t.L.length - 1]; t.rotulo = t.famosos ? 'Los más conocidos' : !a ? '' : abc.length === 1 ? 'Todos' : dos(a) === dos(z) ? dos(a) : `${dos(a)} – ${dos(z)}`; }
  return T;
}
export { pila };
