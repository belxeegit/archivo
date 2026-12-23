// relicario en el móvil (3.2.0) — tu música, con el mismo menú que la pantalla Música del PC (renderer/ext/musica.js).
//
// Las canciones se copian al móvil y suenan desde él: el índice (qué canciones hay y de qué juego son, ya colocadas por el PC)
// llega por el wifi de casa (/movil/musica) o por la nube (rama musica). Las toca Java (Musica.java), para que sigan con la
// pantalla apagada: aquí se le manda la cola y él va diciendo por dónde va (__musica).
// En la memoria de la app: m-<canción>.<ext> y las carátulas en un paquete, mp-….pack.
(function () {
  'use strict';
  const S = window.RelSobres, C = window.RelCopia, J = window.RelicarioCopia || null, A = window.RelicarioMusica || null, KEY = 'rel.musica';
  let U = null, $ = null, esc = null, app = null;
  // ind: índice · rama: commit de la nube ya leído · b: { canción: [blobs] } · portB: blob de las carátulas · casa: el índice vino del PC ·
  // img: { n, m: { juego: [desde, largo] } } las carátulas que hay aquí · auto: bajar sola lo que falte · fav: { canción: [sí, cuándo] } lo
  // cambiado aquí que el PC aún no cuenta · cola: { ids, orden (sin mezclar), pos, mezcla } · repite: no | todo | una
  let D = { ind: null, rama: '', b: {}, fav: {}, veces: {}, recientes: [], dura: {}, cola: null, repite: 'no' };
  try { D = { ...D, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (e) { /* vacío */ }
  const guarda = () => localStorage.setItem(KEY, JSON.stringify(D));
  const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const n1 = (n, una, varias) => `${Number(n).toLocaleString('es')} ${n === 1 ? una : varias}`;
  const canciones = (n) => n1(n, 'canción', 'canciones'), juegos = (n) => n1(n, 'juego', 'juegos');
  const peso = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB');
  const min = (ms) => { const s = Math.floor((ms || 0) / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const baraja = (l) => { l = l.slice(); for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };

  // ---------- Lo que hay ----------
  let songs = [], albums = [], porId = new Map(), porJuego = new Map();
  function coloca() {
    songs = []; albums = []; porId = new Map(); porJuego = new Map();
    if (!D.ind) return;
    for (const j of D.ind.juegos) { const a = { ...j, songs: [], comps: [] }; porJuego.set(j.k, a); }
    for (const c of D.ind.canciones) {
      const a = porJuego.get(c.j); if (!a) continue;
      const s = { ...c, a, f: `m-${c.i}.${c.e}` }; a.songs.push(s); songs.push(s); porId.set(c.i, s);
      for (const x of c.c) if (!a.comps.includes(x)) a.comps.push(x);
    }
    albums = [...porJuego.values()].filter((a) => a.songs.length);
  }
  let archivos = null;
  const enMovil = () => { if (!archivos) { archivos = new Set(); if (J) try { for (const [n] of JSON.parse(J.files())) if (/^m-[0-9a-f]{40}\.\w+$|^mp-[0-9a-f]+\.pack$/.test(n)) archivos.add(n); } catch (e) { /* nada */ } } return archivos; };
  const tengo = (s) => enMovil().has(s.f);
  const faltan = () => songs.filter((s) => !tengo(s));
  const esFav = (s) => (D.fav[s.i] ? !!D.fav[s.i][0] : !!D.ind && D.ind.fav.includes(s.i));
  const favs = () => songs.filter(esFav);
  const trozo = (a) => (D.img && D.img.m[a.k] && enMovil().has(D.img.n + '.pack') ? [D.img.n, ...D.img.m[a.k]] : null);
  const img = (a) => { const t = a && trozo(a); return t ? `/copia/img/${t[0]}/${t[1]}/${t[2]}` : ''; };
  function consolas() {
    const m = new Map();
    for (const a of albums) { const k = a.p || 'otros'; if (!m.has(k)) m.set(k, { id: k, name: a.pn || 'Otros juegos', corto: a.ps || 'Otros', co: a.p ? a.co : '#4a4f63', albums: [], songs: [] }); m.get(k).albums.push(a); m.get(k).songs.push(...a.songs); }
    return [...m.values()].sort((x, y) => (x.id === 'otros') - (y.id === 'otros') || y.songs.length - x.songs.length);
  }
  function compositores() {
    const m = new Map();
    for (const s of songs) for (const c of s.c) { const k = norm(c); if (!m.has(k)) m.set(k, { k, name: c, songs: [] }); m.get(k).songs.push(s); }
    return [...m.values()].sort((a, b) => b.songs.length - a.songs.length || a.name.localeCompare(b.name, 'es'));
  }

  // ---------- El índice: de la nube o del PC ----------
  function nuevo(ind) {
    if (!ind.entero && D.ind) { // el PC aún está subiendo: las que ya estaban aquí no se tocan
      const c = new Set(ind.canciones.map((x) => x.i)), j = new Set(ind.juegos.map((x) => x.k));
      ind = { ...ind, canciones: [...ind.canciones, ...D.ind.canciones.filter((x) => !c.has(x.i))], juegos: [...ind.juegos, ...D.ind.juegos.filter((x) => !j.has(x.k))] };
    }
    for (const [id, [on, at]] of Object.entries(D.fav)) if (ind.fav.includes(id) === !!on || ind.at > at + 864e5) delete D.fav[id]; // el PC ya lo sabe
    D.ind = ind; coloca(); guarda();
    if (J && ind.entero) { // las que has quitado en el PC, fuera (menos la que suena)
      const van = new Set(songs.map((s) => s.f));
      for (const f of [...enMovil()]) if (/^m-/.test(f) && !van.has(f) && !(est.vivo && f.startsWith('m-' + est.i))) { J.remove(f.replace(/\.\w+$/, '')); archivos.delete(f); }
    }
    pinta();
  }
  function pon(rama, ind) { // nube.js
    D.rama = rama;
    for (const c of ind.canciones) D.b[c.i] = c.b;
    D.portB = ind.portadas ? { n: ind.portadas.n, b: ind.portadas.b } : null;
    if (D.casa && D.ind && D.ind.at > ind.at) return guarda(); // en casa ya se cogió uno más nuevo
    D.casa = false; nuevo(ind);
  }
  async function deCasa(call) {
    const r = await call('GET', '/movil/musica', { timeout: 180000 });
    if (r.status !== 200 || !r.data || !r.data.indice) return;
    D.casa = true; nuevo(r.data.indice); baja();
  }

  // ---------- Bajarla ----------
  let bajada = null, conDatos = false; // { hechas, total, bytes, de }; conDatos: has dicho que sí esta vez
  const red = () => (A ? A.red() : 'wifi');
  const cerca = () => !!(D.casa && U.pc() && U.pc().token && U.cerca());
  async function trae(casa, blobs, nombre, size, avance) {
    const mide = () => { const f = JSON.parse(J.files()).find((x) => x[0] === nombre); if (f && f[1] === size) { enMovil().add(nombre); return true; } if (f) J.remove(nombre.replace(/\.\w+$/, '')); return false; };
    if (cerca() && (await C.downloadFile(`http://${U.pc().host}/movil/musica/${casa}`, { 'X-Relicario-Token': U.pc().token }, nombre, avance)) && mide()) return true;
    if (!blobs || !window.RelNube.activa()) return false;
    const partes = blobs.map((_, i) => (blobs.length > 1 ? nombre.replace(/\.(\w+)$/, `-${i}.trozo`) : nombre)); let antes = 0;
    for (let i = 0; i < blobs.length; i++) {
      const d = await window.RelNube.paquete({ sha: blobs[i] }); let v = 0;
      if (!(await C.downloadFile(d.url, d.headers, partes[i], (n) => { v = n; if (avance) avance(antes + n); }))) return false;
      antes += v;
    }
    if (blobs.length > 1 && !A.une(nombre, JSON.stringify(partes))) return false;
    return mide();
  }
  const traeCancion = (s, avance) => trae(s.i, D.b[s.i], s.f, s.s, avance).then((ok) => {
    if (ok) { const d = A ? A.dura(s.f) : 0; if (d) D.dura[s.i] = d; guarda(); document.querySelectorAll(`[data-s="${s.i}"]`).forEach((e) => { e.classList.remove('falta'); const m = e.querySelector('.mu-d'); if (m) m.textContent = d ? min(d) : ''; }); }
    return ok;
  });
  let poniendo = false;
  async function portadas() {
    const p = D.ind && D.ind.portadas; if (!p || !J || poniendo || (D.img && D.img.n === p.n && enMovil().has(p.n + '.pack'))) return;
    poniendo = true;
    try {
      if (!(await trae(p.n, D.portB && D.portB.n === p.n ? [D.portB.b] : null, p.n + '.pack', p.size))) return;
      D.img = { n: p.n, m: p.img }; guarda();
      for (const f of [...enMovil()]) if (/^mp-/.test(f) && f !== p.n + '.pack') { J.remove(f.replace('.pack', '')); archivos.delete(f); }
      pinta();
    } finally { poniendo = false; }
  }
  async function baja() {
    if (!J || !D.ind) return;
    portadas(); // pesan poco: siempre
    if (!D.auto || bajada || red() === 'nada' || (red() === 'datos' && !conDatos)) return;
    const fv = new Set(favs()), cola = faltan().filter((s) => cerca() || D.b[s.i]).sort((a, b) => fv.has(b) - fv.has(a));
    if (!cola.length) return;
    const yo = bajada = { hechas: 0, total: cola.length, bytes: 0, de: cola.reduce((n, s) => n + s.s, 0) }, va = new Map();
    if (J.freeSpace() < yo.de * 1.05) { bajada = null; D.auto = false; guarda(); U.aviso('No hay sitio en el móvil para toda tu música'); return pintaBajada(); }
    pantalla(); pintaBajada();
    let mal = 0;
    const uno = async () => {
      while (cola.length && mal < 4 && bajada === yo && (red() !== 'datos' || conDatos)) {
        const s = cola.shift(), ok = await traeCancion(s, (n) => { va.set(s.i, n); yo.ahora = [...va.values()].reduce((a, b) => a + b, 0); pintaBajada(); });
        va.delete(s.i); if (ok) { mal = 0; yo.bytes += s.s; } else mal++;
        yo.hechas++; pintaBajada();
      }
    };
    await Promise.all([uno(), uno()]);
    if (bajada !== yo) return; // la has parado
    bajada = null; conDatos = false; pantalla(); pintaBajada();
    if (!faltan().length) U.aviso('Tu música ya está en el móvil');
  }
  function para() { bajada = null; D.auto = false; conDatos = false; guarda(); pantalla(); pintaBajada(); }
  function quita() {
    para(); if (A) A.haz('pausa', 0);
    for (const f of [...enMovil()]) if (/^m-/.test(f)) { J.remove(f.replace(/\.\w+$/, '')); archivos.delete(f); }
    D.cola = null; D.dura = {}; guarda(); pinta(); U.aviso('Música quitada del móvil');
  }
  // Escuchando música la pantalla se puede apagar; en lo demás, y mientras se baja, sigue como siempre.
  const pantalla = () => { if (A) A.pantalla(U.pantalla() !== 'musica' || !!bajada); };

  // ---------- Sonar ----------
  let est = { vivo: false, pos: 0, i: '', suena: false, t: 0, d: 0 }, en = 0;
  const deJava = (s) => ({ i: s.i, f: s.f, t: s.t, g: s.a.t, c: s.c.join(', '), p: trozo(s.a) });
  const enCola = () => (D.cola ? D.cola.ids.map((i) => porId.get(i)).filter((s) => s && tengo(s)) : []);
  const ahora = () => (est.vivo ? porId.get(est.i) || null : D.cola ? porId.get(D.cola.ids[D.cola.pos]) || null : null);
  const tiempo = () => (est.vivo ? Math.min(est.t + (est.suena && est.d ? Date.now() - en : 0), est.d || Infinity) : 0);
  function manda(ids, pos) { const l = ids.map((i) => porId.get(i)); A.repite(D.repite); A.pon(JSON.stringify(l.map(deJava)), pos); }
  function toca(lista, desde, mezcla) {
    const l = lista.filter(tengo); if (!A) return;
    if (!l.length) return U.aviso(lista.length ? 'Aún no están en el móvil' : 'No hay canciones aquí');
    const orden = l.map((s) => s.i); let ids = orden, pos = 0;
    if (desde) pos = orden.indexOf(desde.i);
    if (mezcla) { ids = baraja(orden); if (desde) { ids = [desde.i, ...ids.filter((i) => i !== desde.i)]; } pos = 0; }
    D.cola = { ids, orden, pos, mezcla: !!mezcla }; guarda(); U.vibra(10); manda(ids, pos);
  }
  let espero = '';
  async function elige(s, lista) {
    espero = '';
    if (tengo(s)) return toca(lista, s, false);
    if (!cerca() && !D.b[s.i]) return U.aviso('Esta canción aún no ha llegado del PC');
    espero = s.i; U.aviso('Bajando «' + s.t + '»…');
    const ok = await traeCancion(s);
    if (espero !== s.i) return; // has elegido otra mientras
    if (ok) toca(lista, s, false); else U.aviso('No he podido bajarla. ¿Tienes internet?');
  }
  function haz(que, n = 0) {
    if (!A) return;
    if (est.vivo) return A.haz(que, n);
    const q = enCola(); if (!q.length || que === 'pausa' || que === 'busca') return; // el servicio ya se había cerrado: se sigue por donde iba
    const s = ahora(), i = Math.max(0, q.indexOf(s)), p = que === 'siguiente' ? (i + 1) % q.length : que === 'anterior' ? Math.max(0, i - 1) : que === 'salta' ? n : i;
    D.cola.ids = q.map((x) => x.i); D.cola.pos = p; guarda(); manda(D.cola.ids, p);
  }
  function mezcla() {
    const c = D.cola; if (!c) return;
    const s = ahora(), otras = c.orden.filter((i) => porId.has(i) && (!s || i !== s.i));
    c.mezcla = !c.mezcla;
    if (c.mezcla) { c.ids = [...(s ? [s.i] : []), ...baraja(otras)]; c.pos = 0; } else { c.ids = c.orden.filter((i) => porId.has(i)); c.pos = Math.max(0, s ? c.ids.indexOf(s.i) : 0); }
    guarda(); if (est.vivo) A.ordena(JSON.stringify(c.ids.map((i) => deJava(porId.get(i)))), c.pos);
    U.aviso(c.mezcla ? 'Aleatorio' : 'En orden'); pintaSuena();
  }
  function repite() { D.repite = { no: 'todo', todo: 'una', una: 'no' }[D.repite]; guarda(); if (A) A.repite(D.repite); U.aviso({ no: 'Sin repetir', todo: 'Repite todo', una: 'Repite esta canción' }[D.repite]); pintaSuena(); }
  function alaCola(lista) {
    const l = lista.filter(tengo).map((s) => s.i), c = D.cola; if (!l.length) return U.aviso('Aún no están en el móvil');
    if (!c || !est.vivo) return toca(lista);
    const n = l.filter((i) => !c.ids.includes(i)); c.ids.push(...n); c.orden.push(...n); guarda();
    A.ordena(JSON.stringify(c.ids.map((i) => deJava(porId.get(i)))), c.pos); U.aviso(canciones(l.length) + ' a la cola'); pintaSuena();
  }
  let ultima = '';
  window.__musica = (e) => {
    est = e; en = Date.now();
    if (e.vivo && D.cola) {
      if (D.cola.pos !== e.pos) { D.cola.pos = e.pos; guarda(); }
      const s = porId.get(e.i);
      if (s && e.suena && e.i !== ultima) { ultima = e.i; D.veces[s.a.k] = (D.veces[s.a.k] || 0) + 1; D.recientes = [s.a.k, ...D.recientes.filter((k) => k !== s.a.k)].slice(0, 12); guarda(); }
    }
    pintaSuena();
  };
  let tarde = 0;
  function corazon(s) {
    const on = !esFav(s); D.fav[s.i] = [on, Date.now()]; guarda();
    S.apuntaFav({ tipo: 'fav', id: 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), at: Date.now(), c: s.i, on });
    clearTimeout(tarde); tarde = setTimeout(U.alDia, 4000);
    U.vibra(12); U.aviso(on ? 'En Favoritas' : 'Quitada de Favoritas');
    if (vista.t === 'favoritas') pinta(); else document.querySelectorAll(`[data-fav="${s.i}"]`).forEach((b) => b.classList.toggle('on', on));
  }

  // ---------- Dibujos ----------
  const svg = (d, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${d}</svg>`;
  const I = {
    toca: svg('<path d="M8 5.2v13.6L19 12z"/>', 'll'), pausa: svg('<path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/>', 'll'), sig: svg('<path d="M6 5.5v13l9-6.5zM16 5.5h2.4v13H16z"/>', 'll'), ant: svg('<path d="M18 5.5v13L9 12zM5.6 5.5H8v13H5.6z"/>', 'll'),
    mezcla: svg('<path d="M3.5 7H7c3.5 0 5.5 10 9.5 10h3.5M3.5 17H7c1.4 0 2.5-1.6 3.5-3.6M13.5 9.8C14.3 8.1 15.2 7 16.5 7H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"/>'),
    repite: svg('<path d="M4.5 11V9.5a3 3 0 0 1 3-3H19M16.5 4 19 6.5 16.5 9M19.5 13v1.5a3 3 0 0 1-3 3H5M7.5 20 5 17.5 7.5 15"/>'),
    cor: svg('<path d="M12 20S4 15.2 4 9.4A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 8 2.1C20 15.2 12 20 12 20z"/>'), baja: svg('<path d="M12 4v10.5M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>'), cierra: svg('<path d="M5 9l7 7 7-7"/>'), cola: svg('<path d="M4 7h16M4 12h16M4 17h10"/>'),
  };
  const hue = (t) => { let h = 0; for (const c of String(t)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const port = (a, cls = '') => { const u = img(a); return `<span class="mu-cov ${cls}${u && a.caja ? ' caja' : ''}">${u ? `${a.caja ? `<img class="f" src="${u}" alt="" loading="lazy">` : ''}<img src="${u}" alt="" loading="lazy" decoding="async">` : `<i style="--h:${hue(a ? a.t : '')}">${esc(a ? a.t.slice(0, 1) : '♪')}</i>`}</span>`; };
  const eq = '<span class="mu-eq"><i></i><i></i><i></i></span>';
  const tarj = (a) => `<button class="mu-t" data-al="${esc(a.k)}">${port(a)}<b>${esc(a.t)}</b><small>${esc(a.pn || a.comps.slice(0, 2).join(', ') || 'Otros juegos')}</small></button>`;
  let listas = {};
  function filas(l, id, { num = false } = {}) {
    listas[id] = l; const s0 = ahora();
    return `<div class="mu-filas" data-l="${id}">${l.map((s, i) => `<div class="mu-f${tengo(s) ? '' : ' falta'}${s0 && s0.i === s.i ? ' suena' : ''}" data-s="${s.i}"><button class="mu-fb" data-n="${i}">${num ? `<span class="mu-n">${i + 1}</span>` : port(s.a, 'chico')}
      <span class="mu-tx"><b>${esc(s.t)}</b><small>${esc([num ? '' : s.a.t, s.c.join(', ')].filter(Boolean).join(' · '))}</small></span>${eq}<span class="mu-d">${D.dura[s.i] ? min(D.dura[s.i]) : ''}</span><span class="mu-nob">${I.baja}</span></button>
      <button class="mu-cor${esFav(s) ? ' on' : ''}" data-fav="${s.i}" aria-label="Favorita">${I.cor}</button></div>`).join('')}</div>`;
  }
  const botones = (id, cola) => `<div class="mu-bts"><button class="mu-gran" data-toca="${id}">${I.toca}Escuchar</button><button class="mu-gran b" data-mez="${id}">${I.mezcla}Aleatorio</button>${cola ? `<button class="mu-gran b solo" data-acola="${id}" aria-label="Añadir a la cola">${I.cola}</button>` : ''}</div>`;
  const cabeza = (dib, ante, tit, sub) => `<header class="mu-cab">${dib}<p class="kicker">${esc(ante)}</p><h1>${esc(tit)}</h1>${sub ? `<p class="dim">${esc(sub)}</p>` : ''}</header>`;
  const cara = (n, cls = '') => `<span class="mu-cara ${cls}" style="--h:${hue(n)}">${esc(n.slice(0, 1))}</span>`;

  // ---------- Pantalla ----------
  const SECC = [['inicio', 'Inicio'], ['todas', 'Canciones'], ['consolas', 'Por consola'], ['compositores', 'Compositores'], ['favoritas', 'Favoritas'], ['cola', 'Cola']];
  let vista = { t: 'inicio' }, atrasV = [], busca = '', orden = 'az';
  const saludo = () => { const h = new Date().getHours(); return (h < 6 || h >= 21 ? 'Buenas noches' : h < 14 ? 'Buenos días' : 'Buenas tardes') + (D.ind && D.ind.nombre ? ', ' + D.ind.nombre : ''); };
  function vacio() {
    const conNube = window.RelNube.activa(), conPc = U.pc() && U.pc().token;
    const t = conNube ? 'En relicario del PC, ve a <b>Ajustes › Cuentas y datos › Entrar en relicario</b> y pulsa <b>«Subir mi música para el móvil»</b>. Irá llegando sola.'
      : conPc ? 'Abre relicario en casa, con el escáner encendido, y tus canciones aparecerán aquí.' : 'Entra con el mismo GitHub que en el PC y tus canciones se vienen contigo.';
    return `<div class="mu-vacio"><span class="mu-cara todo">♫</span><h1>Tu música, aquí</h1><p>${t}</p>${conNube || conPc ? '<button class="btn2" id="mu-mira">Mirar otra vez</button>' : '<button class="btn" id="mu-entra">Entrar</button>'}</div>`;
  }
  function lista(q) {
    const w = norm(q).split(/\s+/).filter(Boolean), l = songs.filter((s) => { const t = norm([s.t, s.a.t, ...s.c].join(' ')); return w.every((x) => t.includes(x)); });
    return l.sort(orden === 'juego' ? (a, b) => a.a.t.localeCompare(b.a.t, 'es', { numeric: true }) || songs.indexOf(a) - songs.indexOf(b) : (a, b) => a.t.localeCompare(b.t, 'es', { numeric: true }));
  }
  function cuerpo() {
    const v = vista; listas = {};
    if (v.t === 'inicio') {
      const rec = D.recientes.map((k) => porJuego.get(k)).filter((a) => a && a.songs.length), veces = (a) => D.veces[a.k] || 0;
      const rap = [...rec, ...albums.filter((a) => !rec.includes(a)).sort((a, b) => veces(b) - veces(a) || b.songs.filter(esFav).length - a.songs.filter(esFav).length)].slice(0, 6);
      const cs = compositores(), hoy = new Date(), dia = cs.length ? cs[(hoy.getDate() + hoy.getMonth() * 31) % Math.min(cs.length, 8)] : null;
      return `<h1 class="mu-h1">${esc(saludo())}</h1><div id="mu-baja"></div>
        <div class="mu-rap">${rap.map((a) => `<button data-al="${esc(a.k)}">${port(a, 'chico')}<b>${esc(a.t)}</b></button>`).join('')}</div>
        <h2>Radios por consola</h2><div class="mu-tira">${consolas().map((c) => `<button class="mu-radio" data-radio="${esc(c.id)}" style="--c:${esc(c.co || `hsl(${hue(c.name)},45%,35%)`)}"><span>RADIO</span><b>${esc(c.corto)}</b><small>${canciones(c.songs.length)}</small></button>`).join('')}</div>
        ${dia ? `<h2>${esc(dia.name)} <small>compositor del día</small></h2><div class="mu-tira">${[...new Set(dia.songs.map((s) => s.a))].map(tarj).join('')}</div>` : ''}
        <h2>Todos tus juegos <small>${albums.length}</small></h2><div class="mu-reja">${albums.map(tarj).join('')}</div>
        ${songs.some(tengo) ? `<button class="link mu-quita" id="mu-quita">Quitar la música del móvil</button>` : ''}`;
    }
    if (v.t === 'todas') return `<div class="mu-busca"><input id="mu-q" type="search" placeholder="Canción, juego o compositor" value="${esc(busca)}" autocomplete="off"><button class="chip" id="mu-ord">${orden === 'juego' ? 'Por juego' : 'A–Z'}</button></div>${botones('t')}<div id="mu-l">${filas(lista(busca), 't')}</div>`;
    if (v.t === 'consolas') return consolas().map((c) => `<h2>${esc(c.name)} <small>${canciones(c.songs.length)}</small><button class="mu-mez" data-radio="${esc(c.id)}" aria-label="Aleatorio">${I.mezcla}</button></h2><div class="mu-tira">${c.albums.map(tarj).join('')}</div>`).join('');
    if (v.t === 'compositores') return `<div class="mu-reja gente">${compositores().map((c) => `<button class="mu-p" data-comp="${esc(c.k)}">${cara(c.name)}<b>${esc(c.name)}</b><small>${canciones(c.songs.length)}</small></button>`).join('')}</div>`;
    if (v.t === 'comp') { const c = compositores().find((x) => x.k === v.k); return c ? cabeza(cara(c.name, 'gran'), 'Compositor', c.name, `${canciones(c.songs.length)} · ${juegos(new Set(c.songs.map((s) => s.a)).size)}`) + botones('c') + filas(c.songs, 'c') : ''; }
    if (v.t === 'favoritas') { const f = favs(); return cabeza(`<span class="mu-cara gran fav">${I.cor}</span>`, 'Tu lista', 'Favoritas', f.length ? canciones(f.length) : 'Toca el corazón de una canción para guardarla aquí') + (f.length ? botones('f') + filas(f, 'f') : ''); }
    if (v.t === 'cola') {
      const l = D.cola ? D.cola.ids.slice(D.cola.pos).map((i) => porId.get(i)).filter(Boolean) : [];
      return l.length ? `<p class="dim mu-sub">${canciones(l.length)}${D.cola.mezcla ? ' · aleatorio' : ''}</p>${filas(l, 'q')}` : '<p class="note center">Pon un juego, una consola o un compositor y lo que venga después saldrá aquí.</p>';
    }
    if (v.t === 'album') {
      const a = porJuego.get(v.k); if (!a) return '';
      return cabeza(port(a, 'gran'), [a.pn || 'Otros juegos', a.y || '', a.d].filter(Boolean).join(' · '), a.t, [a.comps.join(', '), canciones(a.songs.length)].filter(Boolean).join(' · ')) + botones('a', true) + filas(a.songs, 'a', { num: true });
    }
    return '';
  }
  function pintaBajada() {
    const el = document.getElementById('mu-baja'); if (!el) return;
    const f = faltan(), b = bajada;
    if (b) {
      const p = Math.min(100, Math.round(((b.bytes + (b.ahora || 0)) / b.de) * 100));
      el.innerHTML = `<div class="mu-aviso"><b>Bajando tu música</b><span>${Math.min(b.hechas + 1, b.total)} de ${b.total} · puedes ir escuchando las que ya están</span><div class="bar"><i style="width:${p}%"></i></div><button class="link" id="mu-para">Parar</button></div>`;
      $('#mu-para').onclick = para; return;
    }
    const pueden = f.filter((s) => cerca() || D.b[s.i]);
    if (!pueden.length) { el.innerHTML = ''; return; }
    const r = red(), mb = peso(pueden.reduce((n, s) => n + s.s, 0)), todas = f.length === songs.length;
    el.innerHTML = `<div class="mu-aviso"><b>${todas ? 'Lleva tu música en el móvil' : `Faltan ${canciones(f.length)}`}</b><span>${canciones(pueden.length)} · ${mb}${r === 'datos' ? '. Ahora estás con datos' : r === 'nada' ? '. Ahora no hay internet' : todas ? '. Luego suena sin internet' : ''}</span>
      ${r === 'nada' ? '' : `<div class="mu-bts">${r === 'datos' ? `${D.auto ? '' : '<button class="mu-gran" id="mu-wifi">Cuando haya wifi</button>'}<button class="mu-gran b" id="mu-ya">Bajarla ya</button>` : '<button class="mu-gran" id="mu-ya">Bajar</button>'}</div>`}</div>`;
    if ($('#mu-wifi')) $('#mu-wifi').onclick = () => { D.auto = true; guarda(); U.aviso('Se bajará sola al abrir la app con wifi'); pintaBajada(); };
    if ($('#mu-ya')) $('#mu-ya').onclick = () => { D.auto = true; conDatos = r === 'datos'; guarda(); U.vibra(15); baja(); };
  }
  function ata(el) {
    const de = (s, f) => el.querySelectorAll(s).forEach((b) => (b.onclick = () => f(b)));
    de('[data-al]', (b) => entra({ t: 'album', k: b.dataset.al }));
    de('[data-comp]', (b) => entra({ t: 'comp', k: b.dataset.comp }));
    de('[data-radio]', (b) => { const c = consolas().find((x) => x.id === b.dataset.radio); toca(c.songs, null, true); });
    de('[data-toca]', (b) => toca(listas[b.dataset.toca]));
    de('[data-mez]', (b) => toca(listas[b.dataset.mez], null, true));
    de('[data-acola]', (b) => alaCola(listas[b.dataset.acola]));
    de('[data-fav]', (b) => corazon(porId.get(b.dataset.fav)));
    de('[data-n]', (b) => { const id = b.closest('[data-l]').dataset.l, l = listas[id], s = l[+b.dataset.n]; if (id === 'q') { haz('salta', D.cola.ids.indexOf(s.i)); U.vibra(10); } else elige(s, l); });
  }
  function pinta() {
    if (!U || U.pantalla() !== 'musica') return;
    const con = !!songs.length, viejo = $('#mu-c'), y = viejo ? viejo.scrollTop : 0, dentro = vista.t === 'album' || vista.t === 'comp';
    if (document.activeElement && document.activeElement.id === 'mu-q') return; // estás escribiendo: ya se pintará
    app.innerHTML = `<div class="mu">${!con ? vacio() : `${dentro ? '<button class="mu-atras" id="mu-atras" aria-label="Volver">‹</button>' : `<div class="filtros">${SECC.map(([k, t]) => `<button class="chip${vista.t === k ? ' on' : ''}" data-sec="${k}">${t}</button>`).join('')}</div>`}
      <div class="mu-c" id="mu-c">${cuerpo()}</div><div class="mu-mini" id="mu-mini" hidden></div>`}</div>`;
    if (!con) {
      if ($('#mu-mira')) $('#mu-mira').onclick = () => { U.buscaPc(); U.alDia(); U.aviso('Mirando…'); };
      if ($('#mu-entra')) $('#mu-entra').onclick = () => U.verEntrar();
      return;
    }
    const c = $('#mu-c'); c.scrollTop = y; ata(c);
    app.querySelectorAll('[data-sec]').forEach((b) => { b.onclick = () => { vista = { t: b.dataset.sec }; atrasV = []; U.vibra(8); pinta(); $('#mu-c').scrollTop = 0; }; if (b.classList.contains('on')) b.scrollIntoView({ block: 'nearest', inline: 'center' }); });
    if ($('#mu-atras')) $('#mu-atras').onclick = vuelve;
    if ($('#mu-q')) $('#mu-q').oninput = () => { busca = $('#mu-q').value; const l = $('#mu-l'); l.innerHTML = filas(lista(busca), 't'); ata(l); };
    if ($('#mu-ord')) $('#mu-ord').onclick = () => { orden = orden === 'juego' ? 'az' : 'juego'; pinta(); };
    const q = $('#mu-quita'); if (q) q.onclick = () => { if (q.dataset.si) return quita(); q.dataset.si = 1; q.textContent = '¿Seguro? Se puede volver a bajar'; };
    pintaBajada(); pintaSuena();
  }
  function entra(v) { atrasV.push([vista, $('#mu-c').scrollTop]); vista = v; U.vibra(8); pinta(); $('#mu-c').scrollTop = 0; }
  function vuelve() { const p = atrasV.pop(); if (!p) return false; vista = p[0]; pinta(); $('#mu-c').scrollTop = p[1]; return true; }

  // ---------- Lo que suena: la barra y la pantalla entera ----------
  let firma = '';
  function pintaSuena() {
    const s = ahora(), m = document.getElementById('mu-mini'), g = document.getElementById('mu-ahora');
    document.querySelectorAll('.mu-f').forEach((f) => { const si = !!s && f.dataset.s === s.i; f.classList.toggle('suena', si); f.classList.toggle('quieta', si && !est.suena); });
    if (m) {
      m.hidden = !s;
      if (s) {
        m.innerHTML = `<button class="mu-mb" id="mu-abre">${port(s.a, 'chico')}<span class="mu-tx"><b>${esc(s.t)}</b><small>${esc(s.a.t)}</small></span></button><button class="mu-ic" data-h="${est.suena ? 'pausa' : 'toca'}" aria-label="${est.suena ? 'Pausa' : 'Seguir'}">${est.suena ? I.pausa : I.toca}</button><button class="mu-ic" data-h="siguiente" aria-label="Siguiente">${I.sig}</button><i class="mu-pr"></i>`;
        $('#mu-abre').onclick = () => { U.vibra(8); grande(); };
        m.querySelectorAll('[data-h]').forEach((b) => (b.onclick = () => haz(b.dataset.h)));
      }
    }
    if (vista.t === 'cola' && U.pantalla() === 'musica') { const f = s ? s.i + (D.cola ? D.cola.ids.length + String(D.cola.mezcla) : '') : ''; if (f !== firma) { firma = f; const c = $('#mu-c'); if (c) { c.innerHTML = cuerpo(); ata(c); pintaSuena(); } } }
    if (g) { if (s) pintaGrande(g, s); else cierra(); }
    avanza();
  }
  function avanza() {
    const t = tiempo(), d = est.vivo ? est.d : 0, p = d ? (t / d) * 100 : 0;
    const l = document.querySelector('.mu-pr'); if (l) l.style.width = p + '%';
    const r = document.getElementById('mu-r');
    if (r && !r.dataset.tira) { r.max = d || 1; r.value = t; r.style.setProperty('--p', p + '%'); document.getElementById('mu-t0').textContent = min(t); document.getElementById('mu-t1').textContent = min(d || D.dura[(ahora() || {}).i]); }
  }
  setInterval(() => { if (!document.hidden && est.suena) avanza(); }, 500);
  function grande() {
    if (!ahora() || document.getElementById('mu-ahora')) return;
    const g = document.createElement('div'); g.id = 'mu-ahora'; g.className = 'mu-ahora'; document.body.appendChild(g);
    let y0 = null; // deslizando hacia abajo se cierra
    g.ontouchstart = (e) => { y0 = g.scrollTop <= 0 && e.target.id !== 'mu-r' ? e.touches[0].clientY : null; };
    g.ontouchend = (e) => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 110) cierra(); };
    pintaGrande(g, ahora()); avanza();
  }
  function pintaGrande(g, s) {
    const y = g.scrollTop, u = img(s.a), sig = D.cola ? D.cola.ids.slice(D.cola.pos + 1, D.cola.pos + 21).map((i) => porId.get(i)).filter(Boolean) : [];
    if (g.dataset.i !== s.i) { // la canción es otra: entero. Si no, solo los botones, para no parpadear
      g.dataset.i = s.i;
      g.innerHTML = `${u ? `<img class="mu-fondo" src="${u}" alt="">` : ''}<div class="mu-ah-t"><button id="mu-cierra" aria-label="Cerrar">${I.cierra}</button><span>${esc(s.a.pn || 'Otros juegos')}</span><i></i></div>
        ${port(s.a, 'enorme')}<div class="mu-ah-n"><div><h1>${esc(s.t)}</h1><p>${esc([s.a.t, s.c.join(', ')].filter(Boolean).join(' · '))}</p></div><button class="mu-cor${esFav(s) ? ' on' : ''}" data-fav="${s.i}" aria-label="Favorita">${I.cor}</button></div>
        <input type="range" id="mu-r" min="0" step="500" aria-label="Por dónde va"><div class="mu-ts"><span id="mu-t0"></span><span id="mu-t1"></span></div><div class="mu-man" id="mu-man"></div><div id="mu-sig"></div>`;
      $('#mu-cierra', g).onclick = cierra;
      g.querySelector('[data-fav]').onclick = () => corazon(s);
      const r = $('#mu-r', g);
      r.oninput = () => { r.dataset.tira = 1; r.style.setProperty('--p', (r.value / r.max) * 100 + '%'); $('#mu-t0', g).textContent = min(+r.value); };
      r.onchange = () => { delete r.dataset.tira; haz('busca', +r.value); };
      g.scrollTop = y;
    }
    $('#mu-man', g).innerHTML = `<button class="mu-ic${D.cola && D.cola.mezcla ? ' on' : ''}" data-m="mezcla" aria-label="Aleatorio">${I.mezcla}</button><button class="mu-ic" data-m="anterior" aria-label="Anterior">${I.ant}</button><button class="mu-ic play" data-m="${est.suena ? 'pausa' : 'toca'}" aria-label="${est.suena ? 'Pausa' : 'Seguir'}">${est.suena ? I.pausa : I.toca}</button><button class="mu-ic" data-m="siguiente" aria-label="Siguiente">${I.sig}</button><button class="mu-ic${D.repite !== 'no' ? ' on' : ''}" data-m="repite" aria-label="Repetir">${I.repite}${D.repite === 'una' ? '<b>1</b>' : ''}</button>`;
    g.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => { U.vibra(8); ({ mezcla, repite }[b.dataset.m] || (() => haz(b.dataset.m)))(); }));
    $('#mu-sig', g).innerHTML = sig.length ? `<h2>A continuación</h2><div class="mu-filas">${sig.map((x, i) => `<div class="mu-f"><button class="mu-fb" data-q="${D.cola.pos + 1 + i}">${port(x.a, 'chico')}<span class="mu-tx"><b>${esc(x.t)}</b><small>${esc(x.a.t)}</small></span></button></div>`).join('')}</div>` : '';
    g.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => haz('salta', +b.dataset.q)));
  }
  function cierra() { const g = document.getElementById('mu-ahora'); if (!g) return false; g.remove(); return true; }

  // ---------- Arranque ----------
  function ver() { U.pon('musica'); U.pintaBarra(); pinta(); U.alDia(); }
  function inicia(u) {
    U = u; ({ $, esc, app } = u); coloca();
    if (A) { A.repite(D.repite); A.estado(); } // si ya estaba sonando, se recoge por dónde va
  }
  // Botón «atrás»: true si se ha quedado en Música.
  function atras() { return cierra() || (U.pantalla() === 'musica' && vuelve()); }
  window.RelMusica = { inicia, ver, pon, deCasa, baja, atras, cierra, pantalla, get rama() { return D.rama; } };
})();
