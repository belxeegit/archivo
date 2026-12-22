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

  // ---------- Con el PC ----------
  // call: la de app.js. Devuelve '' si ha ido bien, o qué ha pasado.
  let poniendo = null;
  function sincroniza(call) {
    if (poniendo) return poniendo;
    poniendo = (async () => {
      const mandados = D.hechos.slice();
      const r = await call('POST', '/movil/sincronizar', { json: { hechos: mandados }, timeout: 70000 });
      if (r.status === 404) return 'viejo';
      if (r.status !== 200 || !r.data || !r.data.estado) return r.status ? (r.data && r.data.error) || 'error' : 'sinpc';
      const ok = new Set(r.data.hechos || []);
      D.hechos = D.hechos.filter((e) => !ok.has(e.id));
      const p = r.data.estado, dif = Date.now() - p.ahora; // si los relojes no van a la par
      p.refAt += dif;
      for (const e of D.hechos) suma(p, e); // lo abierto mientras tanto
      D.pc = p; D.al = Date.now();
      guarda(); avisa();
      return '';
    })().catch((e) => e.message || 'error').finally(() => { poniendo = null; });
    return poniendo;
  }

  // ---------- Imágenes de las cartas ----------
  // c-<id>-<revisión>.webp en la memoria de la app. Primero las que tienes y luego el resto (también salen en los sobres).
  const nombre = (c) => `c-${c.id}-${c.rev}.webp`;
  let guardadas = null;
  function enMovil() {
    if (!guardadas) { guardadas = new Set(); if (J) try { for (const [n] of JSON.parse(J.files())) if (/^c-.*\.webp$/.test(n)) guardadas.add(n); } catch (e) { /* nada */ } }
    return guardadas;
  }
  const img = (c) => (c && c.rev && enMovil().has(nombre(c)) ? '/copia/' + nombre(c) : '');
  let bajada = null; // { hechas, total } mientras se bajan
  async function baja(host, token) {
    if (!J || !hay() || bajada) return;
    const have = enMovil(), quiero = new Set(D.pc.album.filter((c) => c.rev).map(nombre));
    for (const n of [...have]) if (!quiero.has(n)) { J.remove(n.replace(/\.webp$/, '')); have.delete(n); }
    const cola = D.pc.album.filter((c) => c.rev && !have.has(nombre(c))).sort((a, b) => (D.pc.cards[b.k] ? 1 : 0) - (D.pc.cards[a.k] ? 1 : 0));
    if (!cola.length) return;
    bajada = { hechas: 0, total: cola.length };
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

  window.RelSobres = {
    hay, quedan, siguiente, racha, abre, gira, tapada, recoge, carta, img, sincroniza, baja,
    get estado() { return D.pc; }, get hoy() { return D.hoy; }, get pendientes() { return D.hechos.length; }, get bajada() { return bajada; }, get al() { return D.al || 0; },
    alCambiar: (f) => oyentes.add(f),
  };
})();
