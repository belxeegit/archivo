// Por dónde se puede andar: los muebles son rectángulos y el camino entre dos puntos se busca en una cuadrícula.
export function suelo(plano) {
  const O = []; const { X, Z } = plano, R = 0.27;
  for (const b of plano.bays) { if (b.gon) continue; const h = b.w / 2, d = 0.37; if (b.rot === 0) O.push([b.x - h, b.z, b.x + h, b.z + d]); else if (b.rot > 0) O.push([b.x, b.z - h, b.x + d, b.z + h]); else O.push([b.x - d, b.z - h, b.x, b.z + h]); }
  for (const x of [-1.38, 1.38]) O.push([x - 0.44, -3.09, x + 0.44, -0.4]);
  O.push([2.18, 2.88, 2.8, 4.62], [X - 0.4, 3.4, X, 4.45], [-4.4, 2.48, -2.62, 3.0], [-4.05, 4.1, -1.95, 5.1], [-1.75, 4.35, -0.98, 5.2], [2.1, 2.3, 2.66, 2.8], [3.1, 3.4, 3.7, 4.0]);
  const libre = (x, z, r = R) => Math.abs(x) < X - r && Math.abs(z) < Z - r && !O.some((o) => { const dx = x - Math.max(o[0], Math.min(o[2], x)), dz = z - Math.max(o[1], Math.min(o[3], z)); return dx * dx + dz * dz < r * r; });
  // Empuja hacia fuera de los muebles: así se resbala por ellos en vez de quedarse clavado.
  function choca(p) {
    p.x = Math.max(-X + R, Math.min(X - R, p.x)); p.z = Math.max(-Z + R, Math.min(Z - R, p.z));
    for (let k = 0; k < 2; k++) for (const o of O) { const cx = Math.max(o[0], Math.min(o[2], p.x)), cz = Math.max(o[1], Math.min(o[3], p.z)), dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz); if (d < R) { if (d > 1e-5) { p.x = cx + (dx / d) * R; p.z = cz + (dz / d) * R; } else { const s = [[p.x - o[0], -1, 0], [o[2] - p.x, 1, 0], [p.z - o[1], 0, -1], [o[3] - p.z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; p.x += s[1] * (s[0] + R); p.z += s[2] * (s[0] + R); } } }
  }
  const S = 0.15, nx = Math.ceil((2 * X) / S), nz = Math.ceil((2 * Z) / S), ab = new Uint8Array(nx * nz), P = (i, j) => [-X + (i + 0.5) * S, -Z + (j + 0.5) * S]; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) ab[j * nx + i] = libre(...P(i, j), R + 0.02) ? 1 : 0;
  const cel = (x, z) => { let m = null; const a = Math.floor((x + X) / S), b = Math.floor((z + Z) / S); for (let r = 0; r < 14 && !m; r++) for (let j = b - r; j <= b + r; j++) for (let i = a - r; i <= a + r; i++) if (i >= 0 && j >= 0 && i < nx && j < nz && ab[j * nx + i]) { const [px, pz] = P(i, j), d = Math.hypot(px - x, pz - z); if (!m || d < m[0]) m = [d, j * nx + i]; } return m && m[1]; };
  const recta = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / 0.06); for (let i = 1; i < n; i++) if (!libre(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, R + 0.005)) return false; return true; };
  function camino(a, b) {
    if (recta(a, b)) return [a, b]; const s = cel(...a), f = cel(...b); if (s == null || f == null) return [a, b]; const D = new Float32Array(nx * nz).fill(1e9), de = new Int32Array(nx * nz).fill(-1), Q = [[0, s]]; D[s] = 0;
    while (Q.length) { let k = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[k][0]) k = i; const [, u] = Q.splice(k, 1)[0]; if (u === f) break; const ui = u % nx, uj = (u / nx) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const i = ui + di, j = uj + dj, v = j * nx + i; if (i < 0 || j < 0 || i >= nx || j >= nz || !ab[v] || !ab[uj * nx + i] || !ab[j * nx + ui]) continue; const d = D[u] + Math.hypot(di, dj); if (d < D[v] - 1e-6) { D[v] = d; de[v] = u; const [px, pz] = P(i, j), [fx, fz] = P(f % nx, (f / nx) | 0); Q.push([d + Math.hypot(px - fx, pz - fz) / S, v]); } } }
    const L = [b]; for (let u = f; u >= 0 && u !== s; u = de[u]) L.push(P(u % nx, (u / nx) | 0)); L.push(a); L.reverse(); const o = [a]; let i = 0; while (i < L.length - 1) { let j = L.length - 1; while (j > i + 1 && !recta(L[i], L[j])) j--; o.push(L[j]); i = j; } return o;
  }
  return { libre, choca, camino };
}
