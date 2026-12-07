// relicario — «huella» de una carátula para reconocerla en una foto del móvil (escáner, 1.1).
//
// Una huella es un resumen diminuto de la imagen: la carátula se divide en 16×16 casillas y de cada una se guarda
// la luz (normalizada, así da igual si la foto sale oscura o clara) y, en 8×8, el color. Son 384 números (bytes).
// Dos fotos de la misma caja dan huellas muy parecidas aunque una sea un escaneo y la otra una foto con el móvil.
//
// Este archivo no depende de Electron: lo usan main.js (escaner.js) y tools/huellas/ (genera las huellas de serie).
// Las imágenes llegan ya decodificadas como { width, height, data, bgra } (data: RGBA o, si bgra, BGRA, 4 bytes/píxel).
'use strict';

const G = 16;            // casillas por lado para la luz
const C = 8;             // casillas por lado para el color
const DY = G * G;        // 256
const D = DY + 2 * C * C; // 384 bytes por huella
const MAXSIDE = 512;     // antes de nada, la imagen se reduce a ≤ 512 px por lado (media de bloques)

// Reduce la imagen por un factor entero (media de cada bloque) y devuelve RGB en coma flotante.
function prep(img) {
  const { width: W, height: H, data } = img;
  const f = Math.max(1, Math.ceil(Math.max(W, H) / MAXSIDE));
  const w = Math.max(1, Math.floor(W / f)), h = Math.max(1, Math.floor(H / f));
  const out = new Float32Array(w * h * 3);
  const r0 = img.bgra ? 2 : 0, b0 = img.bgra ? 0 : 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y * f, ye = yy + f; yy < ye; yy++) {
        let i = (yy * W + x * f) * 4;
        for (let k = 0; k < f; k++, i += 4) {
          const a = data[i + 3];
          // Lo transparente cuenta como negro (las cajas de libretro a veces tienen esquinas transparentes).
          if (a === 255) { r += data[i + r0]; g += data[i + 1]; b += data[i + b0]; } else if (a) { const t = a / 255; r += data[i + r0] * t; g += data[i + 1] * t; b += data[i + b0] * t; }
          n++;
        }
      }
      const o = (y * w + x) * 3;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
    }
  }
  return { w, h, px: out };
}

// Imagen integral (sumas acumuladas) para sacar la media de cualquier rectángulo al momento.
function integral(p) {
  const { w, h, px } = p, W1 = w + 1;
  const s = new Float64Array(W1 * (h + 1) * 3);
  for (let y = 0; y < h; y++) {
    let ar = 0, ag = 0, ab = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      ar += px[i]; ag += px[i + 1]; ab += px[i + 2];
      const o = ((y + 1) * W1 + x + 1) * 3, u = (y * W1 + x + 1) * 3;
      s[o] = s[u] + ar; s[o + 1] = s[u + 1] + ag; s[o + 2] = s[u + 2] + ab;
    }
  }
  return { w, h, s };
}

// Media RGB del rectángulo [x0,x1)×[y0,y1) en coordenadas de la imagen reducida (con decimales: se interpola).
function rectMean(I, x0, y0, x1, y1, out) {
  const { w, h, s } = I, W1 = w + 1;
  const at = (x, y, c) => {
    // suma hasta (x,y) con x,y fraccionarios: interpolación bilineal de la integral
    x = Math.max(0, Math.min(w, x)); y = Math.max(0, Math.min(h, y));
    const xi = Math.min(w - 1, Math.floor(x)), yi = Math.min(h - 1, Math.floor(y)), fx = x - xi, fy = y - yi;
    const a = s[(yi * W1 + xi) * 3 + c], b = s[(yi * W1 + xi + 1) * 3 + c];
    const d = s[((yi + 1) * W1 + xi) * 3 + c], e = s[((yi + 1) * W1 + xi + 1) * 3 + c];
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + d * (1 - fx) * fy + e * fx * fy;
  };
  const area = Math.max(1e-6, (x1 - x0) * (y1 - y0));
  for (let c = 0; c < 3; c++) out[c] = (at(x1, y1, c) - at(x0, y1, c) - at(x1, y0, c) + at(x0, y0, c)) / area;
  return out;
}

const clamp8 = (v) => (v > 127 ? 127 : v < -127 ? -127 : Math.round(v));

