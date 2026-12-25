// Quién hace las láminas y cuándo: lo que tienes delante va primero. Las hechas se guardan (IndexedDB) y la próxima vez salen al momento.
import { codigo } from './hilo.js';
const TOPE = 40, VERSION = 1, HORAS = 6; // láminas guardadas (~1,5 MB cada una) y cada cuánto se reintenta lo que no se pudo bajar
let bd = null;
const abre = () => (bd = bd || new Promise((ok) => { try { const r = indexedDB.open('relicario-tienda', 1); r.onupgradeneeded = () => r.result.createObjectStore('laminas'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch (e) { ok(null); } }));
const tr = async (modo, f) => { const d = await abre(); if (!d) return null; return new Promise((ok) => { try { const t = d.transaction('laminas', modo), r = f(t.objectStore('laminas')); t.oncomplete = () => ok(r && r.result); t.onerror = t.onabort = () => ok(null); } catch (e) { ok(null); } }); };
const lee = (k) => tr('readonly', (s) => s.get(k));
async function guarda(k, v) {
  await tr('readwrite', (s) => s.put({ ...v, t: Date.now() }, k)); const llaves = await tr('readonly', (s) => s.getAllKeys()); if (!llaves || llaves.length <= TOPE) return;
  const d = await abre(); d.transaction('laminas', 'readwrite').objectStore('laminas').openCursor().onsuccess = function borra() { const c = this.result; if (!c) { const q = borra.l.sort((a, b) => a[0] - b[0]).slice(0, borra.l.length - TOPE); tr('readwrite', (s) => { for (const [, x] of q) s.delete(x); }); return; } (borra.l = borra.l || []).push([c.value.t, c.key]); c.continue(); };
}
const huella = (t) => { let a = 2166136261, b = 5381; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };

export function laminas(letra) {
  const url = URL.createObjectURL(new Blob([codigo()], { type: 'text/javascript' })), W = [], cola = new Map(), vivos = new Map(); let n = 0, fuera = false;
  const nuevo = () => { const w = new Worker(url); w.job = null; w.postMessage({ tipo: 'letra', letra }); w.onmessage = ({ data }) => llega(w, data); w.onerror = (e) => { console.warn('La tienda:', e.message); const j = w.job; w.job = null; if (j) j.fin && j.fin({ error: e.message }); reparte(); }; return w; };
  for (let i = 0; i < ((navigator.hardwareConcurrency || 4) > 6 ? 3 : 2); i++) W.push(nuevo());
  const suyo = nuevo(), manos = new Map(); // el de la caja que coges no espera a nadie
  suyo.onmessage = ({ data }) => { const f = manos.get(data.id); manos.delete(data.id); if (f) f(data.caras || null); }; suyo.onerror = () => { for (const f of manos.values()) f(null); manos.clear(); };
  function llega(w, d) {
    const j = vivos.get(d.id); if (d.guarda) { if (j && !d.guarda.error) { if (j.guardar) guarda(j.clave, d.guarda); j.hecha && j.hecha(d.guarda); } vivos.delete(d.id); return; }
    if (d.parada || d.error) { vivos.delete(d.id); if (w.job === j) w.job = null; if (d.error && j && j.fin) j.fin(d); if (d.parada && j && j.repite && !fuera) { j.repite = false; cola.set(j.clave, j); } reparte(); return; }
    if (d.fin && w.job === j) { w.job = null; reparte(); }
    if (!j || j.no) { d.baja && d.baja.close(); d.alta && d.alta.close(); return; } j.parte(d);
  }
  function reparte() {
    if (fuera) return; const orden = [...cola.values()].sort((a, b) => a.prio() - b.prio());
    for (const j of orden) {
      let w = W.find((q) => !q.job);
      if (!w) { if (j.prio() >= 1) return; const p = W.filter((q) => q.job && !q.job.repite && q.job.prio() >= 1).sort((a, b) => b.job.prio() - a.job.prio())[0]; if (p) { p.job.repite = true; p.postMessage({ tipo: 'para', id: p.job.id }); } return; }
      cola.delete(j.clave); j.id = ++n; w.job = j; vivos.set(j.id, j); w.postMessage({ tipo: 'tanda', id: j.id, ...j.datos() });
    }
  }
  return {
    clave: (p, datos) => p + '-' + VERSION + '-' + huella(datos),
    // j: { clave, prio(), datos(), parte(d), hecha(blobs), fin(error), guardar }
    async pide(j) {
      j.guardar = true; const r = await lee(j.clave); if (j.no || fuera) return;
      if (r && r.alta && r.baja) { const b = await createImageBitmap(r.baja).catch(() => null); if (j.no || fuera) { b && b.close(); return; } if (b) { j.hecha && j.hecha(r); j.parte({ baja: b, info: r.info, fin: true, guardada: true }); tr('readwrite', (s) => s.put({ ...r, t: r.falta ? r.t : Date.now() }, j.clave)); if (!r.falta || Date.now() - r.t < HORAS * 36e5) return; } }
      cola.set(j.clave, j); reparte();
    },
    deja(j) { if (!j) return; j.no = true; j.repite = false; cola.delete(j.clave); if (j.id && vivos.has(j.id)) for (const w of W) if (w.job === j) w.postMessage({ tipo: 'para', id: j.id }); },
    caras: (d) => new Promise((ok) => { const id = ++n; manos.set(id, ok); suyo.postMessage({ tipo: 'caras', id, ...d }); }),
    get pendientes() { return cola.size + W.filter((w) => w.job).length; }, reparte,
    tira() { fuera = true; for (const w of [...W, suyo]) w.terminate(); cola.clear(); for (const f of manos.values()) f(null); URL.revokeObjectURL(url); },
  };
}
