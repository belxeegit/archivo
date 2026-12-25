// Las láminas de los estantes, hechas en hilos aparte: baja las portadas y los lomos, y los pega en una sola imagen por estante.
// Se manda primero con todas las cajas lisas (con su pegatina) y se va completando. También hace las caras de la caja que coges.
/* global boxFaces, canvasOf, isChroma, isLight */
function hilo() {
  const paradas = new Map(); let letras = null;
  const lee = async (u, signal) => { if (!u) return null; const r = await fetch(u, { signal }); if (!r.ok) throw new Error(String(r.status)); const b = await createImageBitmap(await r.blob()); b.naturalWidth = b.width; b.naturalHeight = b.height; return b; };
  const oscuro = (c, k) => { const m = /^#?([0-9a-f]{6})/i.exec(c || ''), n = m ? parseInt(m[1], 16) : 0x33363f, f = (v, o) => Math.round(v * (1 - k) + o * k); return `rgb(${f(n >> 16, 14)},${f((n >> 8) & 255, 15)},${f(n & 255, 20)})`; };
  // Reparte un título en líneas que quepan, achicando la letra si hace falta.
  function titulo(x, t, w, h, max) {
    for (let s = max; ; s *= 0.92) {
      x.font = `700 ${s}px Etiqueta, sans-serif`; const L = []; let l = '';
      for (const p of t.split(/\s+/)) { if (l && x.measureText(l + ' ' + p).width > w) { L.push(l); l = p; } else l = l ? l + ' ' + p : p; } L.push(l);
      if (s < 5 || (L.length * s * 1.16 <= h && L.every((q) => x.measureText(q).width <= w))) return [L, s];
    }
  }
  // Un juego sin portada: caja lisa del color de su consola con la pegatina de la tienda, como las de alquiler.
  function lisa(x, X, Y, w, h, g, col) {
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); const gr = x.createLinearGradient(X, Y, X + w, Y + h); gr.addColorStop(0, oscuro(col, 0.18)); gr.addColorStop(1, oscuro(col, 0.6)); x.fillStyle = gr; x.fillRect(X - 3, Y - 3, w + 6, h + 6);
    const m = Math.min(w, h), a = w - m * 0.18, al = Math.min(h * 0.62, a * 0.82), px = X + (w - a) / 2, py = Y + (h - al) * 0.42, ba = al * 0.2; x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = m * 0.03; x.shadowOffsetY = m * 0.01; x.fillStyle = '#efe7d6'; x.beginPath(); x.roundRect(px, py, a, al, m * 0.025); x.fill(); x.shadowColor = 'transparent';
    x.fillStyle = oscuro(col, 0.3); x.beginPath(); x.roundRect(px, py, a, ba, [m * 0.025, m * 0.025, 0, 0]); x.fill(); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'center'; let s = ba * 0.52; x.font = `700 ${s}px Etiqueta, sans-serif`; const mw = x.measureText(g.consola).width; if (mw > a * 0.88) { s *= (a * 0.88) / mw; x.font = `700 ${s}px Etiqueta, sans-serif`; } x.fillText(g.consola, X + w / 2, py + ba * 0.54);
    const hay = al - ba - (g.year ? al * 0.16 : al * 0.06), [L, t] = titulo(x, g.title, a * 0.86, hay * 0.86, al * 0.19); x.fillStyle = '#1c1b1a'; L.forEach((l, i) => x.fillText(l, X + w / 2, py + ba + hay * 0.52 + (i - (L.length - 1) / 2) * t * 1.16));
    if (g.year) { x.fillStyle = '#7b7264'; x.font = `700 ${al * 0.095}px Etiqueta, sans-serif`; x.fillText(String(g.year), X + w / 2, py + al * 0.9); } x.restore();
  }
  function lomoLiso(x, X, Y, w, h, g, col) {
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.fillStyle = oscuro(col, 0.35); x.fillRect(X - 3, Y - 3, w + 6, h + 6); const tum = w > h; x.translate(X + w / 2, Y + h / 2); if (!tum) x.rotate(Math.PI / 2); const la = Math.max(w, h), an = Math.min(w, h);
    x.fillStyle = '#efe7d6'; x.fillRect(-la * 0.42, -an * 0.36, la * 0.84, an * 0.72); x.fillStyle = '#1c1b1a'; x.textAlign = 'center'; x.textBaseline = 'middle'; let s = an * 0.52; x.font = `700 ${s}px Etiqueta, sans-serif`; let t = g.title; const m = x.measureText(t).width; if (m > la * 0.8) s = Math.max(an * 0.34, (s * la * 0.8) / m); x.font = `700 ${s}px Etiqueta, sans-serif`;
    if (x.measureText(t).width > la * 0.81) { while (t.length > 4 && x.measureText(t + '…').width > la * 0.8) t = t.slice(0, -1); t = t.trim() + '…'; } x.fillText(t, 0, an * 0.03); x.restore();
  }
  const pega = (x, im, [X, Y, w, h]) => { x.drawImage(im, X - 2, Y - 2, w + 4, h + 4); x.drawImage(im, X, Y, w, h); };
  const nada = () => { const c = new OffscreenCanvas(4, 4); c.naturalWidth = c.naturalHeight = 4; return c; };
  const portadaLisa = (g, M, col) => { const d = M.fixed || (M.carton && M.carton[0]) || [135, 190], c = new OffscreenCanvas(Math.round((1000 * d[0]) / Math.max(d[0], d[1])), Math.round((1000 * d[1]) / Math.max(d[0], d[1]))); c.naturalWidth = c.width; c.naturalHeight = c.height; lisa(c.getContext('2d'), 0, 0, c.width, c.height, g, col); return c; };

  async function tanda({ id, M, col, tam: [W, H], L }) {
    const ac = new AbortController(); paradas.set(id, ac); const A = new OffscreenCanvas(W, H), x = A.getContext('2d', { alpha: false }), P = new OffscreenCanvas(W / 2, H / 2), y = P.getContext('2d', { alpha: false }); x.imageSmoothingQuality = y.imageSmoothingQuality = 'high'; x.fillStyle = '#18181a'; x.fillRect(0, 0, W, H);
    for (const j of L) { if (j.f) lisa(x, ...j.f, j.g, col); if (j.s) lomoLiso(x, ...j.s, j.g, col); }
    let info = [], ult = 0, falta = 0, k = 0; const todo = L.filter((j) => j.u.cover); todo.sort((a, b) => (b.f ? 1 : 0) - (a.f ? 1 : 0));
    const manda = () => { ult = performance.now(); y.drawImage(A, 0, 0, W / 2, H / 2); const baja = createImageBitmap(P), i = info; return baja.then((b) => { if (!ac.signal.aborted) self.postMessage({ id, baja: b, info: i }, [b]); else b.close(); }); };
    await manda();
    const uno = async () => {
      while (k < todo.length && !ac.signal.aborted) {
        const j = todo[k++], u = j.u; let cov = null, sp = null, full = null;
        try { [cov, sp] = await Promise.all([lee(u.cover, ac.signal), lee(u.spine, ac.signal).catch(() => null)]); if (sp && isChroma(sp)) { sp.close(); sp = null; } if (!sp && u.full) full = await lee(u.full, ac.signal).catch(() => null); if (ac.signal.aborted) break;
          const c = boxFaces({ cov, back: nada(), spine: sp, full, ed: u.ed, eds: u.eds }, j.g, M, 460); if (!c) { falta++; continue; }
          if (j.f) pega(x, c.front, j.f); if (j.s) { const tum = c.spine.width > c.spine.height, quiere = j.s[2] > j.s[3]; let s = c.spine; if (tum !== quiere) { s.naturalWidth = s.width; s.naturalHeight = s.height; s = canvasOf(s, null, tum ? 90 : -90, 460); } pega(x, s, j.s); }
          info.push({ i: j.i, W: c.W, H: c.H, D: c.depth, land: c.land, an: cov.width / cov.height > 1.08, col: c.right });
          if (performance.now() - ult > 700) manda();
        } catch (e) { if (!ac.signal.aborted) falta++; } finally { for (const b of [cov, sp, full]) if (b && b.close) b.close(); }
      }
    };
    await Promise.all(Array.from({ length: 6 }, uno)); paradas.delete(id); if (ac.signal.aborted) return self.postMessage({ id, parada: true });
    y.drawImage(A, 0, 0, W / 2, H / 2); const [alta, baja] = await Promise.all([createImageBitmap(A), createImageBitmap(P)]); self.postMessage({ id, alta, baja, info, falta, fin: true }, [alta, baja]);
    const [a, b] = await Promise.all([A.convertToBlob({ type: 'image/jpeg', quality: 0.9 }), P.convertToBlob({ type: 'image/jpeg', quality: 0.86 })]); self.postMessage({ id, guarda: { alta: a, baja: b, info, falta } });
  }
  // Las caras grandes, del revés en vertical como las pide WebGL.
  const da = (c) => { const o = new OffscreenCanvas(c.width, c.height), x = o.getContext('2d'); x.translate(0, o.height); x.scale(1, -1); x.drawImage(c, 0, 0); return o.transferToImageBitmap(); };
  async function caras({ id, g, M, u, col }) {
    let [cov, back, sp] = await Promise.all([u.cover, u.back, u.spine].map((q) => lee(q).catch(() => null))); if (sp && isChroma(sp)) sp = null; const full = (!sp || !back) && u.full ? await lee(u.full).catch(() => null) : null, sin = portadaLisa(g, M, col);
    const c = boxFaces({ cov, back, spine: sp, full, ed: u.ed, eds: u.eds }, g, M, 1600) || boxFaces({ cov: sin, back, spine: sp, full }, g, M, 1600), im = [da(c.front), da(c.back), da(c.spine), ...(c.end ? [da(c.end)] : [])];
    self.postMessage({ id, caras: { W: c.W, H: c.H, depth: c.depth, land: c.land, dos: c.dos, col: [c.right, c.left, c.top, c.bottom], im } }, im);
  }
  self.onmessage = async ({ data }) => {
    try {
      if (data.tipo === 'letra') { letras = new FontFace('Etiqueta', data.letra, { weight: '700' }); self.fonts.add(letras); letras = letras.load().catch(() => 0); return; }
      if (data.tipo === 'para') { const a = paradas.get(data.id); if (a) a.abort(); return; }
      await letras; await (data.tipo === 'caras' ? caras : tanda)(data);
    } catch (e) { paradas.delete(data.id); self.postMessage({ id: data.id, error: String((e && e.message) || e) }); }
  };
}
export const codigo = () => `const document = { createElement: () => new OffscreenCanvas(1, 1) };\n${window.Visor3D.facesCode()}\n(${hilo})();`;
