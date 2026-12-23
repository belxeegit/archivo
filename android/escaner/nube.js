// relicario en el móvil (2.29.0) — la nube: tus sobres y tu álbum sin el PC encendido (la parte del PC, en nube.js de la raíz).
// Un repositorio privado de GitHub hace de buzón: la rama «pc» la escribe el PC y este móvil escribe solo en la suya
// (movil-<id>), siempre con un commit suelto que sustituye al anterior. La dirección y la clave las da el PC en casa.
(function () {
  'use strict';
  const API = 'https://api.github.com', KEY = 'rel.nube', S = window.RelSobres;
  let N = {}; // { repo, clave, rama, visto: commit del PC ya leído, subido: ids que hay ahora en mi rama, al }
  try { N = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* vacío */ }
  const guarda = () => localStorage.setItem(KEY, JSON.stringify(N));
  const activa = () => !!(N.repo && N.clave);
  // Lo que manda el PC en cada puesta al día por el wifi: { repo, clave } o null si has quitado la nube.
  function pon(n) {
    if (!n) { if (N.repo) { N = { rama: N.rama }; guarda(); } return; }
    if (n.repo !== N.repo) { delete N.visto; delete N.subido; }
    N.repo = n.repo; N.clave = n.clave;
    if (!N.rama) N.rama = 'movil-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    guarda();
  }
  async function pide(method, ruta, cuerpo, { crudo = false, vale = [] } = {}) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 40000);
    try {
      const r = await fetch(API + '/repos/' + N.repo + ruta, { method, cache: 'no-store', signal: ctl.signal,
        headers: { Authorization: 'Bearer ' + N.clave, Accept: crudo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined });
      if (vale.includes(r.status)) return null;
      if (!r.ok) { const e = new Error('GitHub ' + r.status); e.status = r.status; throw e; }
      return await r.json();
    } finally { clearTimeout(t); }
  }
  async function deja(hechos) {
    const t = await pide('POST', '/git/trees', { tree: [{ path: 'hechos.json', mode: '100644', type: 'blob', content: JSON.stringify({ v: 1, hechos }) }] });
    const c = await pide('POST', '/git/commits', { message: 'relicario', tree: t.sha, parents: [] });
    const ok = await pide('PATCH', '/git/refs/heads/' + N.rama, { sha: c.sha, force: true }, { vale: [404, 422] });
    if (!ok) await pide('POST', '/git/refs', { ref: 'refs/heads/' + N.rama, sha: c.sha });
  }
  // Deja lo que has hecho y recoge cómo está todo. Devuelve '' si ha ido bien, 'sinred', 'clave', 'vacia' (el PC aún no ha subido nada) o 'error'.
  let poniendo = null;
  function sincroniza() {
    if (!activa()) return Promise.resolve('');
    if (poniendo) return poniendo;
    poniendo = (async () => {
      const hechos = S.hechos, ids = hechos.map((e) => e.id).join();
      if (ids !== (N.subido || '')) { await deja(hechos); N.subido = ids; guarda(); }
      const ref = await pide('GET', '/git/ref/heads/pc', null, { vale: [404] });
      if (!ref) return 'vacia';
      if (ref.object.sha !== N.visto) {
        const q = '?ref=' + ref.object.sha;
        const [e, a] = await Promise.all([pide('GET', '/contents/estado.json' + q, null, { crudo: true }), pide('GET', '/contents/album.json' + q, null, { crudo: true })]);
        S.aplica({ ...e, album: a.album }, e.vistos || [], a.paquetes);
        N.visto = ref.object.sha;
      }
      N.al = Date.now(); guarda();
      return '';
    })().catch((e) => (e.status === 401 || e.status === 403 || e.status === 404 ? 'clave' : e.status ? 'error' : 'sinred')).finally(() => { poniendo = null; });
    return poniendo;
  }
  const paquete = (p) => ({ url: `${API}/repos/${N.repo}/git/blobs/${p.sha}`, headers: { Authorization: 'Bearer ' + N.clave, Accept: 'application/vnd.github.raw+json', 'User-Agent': 'Relicario' } });
  window.RelNube = { activa, pon, sincroniza, paquete, get al() { return N.al || 0; } };
})();
