// relicario 3.0.0 — lo tuyo en todos tus PCs. Parte del PC. Va en la rama «yo» del repositorio privado de la nube (nube.js):
//   datos/usuario/*.json   diario, cartas, logros, tierlists, minijuegos, perfil…
//   datos/config.json      tus ajustes, sin las carpetas de cada PC (ver mezcla.js)
//   datos/themes/…         tus temas (los de serie ya los trae la app)
//   claves.json            las claves de Cuentas, cifradas con tu contraseña de relicario (scrypt + AES-256-GCM). La
//                          contraseña no sale del PC: si se olvida, se vuelven a escribir las claves y ya está
// En Relicario-datos/nube-base/ se guarda cómo estaba todo en la última puesta al día: con eso se sabe qué ha cambiado aquí
// y qué en otro PC. Aquí los commits sí van encadenados: si otro PC ha subido algo entre medias, GitHub no deja pisarlo.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { promisify } = require('util');
const { mezcla, sinRutas, conRutas } = require('./mezcla');
const scrypt = promisify(crypto.scrypt);
const RAMA = 'yo', MAX = 3 * 1024 * 1024, CORTA_EN = 150;
const FUERA = new Set(['moviles.json', 'deteccion.json', 'bingo-colores.json', 'colores.json']);
const VALE = /^(usuario\/[^/]+\.json|config\.json|themes\/[^/]+\/.+)$/;
const sha = (b) => crypto.createHash('sha1').update(b).digest('hex');
const slash = (r) => r.split(path.sep).join('/');

