// relicario en el móvil (2.27.0; a pantalla completa desde la 3.4.2) — «Hoy», el sobre, el álbum y las secciones de arriba.
// app.js la arranca con RelHoy.inicia({...}) y le presta lo suyo: guardar, hablar con el PC, avisos y cambiar de pantalla.
(function () {
  'use strict';
  const S = window.RelSobres, NB = window.RelNube, RT = window.RelRetos, MU = window.RelMusica, DI = window.RelDiario;
  let U = null, $ = null, esc = null, app = null;
  const dos = (n) => String(n).padStart(2, '0');
  const miles = (n) => Number(n || 0).toLocaleString('es');
  const calma = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Dibujos (mismas clases que en el PC: sobres.css y foils.css) ----------
  const ESTRELLA = '<svg viewBox="0 0 24 24"><path d="M12 2.2l2.9 6.5 7 .7-5.3 4.7 1.6 6.9L12 17.4 5.8 21l1.6-6.9L2.1 9.4l7-.7z"/></svg>';
  const CORONA = '<svg viewBox="0 0 24 24"><path d="M3 7.5l4.6 4 4.4-7 4.4 7 4.6-4-1.9 11H4.9z"/><rect x="4.9" y="19.6" width="14.2" height="2"/></svg>';
  const RAREZA = ['', 'Bronce', 'Plata', 'Oro', 'Amatista', 'Rubí', 'Animada'];
  const COLOR = ['', '#c9834d', '#aab3c2', '#e3b341', '#a874f0', '#e24a59', '#8fd3ff'];
  const TIPO = { art: ['artc', '✦ ARTE'], esc: ['esc', '✦ ESCENA'], per: ['per', '✦ PERSONAJE'], gif: ['gifc', '▶ ANIMADA'], v3d: ['v3d', '✦ OBJETO 3D'], skin: ['skin', '✦ SKIN'] };
  const DORSO = '<div class="sb-back"><i class="sb-back-logo"><b></b></i><i class="sb-back-satin"></i></div>';
  const estrellas = (st) => `<div class="sb-rz sb-rz${st}${S.estado.reglas.color ? '' : ' sb-rzk'}">${st === 6 ? CORONA : ESTRELLA.repeat(st)}</div>`;
  function cartaHtml(c, { falta = false, dorso = false, ligera = false } = {}) {
    const [cls, tipo] = TIPO[c.r] || TIPO.art, src = S.img(c);
    const im = src ? `<img src="${src}" alt="" loading="lazy" decoding="async">` : '';
    const base = `sb-rzb sb-rzb${c.st}${falta ? ' sb-miss' : ''}${src ? '' : ' sinimg'}`;
    if (c.r === 'skin') return `<div class="sb-card sb-skin sb-avc ${base}"><div class="sb-avk">${c.av ? '✦ AVATAR' : '✦ SKIN'}</div>
      <div class="sb-avfr"><div class="sb-avimg">${im}</div>${estrellas(c.st)}</div><div class="sb-avn">${esc(c.t)}</div><div class="sb-avg">${esc(c.g)}</div>${dorso ? DORSO : ''}</div>`;
    const fx = c.fx && !falta && !ligera ? ` sb-fl sb-fl-${c.fx}` : '';
    return `<div class="sb-card sb-${cls} sb-fa ${base}${fx}"><div class="sb-fim">${im}</div>${fx ? '<i class="sb-flc"></i><i class="sb-flb"></i><i class="sb-fla"></i>' : ''}${ligera ? '' : '<div class="sb-holo"></div>'}<div class="sb-fgr"></div>
      <div class="sb-rb">${tipo}</div>${estrellas(c.st)}<div class="sb-ftx"><div class="sb-ft-t">${esc(c.t)}</div><div class="sb-ft-m"><span>${esc(c.g)}</span></div></div>${dorso ? DORSO : ''}</div>`;
  }
  const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  function sobreHtml(num, cortar) {
    const d = new Date();
    return `<div class="sb-foilwrap"><div class="sb-pack sb-foil"><div class="sb-wrinkle"></div><div class="sb-seal">relicario</div><div class="sb-psub">SOBRE · Nº ${num}</div>
      <div class="sb-ang"></div><div class="sb-pfoot">5 CARTAS<span>${d.getDate()} · ${MES[d.getMonth()]} · ${d.getFullYear()}</span></div><div class="sb-crimp sb-crimp-bot"></div><div class="sb-shine"></div><div class="sb-slit"></div></div>
      <div class="sb-cap"><div class="sb-crimp"></div><div class="sb-shine"></div></div>${cortar ? '<div class="sb-cutline"><i></i><b></b><em>✂</em></div>' : ''}</div>`;
  }
  function falta(t) {
    const m = Math.max(1, Math.ceil((t - Date.now()) / 60000));
    if (m > 1440) return `${Math.floor(m / 1440)} d ${Math.floor((m % 1440) / 60)} h`; // de más sin conexión
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
  }

  // ---------- Secciones, arriba ----------
  const IC = {
    rejilla: '<path d="M4.5 4.5h6v6h-6zM13.5 4.5h6v6h-6zM4.5 13.5h6v6h-6zM13.5 13.5h6v6h-6z"/>', carta: '<rect x="6.5" y="3.5" width="11" height="17" rx="2"/><path d="M3 7v10M21 7v10"/>',
    camera: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/>',
  };
  const PEST = [['hoy', 'Hoy'], ['album', 'Álbum'], ['musica', 'Música'], ['diario', 'Diario'], ['camera', 'Escanear']];
  let barra = null;
  // Se ve en las secciones y la cámara; en el resto (ficha, sobre abierto…) se quita sola: la vigila el cambio de pantalla.
  function pintaBarra() {
    MU.pantalla();
    const s = U.pantalla(), on = PEST.some(([k]) => k === s);
    document.body.classList.toggle('conbarra', on);
    barra.hidden = !on;
    barra.querySelectorAll('button').forEach((b) => { const si = b.dataset.p === s; b.classList.toggle('on', si); if (si) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }

  const irA = (k) => ({ hoy: verHoy, album: verAlbum, musica: MU.ver, diario: DI.ver, camera: U.camara })[k]();
  // De una sección a otra con el dedo. Lo que ya se desliza de lado (carátulas, filtros) se queda el gesto.
  const LADO = ['hoy', 'album', 'musica', 'diario'];
  function dedos() {
    let ini = null;
    const deLado = (n) => { for (; n && n !== app; n = n.parentElement) if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return n; return null; };
    app.addEventListener('touchstart', (e) => {
      ini = null; if (e.touches.length > 1 || !LADO.includes(U.pantalla()) || e.target.closest('input')) return;
      const n = deLado(e.target);
      ini = { x: e.touches[0].clientX, y: e.touches[0].clientY, izq: !n || n.scrollLeft <= 2, der: !n || n.scrollLeft + n.clientWidth >= n.scrollWidth - 2 };
    }, { passive: true });
    app.addEventListener('touchcancel', () => { ini = null; }, { passive: true });
    app.addEventListener('touchend', (e) => {
      if (!ini) return;
      const dx = e.changedTouches[0].clientX - ini.x, dy = e.changedTouches[0].clientY - ini.y, o = ini; ini = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.8 || !(dx > 0 ? o.izq : o.der)) return;
      const k = LADO[LADO.indexOf(U.pantalla()) + (dx > 0 ? -1 : 1)]; if (!k) return;
      U.vibra(8); irA(k);
      if (!calma()) app.animate([{ transform: `translateX(${dx > 0 ? -40 : 40}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' });
    });
  }

  // ---------- Inicio (3.0.1) ----------
  // Como el del PC: el logo y el nombre sobre tus cartas, que bajan despacio. Solo al abrir la app. Salen las que ya tienes
  // (las que faltan no se chivan); con muy pocas, el fondo va liso.
  function verInicio() {
    U.pon('inicio'); pintaBarra();
    const p = S.estado, mias = p ? p.album.filter((c) => p.cards[c.k] && c.r !== 'skin' && !S.tapada(c.k)).map((c) => S.img(c)).filter(Boolean) : [];
    for (let i = mias.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [mias[i], mias[j]] = [mias[j], mias[i]]; }
    let cols = '';
    if (mias.length >= 8) for (let c = 0; c < 4; c++) {
      const l = Array.from({ length: 6 }, (_, i) => mias[(c * 6 + i + (mias.length < 24 ? c * 2 : 0)) % mias.length]).map((s) => `<img src="${s}" alt="" decoding="async">`).join('');
      cols += `<div class="ini-col" style="--dur:${[78, 96, 70, 88][c]}s;--ret:-${[12, 40, 30, 5][c]}s">${l}${l}</div>`;
    }
    app.innerHTML = `<button class="inicio" id="inicio">${cols ? `<span class="ini-muro" aria-hidden="true">${cols}</span>` : ''}<span class="ini-mid"><i class="ini-logo"></i><b>relicario</b><small>El gran archivo de los videojuegos</small></span><span class="ini-toca">Toca para entrar</span></button>`;
    const muro = $('.ini-muro');
    if (muro) Promise.race([Promise.all([...muro.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))), U.espera(2500)]).then(() => muro.classList.add('listo')); // de golpe, no a trozos
    $('#inicio').onclick = () => { if (U.pantalla() !== 'inicio') return; U.vibra(10); verHoy(); const h = $('#hoy'); if (h) h.classList.add('entra'); };
    alDia(); // mientras, se va poniendo al día
  }

  // ---------- Hoy ----------
  let nube = null, entrando = null; // cómo fue la última vez con la nube (2.29.0): null = aún no se sabe, '' = bien
  let problema = ''; // '' | 'viejo' | texto: lo último que pasó al hablar con el PC
  function textoPc() {
    if (S.bajada) return `Bajando tus cartas: ${miles(S.bajada.hechas)} de ${miles(S.bajada.total)}${S.bajada.avance ? ' · ' + S.bajada.avance : ''}`;
    if (NB.activa()) {
      if (nube !== 'sinred' && nube !== 'error') return ''; // va sola: no hay nada que contar
      return S.pendientes ? 'Sin conexión. Lo que abras se guarda aquí y se sube solo cuando vuelva internet.' : '';
    }
    if (problema === 'viejo') return 'Actualiza relicario en el PC a la 2.27 para que lleguen tus sobres.';
    if (problema && problema !== 'sinpc') return 'El PC no ha podido ponerse al día: ' + problema;
    const n = S.pendientes;
    if (n) return `${n === 1 ? '1 sobre' : n + ' sobres'} por pasar al PC. Se ${n === 1 ? 'pasa solo' : 'pasan solos'} al abrir la app en casa.`;
    return '';
  }
  function heroe() {
    if (!S.hay()) {
      const conPc = U.pc() && U.pc().token;
      if (NB.activa()) {
        const t = nube === 'vacia' ? 'Tu nube está vacía. Entra con GitHub en relicario del PC y déjalo abierto un rato.' : nube === 'sinred' || nube === 'error' ? 'Sin conexión. Prueba cuando tengas internet.' : 'Trayendo tus sobres…';
        return `<div class="hoy-hero"><div class="mini apagado">${sobreHtml(1)}</div><div><h1>Tus sobres,<br>aquí</h1><p>${t}</p>${nube ? '<button class="btn sm" id="otra">Probar otra vez</button>' : ''}</div></div>`;
      }
      if (NB.disponible && !conPc) return `<div class="hoy-hero"><div class="mini apagado">${sobreHtml(1)}</div><div><h1>Tus sobres,<br>aquí</h1><p>Entra con el mismo GitHub que en el PC y tus cartas se vienen contigo.</p><button class="btn sm" id="entra">Entrar</button></div></div>`;
      const t = !conPc ? 'Empareja el móvil con el PC una vez y tus sobres y tu álbum se vienen contigo.'
        : U.cerca() === false || problema === 'sinpc' ? 'No encuentro el PC. Abre relicario en casa, con el escáner encendido en Ajustes › Móvil.'
          : problema ? textoPc() : 'Trayendo tus sobres del PC…';
      return `<div class="hoy-hero"><div class="mini apagado">${sobreHtml(1)}</div><div><h1>Tus sobres,<br>aquí</h1><p>${esc(t)}</p>
        ${!conPc ? '<button class="btn sm" id="empareja">Emparejar</button>' : problema || U.cerca() === false ? '<button class="btn sm" id="otra">Buscar otra vez</button>' : ''}</div></div>`;
    }
    const n = S.quedan(), p = S.estado, mas = S.hoy;
    const tit = mas ? 'Cartas sin<br>guardar' : n > 1 ? `${n} sobres<br>listos` : n ? '1 sobre<br>listo' : 'Sin sobres<br>por ahora';
    const lleno = n - p.extra >= p.reglas.max;
    return `<div class="hoy-hero"><button class="mini${n || mas ? '' : ' apagado'}" id="sobre" aria-label="Abrir el sobre">${sobreHtml(p.packs + (n ? 1 : 0))}</button><div><h1>${tit}</h1>
      <p>${lleno ? `Tienes ${p.reglas.max}, el máximo. Abre uno para que lleguen más.` : `El siguiente, en ${falta(S.siguiente())}`}</p>
      ${n || mas ? `<button class="btn sm" id="abrir">${mas ? 'Verlas' : 'Abrir'}</button>` : ''}</div></div>`;
  }
  // El fondo de Hoy: una carta tuya, otra cada día. Se saltan las recortadas y las de fondo blanco, que tapan los títulos.
  const lisa = (im) => {
    try {
      const c = document.createElement('canvas'); c.width = 16; c.height = 24;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 16, 24);
      const d = x.getImageData(0, 0, 16, 24).data; let luz = 0, n = 0;
      for (let i = 0; i < 16 * 24; i++) { if (d[i * 4 + 3] < 250) return true; const cx = i % 16; if (i < 48 || cx < 2 || cx > 13) { luz += d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; n++; } }
      return luz / n > 215;
    } catch (e) { return false; }
  };
  let fondo = null, buscando = false; // { dia, k }
  async function buscaFondo() {
    const p = S.estado, dia = new Date().toDateString();
    if (buscando || !p || (fondo && fondo.dia === dia && S.carta(fondo.k))) return;
    buscando = true;
    try {
      let n = [...dia].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
      const l = p.album.filter((c) => p.cards[c.k] && c.r !== 'skin' && c.r !== 'v3d' && !S.tapada(c.k) && S.img(c));
      for (let i = 0; i < 12 && l.length; i++) {
        n = (n * 1103515245 + 12345) >>> 0; const c = l.splice(n % l.length, 1)[0], im = new Image(); im.src = S.img(c);
        if (await im.decode().then(() => !lisa(im), () => false)) { fondo = { dia, k: c.k }; return pintaHoy(); }
      }
    } finally { buscando = false; }
  }
  function pintaHoy() {
    if (U.pantalla() !== 'hoy') return;
    const p = S.estado, av = S.hay() ? textoPc() : '', c = fondo && S.carta(fondo.k), u = c && S.img(c);
    const bien = NB.activa() ? nube === '' || nube === 'vacia' : false; // al día no hace falta decirlo
    app.innerHTML = `${u ? `<img class="hoy-fondo" src="${u}" alt="">` : ''}<div class="hoy${u ? ' con' : ''}" id="hoy">${bien ? '' : `<span class="pill${NB.activa() ? '' : ' conn'}">${NB.activa() ? pastillaNube() : U.pastilla()}</span>`}
      <button class="hoy-arte" id="arte" aria-label="${c ? `Ver ${esc(c.t)}` : ''}"${u ? '' : ' disabled'}></button>
      ${av ? `<p class="hoy-aviso">${esc(av)}</p>` : ''}${!NB.activa() && NB.disponible && (p || (U.pc() && U.pc().token)) ? `<p class="hoy-aviso">${NB.conocida ? 'Hay que volver a entrar con GitHub para que todo siga al día.' : 'Entra con GitHub y no necesitarás el PC encendido.'} <button class="link" id="entra">Entrar</button></p>` : ''}
      ${heroe()}${p ? RT.hoyHtml() : ''}</div>`;
    buscaFondo();
    if (u) $('#arte').onclick = () => grande(c);
    if ($('#abrir')) $('#abrir').onclick = $('#sobre').onclick = () => { U.vibra(15); verSobre(); };
    if ($('#entra')) $('#entra').onclick = () => verEntrar();
    if ($('#empareja')) $('#empareja').onclick = () => U.empareja();
    if ($('#otra')) $('#otra').onclick = () => { problema = ''; nube = null; U.buscaPc(); pintaHoy(); alDia(); };
    RT.hoyPinta(app);
  }
  const pastillaNube = () => (nube === null ? '<span class="dot wait"></span>Poniéndose al día' : nube === '' || nube === 'vacia' ? '<span class="dot"></span>Al día' : `<span class="dot off"></span>${'Sin conexión'}`);
  function verHoy() { U.pon('hoy'); pintaBarra(); pintaHoy(); alDia(); }

  // ---------- Entrar con GitHub ----------
  async function verEntrar(error) {
    U.pon('entrar'); pintaBarra(); entrando = {}; const yo = entrando;
    const pinta = (h) => { if (entrando === yo && U.pantalla() === 'entrar') app.innerHTML = `<div class="entrar"><button class="cerrar" id="cerrar" aria-label="Volver">‹</button>${h}</div>`; if ($('#cerrar')) $('#cerrar').onclick = () => { NB.cancela(); entrando = null; verHoy(); }; };
    const otra = (t, b, f) => { pinta(`<h1>Entrar</h1><p class="lead">${esc(t)}</p><button class="btn" id="ya">${b}</button>`); if ($('#ya')) $('#ya').onclick = f; };
    if (error) return otra(error, 'Probar otra vez', () => verEntrar());
    pinta('<h1>Entrar</h1><p class="lead">Pidiendo un código a GitHub…</p>');
    let r;
    try {
      r = await NB.entra((c) => {
        pinta(`<h1>Entrar</h1><p class="lead">Este es tu código. Cópialo, pégalo en GitHub y confirma.</p><div class="codigo">${esc(c.codigo)}</div><button class="btn" id="abre">Copiar y abrir GitHub</button><p class="dim">Cuando lo confirmes, vuelve aquí.</p>`);
        $('#abre').onclick = () => { NB.copia(c.codigo); U.vibra(15); NB.abre(c.url); };
      });
    } catch (e) { r = e.message; }
    if (entrando !== yo || r === 'cancelado') return;
    const acaba = (x) => {
      if (!x) { entrando = null; nube = null; U.aviso('Ya estás dentro'); return verHoy(); }
      if (x === 'repo') return otra('No veo tu repositorio relicario-nube. Termina primero de entrar en relicario en el PC.', 'Probar otra vez', async () => acaba(await NB.conecta()));
      return verEntrar(x);
    };
    acaba(r);
  }

  // Ponerse al día con el PC (si está cerca) y bajar las imágenes que falten.
  let ocupado = false;
  async function alDia() {
    if (ocupado) return;
    ocupado = true;
    try {
      // 2.29.0: primero la nube (funciona en cualquier sitio, con el PC apagado). El wifi de casa, además, si el PC está.
      if (NB.activa()) { nube = await NB.sincroniza(); if (nube === 'fuera') nube = null; pintaHoy(); if (!nube) { S.bajaNube(); RT.baja(); DI.baja(); window.RelBingo.baja(); MU.baja(); } }
      if (!U.pc() || !U.pc().token) return;
      const ok = await U.compruebaPc();
      if (ok !== true) { problema = 'sinpc'; pintaHoy(); return; }
      problema = await S.sincroniza(U.call);
      pintaHoy();
      if (!problema) { S.baja(U.pc().host, U.pc().token); MU.deCasa(U.call); }
    } finally { ocupado = false; }
  }

  // ---------- El sobre ----------
  function verSobre() {
    if (S.hoy) return verCartas(false);
    if (S.quedan() < 1) { U.aviso('El siguiente sobre llega en ' + falta(S.siguiente())); return verHoy(); }
    if (!S.estado.album.some((c) => c.r !== 'skin' && c.r !== 'gif')) return U.aviso('Pon imágenes en Relicario-datos\\cartas, en el PC, para que salgan cartas');
    U.pon('sobre'); pintaBarra();
    const n = S.quedan();
    app.innerHTML = `<div class="abrir"><button class="cerrar" id="cerrar" aria-label="Volver">‹</button><div class="grandote" id="caja">${sobreHtml(S.estado.packs + 1, true)}</div>
      <div class="abrir-t"><b>Rasga por arriba con el dedo</b><span>${n > 1 ? `Te quedan ${n} sobres` : 'Es el último que te queda'}</span></div></div>`;
    $('#cerrar').onclick = verHoy;
    const caja = $('#caja'), w = caja.querySelector('.sb-foilwrap');
    let p = 0, tirando = false, hecho = false;
    const corta = (x) => {
      const antes = p; p = Math.max(p, Math.min(1, x));
      w.style.setProperty('--cut', p.toFixed(3)); w.classList.toggle('sb-cutting', p > 0);
      if (Math.floor(p * 8) > Math.floor(antes * 8)) U.vibra(8);
      if (p > 0.93 && !hecho) { hecho = true; rasga(); }
    };
    const enX = (e) => { const r = w.getBoundingClientRect(); return (e.clientX - r.left) / r.width; };
    caja.onpointerdown = (e) => {
      const r = w.getBoundingClientRect(); if (hecho || e.clientY - r.top > r.height * 0.4) return;
      if (enX(e) > p + 0.35) return; // se empieza por la izquierda (o por donde se quedó)
      tirando = true; caja.setPointerCapture(e.pointerId);
    };
    caja.onpointermove = (e) => { if (tirando && !hecho) corta(enX(e)); };
    caja.onpointerup = caja.onpointercancel = () => { tirando = false; };
    function rasga() {
      if (!S.abre()) { verHoy(); return; }
      U.vibra(45);
      if (calma()) return verCartas(true);
      caja.classList.add('sb-tearing', 'sb-cutdone', 'sb-packbtn');
      setTimeout(() => caja.classList.add('sb-tear-down'), 800);
      setTimeout(() => { if (U.pantalla() === 'sobre') verCartas(true); }, 1300);
      alDia(); // en casa, el PC lo sabe al momento
    }
  }

  // ---------- Las cinco cartas ----------
  let ahora = 0;
  function verCartas(entra) {
    const h = S.hoy; if (!h) return verHoy();
    U.pon('cartas'); pintaBarra();
    const cs = h.cards.map((k) => S.carta(k) || { k, r: 'art', st: 1, t: 'Carta', g: '' });
    ahora = Math.max(0, h.abajo.indexOf(1));
    app.innerHTML = `<div class="cartas"><div class="cartas-t"><p id="kk"></p><h1 id="tt"></h1></div>
      <div class="fila${entra ? ' entra' : ''}" id="fila">${cs.map((c, i) => `<div class="hueco" style="--i:${i}"><button class="una${h.abajo[i] ? ' sb-down' : ''}${h.abajo[i] && c.st >= 4 ? ' sb-down-gold' : ''}" data-i="${i}">${cartaHtml(c, { dorso: !!h.abajo[i] })}</button></div>`).join('')}</div>
      <div class="puntos">${cs.map(() => '<i></i>').join('')}</div><p class="nota" id="nota"></p><button class="btn2" id="todo"></button></div>`;
    const fila = $('#fila'), huecos = [...fila.children];
    const pinta = () => {
      const c = cs[ahora], ab = h.abajo[ahora];
      $('#kk').textContent = ab ? `Sobre nº ${h.num}` : [c.st >= 3 ? `¡${RAREZA[c.st]}!` : RAREZA[c.st], c.g].filter(Boolean).join(' · ');
      $('#kk').style.color = ab ? '#ffd36b' : COLOR[c.st];
      $('#tt').textContent = ab ? 'Gira tus cartas' : c.t;
      const nota = $('#nota'); nota.className = 'nota' + (ab ? '' : h.rep[ahora] ? ' rep' : ' nueva');
      nota.textContent = ab ? '' : h.rep[ahora] ? `×${(S.estado.cards[c.k] || {}).n || 2} repetida` : '¡Nueva!';
      app.querySelectorAll('.puntos i').forEach((x, i) => x.classList.toggle('on', i === ahora));
      const quedan = h.abajo.some(Boolean), b = $('#todo');
      b.className = quedan ? 'btn2' : 'btn'; b.textContent = quedan ? 'Girar todas' : S.quedan() ? 'Guardar y abrir otro' : 'Guardar en el álbum';
    };
    const gira = (i, suave) => new Promise((fin) => {
      if (!h.abajo[i]) return fin();
      const b = huecos[i].firstElementChild, card = b.querySelector('.sb-card'), c = cs[i];
      S.gira(i);
      const cara = () => { const d = b.querySelector('.sb-back'); if (d) d.remove(); b.classList.remove('sb-down', 'sb-down-gold'); };
      if (calma()) { cara(); pinta(); return fin(); }
      const temblor = !suave && c.st >= 2 ? 200 + c.st * 70 : 0, a = 1 + c.st * 0.7;
      if (temblor) { b.animate([0, 1, -1, 1, -1, 0.6, -0.6, 0].map((k) => ({ transform: `translateX(${k * a}px) rotate(${k * a * 0.35}deg)` })), { duration: temblor }); U.vibra(temblor / 6); }
      setTimeout(() => {
        const m = card.animate([{ transform: 'perspective(900px) rotateY(0)' }, { transform: 'perspective(900px) rotateY(90deg)' }], { duration: 170, easing: 'ease-in', fill: 'forwards' });
        m.onfinish = () => {
          cara(); card.animate([{ transform: 'perspective(900px) rotateY(-90deg)' }, { transform: 'perspective(900px) rotateY(0)' }], { duration: 240, easing: 'ease-out' }); m.cancel();
          if (c.st >= 2) { const f = document.createElement('div'); f.className = 'sb-rzfl'; f.style.cssText = `--rzc:${COLOR[c.st]};--rzo:${0.25 + c.st * 0.11}`; card.appendChild(f); setTimeout(() => f.remove(), 900); }
          U.vibra(c.st >= 4 ? 120 : 20); if ($('#kk')) pinta(); fin();
        };
      }, temblor);
    });
    const alCentro = (i, modo = 'smooth') => fila.scrollTo({ left: huecos[i].offsetLeft - (fila.clientWidth - huecos[i].offsetWidth) / 2, behavior: modo });
    fila.onscroll = () => {
      const m = fila.scrollLeft + fila.clientWidth / 2;
      let i = 0, d = 1e9; huecos.forEach((x, n) => { const e = Math.abs(x.offsetLeft + x.offsetWidth / 2 - m); if (e < d) { d = e; i = n; } });
      if (i !== ahora) { ahora = i; pinta(); }
    };
    huecos.forEach((x, i) => (x.firstElementChild.onclick = () => { if (i !== ahora) return alCentro(i); if (h.abajo[i]) gira(i); else grande(cs[i]); }));
    let girando = false;
    $('#todo').onclick = async () => {
      if (girando) return;
      if (h.abajo.some(Boolean)) {
        girando = true;
        for (let i = 0; i < cs.length; i++) if (h.abajo[i]) { alCentro(i); await U.espera(calma() ? 0 : 260); await gira(i, true); await U.espera(calma() ? 0 : 420); if (U.pantalla() !== 'cartas') break; }
        girando = false; return;
      }
      S.recoge(); U.vibra(30);
      if (S.quedan()) verSobre(); else { verHoy(); U.aviso('Cartas guardadas en tu álbum'); }
    };
    alCentro(ahora, 'instant'); pinta();
  }

  // ---------- Una carta en grande: se inclina con el móvil o con el dedo; se toca para verla entera ----------
  let gx = 0, gy = 0, base = null;
  function giro(e) {
    if (e.gamma == null || e.beta == null) return;
    if (!base) base = { g: e.gamma, b: e.beta };
    base.g += (e.gamma - base.g) * 0.01; base.b += (e.beta - base.b) * 0.01; // si te acomodas, vuelve sola al centro
    gx = Math.max(-1, Math.min(1, (e.gamma - base.g) / 22)); gy = Math.max(-1, Math.min(1, (e.beta - base.b) / 22));
  }
  window.addEventListener('deviceorientation', giro);
  function inclina(card, x, y) {
    card.style.setProperty('--ry', (x * 18).toFixed(2) + 'deg'); card.style.setProperty('--rx', (-y * 14).toFixed(2) + 'deg');
    card.style.setProperty('--mx', (50 + x * 45).toFixed(1) + '%'); card.style.setProperty('--my', (50 + y * 45).toFixed(1) + '%');
    card.style.setProperty('--gl', Math.min(1, 0.25 + Math.hypot(x, y) * 0.7).toFixed(2));
  }
  function bucle() { // la carta que tienes delante
    const card = document.querySelector('#carta .sb-card') || (U.pantalla() === 'cartas' && document.querySelectorAll('.una')[ahora] && document.querySelectorAll('.una')[ahora].querySelector('.sb-card')) || document.querySelector('.al-una.on .sb-card');
    document.querySelectorAll('.sb-tilt').forEach((x) => { if (x !== card) x.classList.remove('sb-tilt'); });
    if (card && !card.parentElement.classList.contains('sb-down') && !calma()) { card.classList.add('sb-tilt'); inclina(card, dedo ? dedo.x : gx, dedo ? dedo.y : gy); }
    requestAnimationFrame(bucle);
  }
  let dedo = null;
  function grande(c) {
    if (!c) return;
    cierra();
    const d = document.createElement('div'); d.id = 'carta'; d.className = 'carta';
    d.innerHTML = `<div class="una">${cartaHtml(c)}</div><p>${esc([c.t, c.g].filter(Boolean).join(' · '))}</p>${S.img(c) ? '<button class="btn2" id="entera">Ver la imagen entera</button>' : '<p class="dim">Su imagen llega al abrir la app en casa</p>'}`;
    let ini = null, mov = false;
    d.onpointerdown = (e) => { ini = { x: e.clientX, y: e.clientY }; mov = false; };
    d.onpointermove = (e) => { if (!ini) return; const x = (e.clientX - ini.x) / 130, y = (e.clientY - ini.y) / 130; if (Math.hypot(x, y) > 0.06) mov = true; dedo = { x: Math.max(-1.6, Math.min(1.6, x)), y: Math.max(-1.6, Math.min(1.6, y)) }; };
    d.onpointerup = d.onpointercancel = () => { ini = null; dedo = null; };
    d.onclick = (e) => {
      if (mov) return;
      if (e.target.id === 'entera') { d.classList.add('entera'); d.innerHTML = `<img src="${S.img(c)}" alt="">`; return; }
      cierra();
    };
    document.body.appendChild(d); U.vibra(10);
  }
  function cierra() { const d = document.getElementById('carta'); dedo = null; if (d) { d.remove(); return true; } return false; }

  // ---------- Mi álbum ----------
  const FILTROS = [['', 'Todas'], ['art', 'Arte'], ['esc', 'Escenas'], ['per', 'Personajes'], ['skin', 'Avatares'], ['v3d', 'Objetos 3D'], ['gif', 'Animadas']];
  let filtro = '', lista = [], puestas = 0, albumY = 0, modo = localStorage.getItem('rel.album') || 'carta', alK = ''; // alK: la carta que tenías delante
  const cambia = (m) => { modo = m; try { localStorage.setItem('rel.album', m); } catch (e) { /* nada */ } U.vibra(8); verAlbum(); };
  const FECHA = (d) => { const f = new Date(d + 'T12:00'); return isNaN(f) ? '' : f.toLocaleDateString('es', { day: 'numeric', month: 'long', ...(f.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };
  // Carta a carta (3.4.2): las tuyas, de la última a la primera. Con más de mil, solo se dibujan las que tienes cerca.
  function verUnaAUna(mias, total) {
    const p = S.estado;
    app.innerHTML = `<div class="al"><img class="al-fondo" id="al-f" alt="" hidden><div class="al-car" id="car">${mias.map(() => '<div class="al-una"></div>').join('')}</div>
      <div class="al-inf"><h1 id="al-t"></h1><p id="al-g"></p><small id="al-d"></small></div>
      <div class="al-tira" id="tira"><div style="width:${mias.length * 50}px"></div></div>
      <div class="al-pie"><span><b>${miles(mias.length)}</b> de ${miles(total)} cartas</span><button id="al-rej"><svg viewBox="0 0 24 24">${IC.rejilla}</svg>Ver todas</button></div></div>`;
    const car = $('#car'), una = [...car.children], tira = $('#tira'), hilo = tira.firstElementChild, minis = new Map();
    let en = -1, paso = 0, reloj = 0;
    const llena = (i) => { for (let j = Math.max(0, en - 4); j <= Math.min(mias.length - 1, en + 4); j++) if (Math.abs(j - i) > 2) una[j].replaceChildren(); for (let j = Math.max(0, i - 2); j <= Math.min(mias.length - 1, i + 2); j++) if (!una[j].firstChild) una[j].innerHTML = `<button class="una" data-i="${j}" aria-label="${esc(mias[j].t)}">${cartaHtml(mias[j])}</button>`; };
    const pon = (i, tirar = true) => {
      if (i === en) return;
      llena(i); if (una[en]) una[en].classList.remove('on'); una[i].classList.add('on');
      if (Math.abs(en - i) > 4 && en >= 0) for (let j = Math.max(0, en - 2); j <= Math.min(mias.length - 1, en + 2); j++) if (Math.abs(j - i) > 2) una[j].replaceChildren();
      en = i; const c = mias[i], d = FECHA(p.cards[c.k].d); alK = c.k;
      $('#al-t').textContent = c.t; $('#al-g').textContent = c.g || ''; $('#al-d').textContent = d ? `Te salió el ${d}` : '';
      minis.forEach((m, j) => m.classList.toggle('on', j === i));
      if (tirar) tira.scrollTo({ left: i * 50 + 25 - tira.clientWidth / 2, behavior: calma() ? 'instant' : 'smooth' });
      clearTimeout(reloj); reloj = setTimeout(() => { const f = $('#al-f'), u = S.img(c); if (f) { f.hidden = !u; if (u) f.src = u; } }, 160);
      car.classList.toggle('ini', i === 0); car.classList.toggle('fin', i === mias.length - 1);
    };
    const ve = (i) => car.scrollTo({ left: i * paso, behavior: 'instant' });
    const hilera = () => {
      const a = Math.max(0, Math.floor(tira.scrollLeft / 50) - 6), b = Math.min(mias.length - 1, a + Math.ceil(tira.clientWidth / 50) + 12);
      minis.forEach((m, j) => { if (j < a || j > b) { m.remove(); minis.delete(j); } });
      for (let j = a; j <= b; j++) if (!minis.has(j)) { const m = document.createElement('button'), u = S.img(mias[j]); m.style.left = j * 50 + 'px'; m.className = j === en ? 'on' : ''; m.setAttribute('aria-label', mias[j].t); m.innerHTML = u ? `<img src="${u}" alt="" decoding="async">` : ''; m.onclick = () => { U.vibra(8); ve(j); }; minis.set(j, m); hilo.append(m); }
    };
    paso = una.length > 1 ? una[1].offsetLeft - una[0].offsetLeft : 1;
    car.onscroll = () => pon(Math.max(0, Math.min(mias.length - 1, Math.round(car.scrollLeft / paso))));
    car.onclick = (e) => { const b = e.target.closest('.una'); if (!b) return; const i = +b.dataset.i; if (i === en) grande(mias[i]); else car.scrollTo({ left: i * paso, behavior: calma() ? 'instant' : 'smooth' }); };
    tira.onscroll = hilera;
    const i = Math.max(0, mias.findIndex((c) => c.k === alK));
    ve(i); pon(i, false); tira.scrollLeft = i * 50 + 25 - tira.clientWidth / 2; hilera();
    $('#al-rej').onclick = () => cambia('rejilla');
  }
  function verAlbum() {
    U.pon('album'); pintaBarra();
    const p = S.estado;
    if (!p) { app.innerHTML = '<div class="album"><p class="note">Tu álbum llega al emparejar el móvil y abrir la app en casa, con relicario encendido en el PC.</p></div>'; return; }
    const tengo = (k) => !!p.cards[k] && !S.tapada(k);
    if (modo === 'carta') {
      const mias = p.album.map((c, i) => [c, i]).filter(([c]) => tengo(c.k)).sort((a, b) => String(p.cards[b[0].k].d).localeCompare(String(p.cards[a[0].k].d)) || b[1] - a[1]).map((x) => x[0]);
      if (mias.length) return verUnaAUna(mias, p.album.length);
    }
    const fs = FILTROS.filter(([r]) => !r || p.album.some((c) => c.r === r));
    if (!fs.some(([r]) => r === filtro)) filtro = '';
    app.innerHTML = `<div class="album"><div class="album-t"><span id="cuenta"></span><small>${S.racha()} ${S.racha() === 1 ? 'día seguido' : 'días seguidos'} · ${miles(p.packs)} sobres abiertos</small><button id="al-una"><svg viewBox="0 0 24 24">${IC.carta}</svg>Una a una</button></div>
      <div class="filtros">${fs.map(([r, t]) => `<button class="chip${r === filtro ? ' on' : ''}" data-r="${r}">${t}</button>`).join('')}</div><div class="rejilla" id="rej"></div></div>`;
    const rej = $('#rej'); $('#al-una').onclick = () => cambia('carta');
    const pinta = () => {
      lista = p.album.filter((c) => !filtro || c.r === filtro);
      const mias = lista.filter((c) => tengo(c.k)), no = lista.filter((c) => !tengo(c.k));
      $('#cuenta').innerHTML = `${miles(mias.length)} <small>de ${miles(lista.length)}</small>`;
      lista = [...mias.sort((a, b) => b.st - a.st || a.t.localeCompare(b.t, 'es')), ...no]; // primero las tuyas, de más a menos raras
      puestas = 0; rej.replaceChildren(); mas();
    };
    // De 60 en 60: con más de mil cartas, ponerlas todas de golpe frena el móvil.
    const mas = () => {
      const t = document.createElement('template');
      t.innerHTML = lista.slice(puestas, puestas + 60).map((c) => `<button class="celda" data-k="${esc(c.k)}" aria-label="${esc(c.t)}">${cartaHtml(c, { falta: !tengo(c.k), ligera: true })}</button>`).join('');
      rej.append(t.content); puestas = Math.min(lista.length, puestas + 60);
    };
    rej.onscroll = () => { albumY = rej.scrollTop; if (puestas < lista.length && rej.scrollTop + rej.clientHeight * 2.5 > rej.scrollHeight) mas(); };
    rej.onclick = (e) => { const b = e.target.closest('.celda'); if (!b) return; if (tengo(b.dataset.k)) { alK = b.dataset.k; grande(S.carta(b.dataset.k)); } else U.aviso('Esta aún no te ha salido'); };
    app.querySelectorAll('.filtros button').forEach((b) => (b.onclick = () => { filtro = b.dataset.r; albumY = 0; app.querySelectorAll('.filtros button').forEach((x) => x.classList.toggle('on', x === b)); pinta(); rej.scrollTop = 0; }));
    const y = albumY; pinta();
    while (puestas < lista.length && rej.scrollHeight < y + rej.clientHeight * 2) mas();
    rej.scrollTop = y;
  }

  // ---------- Arranque ----------
  function inicia(u) {
    U = u; ({ $, esc, app } = u); RT.inicia({ ...u, verHoy, verSobre, sobreHtml, pintaHoy, pintaBarra, alDia });
    window.RelBingo.inicia({ ...u, verHoy, verSobre, sobreHtml, pintaHoy, pintaBarra, alDia });
    MU.inicia({ ...u, pintaBarra, alDia, verEntrar }); DI.inicia({ ...u, pintaBarra, alDia });
    barra = document.createElement('nav'); barra.id = 'barra'; barra.hidden = true;
    barra.innerHTML = PEST.map(([k, t]) => `<button data-p="${k}"${IC[k] ? ` aria-label="${t}"><svg viewBox="0 0 24 24">${IC[k]}</svg>` : `>${t}`}</button>`).join('');
    barra.onclick = (e) => { const b = e.target.closest('button'); if (!b || b.dataset.p === U.pantalla()) return; U.vibra(8); irA(b.dataset.p); };
    document.body.appendChild(barra); dedos();
    let t = 0;
    S.alCambiar(() => { clearTimeout(t); t = setTimeout(() => { pintaHoy(); DI.repinta(); }, 120); });
    setInterval(() => { if (!document.hidden) pintaHoy(); }, 60000);
    requestAnimationFrame(bucle);
  }
  // Botón «atrás»: true si se ha quedado en la app.
  function atras() {
    if (cierra() || MU.atras() || DI.atras()) return true;
    const s = U.pantalla();
    if (s === 'entrar') { NB.cancela(); entrando = null; verHoy(); return true; }
    if (s === 'bingo') return window.RelBingo.atras();
    if (s === 'quiz' || s === 'hl') { RT.sal(); verHoy(); return true; }
    if (s === 'sobre' || s === 'cartas' || s === 'album' || s === 'musica' || s === 'diario') { verHoy(); return true; }
    return false;
  }
  window.RelHoy = { inicia, verInicio, verHoy, pintaBarra, pintaHoy, atras, alDia };
})();