// Huella de un rectángulo de la imagen integral (por defecto, la imagen entera). Devuelve Int8Array(384).
function describeRect(I, rect) {
  const r = rect || { x: 0, y: 0, w: I.w, h: I.h };
  const Y = new Float32Array(DY), Cb = new Float32Array(DY), Cr = new Float32Array(DY), m = [0, 0, 0];
  const cw = r.w / G, ch = r.h / G;
  let sum = 0;
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
    rectMean(I, r.x + gx * cw, r.y + gy * ch, r.x + (gx + 1) * cw, r.y + (gy + 1) * ch, m);
    const k = gy * G + gx, y = 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2];
    Y[k] = y; Cb[k] = m[2] - y; Cr[k] = m[0] - y; sum += y;
  }
  const mean = sum / DY;
  let v = 0; for (let k = 0; k < DY; k++) v += (Y[k] - mean) ** 2;
  const sd = Math.sqrt(v / DY) + 8;
  const out = new Int8Array(D);
  for (let k = 0; k < DY; k++) out[k] = clamp8(((Y[k] - mean) / sd) * 40);
  const q = G / C;
  for (let cy = 0; cy < C; cy++) for (let cx = 0; cx < C; cx++) {
    let b = 0, rr = 0;
    for (let yy = 0; yy < q; yy++) for (let xx = 0; xx < q; xx++) { const k = (cy * q + yy) * G + cx * q + xx; b += Cb[k]; rr += Cr[k]; }
    out[DY + cy * C + cx] = clamp8(b / (q * q) / 2);
    out[DY + C * C + cy * C + cx] = clamp8(rr / (q * q) / 2);
  }
  return out;
}

// Huella de una carátula entera (para el índice). Devuelve { h: Int8Array(384), ar: ancho/alto }.
function describe(img) {
  const I = integral(prep(img));
  return { h: describeRect(I), ar: img.width / img.height };
}

// Peso del color frente a la luz al comparar.
const CHROMA_W = 0.6;
// Distancia entre dos huellas (a en un Int8Array grande desde ao; b desde bo). Cuanto menor, más parecidas.
function distance(a, ao, b, bo, limit = Infinity) {
  let d = 0;
  for (let k = 0; k < DY; k++) { const t = a[ao + k] - b[bo + k]; d += t * t; }
  if (d > limit) return d;
  let c = 0;
  for (let k = DY; k < D; k++) { const t = a[ao + k] - b[bo + k]; c += t * t; }
  return d + CHROMA_W * c;
}
// Versión rápida y gruesa (8×8 de luz) para descartar.
function coarse(h, o = 0) {
  const out = new Float32Array(64);
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) out[(y >> 1) * 8 + (x >> 1)] += h[o + y * G + x] / 4;
  return out;
}

// Recortes que se prueban en la foto: varias proporciones (cajas verticales, cuadradas y apaisadas), tamaños y un poco
// de desplazamiento, porque nunca se encuadra perfecto. Luego, para las mejores candidatas, se afina (refine).
const ASPECTS = [0.64, 0.72, 0.8, 0.9, 1.0, 1.12, 1.26, 1.42, 1.58];
const SCALES = [1, 0.88, 0.76, 0.64, 0.54];
function crops(I) {
  const out = [];
  for (const ar of ASPECTS) {
    let w = I.w, h = w / ar; if (h > I.h) { h = I.h; w = h * ar; }
    for (const s of SCALES) {
      const cw = w * s, chh = h * s, cx = (I.w - cw) / 2, cy = (I.h - chh) / 2;
      // centrado, un poco movido (±9 %) y bastante movido (±18 %, también en diagonal)
      const pos = [[0, 0]];
      if (s < 1) for (const f of [0.09, 0.18]) {
        const dx = Math.min(cx, I.w * f), dy = Math.min(cy, I.h * f);
        pos.push([-dx, 0], [dx, 0], [0, -dy], [0, dy]);
        if (f > 0.1) pos.push([-dx, -dy], [dx, -dy], [-dx, dy], [dx, dy]);
      }
      for (const [ox, oy] of pos) out.push({ ar, x: cx + ox, y: cy + oy, w: cw, h: chh });
    }
  }
  return out;
}
// Afina un recorte para una carátula concreta: con su proporción exacta, moviéndolo y escalándolo poco a poco.
function refine(I, start, ar, ref, ro) {
  const area = start.w * start.h;
  let w = Math.sqrt(area * ar), h = w / ar;
  if (w > I.w) { w = I.w; h = w / ar; } if (h > I.h) { h = I.h; w = h * ar; }
  let cur = { x: start.x + (start.w - w) / 2, y: start.y + (start.h - h) / 2, w, h };
  // el recorte no puede encoger por debajo de la mitad de lo que cabe (si no, cualquier trocito liso «se parece»)
  let maxW = I.w; if (maxW / ar > I.h) maxW = I.h * ar;
  const minW = maxW * 0.5;
  const fit = (r) => {
    const o = { ...r };
    if (o.w < minW) { o.x += (o.w - minW) / 2; o.y += (o.h - minW / ar) / 2; o.w = minW; o.h = minW / ar; }
    if (o.w > I.w) { o.h *= I.w / o.w; o.w = I.w; } if (o.h > I.h) { o.w *= I.h / o.h; o.h = I.h; }
    o.x = Math.max(0, Math.min(I.w - o.w, o.x)); o.y = Math.max(0, Math.min(I.h - o.h, o.y));
    return o;
  };
  cur = fit(cur);
  let best = distance(describeRect(I, cur), 0, ref, ro);
  for (const st of [0.05, 0.025]) {
    for (let it = 0; it < 6; it++) {
      let moved = false;
      const dx = I.w * st, dy = I.h * st, k = 1 + st * 1.6;
      for (const c of [{ x: cur.x - dx }, { x: cur.x + dx }, { y: cur.y - dy }, { y: cur.y + dy },
        { w: cur.w * k, h: cur.h * k, x: cur.x - cur.w * (k - 1) / 2, y: cur.y - cur.h * (k - 1) / 2 },
        { w: cur.w / k, h: cur.h / k, x: cur.x + cur.w * (1 - 1 / k) / 2, y: cur.y + cur.h * (1 - 1 / k) / 2 }]) {
        const r = fit({ ...cur, ...c });
        const d = distance(describeRect(I, r), 0, ref, ro, best);
        if (d < best) { best = d; cur = r; moved = true; }
      }
      if (!moved) break;
    }
  }
  return { dist: best, rect: cur };
}

