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
  async function pair(hosts, code, name) {
    pc = { hosts, host: hosts[0], name, token: '' };
    const r = await call('POST', '/emparejar', { json: { codigo: code, nombre: deviceName() }, timeout: 6000 });
    if (r.status === 200 && r.data && r.data.token) {
      pc.token = r.data.token; pc.name = r.data.pc || name; store.set('pc', pc); buzz(40);
      toast('Emparejado con ' + pc.name); showCamera(); return true;
    }
    pc = store.get('pc', null);
    return r.status ? (r.data && r.data.error) || 'El PC no ha aceptado el código.' : 'No encuentro el PC en el wifi. ¿Está relicario abierto con el escáner encendido?';
  }

  async function showPair(msg) {
    screen = 'pair'; camOff();
    app.innerHTML = `
      <div class="brand">relicario<i>ESCÁNER</i></div>
      <div class="frame"><div class="guide qr" id="guide"><i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i></div></div>
      <p class="center" style="font-size:17px;font-weight:700;margin:20px 0 6px">Apunta al código del PC</p>
      <p class="center dim" style="font-size:13px;margin-bottom:14px">En relicario: Ajustes › Móvil › Escáner de carátulas</p>
      ${msg ? `<p class="err" style="margin-bottom:12px">${esc(msg)}</p>` : ''}
      <button class="btn2" id="manual">o escribe el código a mano</button>`;
    $('#manual').onclick = () => showManual();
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
    screen = 'manual'; camOff();
    app.innerHTML = `
      <div class="brand">relicario<i>ESCÁNER</i></div>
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
    screen = 'camera';
    app.innerHTML = `
      <div class="top"><span class="pill" id="conn"><span class="dot"></span>Conectado a ${esc(pc.name)}</span></div>
      <div class="frame"><div class="guide" id="guide"><i class="corner tl"></i><i class="corner tr"></i><i class="corner bl"></i><i class="corner br"></i>
        <div class="hint">${esc(msg || 'Encuadra la portada de la caja')}</div></div></div>
      <button class="shutter" id="shot" aria-label="Hacer la foto"><i></i></button>
      <button class="link" id="hist">${history.length ? 'Últimos escaneos' : ''}</button>`;
    $('#shot').onclick = () => shoot();
    $('#hist').onclick = () => history.length && showDone(null);
    if (!(await camOn())) { $('#guide').innerHTML += '<div class="nocam">Sin permiso para la cámara.<br>Dáselo en los ajustes del móvil y vuelve a abrir la app.</div>'; }
    // ¿Sigue ahí el PC?
    call('GET', '/hola', { timeout: 4000 }).then((r) => {
      if (screen !== 'camera') return;
      if (r.status === 401) { store.set('pc', null); pc = null; showPair('El PC ya no reconoce este móvil: empareja otra vez.'); return; }
      const c = $('#conn'); if (!c) return;
      if (!r.status) c.innerHTML = `<span class="dot off"></span>No encuentro ${esc(pc.name)}`;
    });
  }

  async function shoot() {
    const c = grab($('#guide'));
    if (!c) return toast('La cámara aún no está lista');
    buzz(25);
    video.pause();
    $('#guide').insertAdjacentHTML('beforeend', '<div class="busy"><div class="spin"></div></div>');
    $('.hint').textContent = 'Buscando en el archivo…';
    const jpeg = c.toDataURL('image/jpeg', 0.88).split(',')[1];
    const r = await call('POST', '/escanear', { jpeg, timeout: 45000 });
    video.play().catch(() => {});
    if (screen !== 'camera') return;
    if (r.status === 401) { store.set('pc', null); pc = null; return showPair('El PC ya no reconoce este móvil: empareja otra vez.'); }
    if (!r.status) return showCamera('No encuentro el PC. ¿Está relicario abierto?');
    const list = (r.data && r.data.results) || [];
    if (!list.length) return showCamera('No lo encuentro: prueba con más luz y la caja de frente');
    last = list; picked = 0; showResult();
  }

  // ---------- Pantalla: «¿Es este?» ----------
  function showResult() {
    screen = 'result'; camOff();
    const g = last[picked], alts = last.filter((_, i) => i !== picked);
    const cls = g.score >= 75 ? '' : g.score >= 50 ? 'mid' : 'low';
    app.innerHTML = `<div class="result">
      <p class="label gold">¿Es este?</p>
      ${g.thumb ? `<img class="cover" src="${g.thumb}" alt="">` : '<div class="grow"></div>'}
      <h1>${esc(g.title)}</h1>
      <p class="meta">${esc([g.platform, g.year, g.region].filter(Boolean).join(' · '))}</p>
      <div><span class="score ${cls}">${g.score} % de parecido</span></div>
      <button class="btn" id="open" style="margin-top:16px">Abrir en el PC</button>
      ${alts.length ? `<p class="label" style="margin:16px 0 8px">O quizá</p>
      <div class="alts">${alts.map((a) => `<button class="alt" data-i="${last.indexOf(a)}">${a.thumb ? `<img src="${a.thumb}" alt="">` : ''}<span>${esc(a.title)}<br><span class="dim">${esc(a.platform)} · ${a.score} %</span></span></button>`).join('')}</div>` : ''}
      <button class="link" id="again">Repetir la foto</button>
    </div>`;
    $('#open').onclick = () => openOnPc(g);
    $('#again').onclick = () => showCamera();
    app.querySelectorAll('.alt').forEach((b) => (b.onclick = () => { picked = +b.dataset.i; buzz(15); showResult(); }));
  }

  async function openOnPc(g) {
    const b = $('#open'); if (b) b.textContent = 'Abriendo…';
    const r = await call('POST', '/abrir', { json: { id: g.id, version: g.version }, timeout: 8000 });
    if (r.status !== 200) { if (b) b.textContent = 'Abrir en el PC'; return toast(r.status ? (r.data && r.data.error) || 'El PC no ha podido abrirlo' : 'No encuentro el PC'); }
    buzz(40);
    history = [{ id: g.id, version: g.version, title: g.title, platform: g.platform, thumb: g.thumb, at: Date.now() }, ...history.filter((h) => !(h.id === g.id && h.version === g.version))].slice(0, 30);
    store.set('historial', history);
    showDone(g);
  }

  // ---------- Pantalla: hecho + historial ----------
  function showDone(g) {
    screen = 'done'; camOff();
    app.innerHTML = `<div class="done">
      <div class="top"><span class="pill"><span class="dot"></span>Conectado a ${esc(pc.name)}</span></div>
      ${g ? `<div class="check">✓</div>
      <h1 class="center" style="margin-top:20px">Abierto en relicario</h1>
      <p class="center dim" style="font-size:15px;margin-top:6px">${esc(g.title)} · ${esc(g.platform)}</p>` : '<h1 class="center" style="margin-top:30px">Últimos escaneos</h1>'}
      <button class="btn" id="next" style="margin-top:30px">Escanear otro</button>
      ${history.length ? `<p class="label" style="margin:26px 0 10px">Últimos escaneos</p>
      <div class="hist">${history.map((h, i) => `<button data-i="${i}" aria-label="${esc(h.title)}">${h.thumb ? `<img src="${h.thumb}" alt="">` : ''}</button>`).join('')}</div>
      <p class="center dim" style="font-size:12px;margin-top:10px">Toca uno para volver a abrirlo en el PC</p>` : ''}
      <div class="grow"></div>
      <button class="link" id="unpair">Emparejar con otro PC</button>
    </div>`;
    $('#next').onclick = () => showCamera();
    $('#unpair').onclick = () => { store.set('pc', null); pc = null; showPair(); };
    app.querySelectorAll('.hist button').forEach((b) => (b.onclick = async () => {
      const h = history[+b.dataset.i];
      const r = await call('POST', '/abrir', { json: { id: h.id, version: h.version }, timeout: 8000 });
      if (r.status === 200) { buzz(30); toast('Abierto en el PC: ' + h.title); } else toast('No encuentro el PC');
    }));
  }

  // Botón «atrás» del móvil: vuelve a la cámara; desde la cámara, sale.
  window.__back = () => {
    if (screen === 'result' || screen === 'done') { showCamera(); return true; }
    if (screen === 'manual') { showPair(); return true; }
    return false;
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) camOff();
    else if (screen === 'camera') showCamera(); else if (screen === 'pair') showPair();
  });

  if (pc && pc.token) showCamera(); else showPair();
})();
