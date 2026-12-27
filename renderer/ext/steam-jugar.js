// relicario 4.18.0 — jugar a tus juegos de Steam desde su ficha y ver tus logros (lo demás, en steam.js, detector.js y main.js).
//  · Botón «Jugar» al lado de «Ver en 3D» (ficha de Pestañas) o arriba de Info (los demás estilos). Si no lo tienes instalado
//    pone «Instalar», y mientras se baja, «Ver descarga». Quien lo abre y lo instala es Steam.
//  · Pestaña «Logros» en las fichas de Steam: tus logros, los que faltan y qué porcentaje de jugadores tiene cada uno.
(function () {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.steamJuego) return;
  const esc = (s) => B.esc(s), nf = (n) => Number(n || 0).toLocaleString('es', { useGrouping: 'always' });
  const S = (que, id, force) => api.steamJuego(que, id, force).catch((e) => ({ error: e.message }));
  const appid = (g) => (g && g.steam && +g.steam.appid) || 0;
  const porcien = (n) => n.toLocaleString('es', { maximumFractionDigits: 1 }) + ' %';
  const logros = new Map(); // appid → lo que devuelve steam.logros

  // ---------- Botón ----------
  let boton = null, estado = null, turno = 0, reloj = 0;
  const TEXTO = { si: 'Jugar', bajando: 'Ver descarga', no: 'Instalar' };
  function captura(g) {
    const d = logros.get(appid(g)), gb = estado && estado.bytes ? ` · ${(estado.bytes / 2 ** 30).toLocaleString('es', { maximumFractionDigits: 1 })} GB` : '';
    const uno = !estado || !estado.steam ? 'Steam' : estado.estado === 'si' ? 'Steam · instalado' + gb : estado.estado === 'bajando' ? `Steam · bajando, ${estado.pct} %` : 'Steam · sin instalar';
    const dos = d && d.total ? (d.privado ? `${nf(d.total)} logros` : `${nf(d.got)} de ${nf(d.total)} logros`) : '';
    return `<b>${esc(uno)}</b>${dos ? `<span>${dos}</span>` : ''}`;
  }
  function repinta(g) {
    if (!boton || !boton.b.isConnected) return;
    boton.b.querySelector('span').textContent = estado.steam ? TEXTO[estado.estado] : 'Jugar';
    boton.cap.innerHTML = captura(g);
    boton.place();
  }
  async function mira(g) {
    const my = ++turno; clearTimeout(reloj);
    const st = await S('estado', appid(g));
    if (my !== turno || B.game !== g || !st || st.error) return false;
    estado = st;
    if (st.estado === 'bajando') reloj = setTimeout(() => { if (B.game === g && B.screen === 'detail') mira(g); }, 5000);
    repinta(g);
    return true;
  }
  async function pon(g) {
    if (!appid(g) || !(await mira(g))) return;
    document.querySelectorAll('.st-fila').forEach((x) => x.remove());
    const texto = estado.steam ? TEXTO[estado.estado] : 'Jugar', art = document.querySelector('.ficha-pestanas .fe-art');
    if (art) {
      art.querySelectorAll('.ra-play, .ra-playcap').forEach((x) => x.remove());
      boton = window.RelicarioRA ? RelicarioRA.ponBoton(art, texto, captura(g), () => abre(g)) : null;
      return;
    }
    const body = document.querySelector('#tab-body');
    if (!body || B.tab !== 'info') return;
    const fila = document.createElement('div');
    fila.className = 'st-fila';
    fila.innerHTML = `<button type="button" class="st-play" data-nav><svg viewBox="0 0 24 24" width="1em" height="1em"><path d="M6 4l14 8-14 8z" fill="currentColor"/></svg><span>${esc(texto)}</span></button><div class="st-cap">${captura(g)}</div>`;
    body.insertBefore(fila, body.firstChild);
    boton = { b: fila.firstChild, cap: fila.lastChild, place() {} };
    boton.b.onclick = () => abre(g);
  }

  // ---------- Jugar ----------
  let partida = null; // { g, antes, abierto }
  async function abre(g) {
    if (window.RelicarioRA && RelicarioRA.emulador) { B.toast('Ya hay un juego abierto. Ciérralo para abrir otro.'); return; }
    B.play('accept');
    const r = await S('abrir', appid(g));
    if (!r || r.error) { B.toast('No se pudo abrir Steam' + (r && r.error ? ': ' + r.error : '')); return; }
    if (!r.steam) { B.toast('No encuentro Steam en este PC. Si lo tienes en otra carpeta, elígela en Ajustes → Diario → Carpeta de Steam.'); return; }
    if (r.estado === 'si') {
      const d = logros.get(appid(g));
      suelta();
      partida = { g, antes: d && !d.privado ? new Set(d.achs.filter((a) => a.si).map((a) => a.id)) : null };
      B.toast(`Abriendo ${g.title} en Steam…`);
    } else B.toast(r.estado === 'bajando' ? 'Abriendo las descargas de Steam…' : `Steam te pregunta dónde instalar ${g.title}`);
  }
  function calla() {
    partida.abierto = true;
    if (window.Music) Music.duck(true);
    if (window.Ambient) Ambient.duck(true);
    document.querySelectorAll('video').forEach((v) => { if (!v.paused) { v.dataset.stPaused = '1'; v.pause(); } });
  }
  function suelta() {
    if (!partida || !partida.abierto) return;
    if (window.Music) Music.duck(false);
    if (window.Ambient) Ambient.duck(false);
    document.querySelectorAll('video[data-st-paused]').forEach((v) => { delete v.dataset.stPaused; v.play().catch(() => {}); });
  }
  api.onSteamPartida(async (r) => {
    if (!partida || appid(partida.g) !== r.appid) return;
    if (r.estado === 'abierto') { calla(); return; }
    const p = partida; suelta(); partida = null;
    if (!r.jugado) return;
    p.g.steam.minutes = (+p.g.steam.minutes || 0) + r.minutos; p.g.steam.last = Math.floor(Date.now() / 1000);
    const d = await S('logros', r.appid, true);
    if (d && !d.error) {
      logros.set(r.appid, d);
      const n = p.antes && !d.privado && !d.aviso ? d.achs.filter((a) => a.si && !p.antes.has(a.id)) : [];
      if (n.length) B.toast(`🏆 ${n.length === 1 ? `Logro nuevo: ${n[0].title}` : `${n.length} logros nuevos`} · llevas ${nf(d.got)} de ${nf(d.total)}`);
    }
    if (B.game === p.g && B.screen === 'detail') { mira(p.g); if (B.tab === 'logros-steam') pestana(document.querySelector('#tab-body'), p.g); }
  });

  // ---------- Pestaña «Logros» ----------
  let sel = '';
  const vistos = new Set(); // los ocultos que has destapado con A
  const fecha = (s) => new Date(s * 1000).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
  const tapado = (a, g) => a.oculto && !a.si && !vistos.has(appid(g) + a.id);
  function cabeza(g, d) {
    const pct = Math.round((d.got / d.total) * 100);
    if (d.privado) return `<div class="ra-head"><div><b>Logros de Steam</b><small>${nf(d.total)} logros</small></div></div>
      <p class="st-aviso">Steam no deja ver cuáles tienes. En tu perfil de Steam → Editar perfil → Privacidad, pon «Detalles del juego» en Público.</p>`;
    return `<div class="ra-head"><div><b>Logros de Steam</b><small>${nf(d.got)} de ${nf(d.total)} logros${d.got < d.total ? ` · te faltan ${nf(d.total - d.got)}` : ''}</small></div>${d.got === d.total ? '<span class="ra-pill">COMPLETADO</span>' : ''}</div>
      <div class="ra-bar"><i style="width:${pct}%"></i></div><div class="ra-barl"><span>${pct} %</span></div>
      ${d.aviso ? `<p class="st-aviso">Es lo último que se supo: ${esc(d.aviso)}</p>` : ''}`;
  }
  function carta(a, g, d) {
    const t = tapado(a, g);
    const dato = [a.pct ? `lo tiene el ${porcien(a.pct)} de los jugadores` : '', d.privado ? '' : a.si ? (a.fecha ? `conseguido el ${fecha(a.fecha)}` : 'conseguido') : 'aún no conseguido'].filter(Boolean).join(' · ');
    return `<img src="${esc(a.si || d.privado ? a.icon : a.gris)}" alt=""><div><b>${t ? 'Logro oculto' : esc(a.title)}</b><p>${t ? 'Puede destripar algo del juego. Pulsa A para verlo.' : esc(a.desc || (a.oculto ? 'Steam no da más pistas de este.' : ''))}</p><small>${dato}</small></div>`;
  }
  async function pestana(body, g) {
    const box = body && body.querySelector('.st-tab');
    if (!box) return;
    const d = await trae(g);
    if (!box.isConnected || B.game !== g) return;
    if (!d || d.error) { box.innerHTML = `<p class="hint-small">No se pudieron ver los logros${d && d.error ? `: ${esc(d.error)}` : ''}</p>`; return; }
    if (!d.total) { box.innerHTML = '<p class="hint-small">Este juego no tiene logros en Steam.</p>'; return; }
    box.innerHTML = `${cabeza(g, d)}<div class="ra-sel"></div>
      <div class="ra-grid">${d.achs.map((a, i) => `<button type="button" class="ra-b${a.si || d.privado ? '' : ' lk'}" data-nav data-i="${i}"><img src="${esc(a.si || d.privado ? a.icon : a.gris)}" alt="" loading="lazy"></button>`).join('')}</div>`;
    const selEl = box.querySelector('.ra-sel'), bs = [...box.querySelectorAll('.ra-b')];
    let i = d.achs.findIndex((a) => a.id === sel);
    const elige = (k) => { sel = d.achs[k].id; i = k; selEl.innerHTML = carta(d.achs[k], g, d); bs.forEach((b, n) => b.classList.toggle('on', n === k)); };
    bs.forEach((b, k) => {
      b.addEventListener('bs-focus', () => elige(k));
      b.onmouseenter = () => elige(k);
      b.onclick = () => { if (tapado(d.achs[k], g)) vistos.add(appid(g) + d.achs[k].id); elige(k); B.focus(b); };
    });
    if (i < 0) i = 0; // el último que conseguiste, y así se ve la cabecera al entrar
    elige(i);
    const f = B.focused;
    if (!f || !f.isConnected || box.contains(f) || f.closest('#tabs')) B.focus(bs[i]);
  }
  const pidiendo = new Map();
  function trae(g) {
    const id = appid(g);
    if (!pidiendo.has(id)) pidiendo.set(id, S('logros', id).then((d) => { if (d && !d.error) logros.set(id, d); return d; }).finally(() => pidiendo.delete(id)));
    return pidiendo.get(id);
  }
  B.registerTab({
    id: 'logros-steam', label: 'Logros', after: 'musica',
    show: (g) => !!appid(g) && !(logros.has(appid(g)) && !logros.get(appid(g)).total), // si se sabe que no tiene, no sale
    render: () => '<div class="ra-tab st-tab"><p class="hint-small">Preguntando a Steam…</p></div>',
    wire: (body, g) => pestana(body, g),
  });

  // ---------- Eventos ----------
  B.on('game-open', (g) => {
    turno++; clearTimeout(reloj); boton = null; estado = null; sel = '';
    if (!appid(g)) return;
    setTimeout(() => pon(g), 0);
    trae(g).then((d) => {
      if (B.game !== g || !d || d.error) return;
      if (estado) repinta(g);
      if (!d.total && B.screen === 'detail' && B.tab !== 'logros-steam') B.refresh(); // sin logros: fuera la pestaña
    });
  });
  B.on('tab', (id, g) => { if (appid(g) && id === 'info' && estado && !document.querySelector('.ficha-pestanas')) pon(g); });
  addEventListener('focus', () => { const g = B.game; if (appid(g) && B.screen === 'detail' && estado) mira(g); }); // al volver de Steam
  window.RelicarioSteam = { get abierto() { return !!partida; } };
})();