// Índice: muchas huellas en un solo Int8Array + a qué juego/versión es cada una.
function createIndex() {
  let cap = 1024, n = 0, H = new Int8Array(cap * D), AR = new Float32Array(cap), CO = new Float32Array(cap * 64);
  const keys = [];
  return {
    get size() { return n; },
    keys,
    // La huella n.º i y su proporción (para preparar la copia del móvil).
    vec(i) { return H.subarray(i * D, (i + 1) * D); },
    arOf(i) { return AR[i]; },
    add(key, h, ar) {
      if (n === cap) {
        cap *= 2;
        const H2 = new Int8Array(cap * D); H2.set(H); H = H2;
        const A2 = new Float32Array(cap); A2.set(AR); AR = A2;
        const C2 = new Float32Array(cap * 64); C2.set(CO); CO = C2;
      }
      H.set(h, n * D); AR[n] = ar || 1; CO.set(coarse(h), n * 64); keys.push(key); n++;
    },
    // Busca la foto (ya decodificada). Devuelve [{ key, dist, score }] de mejor a peor, uno por juego.
    search(img, { top = 3, filter = null, keyOf = (k) => k } = {}) {
      const I = integral(prep(img));
      const cs = crops(I).map((c) => { const hd = describeRect(I, c); return { ...c, hd, co: coarse(hd) }; });
      // 1) criba gruesa: para cada carátula, el mejor recorte de proporción parecida
      const best = new Float32Array(n).fill(Infinity), bestC = new Int32Array(n);
      for (let ci = 0; ci < cs.length; ci++) {
        const c = cs[ci], q = c.co, lo = c.ar / 1.14, hi = c.ar * 1.14;
        for (let i = 0; i < n; i++) {
          const ar = AR[i]; if (ar < lo || ar > hi) continue;
          if (filter && !filter(keys[i])) continue;
          let d = 0; const o = i * 64;
          for (let k = 0; k < 64; k++) { const t = q[k] - CO[o + k]; d += t * t; if (d >= best[i]) break; }
          if (d < best[i]) { best[i] = d; bestC[i] = ci; }
        }
      }
      // 2) las 800 más prometedoras: se afina el recorte para cada una y se compara la huella completa
      const order = []; for (let i = 0; i < n; i++) if (best[i] < Infinity) order.push(i);
      order.sort((a, b) => best[a] - best[b]);
      const res = [];
      for (const i of order.slice(0, 800)) {
        const lo = AR[i] / 1.14, hi = AR[i] * 1.14;
        let bd = Infinity, bc = null;
        for (const c of cs) { if (c.ar < lo || c.ar > hi) continue; const d = distance(c.hd, 0, H, i * D, bd); if (d < bd) { bd = d; bc = c; } }
        res.push({ i, dist: bd, c: bc });
      }
      res.sort((a, b) => a.dist - b.dist);
      // las 200 mejores: se afina el recorte con su proporción exacta
      for (const r of res.slice(0, 200)) if (r.c) r.dist = Math.min(r.dist, refine(I, r.c, AR[r.i], H, r.i * D).dist);
      res.sort((a, b) => a.dist - b.dist);
      // uno por juego (las versiones del mismo juego se juntan)
      const out = [], seen = new Set();
      for (const r of res) {
        const key = keys[r.i], g = keyOf(key);
        if (seen.has(g)) continue; seen.add(g);
        // las alternativas, más bajas cuanto más lejos queden de la primera
        const sc = out.length ? Math.round(scoreOf(r.dist) * Math.sqrt(out[0].dist / r.dist)) : scoreOf(r.dist);
        out.push({ key, dist: r.dist, score: Math.max(1, Math.min(out.length ? out[out.length - 1].score : 99, sc)), crop: r.c });
        if (out.length >= top) break;
      }
      return out;
    },
  };
}
// Distancia → «parecido» en %, para enseñarlo en el móvil (aproximado, calibrado con fotos de prueba).
function scoreOf(d) { return Math.max(1, Math.min(99, Math.round(100 / (1 + Math.pow(d / 150000, 2.5))))); }

const API = { D, prep, integral, describe, describeRect, distance, crops, refine, createIndex, scoreOf };
// En el PC (Node) se usa con require; en el móvil (copia ligera, 1.5) se carga en un Worker y queda en self.Huella.
if (typeof module !== 'undefined' && module.exports) module.exports = API; else self.Huella = API;
