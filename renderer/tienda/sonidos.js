// Ruiditos hechos con el propio navegador (sin archivos): lluvia en el cristal, pasos en la madera, plástico y cartón.
export const silencio = { no: false };
let vol = 1;
let c, ruido, llu, llg, mas;
function audio() {
  if (!c) {
    c = new (window.AudioContext || window.webkitAudioContext)(); mas = c.createGain(); mas.gain.value = vol; mas.connect(c.destination); ruido = c.createBuffer(1, c.sampleRate * 4, c.sampleRate); const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Lluvia: un fondo suave y, por encima, gotas sueltas.
    const g2 = c.createBuffer(2, c.sampleRate * 5, c.sampleRate); for (let k = 0; k < 2; k++) { const e = g2.getChannelData(k); let b = 0; for (let i = 0; i < e.length; i++) { b = b * 0.985 + (Math.random() * 2 - 1) * 0.05; e[i] = b * 0.9; } for (let n = 0; n < 420; n++) { const a = (Math.random() * (e.length - 900)) | 0, f = 0.06 + Math.random() * 0.2, v = Math.random() ** 3 * 0.32; for (let i = 0; i < 700; i++) e[a + i] += Math.sin(i * f * (1 + i / 2600)) * Math.exp(-i / 90) * v; } }
    llu = c.createBufferSource(); llu.buffer = g2; llu.loop = true; llg = c.createGain(); llg.gain.value = 0; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400; llu.connect(lp).connect(llg).connect(mas); llu.start();
  }
  if (c.state === 'suspended') c.resume(); return c;
}
function raf(v, f, d, { f2 = f, q = 1, tipo = 'bandpass', en = 0, sube = 0.002 } = {}) {
  const t = c.currentTime + en, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = ruido; s.loop = true; b.type = tipo; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f2, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + sube); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b).connect(g).connect(mas); s.start(t, Math.random() * 3); s.stop(t + d + 0.05);
}
function tono(v, f, f2, d, en = 0) { const t = c.currentTime + en, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(mas); o.start(t); o.stop(t + d + 0.02); }
const S = {
  pisa() { const k = 0.85 + Math.random() * 0.3; raf(0.055, 230 * k, 0.13, { f2: 120, q: 0.7, sube: 0.02 }); raf(0.012, 1500 * k, 0.07, { q: 0.8, sube: 0.015 }); },
  roza() { raf(0.022, 2600, 0.035, { q: 2 }); },
  coge() { raf(0.09, 900, 0.16, { f2: 2100, q: 0.9, sube: 0.05 }); raf(0.12, 1900, 0.03, { q: 1.6, en: 0.11 }); },
  gira() { raf(0.045, 700, 0.26, { f2: 1500, q: 0.8, sube: 0.1 }); },
  deja() { raf(0.06, 1500, 0.2, { f2: 700, q: 0.8, sube: 0.08 }); raf(0.2, 1500, 0.04, { q: 1.3, en: 0.24 }); tono(0.14, 210, 110, 0.07, 0.24); },
};
export function suena(n) { if (silencio.no || !navigator.userActivation?.hasBeenActive) return; try { audio(); S[n](); } catch (e) { /* sin sonido */ } }
export function lluvia(v) { if (!c && !navigator.userActivation?.hasBeenActive) return; try { audio(); llg.gain.setTargetAtTime(silencio.no ? 0 : v, c.currentTime, 0.25); } catch (e) { /* sin sonido */ } }
// El volumen es el de los sonidos de la interfaz (Ajustes). Al salir de la tienda se para todo.
export function volumen(v) { vol = v; silencio.no = v <= 0; if (mas) mas.gain.value = v; }
export function duerme(si) { if (!c) return; if (si) { llg.gain.cancelScheduledValues(0); llg.gain.setTargetAtTime(0, c.currentTime, 0.08); setTimeout(() => { if (parado) c.suspend(); }, 400); } else c.resume(); parado = si; }
let parado = false;