function createCuenta({ dataDir, pide, lee, guarda, claves, temasDeSerie, log = () => {} }) {
  const base = (r) => path.join(dataDir(), 'nube-base', r);
  const esJson = (r) => /\.json$/i.test(r) && !r.startsWith('themes/');
  const segura = (r) => VALE.test(r) && !r.split('/').some((p) => p === '..' || p === '' || /[\\:*?"<>|]/.test(p)) && !FUERA.has(path.posix.basename(r).toLowerCase());
  const est = () => { const n = lee(); if (!n.yo) n.yo = { sha: '', blobs: {}, n: 0 }; return n.yo; };
  const leeF = (f) => { try { return fs.readFileSync(f); } catch (e) { return null; } };
  function escribe(f, b) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.tmp', b); fs.renameSync(f + '.tmp', f); }
  // Lo de este PC tal como viaja: { ruta: Buffer }. Un .json roto no se sube.
  function mios() {
    const d = dataDir(), out = {};
    const add = (r) => {
      if (!segura(r)) return;
      const b = leeF(path.join(d, r)); if (!b || b.length > MAX) return;
      if (!esJson(r)) { out[r] = b; return; }
      try { out[r] = Buffer.from(JSON.stringify(sinRutas(JSON.parse(b.toString('utf8'))))); } catch (e) { log('Cuenta: no se puede leer', r); }
    };
    try { for (const f of fs.readdirSync(path.join(d, 'usuario'), { withFileTypes: true })) if (f.isFile() && /\.json$/i.test(f.name)) add('usuario/' + f.name); } catch (e) { /* aún no hay */ }
    add('config.json');
    const serie = new Set(temasDeSerie());
    const anda = (r) => { for (const f of fs.readdirSync(path.join(d, r), { withFileTypes: true })) { const x = r + '/' + f.name; if (f.isDirectory()) { if (f.name !== 'copia-anterior') anda(x); } else if (f.isFile() && !/\.tmp$/.test(f.name)) add(x); } };
    try { for (const t of fs.readdirSync(path.join(d, 'themes'), { withFileTypes: true })) if (t.isDirectory() && !serie.has(t.name)) anda('themes/' + t.name); } catch (e) { /* sin temas */ }
    return out;
  }

  // ---------- Claves ----------
  const huellas = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, sha(k + '\0' + v)]));
  const deriva = (p, sal) => scrypt(String(p).normalize('NFKC'), sal, 32, { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 });
  function cierra(o, llave, sal) {
    const iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', llave, iv);
    const datos = Buffer.concat([c.update(JSON.stringify(o), 'utf8'), c.final()]);
    return { v: 1, sal: sal.toString('base64'), iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), datos: datos.toString('base64') };
  }
  function abre(j, llave) {
    const b = (k) => Buffer.from(j[k], 'base64'), c = crypto.createDecipheriv('aes-256-gcm', llave, b('iv'));
    c.setAuthTag(b('tag'));
    return JSON.parse(Buffer.concat([c.update(b('datos')), c.final()]).toString('utf8'));
  }
  const llave = () => { const p = claves.llave(); return p ? { k: Buffer.from(p.k, 'base64'), sal: Buffer.from(p.sal, 'base64') } : null; };
  // Pone aquí las claves de la nube. Una que hayas cambiado aquí y no allí se queda como está.
  function juntaClaves(suyas) {
    const mias = claves.lee(), h = huellas(mias), b = est().claves || {};
    for (const k of new Set([...Object.keys(suyas), ...Object.keys(mias)])) {
      if (b[k] && h[k] !== b[k]) continue;
      if (!b[k] && mias[k] && !suyas[k]) continue; // solo la tienes aquí
      if (mias[k] !== suyas[k]) claves.pon(k, suyas[k] || '');
    }
    est().claves = huellas(suyas); guarda();
  }
  const nubeClaves = () => { const b = leeF(base('claves.json')); try { return b && JSON.parse(b.toString('utf8')); } catch (e) { return null; } };
  /** Qué falta: 'crear' (aún no hay contraseña), 'escribir' (la hay, pero este PC no la sabe) o ''. */
  function falta() {
    const j = nubeClaves(), l = llave();
    if (!j) return l ? '' : 'crear';
    if (!l || l.sal.toString('base64') !== j.sal) return 'escribir';
    return '';
  }
  async function contrasena(p, { otra = false } = {}) {
    p = String(p || '');
    const j = otra ? null : nubeClaves();
    if (j) {
      const sal = Buffer.from(j.sal, 'base64'), k = await deriva(p, sal); let suyas;
      try { suyas = abre(j, k); } catch (e) { throw new Error('Esa no es la contraseña'); }
      claves.ponLlave({ k: k.toString('base64'), sal: j.sal }); juntaClaves(suyas);
      return Object.keys(suyas).length;
    }
    if (p.length < 8) throw new Error('Pon al menos 8 letras o números');
    const sal = crypto.randomBytes(16), k = await deriva(p, sal);
    claves.ponLlave({ k: k.toString('base64'), sal: sal.toString('base64') }); est().claves = {}; est().reescribe = true; guarda();
    return 0;
  }

  // ---------- Traer ----------
  // Baja lo que ha cambiado en la nube. Devuelve null si no hay nada nuevo o { sha, blobs, files } (aún sin poner).
  async function mira() {
    const ref = await pide('GET', `/git/ref/heads/${RAMA}`, null, { vale: [404] });
    if (!ref || ref.object.sha === est().sha) return null;
    const c = await pide('GET', '/git/commits/' + ref.object.sha), t = await pide('GET', `/git/trees/${c.tree.sha}?recursive=1`);
    const blobs = {}, files = {}, tengo = est().blobs || {};
    for (const x of t.tree) if (x.type === 'blob') {
      const r = x.path === 'claves.json' ? x.path : x.path.replace(/^datos\//, '');
      if (r !== 'claves.json' && (!x.path.startsWith('datos/') || !segura(r))) continue;
      blobs[r] = x.sha;
      if (tengo[r] !== x.sha || !fs.existsSync(base(r))) files[r] = await pide('GET', '/git/blobs/' + x.sha, null, { crudo: true, bytes: true });
    }
    return { sha: ref.object.sha, blobs, files };
  }
  // Solo deja a mano las claves cifradas, para poder comprobar la contraseña antes de traer lo demás.
  function apunta(n) { if (n.files['claves.json']) escribe(base('claves.json'), n.files['claves.json']); }
  // Pone lo que ha traído mira(), junto con lo de aquí. Quien llama se encarga de que la ventana no escriba a la vez.
  function pon(n) {
    const d = dataDir(), aqui = mios(), primera = !est().sha, cambia = [];
    for (const [r, s] of Object.entries(n.files)) {
      if (r === 'claves.json') continue;
      const m = aqui[r], b = primera ? null : leeF(base(r));
      let out = s;
      if (m && !m.equals(s)) {
        if (esJson(r)) {
          const v = mezcla(b ? JSON.parse(b.toString('utf8')) : undefined, JSON.parse(m.toString('utf8')), JSON.parse(s.toString('utf8')), path.posix.basename(r, '.json'));
          out = Buffer.from(JSON.stringify(v));
        } else if (b && s.equals(b)) out = m;
      }
      if (!m || !m.equals(out)) cambia.push([r, out]);
    }
    // La primera vez en este PC, lo que hubiera se aparta por si acaso.
    if (primera && cambia.length) {
      const a = path.join(d, 'antes-de-la-cuenta', new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-'));
      for (const [r] of cambia) { const v = leeF(path.join(d, r)); if (v) escribe(path.join(a, r), v); }
    }
    for (const [r, b] of cambia) {
      let v = b;
      if (esJson(r)) {
        const local = leeF(path.join(d, r)); let l; try { l = local && JSON.parse(local.toString('utf8')); } catch (e) { /* roto: vale el de la nube */ }
        v = Buffer.from(JSON.stringify(conRutas(JSON.parse(b.toString('utf8')), l || undefined), null, 2));
      }
      escribe(path.join(d, r), v);
    }
    for (const [r, b] of Object.entries(n.files)) escribe(base(r), b);
    Object.assign(est(), { sha: n.sha, blobs: n.blobs }); guarda();
    if (n.files['claves.json'] && !falta()) { try { juntaClaves(abre(nubeClaves(), llave().k)); } catch (e) { log('Cuenta: claves:', e.message); } }
    if (cambia.length) log('Cuenta: traído', cambia.map((x) => x[0]).join(', '));
    return cambia.map((x) => x[0]);
  }

  // ---------- Subir ----------
  // Solo lo que ha cambiado aquí. Devuelve 'otro' si otro PC ha subido algo entre medias (hay que traerlo antes).
  async function sube() {
    const E = est(), m = mios(), cambios = {};
    for (const [r, b] of Object.entries(m)) { const a = E.sha ? leeF(base(r)) : null; if (!a || !a.equals(b) || !E.blobs[r]) cambios[r] = b; }
    const l = llave(), cl = claves.lee(), h = huellas(cl);
    if (l && !(falta() === 'escribir' && !E.reescribe) && (E.reescribe || !E.blobs['claves.json'] || JSON.stringify(Object.entries(h).sort()) !== JSON.stringify(Object.entries(E.claves || {}).sort()))) {
      cambios['claves.json'] = Buffer.from(JSON.stringify(cierra(cl, l.k, l.sal)));
    }
    if (!Object.keys(cambios).length) return '';
    const blobs = { ...E.blobs };
    for (const [r, b] of Object.entries(cambios)) blobs[r] = (await pide('POST', '/git/blobs', { content: b.toString('base64'), encoding: 'base64' })).sha;
    const t = await pide('POST', '/git/trees', { tree: Object.entries(blobs).map(([r, s]) => ({ path: r === 'claves.json' ? r : 'datos/' + r, mode: '100644', type: 'blob', sha: s })) });
    // De vez en cuando se corta la cadena, para que no se acumulen versiones viejas.
    const corta = E.sha && E.n >= CORTA_EN;
    if (corta) { const r = await pide('GET', `/git/ref/heads/${RAMA}`, null, { vale: [404] }); if (r && r.object.sha !== E.sha) return 'otro'; }
    const c = await pide('POST', '/git/commits', { message: 'relicario', tree: t.sha, parents: E.sha && !corta ? [E.sha] : [] });
    if (E.sha) { if (!(await pide('PATCH', '/git/refs/heads/' + RAMA, { sha: c.sha, force: !!corta }, { vale: [422, 404] }))) return 'otro'; }
    else if (!(await pide('POST', '/git/refs', { ref: 'refs/heads/' + RAMA, sha: c.sha }, { vale: [422] }))) return 'otro';
    for (const [r, b] of Object.entries(cambios)) escribe(base(r), b);
    Object.assign(E, { sha: c.sha, blobs, n: corta ? 0 : (E.n || 0) + 1 });
    if (cambios['claves.json']) { E.claves = h; delete E.reescribe; }
    guarda();
    return '';
  }
  function olvida() { try { fs.rmSync(path.join(dataDir(), 'nube-base'), { recursive: true, force: true }); } catch (e) { /* nada */ } }
  return { mira, apunta, pon, sube, falta, contrasena, olvida };
}
module.exports = { createCuenta };
