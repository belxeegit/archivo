// relicario 5.11.0 — La lluvia en el cristal de tu setup: un murmullo de fondo y gotas sueltas que dan en la ventana. Hecha aquí, sin archivos.
// Suena mientras el cuarto está a la vista y llueve por la ventana; al salir, jugar o esconder la app se apaga sola.
const DURA = 11, CRUCE = 1.2; let ac = null, gan = null, src = null, pulso = 0, reloj = 0, meta = 0, puesto = 0;

// Once segundos en estéreo que se repiten sin que se note el empalme.
function vuelta(f) {
  const n = Math.round(DURA * f), x = Math.round(CRUCE * f), b = ac.createBuffer(2, n, f); let semilla = 7; const az = () => { semilla = (semilla * 16807) % 2147483647; return semilla / 2147483647; };
  for (let c = 0; c < 2; c++) {
    const o = b.getChannelData(c), t = new Float32Array(n + x), kl = 1 - Math.exp(-6.2832 * 4200 / f), kh = 1 - Math.exp(-6.2832 * 650 / f), kg = 1 - Math.exp(-6.2832 * 170 / f); let l = 0, h = 0, g = 0, g2 = 0;
    for (let i = 0; i < n + x; i++) { const r = az() * 2 - 1, s = i / f; l += (r - l) * kl; h += (l - h) * kh; g += (r - g) * kg; g2 += (g - g2) * kg; t[i] = (l - h) * 0.085 * (1 + 0.22 * Math.sin(s * 0.9 + c) * Math.sin(s * 0.37)) + g2 * 0.5; } // el siseo y el rumor de la calle
    for (let i = 0; i < n; i++) o[i] = i < x ? t[i] * Math.sin((i / x) * Math.PI / 2) + t[n + i] * Math.cos((i / x) * Math.PI / 2) : t[i];
  }
  const L = b.getChannelData(0), R = b.getChannelData(1); for (let k = 0; k < DURA * 46; k++) { // las gotas: un golpecito y el cristal, que apenas resuena
    const i0 = Math.floor(az() * n), a = 0.012 + 0.11 * az() ** 5, w = 6.2832 * (1100 + 2900 * az()) / f, w2 = w * 2.31, q = 1 / ((0.0035 + 0.008 * az()) * f), p = 0.2 + 0.6 * az(), m = Math.round(0.05 * f); for (let i = 0; i < m; i++) { const e = Math.exp(-i * q) * Math.min(1, i / 12), v = a * e * (Math.sin(w * i) + 0.45 * Math.sin(w2 * i) + (i < 60 ? (az() - 0.5) * 1.2 : 0)), j = (i0 + i) % n; L[j] += v * Math.sqrt(1 - p); R[j] += v * Math.sqrt(p); }
  }
  return b;
}
const late = () => { if (meta && ac.state === 'suspended') ac.resume().catch(() => {}); if (performance.now() - pulso > 700 || document.hidden) meta = 0; gan.gain.setTargetAtTime(meta, ac.currentTime, meta > puesto ? 0.9 : 0.35); puesto = meta; if (!meta && performance.now() - pulso > 4000) { clearInterval(reloj); reloj = 0; src.stop(); src = null; ac.suspend(); } };
// Cada fotograma con el cuarto a la vista: a qué volumen (0, callada).
export function llueve(v) {
  if (!v && !src) return; pulso = v || puesto ? performance.now() : pulso; meta = v;
  try { if (!ac) { ac = new AudioContext(); gan = ac.createGain(); gan.gain.value = 0; gan.connect(ac.destination); llueve.onda = vuelta(ac.sampleRate); } if (!src) { ac.resume(); src = ac.createBufferSource(); src.buffer = llueve.onda; src.loop = true; src.connect(gan); src.start(0, Math.random() * DURA); } if (!reloj) { reloj = setInterval(late, 250); late(); } } catch (e) { /* sin sonido */ }
}
