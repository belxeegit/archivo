// relicario 5.11.0 — Las cuentas de la luz suave del setup (luz.js), en su propio hilo para no parar el dibujo.
// El cuarto se parte en cubitos de 4 cm. De cada uno pegado a algo se miran 80 direcciones: cuánto hueco ve (sombra suave) y qué luz le
// devuelven las cosas que tiene cerca (el color del mueble en la pared, el sol del suelo que sube…).
const DIRS = [], N = 80; for (let i = 0; i < N; i++) { const y = 1 - (2 * (i + 0.5)) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963; DIRS.push([Math.cos(a) * r, y, Math.sin(a) * r]); }

onmessage = ({ data: q }) => {
  const t0 = performance.now(), { dim: [X, Y, Z], org, lado: U, pts, cols, luces, caja, amb, n, techo } = q, XY = X * Y, T = XY * Z, AL = 24; // AL: hasta dónde llega la sombra suave, en cubitos
  const occ = new Uint8Array(T), ar = new Float32Array(T), ag = new Float32Array(T), ab = new Float32Array(T), nu = new Uint16Array(T); // occ: 1 cosa, 2 pared o suelo
  const de = (x, y, z) => x + y * X + z * XY;
  // Paredes y suelo: lo que queda fuera de la caja del cuarto.
  const [x0, x1, y0, zf] = caja.lim, { pared, suelo, alfombra, hueco } = caja;
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
    const px = org[0] + (x + 0.5) * U, py = org[1] + (y + 0.5) * U, pz = org[2] + (z + 0.5) * U, i = de(x, y, z); let c = null;
    if (py < y0) c = alfombra && px > alfombra.x0 && px < alfombra.x1 && pz > alfombra.z0 && pz < alfombra.z1 ? alfombra.c : suelo; else if (px < x0 || px > x1 || pz < zf) { if (hueco && (px < x0) === (hueco.s < 0) && pz >= zf && pz > hueco.z0 && pz < hueco.z1 && py > hueco.y0 && py < hueco.y1) continue; c = pared; }
    if (c) { occ[i] = 2; ar[i] = c[0]; ag[i] = c[1]; ab[i] = c[2]; nu[i] = 1; }
  }
  for (let i = 0, k = 0; i < pts.length; i += 3, k += 3) {
    const x = Math.floor((pts[i] - org[0]) / U), y = Math.floor((pts[i + 1] - org[1]) / U), z = Math.floor((pts[i + 2] - org[2]) / U); if (x < 0 || y < 0 || z < 0 || x >= X || y >= Y || z >= Z) continue; const j = de(x, y, z); if (occ[j] === 2) continue;
    occ[j] = 1; if (nu[j] < 60000) { ar[j] += cols[k] / 255; ag[j] += cols[k + 1] / 255; ab[j] += cols[k + 2] / 255; nu[j]++; }
  }
  // La luz que le da a cada cubito ocupado, con su sombra. De ahí sale la que rebota.
  const lr = new Float32Array(T), lg = new Float32Array(T), lb = new Float32Array(T), ld = new Float32Array(T * 3); // ld: de dónde le viene; una balda con sol encima no alumbra por debajo
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
    const i = de(x, y, z); if (!occ[i]) continue; if (occ[i] === 2) { // de las paredes, solo la cara que da al cuarto
      if (!((x + 1 < X && occ[i + 1] !== 2) || (x && occ[i - 1] !== 2) || (y + 1 < Y && occ[i + X] !== 2) || (z + 1 < Z && occ[i + XY] !== 2))) continue; }
    const k = 1 / nu[i], px = org[0] + (x + 0.5) * U, py = org[1] + (y + 0.5) * U, pz = org[2] + (z + 0.5) * U; let er = amb[0], eg = amb[1], eb = amb[2], ew = (er + eg + eb) / 3, ex = 0, ey = 0, ez = 0;
    for (const l of luces) { if (l.horno && !l.area) continue;
      let dx, dy, dz, d = 1e5, f = 1; if (l.dir) { [dx, dy, dz] = l.dir; } else { dx = l.p[0] - px; dy = l.p[1] - py; dz = l.p[2] - pz; d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d; }
      if (l.cono) { const c = -(dx * l.eje[0] + dy * l.eje[1] + dz * l.eje[2]); if (c < l.cono) continue; }
      if (l.cae) f = Math.pow(Math.max(d, 60), -l.cae) * (l.lejos ? Math.max(0, 1 - (d / l.lejos) ** 4) ** 2 : 1); if (f * l.f < 0.004) continue;
      if (occ[i] === 2) { const c = py < y0 ? dy : px < x0 ? dx : px > x1 ? -dx : dz; if (c <= 0) continue; f *= c; } else f *= 0.55;
      if (l.hueco && hueco) { const w = hueco.s < 0 ? x0 : x1, t = (w - px) / dx; if (t > 0) { const hy = py + dy * t, hz = pz + dz * t; if (hy < hueco.y0 || hy > hueco.y1 || hz < hueco.z0 || hz > hueco.z1) continue; } }
      if (l.sombra) { // del cubito a la luz; lo que toca a la propia lámpara no cuenta
        let a = x + 0.5 + dx * 1.8, b = y + 0.5 + dy * 1.8, c = z + 0.5 + dz * 1.8, t = 1.8, tope = Math.min(130, d / U - 3), da = false;
        for (; t < tope; t++) { a += dx; b += dy; c += dz; if (a < 0 || b < 0 || c < 0 || a >= X || b >= Y || c >= Z) break; if (occ[de(a | 0, b | 0, c | 0)] === 1) { da = true; break; } } if (da) continue;
      }
      er += l.c[0] * l.f * f; eg += l.c[1] * l.f * f; eb += l.c[2] * l.f * f; { const w = (l.c[0] + l.c[1] + l.c[2]) / 3 * l.f * f; ew += w; ex += w * dx; ey += w * dy; ez += w * dz; }
    }
    lr[i] = ar[i] * k * er; lg[i] = ag[i] * k * eg; lb[i] = ab[i] * k * eb; if (occ[i] === 1 && ew > 0) { ld[i * 3] = ex / ew; ld[i * 3 + 1] = ey / ew; ld[i * 3 + 2] = ez / ew; }
  }
  // Qué cubitos hacen falta: los libres a dos pasos de algo, y uno de cada cuatro en el aire.
  const a0 = new Float32Array(T).fill(-1), v = new Float32Array(T * 3), g = new Float32Array(T * 3), gd = new Float32Array(T * 3);
  const cerca = new Uint8Array(T); for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) if (occ[de(x, y, z)]) for (let c = Math.max(0, z - 2); c <= Math.min(Z - 1, z + 2); c++) for (let b = Math.max(0, y - 2); b <= Math.min(Y - 1, y + 2); b++) for (let a = Math.max(0, x - 2); a <= Math.min(X - 1, x + 2); a++) cerca[de(a, b, c)] = 1;
  const P = [1, 1, 1, 1, 1, 1, 1, 1, 1.25, 1.5, 1.5, 2, 2, 2, 2.5, 3, 3, 3, 4, 4, 5, 5, 6, 6, 6, 7, 7, 8, 8, 9]; // pasos cada vez más largos
  const FUE = 3, GI = 2.8, hornos = luces.filter((l) => l.horno); // FUE: de frente, el material suma tres veces lo guardado; GI: lo que se realza el rebote
  // 5.18.0: por la parte alta de las paredes, una bombilla o una lámpara lejana solo la pilla alguna de las 80 direcciones y dejaba manchas de color. Ahí ninguna puede pesar mucho más que el resto. De 1 a 1,3 m sobre la mesa entra poco a poco; más abajo no cambia nada.
  const RL = new Float32Array(N * 3), RW = new Float32Array(N);
  function mira(x, y, z) {
    const alto = Math.max(0, Math.min(1, (org[1] + (y + 0.5) * U - 1000) / 300)); let nd = 0;
    const i = de(x, y, z); let s0 = 0, sx = 0, sy = 0, sz = 0, r = 0, gg = 0, b = 0, wx = 0, wy = 0, wz = 0, w0 = 0;
    for (const [dx, dy, dz] of DIRS) {
      let a = x + 0.5, c = y + 0.5, e = z + 0.5, t = 0, vis = 1; for (const p of P) { a += dx * p; c += dy * p; e += dz * p; t += p; if (a < 0 || c < 0 || e < 0 || a >= X || c >= Y || e >= Z) break; const j = de(a | 0, c | 0, e | 0); if (occ[j]) { vis = t >= AL ? 1 : t / AL; const cara = Math.max(0, Math.min(1.5, 1 - 1.5 * (dx * ld[j * 3] + dy * ld[j * 3 + 1] + dz * ld[j * 3 + 2]))), R = lr[j] * cara, G2 = lg[j] * cara, B = lb[j] * cara, w = (R + G2 + B) / 3; r += R * GI; gg += G2 * GI; b += B * GI; w0 += w * GI; wx += w * GI * dx; wy += w * GI * dy; wz += w * GI * dz; if (alto) { RL[nd * 3] = R; RL[nd * 3 + 1] = G2; RL[nd * 3 + 2] = B; RW[nd++] = w; } break; } }
      s0 += vis; sx += vis * dx; sy += vis * dy; sz += vis * dz;
    }
    if (nd > 8) { const o = RW.slice(0, nd).sort(), tope = o[nd >> 1] * 1.6 + 1e-4; for (let i = 0; i < nd; i++) if (RW[i] > tope) { const k = (1 - tope / RW[i]) * alto * GI; r -= RL[i * 3] * k; gg -= RL[i * 3 + 1] * k; b -= RL[i * 3 + 2] * k; } }
    for (const l of hornos) for (const u of l.area || [null]) { // lo que entra por la ventana y el relleno: directo, con su sombra blanda
      let dx, dy, dz, d = 1e5, f = l.f / FUE; if (u) { const px = org[0] + (x + 0.5) * U, py = org[1] + (y + 0.5) * U, pz = org[2] + (z + 0.5) * U; dx = u[0] - px; dy = u[1] - py; dz = u[2] - pz; d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d; f *= Math.pow(Math.max(d, 300), -1.2) * Math.sqrt(Math.abs(dx)) * Math.min(1, Math.abs(u[0] - px) / 260) / l.area.length; } else [dx, dy, dz] = l.dir;
      let a = x + 0.5 + dx * 1.2, c = y + 0.5 + dy * 1.2, e = z + 0.5 + dz * 1.2, da = false; const tope = Math.min(110, d / U - 2), p = 1.3; for (let t = 1.2; t < tope; t += p) { if (a < 0 || c < 0 || e < 0 || a >= X || c >= Y || e >= Z) break; if (occ[de(a | 0, c | 0, e | 0)] === 1) { da = true; break; } a += dx * p; c += dy * p; e += dz * p; }
      if (da) continue; f *= N; const R = l.c[0] * f, G2 = l.c[1] * f, B = l.c[2] * f, w = (R + G2 + B) / 3; r += R; gg += G2; b += B; w0 += w; wx += w * dx; wy += w * dy; wz += w * dz;
    }
    a0[i] = s0 / N; const k = i * 3; v[k] = sx / N; v[k + 1] = sy / N; v[k + 2] = sz / N; g[k] = r / N; g[k + 1] = gg / N; g[k + 2] = b / N; const q0 = w0 || 1; gd[k] = wx / q0; gd[k + 1] = wy / q0; gd[k + 2] = wz / q0;
  }
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { const i = de(x, y, z); if (!occ[i] && (cerca[i] || !((x | y | z) & 3))) mira(x, y, z); }
  // Un repaso entre vecinos libres, que con 80 direcciones quedan aguas.
  { const ok = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < X && y < Y && z < Z && a0[de(x, y, z)] >= 0 && cerca[de(x, y, z)], capas = [[a0, 1], [v, 3], [g, 3], [gd, 3]], ejes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (const [ex, ey, ez] of ejes) for (const [c, m] of capas) { const s = c.slice(); for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { if (!ok(x, y, z)) continue; const i = de(x, y, z), d = ex + ey * X + ez * XY; for (let k = 0; k < m; k++) { let w = 2, h = 2 * s[i * m + k]; for (const q of [1, 2]) { if (!ok(x + ex * q, y + ey * q, z + ez * q)) break; w += 1.5 / q; h += s[(i + d * q) * m + k] * 1.5 / q; } for (const q of [1, 2]) { if (!ok(x - ex * q, y - ey * q, z - ez * q)) break; w += 1.5 / q; h += s[(i - d * q) * m + k] * 1.5 / q; } c[i * m + k] = h / w; } } } }
  // Cerca del techo, en vez del bloque, la mezcla de los ocho que lo rodean: el techo es liso y se notarían los cuadros.
  const fin4 = (x, M) => Math.min(x, (M - 1) & ~3); function suave(x, y, z, i, m) { // m: cuánto; pegado a una pared entra poco a poco, para que no se note un escalón
   
    let W = 0, s = 0; const h = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (let q = 0; q < 8; q++) { const w = (q & 1 ? (x & 3) / 4 : 1 - (x & 3) / 4) * (q & 2 ? (y & 3) / 4 : 1 - (y & 3) / 4) * (q & 4 ? (z & 3) / 4 : 1 - (z & 3) / 4); if (!w) continue; const j = de(fin4((x & ~3) + (q & 1 ? 4 : 0), X), fin4((y & ~3) + (q & 2 ? 4 : 0), Y), fin4((z & ~3) + (q & 4 ? 4 : 0), Z)); if (a0[j] < 0 || occ[j]) continue; W += w; s += w * a0[j]; for (let k = 0; k < 3; k++) { h[k] += w * v[j * 3 + k]; h[3 + k] += w * g[j * 3 + k]; h[6 + k] += w * gd[j * 3 + k]; } }
    if (!W) { a0[i] = 1; return; } a0[i] = 1 + (s / W - 1) * m; for (let k = 0; k < 3; k++) { v[i * 3 + k] = h[k] / W * m; g[i * 3 + k] = h[3 + k] / W * m; gd[i * 3 + k] = h[6 + k] / W * m; }
  }
  // Los del aire toman el del bloque de 4; los ocupados, la media de los libres que tienen al lado, para que el filtro no traiga negro.
  for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { const i = de(x, y, z); if (occ[i] || a0[i] >= 0) continue; let j = de(x & ~3, y & ~3, z & ~3); const ar2 = org[1] + y * U - techo; if (ar2 > (a0[j] < 0 ? -1000 : -420)) { suave(x, y, z, i, a0[j] < 0 ? Math.min(1, (ar2 + 1000) / 700) : 1); continue; } if (a0[j] < 0) { a0[i] = 1; continue; } a0[i] = a0[j]; for (let k = 0; k < 3; k++) { v[i * 3 + k] = v[j * 3 + k]; g[i * 3 + k] = g[j * 3 + k]; gd[i * 3 + k] = gd[j * 3 + k]; } }
  for (let pasada = 0; pasada < 2; pasada++) { const nuevos = []; for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
    const i = de(x, y, z); if (a0[i] >= 0) continue; let m = 0, s = 0; const q3 = new Array(9).fill(0);
    for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const u = x + a, w = y + b, e = z + c; if (u < 0 || w < 0 || e < 0 || u >= X || w >= Y || e >= Z) continue; const j = de(u, w, e); if (a0[j] < 0) continue; m++; s += a0[j]; for (let k = 0; k < 3; k++) { q3[k] += v[j * 3 + k]; q3[3 + k] += g[j * 3 + k]; q3[6 + k] += gd[j * 3 + k]; } }
    if (m) nuevos.push([i, s / m, q3.map((h) => h / m)]); } for (const [i, s, h] of nuevos) { a0[i] = s; for (let k = 0; k < 3; k++) { v[i * 3 + k] = h[k]; g[i * 3 + k] = h[3 + k]; gd[i * 3 + k] = h[6 + k]; } } }
  // Tres pisos en una sola textura: el hueco que ve (media y hacia dónde), la luz que rebota y de dónde viene.
  const mu = []; for (let i = 0; i < T; i += 7) if (a0[i] >= 0) mu.push(Math.max(g[i * 3], g[i * 3 + 1], g[i * 3 + 2])); mu.sort((a, b) => a - b); const tope = Math.max(0.02, (mu[Math.floor(mu.length * 0.995)] || 0) * 1.3); // lo de al lado de una bombilla se corta
  const s = new Uint8Array(T * 12), b8 = (h) => Math.max(0, Math.min(255, Math.round(h * 255)));
  for (let i = 0; i < T; i++) { const k = i * 3, o = i * 4, h = a0[i] < 0 ? 0.5 : a0[i]; s[o + 3] = b8(h); for (let j = 0; j < 3; j++) { s[o + j] = b8(v[k + j] + 0.5); s[T * 4 + o + j] = b8(Math.sqrt(g[k + j] / tope)); s[T * 8 + o + j] = b8(gd[k + j] * 0.5 + 0.5); } s[T * 4 + o + 3] = s[T * 8 + o + 3] = 255; }
  postMessage({ n, dim: q.dim, s, tope, ms: Math.round(performance.now() - t0) }, [s.buffer]);
};
