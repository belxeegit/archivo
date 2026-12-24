// relicario escáner (1.1) — la app del móvil. Solo hace fotos: el PC (relicario, escaner.js) las reconoce
// comparándolas con las carátulas del archivo y abre la ficha.
//
// Pantallas: emparejar (QR del PC o código a mano) → cámara → «¿Es este?» → hecho (con historial).
// Dentro de la app de Android, las peticiones al PC las hace Java (RelicarioAndroid.pc): la página es https y el PC
// habla http en la red de casa. Fuera (para probar en un navegador), se usa fetch.
(function () {
  'use strict';
  const A = window.RelicarioAndroid || null;
  const $ = (s, r = document) => r.querySelector(s);
  const app = $('#app'), video = $('#cam');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get: (k, d) => { try { const v = JSON.parse(localStorage.getItem('rel.' + k)); return v ?? d; } catch (e) { return d; } },
    set: (k, v) => localStorage.setItem('rel.' + k, JSON.stringify(v)),
  };
  let pc = store.get('pc', null);          // { hosts: ['192.168.1.5:47123'], host, name, token }
  let history = store.get('historial', []); // [{ id, version, title, platform, thumb, at }]
  let screen = '', last = null, picked = 0;
  const C = window.RelCopia; // copia ligera en el móvil (1.5, copia.js)
  const S = window.RelSobres, H = window.RelHoy; // sobres y álbum (2.27.0)
  let pcNear = null;         // ¿responde el PC ahora? (null = aún no se sabe)
  const fecha = (t) => new Date(t).toLocaleDateString('es', { day: 'numeric', month: 'short' });
  const mb = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(n / 1048576)) + ' MB');
  // Texto de la pastilla de arriba: con quién estás conectado o, sin PC, de cuándo es la copia.
  function pillHtml() {
    if (pc && pc.token && pcNear !== false) return `<span class="dot${pcNear === null ? ' wait' : ''}"></span>${pcNear === null ? 'Buscando' : 'Conectado a'} ${esc(pc.name)}`;
    if (C && C.has()) return `<span class="dot off"></span>Sin PC · copia del ${esc(fecha(Math.max(...C.plats().map((p) => p.at || 0))))}`;
    return `<span class="dot off"></span>${pc ? 'No encuentro ' + esc(pc.name) : window.RelNube.disponible ? 'Sin entrar' : 'Sin PC'}`;
  }
  function paintPill() { document.querySelectorAll('.pill.conn').forEach((el) => (el.innerHTML = pillHtml())); }
  async function checkPc(timeout = 3000) {
    if (!pc || !pc.token) { pcNear = false; return false; }
    const r = await call('GET', '/hola', { timeout });
    if (r.status === 401) { store.set('pc', null); pc = null; pcNear = false; return 'unpaired'; }
    pcNear = r.status === 200; paintPill();
    return pcNear;
  }

  function toast(t, ms = 2600) {
    const el = $('#toast'); el.textContent = t; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => (el.hidden = true), ms);
  }
  const buzz = (ms) => { try { if (A && A.vibrate) A.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* nada */ } };
  const deviceName = () => { try { return (A && A.deviceName && A.deviceName()) || 'Móvil'; } catch (e) { return 'Móvil'; } };

  // ---------- Hablar con el PC ----------
  const pending = new Map(); let seq = 0;
  window.__pcDone = (id, status, text) => { const p = pending.get(id); if (p) { pending.delete(id); p({ status, text }); } };
  function request(host, method, path, { json, jpeg, timeout = 30000 } = {}) {
    const headers = {};
    if (pc && pc.token) headers['X-Relicario-Token'] = pc.token;
    let body = '';
    if (json) { headers['Content-Type'] = 'application/json'; body = json; }
    if (jpeg) headers['Content-Type'] = 'image/jpeg';
    const url = 'http://' + host + path;
    let p;
    if (A && A.pc) {
      const id = 'r' + (++seq);
      p = new Promise((res) => { pending.set(id, res); A.pc(id, method, url, JSON.stringify(headers), jpeg ? jpeg : json ? btoa(unescape(encodeURIComponent(JSON.stringify(json)))) : '', timeout); });
    } else {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), timeout);
      const b = jpeg ? Uint8Array.from(atob(jpeg), (c) => c.charCodeAt(0)) : json ? JSON.stringify(json) : undefined;
      p = fetch(url, { method, headers, body: b, signal: ctl.signal }).then(async (r) => ({ status: r.status, text: await r.text() })).catch(() => ({ status: 0, text: '' }));
    }
    return p.then((r) => { let data = null; try { data = JSON.parse(r.text); } catch (e) { /* nada */ } return { status: r.status, data }; });
  }
  // Prueba las direcciones del PC hasta que una responde; recuerda la buena.
  async function call(method, path, opts) {
    const hosts = [pc.host, ...(pc.hosts || [])].filter((h, i, a) => h && a.indexOf(h) === i);
    let lastR = { status: 0, data: null };
    for (const h of hosts) {
      const r = await request(h, method, path, opts);
      if (r.status) { if (pc.host !== h) { pc.host = h; store.set('pc', pc); } return r; }
      lastR = r;
    }
    return lastR;
  }

  // ---------- Cámara ----------
  let stream = null, qrTimer = 0;
  async function camOn() {
    if (stream) return true;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } } });
      video.srcObject = stream; await video.play().catch(() => {});
      document.body.classList.add('live');
      return true;
    } catch (e) { stream = null; return false; }
  }
  function camOff() {
    clearInterval(qrTimer);
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null; video.srcObject = null; document.body.classList.remove('live');
  }
  // Recorta de la imagen de la cámara lo que se ve dentro del hueco (el vídeo se ve «cover», así que hay que deshacerlo).
  function grab(guide, margin = 0.05, maxSide = 1000) {
    const vw = video.videoWidth, vh = video.videoHeight; if (!vw || !vh) return null;
    const W = innerWidth, Hh = innerHeight, s = Math.max(W / vw, Hh / vh), ox = (W - vw * s) / 2, oy = (Hh - vh * s) / 2;
    const r = guide.getBoundingClientRect();
    const mx = r.width * margin, my = r.height * margin;
    let x = (r.left - mx - ox) / s, y = (r.top - my - oy) / s, w = (r.width + 2 * mx) / s, h = (r.height + 2 * my) / s;
    x = Math.max(0, x); y = Math.max(0, y); w = Math.min(vw - x, w); h = Math.min(vh - y, h);
    const k = Math.min(1, maxSide / Math.max(w, h));
    const c = $('#still'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, x, y, w, h, 0, 0, c.width, c.height);
    return c;
  }

  function grabAll(maxSide) {
    const vw = video.videoWidth, vh = video.videoHeight; if (!vw || !vh) return null;
    const k = Math.min(1, maxSide / Math.max(vw, vh)), c = $('#still');
    c.width = Math.round(vw * k); c.height = Math.round(vh * k);
    c.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0, c.width, c.height);
    return c;
  }

  // ---------- Pantalla: emparejar ----------
  function parsePair(text) {
    try {
      const u = new URL(String(text).replace(/^relicario:\/\//, 'http://x/'));
      if (!/emparejar/.test(u.pathname + u.host)) return null;
      const hosts = (u.searchParams.get('h') || '').split(',').filter(Boolean), code = u.searchParams.get('c') || '';
      return hosts.length && /^\d{4}$/.test(code) ? { hosts, code, name: u.searchParams.get('n') || 'PC' } : null;
    } catch (e) { return null; }
  }
  let afterPair = '';
  async function pair(hosts, code, name) {
    pc = { hosts, host: hosts[0], name, token: '' };
    const r = await call('POST', '/emparejar', { json: { codigo: code, nombre: deviceName() }, timeout: 6000 });
    if (r.status === 200 && r.data && r.data.token) {
      pc.token = r.data.token; pc.name = r.data.pc || name; store.set('pc', pc); buzz(40);
      toast('Emparejado con ' + pc.name); pcNear = true;
      if (afterPair === 'copia') { afterPair = ''; showCopia(); } else H.verHoy();
      return true;
    }
    pc = store.get('pc', null);
    return r.status ? (r.data && r.data.error) || 'El PC no ha aceptado el código.' : 'No encuentro el PC en el wifi. ¿Está relicario abierto con el escáner encendido?';
  }

  async function showPair(msg) {
    screen = 'pair'; camOff(); H.pintaBarra();
    app.innerHTML = `
      <div class="brand">relicario</div>
      <div class="frame"><div class="guide qr" id="guide"><i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i></div></div>
      <p class="center" style="font-size:17px;font-weight:700;margin:20px 0 6px">Apunta al código del PC</p>
      <p class="center dim" style="font-size:13px;margin-bottom:14px">En relicario: Ajustes › Móvil › Escáner de carátulas</p>
      ${msg ? `<p class="err" style="margin-bottom:12px">${esc(msg)}</p>` : ''}
      <button class="btn2" id="manual">o escribe el código a mano</button>
      <button class="link" id="skip">Volver</button>`;
    $('#manual').onclick = () => showManual();
    if ($('#skip')) $('#skip').onclick = () => { afterPair = ''; H.verHoy(); };
    if (!(await camOn())) {
      $('#guide').innerHTML += '<div class="nocam">Sin permiso para la cámara.<br>Escribe el código a mano o da permiso en los ajustes del móvil.</div>';
      return;
    }
    let busy = false;
    const detector = 'BarcodeDetector' in window ? new window.BarcodeDetector({ formats: ['qr_code'] }) : null;
    qrTimer = setInterval(async () => {
      if (busy || screen !== 'pair') return;
      busy = true;
      try {
        let text = '';
        if (detector) { const r = await detector.detect(video).catch(() => []); text = r[0] ? r[0].rawValue : ''; }
        if (!text && window.jsQR) {
          const c = grabAll(640); // el QR puede estar en cualquier parte de la imagen
          if (c) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height); const q = window.jsQR(d.data, c.width, c.height, { inversionAttempts: 'dontInvert' }); text = q ? q.data : ''; }
        }
        const p = text && parsePair(text);
        if (p) {
          clearInterval(qrTimer); buzz(30);
          const err = await pair(p.hosts, p.code, p.name);
          if (err !== true) showPair(err);
        }
      } finally { busy = false; }
    }, 280);
  }

  // A mano: se busca relicario en el wifi y se escribe el código de 4 cifras.
  async function showManual(msg) {
    screen = 'manual'; camOff(); H.pintaBarra();
    app.innerHTML = `
      <div class="brand">relicario</div>
      <div class="form">
        <p class="label">1 · Tu PC</p>
        <div class="pcs" id="pcs"><p class="dim center" style="padding:14px">Buscando relicario en el wifi…</p></div>
        <p class="label" style="margin-top:8px">2 · El código que sale en el PC</p>
        <div class="code">${[0, 1, 2, 3].map((i) => `<input inputmode="numeric" maxlength="1" data-i="${i}">`).join('')}</div>
        ${msg ? `<p class="err">${esc(msg)}</p>` : ''}
      </div>
      <div class="grow"></div>
      <button class="btn" id="go">Emparejar</button>
      <button class="link" id="back">Volver a la cámara</button>`;
    let chosen = null;
    const ins = [...app.querySelectorAll('.code input')];
    ins.forEach((el, i) => {
      el.oninput = () => { el.value = el.value.replace(/\D/g, '').slice(-1); if (el.value && ins[i + 1]) ins[i + 1].focus(); };
      el.onkeydown = (e) => { if (e.key === 'Backspace' && !el.value && ins[i - 1]) ins[i - 1].focus(); };
    });
    $('#back').onclick = () => showPair();
    $('#go').onclick = async () => {
      const code = ins.map((x) => x.value).join('');
      if (!chosen) return toast('Elige tu PC de la lista');
      if (!/^\d{4}$/.test(code)) return toast('Escribe las 4 cifras');
      $('#go').textContent = 'Emparejando…';
      const err = await pair([chosen.host], code, chosen.pc);
      if (err !== true) showManual(err);
    };
    const found = await findPcs();
    const box = $('#pcs'); if (!box) return;
    if (!found.length) { box.innerHTML = '<p class="err" style="padding:10px">No encuentro relicario en este wifi. Enciende el escáner en el PC (Ajustes › Móvil) y mira que los dos estéis en la misma red.</p><button class="btn2" id="again">Buscar otra vez</button>'; $('#again').onclick = () => showManual(); return; }
    box.innerHTML = found.map((p, i) => `<button data-i="${i}"><span class="dot"></span>${esc(p.pc)}<small>${esc(p.host.split(':')[0])}</small></button>`).join('');
    box.querySelectorAll('button').forEach((b) => (b.onclick = () => { chosen = found[+b.dataset.i]; box.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); ins[0].focus(); }));
    if (found.length === 1) box.querySelector('button').click();
  }
  function findPcs() {
    if (A && A.scanLan) {
      return new Promise((res) => { window.__lanDone = (list) => res(list || []); A.scanLan(47123, 3); });
    }
    return request('127.0.0.1:47123', 'GET', '/relicario', { timeout: 1500 }).then((r) => (r.status === 200 ? [{ host: '127.0.0.1:47123', pc: r.data.pc }] : []));
  }

  // ---------- Pantalla: cámara ----------
  async function showCamera(msg) {
    screen = 'camera'; H.pintaBarra();
    const copy = C && C.has();
    if (copy) C.load(); // los datos de la copia, en segundo plano
    app.innerHTML = `
      <div class="top bar"><span class="pill conn">${pillHtml()}</span>${C && C.available ? '<button class="pill ibtn" id="copy" aria-label="Copia en el móvil">⤓ Copia</button>' : ''}</div>
      <div class="frame"><div class="guide" id="guide"><i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i>
        <div class="hint">${esc(msg || 'Encuadra la portada de la caja')}</div></div></div>
      <button class="shutter" id="shot" aria-label="Hacer la foto"><i></i></button>
      <div class="links"><button class="link" id="hist">${history.length ? 'Últimos escaneos' : ''}</button>${copy ? '<button class="link" id="find">Buscar en el móvil</button>' : ''}</div>`;
    $('#shot').onclick = () => shoot();
    $('#hist').onclick = () => history.length && showDone(null);
    if ($('#find')) $('#find').onclick = () => showBuscar();
    if ($('#copy')) $('#copy').onclick = () => showCopia();
    if (!(await camOn())) { $('#guide').innerHTML += '<div class="nocam">Sin permiso para la cámara.<br>Dáselo en los ajustes del móvil y vuelve a abrir la app.</div>'; }
    // ¿Sigue ahí el PC?
    if (!pc || !pc.token) { pcNear = false; paintPill(); return; }
    const ok = await checkPc(4000);
    if (screen !== 'camera') return;
    if (ok === 'unpaired') { if (copy) { paintPill(); toast('El PC ya no reconoce este móvil: empareja otra vez desde «Copia»'); } else showPair('El PC ya no reconoce este móvil: empareja otra vez.'); return; }
    // En casa: la copia se pone al día sola (como mucho, cada 12 horas)
    if (ok && copy && Date.now() - (C.meta.sync || 0) > 12 * 3600000) syncCopy(C.plats().map((p) => p.id), true);
  }

  async function shoot() {
    const c = grab($('#guide'));
    if (!c) return toast('La cámara aún no está lista');
    buzz(25);
    video.pause();
    $('#guide').insertAdjacentHTML('beforeend', '<div class="busy"><div class="spin"></div></div>');
    $('.hint').textContent = 'Buscando en el archivo…';
    const copy = C && C.has();
    let list = null;
    // Con el PC cerca se busca en todo el archivo; si no, en la copia del móvil.
    if (pc && pc.token && pcNear !== false) {
      const jpeg = c.toDataURL('image/jpeg', 0.88).split(',')[1];
      const r = await call('POST', '/escanear', { jpeg, timeout: copy ? 25000 : 45000 });
      if (r.status === 401) { store.set('pc', null); pc = null; pcNear = false; if (!copy) { video.play().catch(() => {}); return showPair('El PC ya no reconoce este móvil: empareja otra vez.'); } }
      else if (r.status === 200) {
        list = (r.data && r.data.results) || [];
        if (copy) { await C.load(); list = list.map((x) => ({ ...x, local: !!C.game(x.id) })); }
      } else { pcNear = false; paintPill(); }
    }
    if (list === null && copy) {
      $('.hint').textContent = 'Buscando en el móvil…';
      try { list = await C.recognize(c); } catch (e) { list = []; }
    }
    video.play().catch(() => {});
    if (screen !== 'camera') return;
    if (list === null) return showCamera('No encuentro el PC. ¿Está relicario abierto?');
    if (!list.length) return showCamera('No lo encuentro: prueba con más luz y la caja de frente');
    last = list; picked = 0; showResult();
  }

  // ---------- Pantalla: «¿Es este?» ----------
  function showResult() {
    screen = 'result'; camOff(); H.pintaBarra();
    const g = last[picked], alts = last.filter((_, i) => i !== picked);
    const cls = g.score >= 75 ? '' : g.score >= 50 ? 'mid' : 'low';
    app.innerHTML = `<div class="result">
      <p class="label gold">¿Es este?</p>
      ${g.thumb ? `<img class="cover" src="${g.thumb}" alt="">` : '<div class="grow"></div>'}
      <h1>${esc(g.title)}</h1>
      <p class="meta">${esc([g.platform, g.year, g.region].filter(Boolean).join(' · '))}</p>
      <div><span class="score ${cls}">${g.score} % de parecido</span></div>
      ${g.local ? `<button class="btn" id="see" style="margin-top:16px">Ver la ficha</button>
      ${pc && pc.token ? `<button class="btn2" id="open" style="margin-top:10px"${pcNear === false ? ' disabled' : ''}>Abrir en el PC${pcNear === false ? ' (no está cerca)' : ''}</button>` : ''}`
      : '<button class="btn" id="open" style="margin-top:16px">Abrir en el PC</button>'}
      ${alts.length ? `<p class="label" style="margin:16px 0 8px">O quizá</p>
      <div class="alts">${alts.map((a) => `<button class="alt" data-i="${last.indexOf(a)}">${a.thumb ? `<img src="${a.thumb}" alt="">` : ''}<span>${esc(a.title)}<br><span class="dim">${esc(a.platform)} · ${a.score} %</span></span></button>`).join('')}</div>` : ''}
      <button class="link" id="again">Repetir la foto</button>
    </div>`;
    if ($('#open')) $('#open').onclick = () => openOnPc(g);
    if ($('#see')) $('#see').onclick = () => { remember(g); buzz(20); showFicha(g.id); };
    $('#again').onclick = () => showCamera();
    app.querySelectorAll('.alt').forEach((b) => (b.onclick = () => { picked = +b.dataset.i; buzz(15); showResult(); }));
  }

  async function openOnPc(g) {
    const b = $('#open'); if (b) b.textContent = 'Abriendo…';
    const r = await call('POST', '/abrir', { json: { id: g.id, version: g.version }, timeout: 8000 });
    if (r.status !== 200) { if (b) b.textContent = 'Abrir en el PC'; return toast(r.status ? (r.data && r.data.error) || 'El PC no ha podido abrirlo' : 'No encuentro el PC'); }
    buzz(40);
    remember(g);
    showDone(g);
  }

  function remember(g) {
    history = [{ id: g.id, version: g.version, title: g.title, platform: g.platform, thumb: g.thumb, at: Date.now() }, ...history.filter((h) => !(h.id === g.id && h.version === g.version))].slice(0, 30);
    store.set('historial', history);
  }

  // ---------- Pantalla: hecho + historial ----------
  function showDone(g) {
    screen = 'done'; camOff(); H.pintaBarra();
    app.innerHTML = `<div class="done">
      <div class="top"><span class="pill conn">${pillHtml()}</span></div>
      ${g ? `<div class="check">✓</div>
      <h1 class="center" style="margin-top:20px">Abierto en relicario</h1>
      <p class="center dim" style="font-size:15px;margin-top:6px">${esc(g.title)} · ${esc(g.platform)}</p>` : '<h1 class="center" style="margin-top:30px">Últimos escaneos</h1>'}
      <button class="btn" id="next" style="margin-top:30px">Escanear otro</button>
      ${history.length ? `<p class="label" style="margin:26px 0 10px">Últimos escaneos</p>
      <div class="hist">${history.map((h, i) => `<button data-i="${i}" aria-label="${esc(h.title)}">${h.thumb ? `<img src="${h.thumb}" alt="">` : ''}</button>`).join('')}</div>
      <p class="center dim" style="font-size:12px;margin-top:10px">${C && C.has() ? 'Toca uno para ver su ficha' : 'Toca uno para volver a abrirlo en el PC'}</p>` : ''}
      <div class="grow"></div>
      ${pc ? '<button class="link" id="unpair">Emparejar con otro PC</button>' : '<button class="link" id="unpair">Emparejar con el PC</button>'}
    </div>`;
    $('#next').onclick = () => showCamera();
    $('#unpair').onclick = () => { store.set('pc', null); pc = null; showPair(); };
    app.querySelectorAll('.hist button').forEach((b) => (b.onclick = async () => {
      const h = history[+b.dataset.i];
      if (C && C.has()) { await C.load(); if (C.game(h.id)) return showFicha(h.id); }
      if (!pc || !pc.token) return toast('Ese juego no está en la copia del móvil');
      const r = await call('POST', '/abrir', { json: { id: h.id, version: h.version }, timeout: 8000 });
      if (r.status === 200) { buzz(30); toast('Abierto en el PC: ' + h.title); } else toast('No encuentro el PC');
    }));
  }


  // ---------- Pantalla: ficha en el móvil (copia ligera, 1.5) ----------
  // Lo que cabe en el móvil: datos, arte en pequeño, creadores, curiosidades y saga. Manual y música, en el PC.
  const ROLES = { developer: 'Desarrollo', publisher: 'Edición', composer: 'Música', director: 'Dirección', producer: 'Producción', designer: 'Diseño', writer: 'Guion', artist: 'Arte' };
  const ART = { box_front: 'Carátula', box_back: 'Contraportada', screenshot: 'Captura', title_screen: 'Pantalla de título' };
  const CUR = { truco: ['Truco', '▲'], cortado: ['Contenido cortado', '✂'], anecdota: ['Anécdota', '✦'], secreto: ['Secreto', '◈'] };
  const normT = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/\bthe\b/g, ' ').replace(/\s+/g, ' ').trim();
  function curiosidades(g) {
    const keys = new Set([g.t, ...(g.v || []).map((v) => String(v[1] || '').replace(/^(.*), (The|A|An) (-|\()/, '$2 $1 $3'))].map(normT).filter(Boolean));
    const out = [];
    for (const e of window.RELICARIO_CURIOSIDADES || []) {
      if (!e || !Array.isArray(e.titles) || !e.titles.some((t) => keys.has(normT(t)))) continue;
      if (e.platforms && e.platforms.length && !e.platforms.includes(g.p)) continue;
      for (const it of e.items || []) { const x = Array.isArray(it) ? { tipo: it[0], titulo: it[1], texto: it[2] } : it; if (x && CUR[x.tipo] && x.titulo) out.push(x); }
    }
    return out;
  }
  let fichaStack = [];
  async function showFicha(id, tab = 'info') {
    await C.load();
    const g = C.game(id); if (!g) return toast('Ese juego no está en la copia del móvil');
    screen = 'ficha'; camOff(); H.pintaBarra(); closeViewer();
    if (!fichaStack.length || fichaStack[fichaStack.length - 1][0] !== g.id) fichaStack.push([g.id, tab]); else fichaStack[fichaStack.length - 1][1] = tab;
    const near = pc && pc.token && pcNear !== false;
    const tabs = [['info', 'Info'], ['arte', 'Arte'], ['creadores', 'Creadores'], ['curiosidades', 'Curiosidades'], ['saga', 'Saga']];
    const kicker = [g.pn, g.y, g.dev].filter(Boolean).join(' · ');
    app.innerHTML = `<div class="ficha">
      <div class="top"><span class="pill conn">${pillHtml()}</span></div>
      <div class="fscroll" id="fs">
        ${g.cover ? `<img class="fcover" src="${g.cover}" alt="" data-view="0">` : '<div class="fcover none"></div>'}
        <p class="kicker">${esc(kicker)}</p>
        <h1>${esc(g.t)}</h1>
        <div class="chips">${tabs.map(([k, l]) => `<button class="chip${k === tab ? ' on' : ''}" data-tab="${k}">${l}</button>`).join('')}
          <button class="chip off" data-pc="Los manuales">Manual</button><button class="chip off" data-pc="La música">Música</button></div>
        <div class="tab">${tabHtml(g, tab)}</div>
      </div>
      <div class="factions">
        ${pc && pc.token ? `<button class="btn2" id="openpc"${near ? '' : ' disabled'}>Abrir en el PC${near ? '' : ' (no está cerca)'}</button>` : ''}
        ${window.RelDiario.listo ? '<button class="btn2" id="apunta">Apuntar en el diario</button>' : ''}
        <button class="btn" id="again">Escanear otra caja</button>
      </div>
    </div>`;
    if ($('#apunta')) $('#apunta').onclick = () => window.RelDiario.apuntar({ id: g.id, t: g.t, p: g.p, pn: g.pn, y: g.y || 0, im: g.cover }, () => showFicha(g.id, tab));
    app.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { buzz(10); const y = $('#fs').scrollTop; showFicha(g.id, b.dataset.tab).then(() => { const f = $('#fs'); if (f) f.scrollTop = Math.min(y, f.querySelector('.chips').offsetTop - 10); }); }));
    app.querySelectorAll('[data-pc]').forEach((b) => (b.onclick = () => toast(b.dataset.pc + ' se quedan en el PC: ábrelo allí')));
    app.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => openViewer(g.art, +b.dataset.view)));
    app.querySelectorAll('[data-game]').forEach((b) => (b.onclick = () => showFicha(b.dataset.game)));
    $('#again').onclick = () => { fichaStack = []; showCamera(); };
    if ($('#openpc')) $('#openpc').onclick = async () => {
      const b = $('#openpc'); b.textContent = 'Abriendo…';
      const r = await call('POST', '/abrir', { json: { id: g.id, version: '' }, timeout: 8000 });
      if (r.status === 200) { buzz(40); b.textContent = 'Abierta en el PC ✓'; } else { pcNear = false; paintPill(); b.disabled = true; b.textContent = 'Abrir en el PC (no está cerca)'; }
    };
    if (pc && pc.token && pcNear === null) checkPc(2500).then(() => { if (screen === 'ficha' && $('#openpc') && pcNear) { $('#openpc').disabled = false; $('#openpc').textContent = 'Abrir en el PC'; } });
  }
  function tabHtml(g, tab) {
    if (tab === 'info') {
      const rows = [['Año', g.y], ['Desarrolla', g.dev], ['Edita', g.pub], ['Género', g.gen], ['Jugadores', g.pl], ['Región', g.reg], ['Saga', g.fr], ['Consola', g.pn]].filter((r) => r[1]);
      const vs = g.v || [];
      return `${g.d ? `<p class="desc">${esc(g.d)}</p>` : ''}
        <dl class="rows">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        ${vs.length ? `<p class="label" style="margin:18px 0 8px">Versiones · ${vs.length}</p><ul class="vers">${vs.slice(0, 12).map((v) => `<li>${esc(v[1])}</li>`).join('')}${vs.length > 12 ? `<li class="dim">y ${vs.length - 12} más</li>` : ''}</ul>` : ''}
        <p class="note">En el móvil va el arte en pequeño. Los manuales, la música y los vídeos se quedan en el PC.</p>`;
    }
    if (tab === 'arte') {
      if (!g.art.length) return '<p class="note">Este juego aún no tiene arte en la copia.</p>';
      return `<div class="artgrid">${g.art.map((a, i) => `<button data-view="${i}"><img src="${a.src}" alt="" loading="lazy"><span>${ART[a.type] || a.type}</span></button>`).join('')}</div>`;
    }
    if (tab === 'creadores') {
      const by = new Map();
      for (const [r, n] of g.cr || []) { const k = ROLES[r] || r || 'Otros'; if (!by.has(k)) by.set(k, []); if (!by.get(k).includes(n)) by.get(k).push(n); }
      if (!by.size) return '<p class="note">No hay creadores apuntados para este juego.</p>';
      return [...by].map(([k, ns]) => `<p class="label" style="margin:16px 0 8px">${esc(k)}</p><div class="people">${ns.map((n) => `<span class="person"><i>${esc(n.trim().slice(0, 1).toUpperCase())}</i>${esc(n)}</span>`).join('')}</div>`).join('');
    }
    if (tab === 'curiosidades') {
      const list = curiosidades(g);
      return `${list.length ? list.map((x) => `<div class="cur"><p class="label gold">${CUR[x.tipo][1]} ${CUR[x.tipo][0]}</p><h3>${esc(x.titulo)}</h3>${x.texto ? `<p>${esc(x.texto)}</p>` : ''}</div>`).join('')
        : '<p class="note">Aún no hay curiosidades escritas de este juego.</p>'}
        <p class="note">Para ver más (contenido cortado, prototipos…), en el PC tienes los enlaces a The Cutting Room Floor y Wikipedia.</p>`;
    }
    if (tab === 'saga') {
      const list = C.saga(g);
      if (!list.length) return '<p class="note">No hay más juegos de su saga en las consolas que tienes en el móvil.</p>';
      return `<div class="glist">${list.map((x) => `<button data-game="${esc(x.id)}">${x.cover ? `<img src="${x.cover}" alt="" loading="lazy">` : '<i></i>'}<span>${esc(x.t)}<small>${esc([x.pn, x.y].filter(Boolean).join(' · '))}</small></span></button>`).join('')}</div>`;
    }
    return '';
  }
  // Visor de arte a pantalla completa (toca para pasar, atrás para cerrar)
  function openViewer(art, i) {
    closeViewer();
    const v = document.createElement('div'); v.className = 'viewer'; v.id = 'viewer';
    const paint = () => { v.innerHTML = `<img src="${art[i].src}" alt=""><p>${esc(ART[art[i].type] || '')} · ${i + 1} de ${art.length}</p>`; };
    paint(); v.onclick = () => { if (art.length < 2) return closeViewer(); i = (i + 1) % art.length; paint(); };
    document.body.appendChild(v);
  }
  function closeViewer() { const v = $('#viewer'); if (v) { v.remove(); return true; } return false; }

  // ---------- Pantalla: buscar en la copia ----------
  async function showBuscar(q = '') {
    screen = 'buscar'; camOff(); H.pintaBarra();
    app.innerHTML = `<div class="buscar">
      <div class="top"><span class="pill conn">${pillHtml()}</span></div>
      <input id="q" type="search" placeholder="Buscar en el móvil" value="${esc(q)}" autocomplete="off">
      <div class="glist" id="res"></div>
      <button class="link" id="back">Volver a la cámara</button></div>`;
    await C.load();
    const box = $('#res'), inp = $('#q');
    const paint = () => {
      const list = C.search(inp.value);
      box.innerHTML = inp.value.trim() ? (list.length ? list.map((x) => `<button data-game="${esc(x.id)}">${x.cover ? `<img src="${x.cover}" alt="" loading="lazy">` : '<i></i>'}<span>${esc(x.t)}<small>${esc([x.pn, x.y].filter(Boolean).join(' · '))}</small></span></button>`).join('') : '<p class="note center">No está en la copia del móvil.</p>')
        : `<p class="note center">${C.totals().games.toLocaleString('es')} juegos en el móvil</p>`;
      box.querySelectorAll('[data-game]').forEach((b) => (b.onclick = () => { fichaStack = []; showFicha(b.dataset.game); }));
    };
    inp.oninput = () => { clearTimeout(paint.t); paint.t = setTimeout(paint, 150); };
    $('#back').onclick = () => showCamera();
    paint(); inp.focus();
  }

  // ---------- Pantalla: copia en el móvil ----------
  let sync = null;      // { phase: 'prep'|'down'|'ok'|'err', text, p (0-1) } mientras se pone al día
  let pcList = null;    // lo que el PC puede preparar (GET /copia)
  let chosen = null;    // consolas marcadas en la pantalla
  async function showCopia() {
    screen = 'copia'; camOff(); H.pintaBarra();
    if (!chosen) chosen = new Set(C.plats().map((p) => p.id));
    paintCopia();
    if (pc && pc.token) {
      const r = await call('GET', '/copia', { timeout: 5000 });
      if (r.status === 401) { store.set('pc', null); pc = null; pcNear = false; }
      else if (r.status === 200) { pcNear = true; pcList = r.data.platforms || []; }
      else if (r.status === 404) { pcNear = true; pcList = []; sync = sync || { phase: 'err', text: 'Actualiza relicario en el PC a la 1.5 para bajar la copia.' }; }
      else pcNear = false;
      if (screen === 'copia') paintCopia();
    }
  }
  function copiaRows() {
    const local = new Map(C.plats().map((p) => [p.id, p]));
    const rows = new Map();
    for (const p of pcList || []) rows.set(p.id, { id: p.id, name: p.name, count: p.count, size: p.built ? p.built.size : p.estimate, est: !p.built, local: local.get(p.id), pcRev: p.built && p.built.rev });
    for (const [id, p] of local) if (!rows.has(id)) rows.set(id, { id, name: p.name, count: p.count, size: p.size, local: p });
    return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
  }
  function paintCopia() {
    if (screen !== 'copia') return;
    const t = C.totals(), rows = copiaRows(), near = pc && pc.token && pcNear;
    const busy = sync && (sync.phase === 'prep' || sync.phase === 'down');
    const pick = rows.filter((r) => chosen.has(r.id));
    const want = pick.reduce((n, r) => n + (r.local ? 0 : r.size || 0), 0), free = C.freeSpace();
    app.innerHTML = `<div class="copia">
      <div class="top"><span class="pill conn">${near ? `<span class="dot blue"></span>En casa · ${esc(pc.name)}` : pillHtml()}</span></div>
      <h1 class="center" style="margin-top:22px">Copia en el móvil</h1>
      <p class="center dim" style="font-size:14px;margin-top:6px;line-height:1.4">Tus consolas y juegos, con su arte en pequeño, para verlos sin el PC y sin internet.</p>
      <div class="card">
        <b>${t.plats ? `${t.plats} ${t.plats > 1 ? 'consolas' : 'consola'} · ${t.games.toLocaleString('es')} juegos` : 'Aún no hay nada en el móvil'}</b>
        <span class="dim">Carátulas y capturas reducidas${t.size ? ' · ' + mb(t.size) : ''}</span>
        ${sync ? `<div class="bar ${sync.phase}"><i style="width:${Math.round((sync.p || 0) * 100)}%"></i></div><div class="barline"><span>${esc(sync.text || '')}</span><span>${sync.size ? '~' + mb(sync.size) : ''}</span></div>` : ''}
      </div>
      <p class="label" style="margin:18px 0 8px">${near ? 'Elige consolas' : 'En el móvil'}</p>
      <div class="plist">${rows.length ? rows.map((r) => {
        const st = r.local ? (r.pcRev && r.pcRev !== r.local.rev ? 'Hay cambios en el PC' : 'En el móvil · ' + fecha(r.local.at)) : '';
        return `<div class="prow${chosen.has(r.id) ? ' on' : ''}" data-id="${esc(r.id)}">
          <button class="tick" data-pick="${esc(r.id)}"${near ? '' : ' disabled'}>${chosen.has(r.id) ? '✓' : ''}</button>
          <button class="pname" data-pick="${esc(r.id)}"${near ? '' : ' disabled'}><b>${esc(r.name)}</b><small>${(r.count || 0).toLocaleString('es')} juegos · ${r.est ? '~' : ''}${mb(r.size || 0)}${st ? ' · ' + esc(st) : ''}</small></button>
          ${r.local ? `<button class="quit" data-quit="${esc(r.id)}">Quitar</button>` : ''}</div>`;
      }).join('') : `<p class="note center">${pc && pc.token ? (pcNear === null ? 'Preguntando al PC…' : 'No encuentro el PC. Abre relicario en casa con el escáner encendido.') : 'Empareja el móvil con el PC para elegir consolas.'}</p>`}</div>
      <div class="grow"></div>
      ${near ? `<button class="btn" id="go"${busy || !pick.length ? ' disabled' : ''}>${busy ? 'Poniendo al día…' : pick.some((r) => r.local) && !want ? 'Poner al día' : 'Bajar las elegidas' + (want ? ' · ' + mb(want) : '')}</button>`
        : pc && pc.token ? '<button class="btn2" id="retry">Buscar el PC otra vez</button>' : '<button class="btn" id="pairnow">Emparejar con el PC</button>'}
      <p class="center dim" style="font-size:12px;margin-top:10px">${want && free && want > free * 0.9 ? '<span class="err">No hay sitio libre suficiente en el móvil.</span>' : 'Se pone al día sola cuando estás en casa.'}</p>
    </div>`;
    app.querySelectorAll('[data-pick]').forEach((b) => (b.onclick = () => { const id = b.dataset.pick; if (chosen.has(id)) chosen.delete(id); else chosen.add(id); buzz(10); paintCopia(); }));
    app.querySelectorAll('[data-quit]').forEach((b) => (b.onclick = () => {
      const r = rows.find((x) => x.id === b.dataset.quit);
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = '¿Seguro?'; return; }
      C.remove(r.id); chosen.delete(r.id); toast(r.name + ' quitada del móvil'); paintCopia();
    }));
    if ($('#go')) $('#go').onclick = () => { const ids = [...chosen]; if (ids.length) syncCopy(ids, false); };
    if ($('#retry')) $('#retry').onclick = () => { pcNear = null; showCopia(); };
    if ($('#pairnow')) $('#pairnow').onclick = () => { afterPair = 'copia'; showPair(); };
  }

  // Pide al PC que prepare las consolas y baja las que hayan cambiado. quiet: en segundo plano, sin avisar si falla.
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function syncCopy(ids, quiet) {
    if (sync && (sync.phase === 'prep' || sync.phase === 'down')) return;
    const ui = (x) => { sync = x; paintCopia(); const h = $('.hint'); if (h && screen === 'camera' && x.phase !== 'ok' && x.phase !== 'err') h.textContent = 'Poniendo al día la copia…'; };
    let tiempo = window.RelTiempo.creaTiempo(); // 3.4.4
    try {
      ui({ phase: 'prep', text: 'Preparando en el PC…', p: 0.02 });
      let r = await call('POST', '/copia/preparar', { json: { platforms: ids }, timeout: 8000 });
      if (r.status === 404) throw new Error('Actualiza relicario en el PC a la 1.5 para bajar la copia.');
      if (r.status !== 200) throw new Error('No encuentro el PC.');
      let list = [];
      for (let k = 0; ; k++) {
        await sleep(k ? 1500 : 600);
        r = await call('GET', '/copia', { timeout: 8000 });
        if (r.status !== 200) throw new Error('Se ha perdido el PC.');
        list = r.data.platforms || []; pcList = list;
        const job = r.data.job, left = ids.filter((id) => (list.find((x) => x.id === id) || {}).queued).length;
        if (!left) break;
        // En juegos de todas las consolas elegidas: las que ya están cuentan enteras.
        const cuantos = (id) => (list.find((x) => x.id === id) || {}).count || 0, juegos = ids.reduce((n, id) => n + cuantos(id), 0);
        const hechos = juegos - ids.filter((id) => (list.find((x) => x.id === id) || {}).queued).reduce((n, id) => n + cuantos(id) - (job && job.platform === id ? Math.min(job.done, cuantos(id)) : 0), 0);
        ui({ phase: 'prep', text: (job ? `Preparando ${job.name} en el PC… ` : 'Preparando en el PC… ') + tiempo.texto(hechos, juegos),
          p: 0.02 + 0.28 * (job ? (ids.length - left + job.done / Math.max(1, job.total)) / ids.length : 0) });
      }
      const failed = ids.map((id) => list.find((x) => x.id === id)).filter((p) => p && (p.error || !p.built));
      if (failed.length && failed.length === ids.length) throw new Error('El PC no pudo preparar ' + failed.map((p) => p.name).join(', ') + (failed[0].error ? ': ' + failed[0].error : ''));
      const have = new Map(C.plats().map((p) => [p.id, p]));
      const todo = ids.map((id) => list.find((x) => x.id === id)).filter((p) => p && p.built && (!have.has(p.id) || have.get(p.id).rev !== p.built.rev));
      const total = todo.reduce((n, p) => n + p.built.size, 0);
      let done = 0;
      tiempo = window.RelTiempo.creaTiempo();
      for (const p of todo) {
        await C.fetchPlatform(pc.host, pc.token, p, (n) => ui({ phase: 'down', text: `Bajando ${p.name}… ${tiempo.texto(done + n, total)}`, p: 0.3 + 0.7 * ((done + n) / Math.max(1, total)), size: total }));
        done += p.built.size;
      }
      C.setMeta('sync', Date.now());
      ui({ phase: failed.length ? 'err' : 'ok', text: failed.length ? 'No se pudo preparar ' + failed.map((p) => p.name).join(', ') + '; el resto, listo' : todo.length ? 'Listo: ya puedes verlo sin el PC' : 'Ya estaba al día', p: 1, size: 0 });
      if (screen === 'camera') { const h = $('.hint'); if (h) h.textContent = 'Encuadra la portada de la caja'; paintPill(); }
      if (todo.length && screen !== 'copia') toast('Copia del móvil al día');
    } catch (e) {
      if (quiet) { sync = null; const h = $('.hint'); if (h && screen === 'camera') h.textContent = 'Encuadra la portada de la caja'; return; }
      ui({ phase: 'err', text: e.message || 'No se pudo bajar', p: 0 });
    }
  }

  // Botón «atrás» del móvil: vuelve a la cámara; desde la cámara, a Hoy (2.27.0), y desde Hoy sale.
  window.__back = () => {
    if (closeViewer()) return true;
    if (screen === 'ficha' && fichaStack.length > 1) { fichaStack.pop(); const [id, tab] = fichaStack.pop(); showFicha(id, tab); return true; }
    if (screen === 'result' || screen === 'done' || screen === 'ficha' || screen === 'copia' || screen === 'buscar') { closeViewer(); showCamera(); return true; }
    if (screen === 'manual') { showPair(); return true; }
    if (screen === 'pair') { afterPair = ''; H.verHoy(); return true; }
    if (H.atras()) return true;
    if (screen === 'camera') { H.verHoy(); return true; }
    return false;
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) camOff();
    else if (screen === 'camera') showCamera(); else if (screen === 'pair') showPair(); else if (screen === 'hoy') H.verHoy(); else H.alDia();
  });

  // 2.27.0: del inicio se pasa a «Hoy» (sobres y álbum, hoy.js); el escáner es una pestaña más.
  S.porJava = (method, url, headers, texto) => new Promise((res) => {
    if (!A || !A.pc) return res({ status: 0, text: '' });
    const id = 'g' + (++seq); pending.set(id, res); A.pc(id, method, url, JSON.stringify(headers), btoa(unescape(encodeURIComponent(texto))), 20000);
  });
  H.inicia({ $, esc, app, call, aviso: toast, vibra: buzz, espera: sleep, pastilla: pillHtml, compruebaPc: checkPc, camara: () => ((pc && pc.token) || (C && C.has()) ? showCamera() : showPair()),
    pantalla: () => screen, pon: (s) => { screen = s; camOff(); closeViewer(); }, pc: () => pc, cerca: () => pcNear, buscaPc: () => { pcNear = null; }, empareja: () => showPair() });
  H.verInicio();
})();
