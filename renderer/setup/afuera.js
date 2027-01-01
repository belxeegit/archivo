// relicario 5.18.0 — Lo que se oye por la ventana de tu setup: olas, pájaros, el puerto o la ciudad, según la vista, y de noche lo suyo.
// Son grabaciones de verdad (CC0, en arte/sonidos/CREDITOS.md), muy bajitas. Solo suenan con el cuarto a la vista; al salir, jugar o esconder la app se apagan solas.
// Cada vista: de día, de noche y cuánto.
const SUENA = {
  costa: ['olas', 'olas', 1], mar: ['olas', 'olas', 0.9], cala: ['orilla', 'orilla', 1], pueblo: ['orilla', 'grillos', 0.9],
  copenhague: ['puerto', 'ciudad-noche', 1], basilea: ['ciudad', 'ciudad-noche', 1], ciudad: ['tejados', 'ciudad-noche', 1], ocaso: ['tejados', 'ciudad-noche', 0.8], amsterdam: ['ciudad', 'ciudad-noche', 0.9], venecia: ['canal', 'canal', 1],
  pinos: ['pinos', 'pinos', 1], bosque: ['pajaros', 'grillos', 1], otono: ['pajaros', 'grillos', 0.8], jardin: ['jardin', 'grillos', 1], lago: ['lago', 'grillos', 1], cascada: ['cascada', 'cascada', 0.9], nieve: ['nieve', 'nieve', 1],
};
export const NIVEL = { muy: 0.25, bajo: 0.5, medio: 1 }; // el ajuste «Lo que se oye por la ventana»
const CRUCE = 1.6, A = 0.25, DURA = 40; // segundos. Cada grabación da la vuelta a los 40, con medio segundo de más a cada lado para que el empalme no caiga en el borde del archivo
let ac = null, sal = null, voz = null, pide = '', pulso = 0, reloj = 0, meta = 0, puesto = -1, turno = 0, espera = 0; const ondas = new Map();
const onda = (n) => { let p = ondas.get(n); if (!p) { p = fetch(new URL(`./arte/sonidos/${n}.webm`, import.meta.url).href).then((x) => x.arrayBuffer()).then((b) => ac.decodeAudioData(b)); p.catch(() => ondas.delete(n)); ondas.set(n, p); for (const k of ondas.keys()) if (ondas.size > 2 && k !== n) ondas.delete(k); } return p; }; // en memoria, las dos últimas
const calla = (v) => { if (!v) return; v.g.gain.setTargetAtTime(0, ac.currentTime, CRUCE / 3); v.s.stop(ac.currentTime + CRUCE * 2); };
async function pon(n) {
  const yo = ++turno; pide = n; try { const b = await onda(n); if (turno !== yo || pide !== n) return; const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.loop = true; s.loopStart = A; s.loopEnd = A + DURA; g.gain.value = 0; g.gain.setTargetAtTime(1, ac.currentTime, CRUCE / 3); s.connect(g).connect(sal); s.start(0, A + Math.random() * DURA); calla(voz); voz = { n, s, g }; } catch (e) { if (turno !== yo) return; console.error('Ventana, sonido:', e); calla(voz); voz = null; pide = ''; espera = performance.now() + 5000; } // si falla, se calla el anterior y se vuelve a probar a los 5 s
}
function late() {
  const hace = performance.now() - pulso; if (hace > 700 || document.hidden) meta = 0; if (meta && ac.state === 'suspended') ac.resume().catch(() => {});
  if (Math.abs(meta - puesto) > 1e-4) { sal.gain.setTargetAtTime(meta, ac.currentTime, meta > puesto ? 0.9 : 0.35); puesto = meta; }
  if (!meta && hace > 4000) { clearInterval(reloj); reloj = 0; pide = ''; if (voz) { voz.s.stop(); voz = null; } ac.suspend(); }
}
// Cada fotograma con el cuarto a la vista: la vista, si es de noche y a qué volumen (0, callada).
export function afuera(vista, noche, v) {
  const c = SUENA[vista], n = c && c[noche ? 1 : 0]; if (!c) v = 0; if (!v && !reloj) return; if (v) pulso = performance.now(); meta = v ? v * c[2] : 0;
  try { if (!ac) { ac = new AudioContext(); sal = ac.createGain(); sal.gain.value = 0; sal.connect(ac.destination); } if (v && !reloj) { puesto = -1; reloj = setInterval(late, 250); late(); } if (v && n !== pide && performance.now() > espera) pon(n); } catch (e) { /* sin sonido */ }
}
afuera.estado = () => ({ n: voz && voz.n, pide, meta, ganancia: sal ? sal.gain.value : 0, ac, sal });
