// relicario en el móvil (2.27.0) — sobres y álbum, la parte sin pantallas (las pantallas, en hoy.js).
//
// El PC manda cómo está la colección (POST /movil/sincronizar) y el móvil guarda esa copia. Cada sobre que se abre aquí se
// apunta en «hechos» con un id propio y se queda ahí hasta que el PC dice que lo ha sumado; así se puede abrir sin
// conexión y nada cuenta dos veces. El reparto de cartas es el mismo del PC (makePack en renderer/ext/sobres.js): si
// cambia allí, hay que cambiarlo aquí (las probabilidades ya vienen del PC en «reglas»).
(function () {
  'use strict';
  const J = window.RelicarioCopia || null, C = window.RelCopia;
  const KEY = 'rel.sobres';
  let D = { pc: null, hechos: [], hoy: null }; // pc: estado del PC con lo de aquí ya sumado · hoy: cartas a la vista, sin guardar
  try { D = { ...D, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch (e) { /* vacío */ }
  const guarda = () => localStorage.setItem(KEY, JSON.stringify(D));
  const oyentes = new Set(), avisa = () => oyentes.forEach((f) => f());

  const dos = (n) => String(n).padStart(2, '0');
  const iso = (d = new Date()) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];
  const hay = () => !!D.pc;

  // ---------- Sobres que hay ----------
  const ms = () => D.pc.reglas.ms, max = () => D.pc.reglas.max;
  function porTiempo() {
    const now = Date.now(); let n = Math.floor((now - D.pc.refAt) / ms());
    if (n >= max()) { D.pc.refAt = now - max() * ms(); n = max(); }
    return Math.max(0, n);
  }
  const quedan = () => (hay() ? porTiempo() + D.pc.extra : 0);
  const siguiente = () => D.pc.refAt + (porTiempo() + 1) * ms();
  const racha = () => { const p = D.pc; return p && (p.last === iso() || p.last === iso(new Date(Date.now() - 864e5))) ? p.streak : 0; };

  // ---------- Reparto (igual que en el PC) ----------
  const carta = (k) => mapa().get(k) || null;
  let mapaDe = null, mapaC = null;
  function mapa() { if (mapaDe !== D.pc) { mapaDe = D.pc; mapaC = new Map(((D.pc && D.pc.album) || []).map((c) => [c.k, c])); } return mapaC; }
  function deEstrellas(list, st) {
    for (const t of [st, st - 1, st - 2, st - 3, st - 4, st + 1, st + 2, st + 3, st + 4]) {
      if (t < 1 || t > 5) continue;
      const l = list.filter((x) => x.st === t); if (l.length) return l;
    }
    return list;
  }
  function tira() { let x = Math.random(); const S = D.pc.reglas.sorteo; for (let i = 0; i < 5; i++) { if (x < S[i]) return i + 1; x -= S[i]; } return 1; }
  function reparte() {
    const R = D.pc.reglas, A = D.pc.album, tengo = D.pc.cards;
    const todas = A.filter((c) => c.r !== 'skin' && c.r !== 'gif'), skins = A.filter((c) => c.r === 'skin'), anim = A.filter((c) => c.r === 'gif');
    const usadas = new Set(), out = [];
    const porTipo = (l) => { const t = rnd([...new Set(l.map((x) => x.r))]); return rnd(l.filter((x) => x.r === t)); };
    for (let n = 0; n < 5 && todas.length; n++) {
      const st = tira(), libres = todas.filter((c) => !usadas.has(c.k)); if (!libres.length) break;
      const nuevas = deEstrellas(libres.filter((c) => !tengo[c.k]), st), cualquiera = deEstrellas(libres, st);
      const c = R.repetidas && (!nuevas.length || Math.random() >= 0.55) ? porTipo(cualquiera) : nuevas.length ? porTipo(nuevas) : rnd(cualquiera);
      usadas.add(c.k); out.push(c);
    }
    if (skins.length && Math.random() < R.skin) {
      const st = tira(), nuevas = deEstrellas(skins.filter((c) => !tengo[c.k]), st);
      if (nuevas.length || R.repetidas) {
        const c = rnd(nuevas.length && !(R.repetidas && Math.random() >= 0.55) ? nuevas : deEstrellas(skins, st));
        if (out.length >= 5) out[Math.floor(Math.random() * out.length)] = c; else out.push(c);
      }
    }
    if (anim.length && Math.random() < R.animada) {
      const nuevas = anim.filter((c) => !tengo[c.k]);
      if (nuevas.length || R.repetidas) { const c = rnd(nuevas.length ? nuevas : anim); if (out.length >= 5) out[4] = c; else out.push(c); }
    }
    const ORDEN = { skin: 1, v3d: 2, gif: 3 };
    return out.sort((a, b) => a.st - b.st || (ORDEN[a.r] || 0) - (ORDEN[b.r] || 0));
  }

  // Suma un sobre a una copia del estado (al abrirlo y, si el PC aún no lo tiene, encima de lo que mande el PC).
  function suma(p, ev) {
    if (ev.tipo === 'fav') return;
    if (ev.tipo === 'diario') return window.RelDiario.suma(p, ev); // 3.3.0
    if (ev.tipo !== 'sobre') return window.RelRetos.suma(p, ev); // 3.1.0
    if (ev.regalo && p.extra > 0) p.extra--;
    else { p.refAt = Math.max(p.refAt, ev.at - p.reglas.max * p.reglas.ms) + p.reglas.ms; p.abiertos++; }
    const dias = new Set(p.dias || []); dias.add(ev.dia); p.dias = [...dias].sort().slice(-400);
    p.last = p.dias[p.dias.length - 1];
    const antes = (d) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() - 1); return iso(x); };
    let n = 1; for (let d = antes(p.last); dias.has(d); d = antes(d)) n++;
    p.streak = n; p.packs++;
    for (const k of ev.cards) { const h = p.cards[k]; p.cards[k] = { n: (h ? h.n : 0) + 1, d: h && h.d < ev.dia ? h.d : ev.dia }; }
  }
  function abre() {
    if (!hay() || quedan() < 1) return null;
    const cs = reparte(); if (!cs.length) return null;
    const p = D.pc, ev = { tipo: 'sobre', id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10), at: Date.now(), dia: iso(), regalo: p.extra > 0, n: p.abiertos, cards: cs.map((c) => c.k) };
    const rep = cs.map((c) => (p.cards[c.k] ? 1 : 0));
    suma(p, ev); ev.ref = p.refAt;
    D.hechos.push(ev);
    D.hoy = { num: p.packs, cards: ev.cards, rep, abajo: cs.map(() => 1) };
    guarda(); avisa();
    return D.hoy;
  }
  function gira(i) { if (D.hoy && D.hoy.abajo[i]) { D.hoy.abajo[i] = 0; guarda(); } }
  // ¿Es nueva y sigue boca abajo? Hasta girarla no se enseña en Hoy ni en el álbum.
  const tapada = (k) => !!D.hoy && D.hoy.cards.some((c, i) => c === k && D.hoy.abajo[i] && !D.hoy.rep[i]);
  function recoge() { D.hoy = null; guarda(); avisa(); }

  // 3.1.0: un reto terminado (retos.js). Se apunta igual que un sobre: hasta que el PC lo cuenta, se suma aquí.
  function apunta(ev) { suma(D.pc, ev); D.hechos.push(ev); guarda(); avisa(); }
  function apuntaFav(ev) { D.hechos.push(ev); guarda(); } // 3.2.0: un corazón de Música (musica.js); aquí no cambia nada

  // ---------- Con el PC ----------
  // Pone el estado que manda el PC (por el wifi o por la nube) y le suma lo de aquí que el PC aún no ha contado.
  function aplica(p, vistos, paquetes) {
    const ok = new Set(vistos), deCuando = p.ahora;
    if (paquetes) D.paq = paquetes;
    if (D.pcDe && deCuando < D.pcDe) { guarda(); avisa(); return; } // la nube puede ir por detrás de lo que ya dijo el PC en casa
    D.hechos = D.hechos.filter((e) => !ok.has(e.id));
    // Por el wifi se compara el reloj del PC con el de aquí; lo de la nube puede ser de hace días y no sirve para eso.
    if (!paquetes) D.dif = Date.now() - p.ahora;
    p.refAt += D.dif || 0;
    for (const e of D.hechos) suma(p, e); // lo abierto mientras tanto
    D.pc = p; D.pcDe = deCuando;
    guarda(); avisa();
  }
  // call: la de app.js. Devuelve '' si ha ido bien, o qué ha pasado.
  let poniendo = null;
  function sincroniza(call) {
    if (poniendo) return poniendo;
    poniendo = (async () => {
      const mandados = D.hechos.slice();
      const r = await call('POST', '/movil/sincronizar', { json: { hechos: mandados }, timeout: 70000 });
      if (r.status === 404) return 'viejo';
      if (r.status !== 200 || !r.data || !r.data.estado) return r.status ? (r.data && r.data.error) || 'error' : 'sinpc';
      aplica(r.data.estado, r.data.hechos || []);
      return '';
    })().catch((e) => e.message || 'error').finally(() => { poniendo = null; });
    return poniendo;
  }

  // ---------- Imágenes de las cartas ----------
  // c-<id>-<revisión>.webp en la memoria de la app. Primero las que tienes y luego el resto (también salen en los sobres).
  const nombre = (c) => `c-${c.id}-${c.rev}.webp`;
  let guardadas = null;
  function enMovil() {
    if (!guardadas) { guardadas = new Set(); if (J) try { for (const [n] of JSON.parse(J.files())) if (/^(c-.*\.webp|n-\w+\.pack)$/.test(n)) guardadas.add(n); } catch (e) { /* nada */ } }
    return guardadas;
  }
  // 2.29.0: las que vienen por la nube llegan en paquetes (n-….pack) y cada una se lee de su trozo, sin deshacerlos.
  let paqDe = null, paqM = null;
  function trozos() {
    if (paqDe !== D.paq) { paqDe = D.paq; paqM = new Map(); for (const p of D.paq || []) for (const [id, x] of Object.entries(p.c)) paqM.set(id + '-' + x[0], [p.n, x[1], x[2]]); }
    return paqM;
  }
  function img(c) {
    if (!c || !c.rev) return '';
    if (enMovil().has(nombre(c))) return '/copia/' + nombre(c);
    const t = trozos().get(c.id + '-' + c.rev);
    return t && guardadas.has(t[0] + '.pack') ? `/copia/img/${t[0]}/${t[1]}/${t[2]}` : '';
  }
  let bajada = null; // { hechas, total, avance } mientras se bajan
  const empieza = (total) => { const t = window.RelTiempo.creaTiempo(); return { hechas: 0, total, get avance() { return t.texto(this.hechas, total); } }; }; // 3.4.4
  async function baja(host, token) {
    if (!J || !hay() || bajada) return;
    const have = enMovil(), quiero = new Set(D.pc.album.filter((c) => c.rev).map(nombre));
    for (const n of [...have]) if (/^c-/.test(n) && !quiero.has(n)) { J.remove(n.replace(/\.webp$/, '')); have.delete(n); }
    const cola = D.pc.album.filter((c) => c.rev && !img(c)).sort((a, b) => (D.pc.cards[b.k] ? 1 : 0) - (D.pc.cards[a.k] ? 1 : 0));
    if (!cola.length) return;
    bajada = empieza(cola.length);
    let seguidos = 0, t = 0;
    const uno = async () => {
      while (cola.length && seguidos < 6) {
        const c = cola.shift(), ok = await C.downloadFile(`http://${host}/movil/carta/${c.id}`, { 'X-Relicario-Token': token }, nombre(c));
        if (ok) { have.add(nombre(c)); seguidos = 0; } else seguidos++; // varias seguidas sin bajar: el PC ya no está
        bajada.hechas++;
        if (Date.now() - t > 700) { t = Date.now(); avisa(); }
      }
    };
    avisa();
    await Promise.all([uno(), uno(), uno()]);
    bajada = null; avisa();
  }

  // Lo mismo, pero de la nube: los paquetes que traen alguna carta que aquí no está.
  async function bajaNube() {
    if (!J || !hay() || bajada || !D.paq) return;
    const have = enMovil(), valen = new Set(D.paq.map((p) => p.n + '.pack'));
    for (const n of [...have]) if (/^n-/.test(n) && !valen.has(n)) { J.remove(n.replace(/\.pack$/, '')); have.delete(n); }
    const falta = new Set(D.pc.album.filter((c) => c.rev && !img(c)).map((c) => c.id + '-' + c.rev));
    const cartasDe = (p) => Object.entries(p.c).filter(([id, x]) => falta.has(id + '-' + x[0])).length;
    const cola = D.paq.filter((p) => !have.has(p.n + '.pack') && cartasDe(p));
    if (!cola.length) return;
    bajada = empieza(cola.reduce((n, p) => n + cartasDe(p), 0));
    let seguidos = 0; avisa();
    const uno = async () => {
      while (cola.length && seguidos < 2) {
        const p = cola.shift(), d = await window.RelNube.paquete(p), n = p.n + '.pack', son = cartasDe(p);
        const ok = await C.downloadFile(d.url, d.headers, n);
        const f = ok && JSON.parse(J.files()).find((x) => x[0] === n);
        if (f && f[1] === p.size) { have.add(n); seguidos = 0; bajada.hechas += son; } else { if (f) J.remove(p.n); seguidos++; }
        avisa();
      }
    };
    await Promise.all([uno(), uno()]);
    bajada = null; avisa();
  }

  window.RelSobres = {
    porJava: null, // la pone app.js: petición por Java a una dirección completa
    hay, quedan, siguiente, racha, abre, gira, tapada, recoge, apunta, apuntaFav, iso, carta, img, sincroniza, aplica, baja, bajaNube,
    get hechos() { return D.hechos.slice(); },
    get estado() { return D.pc; }, get hoy() { return D.hoy; }, get pendientes() { return D.hechos.filter((e) => e.tipo === 'sobre').length; }, get bajada() { return bajada; },
    alCambiar: (f) => oyentes.add(f),
  };
})();
