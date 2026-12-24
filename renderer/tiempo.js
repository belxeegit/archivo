// relicario 3.4.4 — porcentaje y tiempo restante aproximado de los procesos largos. Lo usan el proceso principal del PC
// (require) y la app del móvil (android/build.js lo copia).
//   const t = creaTiempo();  t.texto(hecho, total) → «43 % · quedan unos 5 min»
// Vale cualquier unidad (juegos, archivos, bytes). El ritmo se mide sobre el último tramo, no desde el principio, porque
// muchos procesos empiezan más deprisa o más despacio de lo que siguen. Hasta tener unos segundos medidos sale solo el
// porcentaje. Si «hecho» baja, es que empieza otra cosa y se vuelve a medir.
(function (raiz) {
  'use strict';
  const MINIMO = 4000, TRAMO = 60e3;
  // ahora: reloj que se para en las esperas (descargador-ss.js).
  function creaTiempo({ ahora = Date.now } = {}) {
    let p = [], inicio = 0; // p: [momento, hecho]
    // Lo que falta en ms, o null si aún no se sabe.
    function queda(hecho, total) {
      const t = ahora(), u = p[p.length - 1];
      if (!u || hecho < u[1]) { p = [[t, hecho]]; inicio = t; return null; }
      const tramo = Math.max(TRAMO, (t - inicio) / 4);
      if (hecho > u[1] && t - u[0] >= tramo / 120) p.push([t, hecho]);
      while (p.length > 2 && t - p[1][0] >= tramo) p.shift();
      const ms = t - p[0][0], n = hecho - p[0][1];
      return ms < MINIMO || n <= 0 || !(total > 0) ? null : (Math.max(0, total - hecho) / n) * ms;
    }
    const texto = (hecho, total) => { const q = queda(hecho, total); return junta(porciento(hecho, total), hecho < total ? dura(q) : ''); };
    return { queda, texto };
  }
  // 100 % solo cuando ha acabado de verdad.
  const porciento = (hecho, total) => (!(total > 0) ? '' : (hecho >= total ? 100 : Math.max(0, Math.min(99, Math.floor((hecho / total) * 100)))) + '\u00a0%');
  function dura(ms) {
    if (ms === null || ms === undefined || !isFinite(ms)) return '';
    const m = Math.round(ms / 60e3);
    if (ms < 50e3) return 'queda menos de 1 min';
    if (m <= 1) return 'queda 1 min más o menos';
    if (m < 58) return `quedan unos ${m <= 10 ? m : Math.round(m / 5) * 5} min`;
    if (m < 9.5 * 60) { // de 10 en 10 min
      const d = Math.round(m / 10), h = Math.floor(d / 6), r = (d % 6) * 10;
      return `${h === 1 && !r ? 'queda 1 h más o menos' : `quedan unas ${h} h${r ? ` ${r} min` : ''}`}`;
    }
    const h = Math.round(m / 60);
    return h < 36 ? `quedan unas ${h} h` : `quedan unos ${Math.max(2, Math.round(h / 24))} días`;
  }
  // Cada número va pegado a su unidad, para que no se separen al partirse la línea.
  const junta = (...x) => x.filter(Boolean).join(' · ').replace(/(\d) (?=[%hmd])/g, '$1\u00a0');
  const T = { creaTiempo, porciento, dura, junta };
  if (typeof module !== 'undefined' && module.exports) module.exports = T; else raiz.RelTiempo = T;
})(typeof window !== 'undefined' ? window : globalThis);
