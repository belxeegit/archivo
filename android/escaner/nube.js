// relicario en el móvil (3.0.0) — la nube: tus sobres y tu álbum sin el PC encendido (la parte del PC, en nube.js de la raíz).
// Un repositorio privado de GitHub hace de buzón: la rama «pc» la escribe el PC y este móvil escribe solo en la suya
// (movil-<id>), siempre con un commit suelto que sustituye al anterior. Se entra con un código, como en el PC (entrar.js).
// github.com/login no contesta a páginas web, así que esas peticiones las hace Java (RelicarioAndroid.pc).
(function () {
  'use strict';
  const CLIENT_ID = '__CLIENT_ID__'; // lo pone build.js: es el de entrar.js
  const API = 'https://api.github.com', WEB = 'https://github.com', REPO = 'relicario-nube', KEY = 'rel.nube', S = window.RelSobres, A = window.RelicarioAndroid || null;
  let N = {}; // { repo, quien, permiso: { token, hasta, renueva }, rama, visto: commit del PC ya leído, subido: ids que hay ahora en mi rama }
  try { N = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* vacío */ }
  const guarda = () => localStorage.setItem(KEY, JSON.stringify(N));
  const activa = () => !!(N.repo && N.permiso);
  const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });
  const cod = (o) => Object.entries(o).map(([k, v]) => k + '=' + encodeURIComponent(v)).join('&');

  // ---------- Entrar ----------
  async function web(ruta, datos) {
    const r = await S.porJava('POST', WEB + ruta, { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, cod({ client_id: CLIENT_ID, ...datos }));
    if (!r.status) throw new Error('Sin conexión');
    return JSON.parse(r.text);
  }
  const ponPermiso = (t) => { N.permiso = { token: t.access_token, hasta: t.expires_in ? Date.now() + t.expires_in * 1000 : 0, renueva: t.refresh_token || '' }; guarda(); };
  let turno = 0;
  // alCodigo({ codigo, url }) cuando lo hay. Acaba con '' (dentro), 'repo', 'cancelado' o un texto con lo que ha pasado.
  async function entra(alCodigo) {
    const yo = ++turno, d = await web('/login/device/code', {});
    if (d.error === 'device_flow_disabled') return 'Falta marcar «Enable Device Flow» en la app de GitHub';
    if (!d.user_code) return 'GitHub no ha dado un código. Prueba otra vez';
    if (yo !== turno) return 'cancelado';
    alCodigo({ codigo: d.user_code, url: WEB + '/login/device' });
    const fin = Date.now() + d.expires_in * 1000; let cada = d.interval || 5;
    while (yo === turno) {
      await espera(cada * 1000);
      if (yo !== turno) break;
      if (Date.now() > fin) return 'El código ha caducado. Pide otro';
      let t = {}; try { t = await web('/login/oauth/access_token', { device_code: d.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }); } catch (e) { /* sin red un momento */ }
      if (yo !== turno) break;
      if (t.access_token) { ponPermiso(t); return conecta(); }
      if (t.error === 'slow_down') cada = t.interval || cada + 5;
      if (t.error === 'access_denied') return 'Has dicho que no en GitHub';
      if (t.error === 'expired_token') return 'El código ha caducado. Pide otro';
    }
    return 'cancelado';
  }
  async function conecta() {
    try {
      const yo = await pide('GET', API + '/user'), r = await pide('GET', `${API}/repos/${yo.login}/${REPO}`, null, { vale: [404] });
      if (!r || !r.private) return 'repo';
      if (N.repo !== r.full_name) { delete N.visto; delete N.subido; }
      N.repo = r.full_name; N.quien = yo.login;
      if (!N.rama) N.rama = 'movil-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
      guarda(); return '';
    } catch (e) { return 'No he podido entrar. Prueba otra vez'; }
  }
  let renovando = null;
  async function token() {
    const p = N.permiso; if (!p) return '';
    if (!p.hasta || p.hasta - Date.now() > 10 * 60e3) return p.token;
    renovando = renovando || web('/login/oauth/access_token', { grant_type: 'refresh_token', refresh_token: p.renueva }).then((t) => { if (t.access_token) { ponPermiso(t); return t.access_token; } return ''; }).finally(() => { renovando = null; });
    return renovando;
  }
  const caduca = () => { const e = new Error('permiso'); e.status = 401; return e; };
  async function pide(method, ruta, cuerpo, { crudo = false, vale = [] } = {}) {
    const k = await token(); if (!k) { delete N.permiso; guarda(); throw caduca(); }
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 40000);
    try {
      const r = await fetch(ruta.startsWith(API) ? ruta : API + '/repos/' + N.repo + ruta, { method, cache: 'no-store', signal: ctl.signal,
        headers: { Authorization: 'Bearer ' + k, Accept: crudo ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', ...(cuerpo ? { 'Content-Type': 'application/json' } : {}) },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined });
      if (vale.includes(r.status)) return null;
      if (r.status === 401) { delete N.permiso; guarda(); }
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
  // Deja lo que has hecho y recoge cómo está todo. Devuelve '' si ha ido bien, 'sinred', 'fuera' (hay que volver a entrar), 'vacia' (el PC aún no ha subido nada) o 'error'.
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
      const j = await pide('GET', '/git/ref/heads/juegos', null, { vale: [404] }); // 3.1.0: los retos
      if (j && j.object.sha !== window.RelRetos.rama) window.RelRetos.pon(j.object.sha, await pide('GET', '/contents/indice.json?ref=' + j.object.sha, null, { crudo: true }));
      const m = await pide('GET', '/git/ref/heads/musica', null, { vale: [404] }); // 3.2.0: tu música
      if (m && m.object.sha !== window.RelMusica.rama) window.RelMusica.pon(m.object.sha, await pide('GET', '/contents/indice.json?ref=' + m.object.sha, null, { crudo: true }));
      const f = await pide('GET', '/git/ref/heads/fichas', null, { vale: [404] }); // 3.3.0: los juegos, para el diario
      if (f && f.object.sha !== window.RelDiario.rama) window.RelDiario.pon(f.object.sha, await pide('GET', '/contents/indice.json?ref=' + f.object.sha, null, { crudo: true }));
      const b = await pide('GET', '/git/ref/heads/bingo', null, { vale: [404] }); // 3.4.0
      if (b && b.object.sha !== window.RelBingo.rama) window.RelBingo.pon(b.object.sha, await pide('GET', '/contents/indice.json?ref=' + b.object.sha, null, { crudo: true }));
      return '';
    })().catch((e) => (e.status === 401 ? 'fuera' : e.status === 409 ? 'vacia' : /* 409: repositorio sin estrenar */ e.status ? 'error' : 'sinred')).finally(() => { poniendo = null; });
    return poniendo;
  }
  const paquete = async (p) => ({ url: `${API}/repos/${N.repo}/git/blobs/${p.sha}`, headers: { Authorization: 'Bearer ' + (await token()), Accept: 'application/vnd.github.raw+json', 'User-Agent': 'Relicario' } });
  window.RelNube = { activa, sincroniza, paquete, entra, conecta, cancela: () => { turno++; }, disponible: !!CLIENT_ID,
    copia: (t) => { if (A && A.copiar) A.copiar(t); }, abre: (u) => { if (A && A.abrir) A.abrir(u); },
    get dentro() { return !!N.permiso; }, get conocida() { return !!N.repo; } };
})();
