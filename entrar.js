// relicario 2.30.0 — entrar con GitHub con un código (sin contraseñas ni claves que copiar). Parte del PC.
// relicario está registrado en GitHub como app de Juanjo y solo puede tocar el repositorio donde se instale (relicario-nube).
// CLIENT_ID es público: dice qué app pide permiso, no abre nada. El permiso dura unas horas y se renueva solo.
'use strict';
const CLIENT_ID = 'Iv23li450TqKPvMPRFY8';
const WEB = 'https://github.com';

function createEntrar({ fetch, lee, guarda, onChange = () => {}, clientId = CLIENT_ID }) {
  let espera = null, renovando = null; // espera: { codigo, url } mientras lo confirmas en GitHub
  async function pide(ruta, datos) {
    const r = await fetch(WEB + ruta, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(30e3),
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: clientId, ...datos }).toString() });
    const j = await r.json().catch(() => null); // los fallos pueden venir con 200 o con 400, pero siempre con { error }
    if (!j || (!r.ok && !j.error)) throw new Error('GitHub ha contestado ' + r.status);
    return j;
  }
  const pon = (t) => guarda({ token: t.access_token, hasta: t.expires_in ? Date.now() + t.expires_in * 1000 : 0, renueva: t.refresh_token || '' });
  // Pide el código. Devuelve enseguida { codigo, url }; cuando lo confirmas, llama a alEntrar().
  async function empieza(alEntrar, alFallar) {
    cancela();
    const d = await pide('/login/device/code', {});
    if (!d.user_code) throw new Error(d.error === 'device_flow_disabled' ? 'Falta marcar «Enable Device Flow» en la app de GitHub' : 'GitHub no ha dado un código');
    const yo = (espera = { codigo: d.user_code, url: /^https:\/\/github\.com\//.test(d.verification_uri) ? d.verification_uri : WEB + '/login/device', fin: Date.now() + d.expires_in * 1000 });
    let cada = (d.interval || 5) * 1000;
    const mira = async () => {
      if (espera !== yo) return;
      if (Date.now() > yo.fin) { cancela(); return alFallar('El código ha caducado. Pide otro'); }
      let t = {}; try { t = await pide('/login/oauth/access_token', { device_code: d.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }); } catch (e) { /* sin red un momento: se sigue mirando */ }
      if (espera !== yo) return;
      if (t.access_token) { espera = null; pon(t); return alEntrar(); }
      if (t.error === 'slow_down') cada = (t.interval ? t.interval : cada / 1000 + 5) * 1000;
      if (t.error === 'access_denied') { cancela(); return alFallar('Has dicho que no en GitHub'); }
      if (t.error === 'expired_token') { cancela(); return alFallar('El código ha caducado. Pide otro'); }
      setTimeout(mira, cada);
    };
    setTimeout(mira, cada); onChange();
    return { codigo: yo.codigo, url: yo.url };
  }
  function cancela() { espera = null; onChange(); }
  // El permiso de ahora, renovado si le queda poco. '' si hay que volver a entrar.
  async function token() {
    const t = lee(); if (!t || !t.token) return '';
    if (!t.hasta || t.hasta - Date.now() > 10 * 60e3) return t.token;
    if (!t.renueva) return t.hasta > Date.now() ? t.token : '';
    renovando = renovando || pide('/login/oauth/access_token', { grant_type: 'refresh_token', refresh_token: t.renueva }).then((n) => {
      if (n.access_token) { pon(n); return n.access_token; }
      return ''; // caducó del todo (medio año sin abrir) o lo quitaste en GitHub
    }).finally(() => { renovando = null; });
    return renovando;
  }
  return { empieza, cancela, token, disponible: () => !!clientId, espera: () => (espera ? { codigo: espera.codigo, url: espera.url } : null) };
}
module.exports = { createEntrar, CLIENT_ID };
