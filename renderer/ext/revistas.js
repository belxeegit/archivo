// relicario 1.1 — Revistas de la época: tarjeta de Explorar con el kiosko (portadas por revista) y un lector para
// hojearlas con el mando. Las revistas no vienen con la app: son tus escaneos (PDF, CBZ o carpetas de imágenes)
// en Relicario-datos/revistas/<Revista>/ (ver revistas.js). Lo leído se guarda en usuario/revistas.json.
// También salen aquí las guías y revistas que te bajas de la pestaña «Papel» de las fichas (papel.js): las guías, en su propia fila.
// Lector: ◀ ▶ o LT RT pasan página · LB RB otro número · A zoom (x2, x3) y con zoom las flechas o el stick mueven ·
// X una o dos páginas · B quita el zoom o vuelve. Animación del paso de página: Editor de tema > Animaciones.
// 3.14.0: con dos páginas, la revista es un librito 3D (librito.js) salvo que ahí se elija otra animación.
(() => {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.revistasList) return;
  const esc = (s) => B.esc(s);
  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const MES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const IA_LINKS = [['Hobby Consolas', 'hobby consolas'], ['Nintendo Acción', 'nintendo accion'], ['Superjuegos', 'superjuegos'],
    ['Micromanía', 'micromania'], ['Revista Oficial PlayStation', 'revista oficial playstation'], ['Todas en español', 'revista videojuegos español']];

  const VACIO = { series: [], guides: [], count: 0, dir: '' };
  let data = VACIO, loaded = null;
  let read = {}; // clave → {page, count, at}
  Promise.resolve(B.store.get('revistas')).then((d) => { if (d && typeof d === 'object') read = d; }).catch(() => {});
  const hechas = new Map(); // portadas dibujadas ahora: si la lista se vuelve a pedir mientras, no se pierden
  const load = () => (loaded = api.revistasList().then((r) => { data = r && r.ok ? r : VACIO; for (const i of allIssues()) if (!i.cover) i.cover = hechas.get(i.id) || ''; return data; }).catch(() => data));
  load();
  const keyOf = (it) => it.key || it.series + '|' + it.title;
  const label = (it) => it.tag || (it.num != null ? `Nº ${it.num}` : it.title);
  const when = (it, long) => (it.year ? `${it.month ? (long ? MES_L : MES)[it.month - 1] + ' ' : ''}${it.year}` : '');
  const allIssues = () => [...data.series.flatMap((s) => s.issues), ...data.guides];
  const total = () => data.count + data.guides.length;
  const cuantos = (n, uno, varios) => `${n.toLocaleString('es')} ${n === 1 ? uno : varios}`;
  const resumen = () => [data.count && cuantos(data.count, 'número', 'números'), data.guides.length && cuantos(data.guides.length, 'guía', 'guías')].filter(Boolean).join(' · ');
  const consola = (it) => { const p = it.platform && ((B.library && B.library.platforms) || []).find((x) => x.id === it.platform); return p ? p.short || p.name : ''; };
  const pieGuia = (it) => [consola(it), it.year].filter(Boolean).join(' · ') || (it.game !== it.title && it.game) || ' ';
  const byId = (id) => allIssues().find((i) => i.id === id);

  // ---------- pdf.js (el mismo que usan los manuales) ----------
  let pdfjs = null;
  const pdfDocs = new Map(); // solo el número abierto y las portadas en curso; se cierran al salir
  async function pdfDoc(url) {
    if (!pdfjs) { pdfjs = await import(new URL('vendor/pdf.min.mjs', document.baseURI).href); pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.mjs', document.baseURI).href; }
    if (!pdfDocs.has(url)) pdfDocs.set(url, pdfjs.getDocument({ url, wasmUrl: new URL('./vendor/pdfjs-wasm/', location.href).href }).promise);
    return pdfDocs.get(url);
  }
  function pdfClose(url) { const p = pdfDocs.get(url); pdfDocs.delete(url); if (p) p.then((d) => d.destroy()).catch(() => {}); }
  async function pdfPage(doc, n, canvas, maxW, maxH) {
    const page = await doc.getPage(Math.min(n, doc.numPages));
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: Math.min(maxW / base.width, maxH / base.height) });
    canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    return doc.numPages;
  }

  // ---------- Portadas que faltan (PDF y CBZ): se dibujan de una en una y se guardan ----------
  const coverQueue = [], coverBusy = new Set();
  let coverRunning = false;
  // La página, en pequeño y en .jpg (como data:). La encoge y la guarda otro hilo: en el que pinta, daba tirones.
  let taller = null, turno = 0; const pedidos = new Map();
  function reduce(pagina) { // Blob o ImageBitmap
    if (!taller) {
      const hace = () => {
        self.onmessage = async ({ data: { n, pagina: p } }) => {
          try {
            const bmp = await createImageBitmap(p, { resizeWidth: 420, resizeQuality: 'high' });
            const cv = new OffscreenCanvas(bmp.width, bmp.height);
            cv.getContext('2d').drawImage(bmp, 0, 0);
            const jpg = await cv.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
            self.postMessage({ n, url: new FileReaderSync().readAsDataURL(jpg) });
          } catch (e) { self.postMessage({ n, error: String(e) }); }
        };
      };
      taller = new Worker(URL.createObjectURL(new Blob([`(${hace})()`], { type: 'text/javascript' })));
      taller.onmessage = ({ data: d }) => { const f = pedidos.get(d.n); pedidos.delete(d.n); if (d.url) f[0](d.url); else f[1](new Error(d.error)); };
    }
    return new Promise((res, rej) => { pedidos.set(++turno, [res, rej]); taller.postMessage({ n: turno, pagina }); });
  }
  function wantCover(it, img) {
    if (it.cover || coverBusy.has(it.id) || it.kind === 'rar') return;
    coverBusy.add(it.id); coverQueue.push([it, img]);
    if (!coverRunning) runCovers();
  }
  async function runCovers() {
    coverRunning = true;
    while (coverQueue.length) {
      const [it, img] = coverQueue.shift();
      try {
        await new Promise((r) => setTimeout(r, 30)); // entre una y otra, que se pueda mover el mando
        let jpg;
        if (it.kind === 'pdf') {
          const cv = document.createElement('canvas');
          // Con otra copia del archivo, para que al cerrarla no se cierre la guía que estés leyendo.
          await pdfDoc(it.url + '#portada').then(async (doc) => { it.pages = await pdfPage(doc, 1, cv, 420, 560); }).finally(() => pdfClose(it.url + '#portada'));
          jpg = await reduce(await createImageBitmap(cv));
        } else {
          // Solo la primera página (pedir la lista entera hacía medir todas las hojas de cada revista).
          const r = await api.revistaPage(it.id, 0);
          if (!r || !r.ok) throw new Error((r && r.error) || 'no se pudo leer');
          jpg = await reduce(new Blob([r.data], { type: r.mime }));
        }
        it.cover = (await api.revistaCover(it.id, jpg)) || jpg; hechas.set(it.id, it.cover);
        const ahora = byId(it.id); if (ahora) ahora.cover = it.cover;
        document.querySelectorAll(`[data-rv="${it.id}"] img`).forEach((x) => { x.src = it.cover; x.closest('.rv-cover').classList.remove('loading'); });
      } catch (e) { console.warn('Revistas: portada', it.title, e); }
      coverBusy.delete(it.id);
    }
    coverRunning = false;
  }
  const io = new IntersectionObserver((ents) => ents.forEach((en) => {
    if (!en.isIntersecting) return;
    io.unobserve(en.target);
    const it = byId(en.target.dataset.rv); if (it) wantCover(it, en.target.querySelector('img'));
  }), { rootMargin: '0px 600px 300px 600px' });

  // ---------- Kiosko ----------
  let root = null, lastFocus = null;
  function issueHtml(it, cont) {
    const r = read[keyOf(it)], p = r && r.count ? Math.min(1, (r.page + 1) / r.count) : 0;
    return `<button type="button" class="rv-issue${it.kind === 'rar' ? ' rar' : ''}${it.guide ? ' guia' : ''}" data-nav data-rv="${esc(it.id)}">
      <div class="rv-cover${it.cover ? '' : ' loading'}"><img src="${esc(it.cover || '')}" alt="" loading="lazy">${it.kind === 'rar' ? '<span class="rv-bad">RAR: pásalo a CBZ</span>' : ''}
        ${p ? `<i class="rv-prog" style="--p:${p.toFixed(3)}"></i>` : ''}</div>
      <b>${esc(cont && !it.guide ? it.series : label(it))}</b><small>${esc(cont ? (it.guide ? 'Guía' : label(it)) + (r ? ` · pág. ${r.page + 1}` : '') : it.guide ? pieGuia(it) : when(it) || ' ')}</small></button>`;
  }
  function paint() {
    const el = root; if (!el) return;
    el.classList.add('rv-screen');
    if (!total()) {
      el.innerHTML = `<div class="rv-empty">
        <div class="hero-kicker">Revistas y guías</div><h1 class="hero-title">Tu kiosko está vacío</h1>
        <p>Aquí salen las revistas de videojuegos que tengas escaneadas (Hobby Consolas, Nintendo Acción, Superjuegos…) para hojearlas con el mando, y las guías y revistas que te bajes de la pestaña <b>Papel</b> de cada juego.</p>
        <p>Pon cada revista en su carpeta dentro de <b>Relicario-datos\\revistas</b>. Valen <b>PDF</b>, <b>CBZ</b> y carpetas con las páginas en imágenes:</p>
        <pre>revistas\\Hobby Consolas\\Hobby Consolas 025 (1993-10).pdf
revistas\\Nintendo Acción\\Nintendo Acción 012.cbz</pre>
        <div class="rv-tools"><button type="button" class="btn" data-nav data-act="dir">Abrir la carpeta de revistas</button>
          <button type="button" class="btn" data-nav data-act="help">¿Dónde las encuentro?</button><button type="button" class="btn" data-nav data-act="reload">Volver a mirar</button></div></div>`;
    } else {
      const cont = Object.entries(read).filter(([, r]) => r && r.count && r.page > 0 && r.page + 1 < r.count)
        .sort((a, b) => b[1].at - a[1].at).map(([k]) => allIssues().find((i) => keyOf(i) === k)).filter(Boolean).slice(0, 12);
      el.innerHTML = `<div class="rv">
        <header class="rv-head"><div><div class="hero-kicker">Revistas y guías · ${resumen()}${data.series.length ? ' · ' + cuantos(data.series.length, 'revista', 'revistas') : ''}</div>
          <h1 class="hero-title">El kiosko</h1></div>
          <div class="rv-tools"><button type="button" class="museo-chip" data-nav data-act="dir">Abrir carpeta</button><button type="button" class="museo-chip" data-nav data-act="help">¿Dónde las encuentro?</button></div></header>
        <div class="rv-rows">
        ${cont.length ? `<section class="rv-row rv-cont"><h2>Seguir leyendo</h2><div class="rv-covers">${cont.map((it) => issueHtml(it, true)).join('')}</div></section>` : ''}
        ${data.guides.length ? `<section class="rv-row rv-guias"><h2>Guías <small>${cuantos(data.guides.length, 'guía', 'guías')}</small></h2><div class="rv-covers">${data.guides.map((it) => issueHtml(it)).join('')}</div></section>` : ''}
        ${data.series.map((s) => `<section class="rv-row"><h2>${esc(s.name)} <small>${s.issues.length} ${s.issues.length === 1 ? 'número' : 'números'}${s.from ? ` · ${s.from}${s.to !== s.from ? '–' + s.to : ''}` : ''}</small></h2>
          <div class="rv-covers">${s.issues.map((it) => issueHtml(it)).join('')}</div></section>`).join('')}
        </div></div>`;
    }
    el.querySelectorAll('[data-rv]').forEach((b) => {
      const it = byId(b.dataset.rv);
      if (it && !it.cover) io.observe(b);
      b.onclick = () => openIssue(it);
      b.addEventListener('bs-focus', () => {
        lastFocus = b.dataset.rv; B.hints();
        // Que se vea la fila entera, con su título (el foco solo asomaría la portada).
        const row = b.closest('.rv-row'), rows = b.closest('.rv-rows');
        if (row && rows) setTimeout(() => {
          const top = row.offsetTop - 8, bottom = row.offsetTop + row.offsetHeight - rows.clientHeight;
          if (rows.scrollTop > top) rows.scrollTo({ top, behavior: 'smooth' });
          else if (rows.scrollTop < bottom) rows.scrollTo({ top: Math.min(top, bottom), behavior: 'smooth' });
        });
        if (it && it.cover) B.setBackground('rv-' + it.id, it.cover, '#3a2e22');
      });
    });
    el.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => act(b.dataset.act)));
  }
  // Borrar lo que viene de «Papel» (las guías y las revistas bajadas): X dos veces. Va a la papelera.
  let arma = null;
  const enfocada = () => { const f = B.focused, b = f && f.closest && f.closest('[data-rv]'); return b && root && root.contains(b) ? byId(b.dataset.rv) : null; };
  const borrable = (it) => !!(it && it.key && api.papelRemove);
  async function borra(it) {
    if (!arma || arma.id !== it.id || Date.now() - arma.t > 6000) { arma = { id: it.id, t: Date.now() }; B.play('move'); B.toast(`Pulsa X otra vez para borrar «${it.title}»`); return; }
    arma = null; const todas = [...root.querySelectorAll('[data-rv]')], i = todas.indexOf(B.focused.closest('[data-rv]')), fila = B.focused.closest('.rv-row').querySelector('h2').firstChild.textContent;
    const r = await api.papelRemove(it.id); if (!r || !r.ok) { B.toast('No se ha podido borrar' + (r && r.error ? ': ' + r.error : '')); return; }
    if (read[keyOf(it)]) { delete read[keyOf(it)]; B.store.set('revistas', read); }
    // El foco, a la de al lado; si la fila se queda vacía, a la que ocupe su sitio.
    const cerca = [todas[i + 1], todas[i - 1]].filter((b) => b && b.dataset.rv !== it.id), b = cerca.find((x) => x.closest('.rv-row').querySelector('h2').firstChild.textContent === fila) || cerca[0]; lastFocus = b ? b.dataset.rv : null;
    await load(); if (B.screen === 'revistas') { B.play('accept'); paint(); focusBack(); B.hints(); } B.toast(`«${it.title}» borrada`);
  }
  function focusBack() {
    const el = root; if (!el) return;
    const t = (lastFocus && el.querySelector(`[data-rv="${lastFocus}"]`)) || el.querySelector('[data-rv]') || el.querySelector('[data-nav]');
    if (t) B.focus(t);
  }
  async function act(a) {
    if (a === 'dir') { B.play('accept'); api.revistasOpenDir(); B.toast('Pon tus revistas ahí y pulsa «Volver a mirar»'); }
    if (a === 'reload') { B.play('accept'); await load(); paint(); focusBack(); B.toast(total() ? `Hay ${resumen()}` : 'Todavía no hay revistas en la carpeta'); }
    if (a === 'help') { B.play('accept'); B.openScreen('revistas-ayuda'); }
    if (a && a.startsWith('ia:')) B.openExternal('https://archive.org/search?query=' + encodeURIComponent(a.slice(3)) + '&sin=TXT');
  }

  const firma = () => allIssues().map((i) => i.id + i.title).join('|'); // para saber si ha cambiado algo
  B.registerScreen('revistas', {
    // Al entrar pinta onShow; aquí solo si ya estaba abierta (si no, se hacía dos veces).
    render: (el) => { root = el; if (B.screen === 'revistas') { paint(); setTimeout(focusBack); } const n = firma();
      const repinta = () => { if (root === el && B.screen === 'revistas' && firma() !== n) { paint(); focusBack(); } };
      load().then(() => { repinta(); return api.papelNames && api.papelNames(); }).then((si) => si && load().then(repinta)).catch(() => {}); },
    // (el foco, después del que pone la app al entrar, que cae en el primer botón)
    onShow: () => { if (root && B.screen === 'revistas') { paint(); setTimeout(() => { if (B.screen === 'revistas') focusBack(); }); } },
    get crumb() { return ['Explorar', 'Revistas y guías']; },
    onAction(a) { const it = a === 'mark' && enfocada(); if (!borrable(it)) return false; borra(it); return true; },
    hints: () => (total() ? [['A', 'Leer'], ...(borrable(enfocada()) ? [['X', 'Borrar']] : []), ['B', 'Volver']] : [['A', 'Elegir'], ['B', 'Volver']]),
  });

  // ---------- ¿Dónde las encuentro? ----------
  B.registerScreen('revistas-ayuda', {
    render: (el) => {
      el.classList.add('rv-screen');
      el.innerHTML = `<div class="rv-empty rv-help"><div class="hero-kicker">Revistas y guías</div><h1 class="hero-title">¿Dónde las encuentro?</h1>
        <p>relicario no trae revistas: son escaneos con derechos de autor, así que cada uno pone los suyos. Muchos aficionados han escaneado las revistas españolas de los 90 y están en <b>Internet Archive</b> (archive.org).</p>
        <ol><li>Abre una búsqueda de abajo (se abre en el navegador).</li><li>Entra en un número y, a la derecha, en <b>Opciones de descarga</b>, baja el <b>PDF</b> o el <b>CBZ</b> (si solo hay CBR, pásalo a CBZ).</li>
        <li>Guárdalo en <b>Relicario-datos\\revistas\\&lt;nombre de la revista&gt;\\</b>. Si el nombre del archivo lleva el número y el año (por ejemplo «Hobby Consolas 025 (1993-10)»), se ordenan solas.</li></ol>
        <div class="rv-tools">${IA_LINKS.map(([n, q]) => `<button type="button" class="btn ext-link" data-nav data-act="ia:${esc(q)}">${esc(n)} ↗</button>`).join('')}</div>
        <p><b>Las guías</b> son más fáciles: entra en la ficha de un juego, pestaña <b>Papel</b>, y elige una. Se baja sola y se queda aquí guardada.</p>
        <p class="rv-small">Para revistas en inglés (Nintendo Power, EGM…) también está Retromags.org.</p>
        <div class="rv-tools"><button type="button" class="btn" data-nav data-act="dir">Abrir la carpeta de revistas</button></div></div>`;
      el.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => act(b.dataset.act)));
      setTimeout(() => B.focus(el.querySelector('[data-nav]')));
    },
    get crumb() { return ['Explorar', 'Revistas y guías', 'Dónde encontrarlas']; },
    hints: [['A', 'Abrir'], ['B', 'Volver']],
  });

  // ---------- Lector ----------
  const R = { it: null, list: [], pages: null, pdf: '', count: 0, page: 0, sizes: null, spread: true, zoom: 1, x: 0, y: 0, tok: 0, blobs: new Map(), el: null };
  const turnStyle = () => (window.Theme && Theme.json && Theme.json.pageTurn) || 'libro'; // 5.26.2: lo elegido antes de que hubiera librito (magazineTurn) ya no cuenta
  async function pageSrc(it, i, R2) {
    const pages = R2 ? R2.pages : (await api.revistaPages(it.id)).pages;
    const p = pages && pages[i];
    if (!p) throw new Error('sin página');
    if (!String(p).startsWith('cbz:')) return p;
    if (R2 && R2.blobs.has(i)) return R2.blobs.get(i);
    const r = await api.revistaPage(it.id, i);
    if (!r || !r.ok) throw new Error((r && r.error) || 'no se pudo leer');
    const url = URL.createObjectURL(new Blob([r.data], { type: r.mime }));
    if (R2) R2.blobs.set(i, url);
    return url;
  }
  function closeIssue() {
    cierraLibro();
    R.blobs.forEach((u) => URL.revokeObjectURL(u)); R.blobs.clear();
    if (R.pdf) pdfClose(R.pdf);
    R.pdf = ''; R.pages = null; R.sizes = null; sinLibro = false; // si una falló, la siguiente lo vuelve a intentar
  }
  async function openIssue(it, keepScreen, sigue) { // sigue: desde «Papel», si aún estás en la ficha
    if (!it) return;
    if (it.kind === 'rar') { B.toast('Es un .cbr en formato RAR: pásalo a .cbz y vuelve a mirar'); return; }
    if (!sigue) B.play('accept');
    closeIssue();
    const s = data.series.find((x) => x.name === it.series);
    R.it = it; R.list = it.guide ? data.guides : s ? s.issues.filter((x) => x.kind !== 'rar') : [it];
    R.zoom = 1; R.x = R.y = 0; R.count = 0; if (!keepScreen) R.spread = true; // «Una página» (X) dura lo que esa lectura
    const r = await api.revistaPages(it.id);
    if (!r || !r.ok) { B.toast((r && r.error) || 'No se ha podido abrir'); return; }
    if (r.pages && r.pages.pdf) { R.pdf = r.pages.pdf; R.pages = null; R.count = (await pdfDoc(R.pdf)).numPages; }
    else { R.pages = r.pages; R.sizes = r.sizes; R.count = r.pages.length; }
    const saved = read[keyOf(it)];
    R.page = saved && saved.page < R.count ? saved.page : 0;
    if (!enLibro()) R.page = firstOf(R.page);
    if (sigue && !sigue()) { closeIssue(); return; }
    if (keepScreen && B.screen === 'revista') paintReader(0); else B.openScreen('revista');
  }
  // El manual de un juego (pestaña «Manual» de la ficha y Galería de manuales): el mismo lector, sin ser del kiosko.
  let ajustesManual = null; // los de manual3d.js: si sus hojas son dobles o sueltas, cuando se ha corregido a mano
  async function openManual(g, page, sigue) {
    closeIssue();
    try {
      R.it = { id: 'manual', manual: g, kind: g.manualPages.length ? 'images' : 'pdf', series: g.title, title: 'Manual' }; R.list = [R.it]; R.zoom = 1; R.x = R.y = 0; R.count = 0; R.spread = true;
      ajustesManual = (await B.store.get('manuales3d').catch(() => null)) || {};
      if (g.manualPages.length) { R.pages = g.manualPages; R.count = R.pages.length; } else { R.pdf = g.manualUrl; R.count = (await pdfDoc(R.pdf)).numPages; }
    } catch (e) { closeIssue(); throw e; }
    if (!sigue()) { closeIssue(); return; }
    R.page = page < R.count ? page : 0; if (!enLibro()) R.page = firstOf(R.page); B.openScreen('revista');
  }
  // Con dos páginas: la portada va sola y luego 2-3, 4-5… (como una revista abierta). Con una, de una en una.
  const firstOf = (p) => (!R.spread || p === 0 ? p : p - ((p + 1) % 2));
  const shown = () => (!R.spread || R.page === 0 ? [R.page] : [R.page, R.page + 1].filter((p) => p < R.count));
  function saveRead() {
    if (R.it.manual) return;
    read[keyOf(R.it)] = { page: R.page, count: R.count, at: Date.now() };
    B.store.set('revistas', read);
  }
  function paintReader(dir) {
    const el = R.el; if (!el || !R.it) return;
    el.querySelector('.rv-stage').classList.toggle('libro', enLibro());
    if (enLibro()) return pintaLibro();
    const tok = ++R.tok, pp = shown();
    const st = el.querySelector('.rv-spread');
    st.className = 'rv-spread' + (pp.length === 1 ? ' one' : '') + (pp[0] === 0 && R.spread ? ' cover' : '');
    st.innerHTML = pp.map((p) => `<div class="rv-page" data-p="${p}"></div>`).join('');
    const H = window.innerHeight * 0.86, W = window.innerWidth * (pp.length === 2 ? 0.46 : 0.9), dpr = window.devicePixelRatio || 1;
    pp.forEach(async (p) => {
      const box = st.querySelector(`[data-p="${p}"]`);
      try {
        if (R.pdf) {
          const cv = document.createElement('canvas'); box.appendChild(cv);
          await pdfPage(await pdfDoc(R.pdf), p + 1, cv, W * dpr * 2, H * dpr * 2); // al doble, para que el zoom se vea nítido
        } else {
          const src = await pageSrc(R.it, p, R);
          if (tok !== R.tok) return;
          box.innerHTML = `<img src="${esc(src)}" alt="" draggable="false">`;
        }
      } catch (e) { box.innerHTML = '<span class="rv-miss">No se ha podido leer esta página</span>'; }
    });
    // Precarga de lo siguiente (CBZ y carpetas).
    if (R.pages) shownAfter().forEach((p) => pageSrc(R.it, p, R).then((u) => { const im = new Image(); im.src = u; }).catch(() => {}));
    const style = turnStyle();
    if (dir && style !== 'none') { st.classList.add('turn-' + style, dir > 0 ? 'fwd' : 'bwd'); }
    barra(pp.map((p) => p + 1), R.count, (pp[pp.length - 1] + 1) / R.count);
    applyZoom();
    saveRead();
  }
  function barra(pp, total, hecho) {
    const it = R.it, el = R.el;
    el.querySelector('.rv-bar-title').innerHTML = `<b>${esc(it.series)}</b> · ${esc(label(it))}${it.year ? ' · ' + esc(when(it, true)) : ''}`;
    el.querySelector('.rv-bar-pos').textContent = `${pp.length === 2 ? 'Páginas' : 'Página'} ${pp.join('-')} de ${total}`;
    el.querySelector('.rv-bar-prog').style.setProperty('--p', hecho.toFixed(4));
  }
  function shownAfter() { const last = shown().slice(-1)[0]; return [last + 1, last + 2].filter((p) => p < R.count); }
  function turn(d) {
    if (enLibro()) return pasaLibro(d);
    let np;
    if (d > 0) { np = shown().slice(-1)[0] + 1; if (np >= R.count) { B.toast('Última página'); return; } }
    else { if (R.page === 0) { B.toast('Es la portada'); return; } np = firstOf(R.page - 1); }
    R.page = np; R.zoom = 1; R.x = R.y = 0;
    B.play('move'); paintReader(d);
  }
  function otherIssue(d) {
    if (R.it.manual) return; const i = R.list.indexOf(R.it), n = R.list[i + d];
    if (!n) { B.toast(R.it.guide ? 'No hay más guías' : d > 0 ? 'No hay un número siguiente' : 'No hay un número anterior'); return; }
    openIssue(n, true).then(() => B.toast(`${n.series} · ${label(n)}`));
  }
  function applyZoom() {
    const st = R.el && R.el.querySelector('.rv-spread'); if (!st) return;
    const [w, h] = enLibro() ? medidaLibro() : [st.offsetWidth, st.offsetHeight];
    const mx = Math.max(0, (w * R.zoom - window.innerWidth) / 2 + 40), my = Math.max(0, (h * R.zoom - window.innerHeight) / 2 + 40);
    R.x = Math.max(-mx, Math.min(mx, R.x)); R.y = Math.max(-my, Math.min(my, R.y));
    st.style.transform = R.zoom > 1 ? `translate(${R.x}px, ${R.y}px) scale(${R.zoom})` : '';
    R.el.classList.toggle('zoomed', R.zoom > 1);
  }
  function setZoom(z) { const k = z / R.zoom; R.x *= k; R.y *= k; R.zoom = z; if (z === 1) R.x = R.y = 0; applyZoom(); }

  // ---------- Como un librito (3.14.0) ----------
  // K: la revista abierta en 3D. Lleva por dónde va en «caras» (páginas del librito); R.page sigue siendo la página del escaneo, que
  // es lo que se guarda y lo que usan los otros modos. El zoom y el arrastre son los de siempre (R.zoom, R.x, R.y), llevados a la cámara.
  const FINO = 1.5; // se dibuja más grande de lo que se ve: la letra pequeña sale igual de nítida que en los otros modos
  let G = null, K = null, sinLibro = false; // G: lienzo y dibujante, uno para todas
  const enLibro = () => R.spread && !sinLibro && turnStyle() === 'libro' && !!window.RelicarioLibrito && !!window.Visor3D && !!Visor3D.three;
  const quieto = () => document.documentElement.classList.contains('reduce-motion');
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  async function dibujante() {
    if (G && !G.r.getContext().isContextLost()) return G; const { THREE: T } = await Visor3D.three();
    const r = new T.WebGLRenderer({ antialias: true, alpha: true }), cam = new T.PerspectiveCamera(20, 1, 20, 4000), sc = new T.Scene();
    r.domElement.className = 'rv-libro'; r.domElement.style.display = ''; return (G = { T, r, cam, sc, w: 0, h: 0, dpr: 0 });
  }
  function cierraLibro() { const k = K; K = null; if (!k) return; k.muerto = true; if (k.C) { G.sc.remove(k.C.g); k.C.tira(); } if (k.F) k.F.tira(); if (G) G.r.clear(); }
  // Lo que ocupa una página en la pantalla, en píxeles.
  let hueco = null; // sitio para la revista: lo que dejan libre el borde de arriba y la barra de abajo (revistas.css)
  function sitioLibre() {
    const v = window.innerWidth + 'x' + window.innerHeight; if (hueco && hueco.v === v) return hueco;
    const c = getComputedStyle(R.el.querySelector('.rv-stage')), a = parseFloat(c.paddingTop) || 0, b = parseFloat(c.paddingBottom) || 0;
    return (hueco = { v, alto: Math.max(120, window.innerHeight - a - b), sube: (b - a) / 2 });
  }
  function altoPagina(asp) { return Math.min(sitioLibre().alto, (window.innerWidth * 0.94) / (2 * asp)); }
  function medidaLibro() { if (!K || !K.C) return [0, 0]; const h = altoPagina(K.asp), c = K.C.pos === 0 || K.C.pos === K.C.L; return [h * K.asp * (c ? 1 : 2), h]; }
  async function hojasDe() {
    const L = window.RelicarioLibrito; if (R.pdf) return L.dePdf(await pdfDoc(R.pdf)); const it = R.it, pages = R.pages;
    return L.deImagenes(R.count, async (i) => {
      if (!String(pages[i]).startsWith('cbz:')) return (await fetch(pages[i])).blob();
      const r = await api.revistaPage(it.id, i); if (!r || !r.ok) throw new Error((r && r.error) || 'no se pudo leer'); return new Blob([r.data], { type: r.mime });
    }, R.sizes);
  }
  async function pintaLibro() {
    const stage = R.el.querySelector('.rv-stage');
    if (K) { if (K.C) { K.C.abre(sitio(R.page)); K.toca = true; if (G.r.domElement.parentNode !== stage) stage.append(G.r.domElement); marca(); } return; }
    const k = (K = { muerto: false, z: 1, x: 0, y: 0, toca: true }); stage.classList.add('abriendo'); barra([R.page + 1], R.count, (R.page + 1) / R.count);
    try {
      const g = await dibujante(), L = window.RelicarioLibrito, doc = L.conUltima(await hojasDe()); if (k.muerto) return;
      Object.assign(k, await (R.it.manual ? L.reparte(doc, R.it.manual.platform, ajustesManual[R.it.manual.id], 900) : L.reparte(doc, '', '', 900, true))); if (k.muerto) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), alto = Math.round(lim(altoPagina(k.asp) * dpr * FINO * 1.05, 700, 1900));
      k.F = L.fuente(g.T, g.r, { doc, caras: k.caras, asp: k.asp, alto }); let n = 0; k.num = k.caras.map((c) => (c.h >= 0 ? ++n : n)); k.total = n;
      const pos = sitioDe(k, R.page); await k.F.dibuja(0, alto).catch(() => null); for (const i of pos ? [2 * pos - 1, 2 * pos] : []) if (k.caras[i] && !k.F.imagen(i)) await k.F.dibuja(i, alto).catch(() => null); if (k.muerto) return;
      k.C = L.cuerpo(g.T, k, k.F, 7); g.sc.add(k.C.g); k.tope = k.caras[k.caras.length - 1].h < 0 ? k.C.L - 1 : k.C.L; while (k.F.sube());
      // Se abre por donde la dejaste: primero se ve la portada.
      k.C.abre(0); if (pos) { if (quieto()) k.C.abre(pos); else setTimeout(() => { if (!k.muerto && k.C.pos === 0) { k.C.pasa(pos); B.play('papel'); marca(); } }, 450); }
      stage.append(g.r.domElement); marca(pos);
    } catch (e) { // sin 3D (o el archivo no se deja leer así): la hoja de siempre
      if (k.muerto) return; console.warn('Revista en 3D:', e); if (api.splashLog) api.splashLog(`Librito: «${R.it.title}» sale plano: ${(e && e.message) || e}`); cierraLibro(); sinLibro = true; R.page = firstOf(R.page); paintReader(0);
    } finally { if (!K || K === k) stage.classList.remove('abriendo'); }
  }
  // Página del escaneo → por dónde hay que abrir.
  const sitioDe = (k, page) => { const i = k.caras.findIndex((c) => c.h === page); return i < 1 ? 0 : (i + 1) >> 1; };
  const sitio = (page) => sitioDe(K, page);
  // Apunta por dónde va: en la barra y en lo que se guarda.
  function marca(donde) {
    const pos = donde === undefined ? K.C.pos : donde, vis = [2 * pos - 1, 2 * pos].filter((i) => K.caras[i] && K.caras[i].h >= 0), u = vis[vis.length - 1];
    R.page = pos >= K.C.L ? R.count - 1 : K.caras[vis[0]].h; barra(vis.map((i) => K.num[i]), K.total, K.num[u] / K.total); applyZoom(); saveRead();
  }
  function pasaLibro(d) {
    if (!K || !K.C) return; const C = K.C, antes = C.pos;
    if (d > 0 && antes >= K.tope) { B.toast('Última página'); return; } if (d < 0 && antes === 0) { B.toast('Es la portada'); return; }
    C.pasa(d); if (C.pos === antes) return; R.zoom = 1; R.x = R.y = 0; B.play('papel'); marca();
  }
  // Un fotograma. Solo se dibuja si algo se ha movido.
  function pasoLibro(dt) {
    if (!K || !K.C || !enLibro()) return; const k = K, { r, cam, sc, T } = G, el = r.domElement, W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    const ya = quieto(), dpr = Math.min(2, window.devicePixelRatio || 1), alto = altoPagina(k.asp); let mueve = k.toca; k.toca = false;
    if (G.w !== W || G.h !== H || G.dpr !== dpr) { r.setPixelRatio(Math.min(2.5, dpr * FINO)); r.setSize(W, H, false); Object.assign(G, { w: W, h: H, dpr }); mueve = true; }
    if (!k.F.sube()) k.F.pide(k.C.pos, R.zoom > 1 ? Math.min(3400, alto * dpr * R.zoom * 1.25) : 0, k.C.vuelos);
    if (k.C.paso(dt, ya)) mueve = true;
    const kk = ya ? 1 : 1 - Math.exp(-dt * 16);
    for (const [a, b, e] of [['z', R.zoom, 0.001], ['x', R.x, 0.2], ['y', R.y, 0.2]]) if (k[a] !== b) { k[a] += (b - k[a]) * kk; if (Math.abs(b - k[a]) < e) k[a] = b; mueve = true; }
    if (!mueve) return;
    // A zoom 1, una página mide «alto» píxeles; el centro queda un poco subido, por la barra de abajo.
    cam.aspect = W / H; cam.zoom = k.z; cam.position.z = ((window.RelicarioLibrito.ALTO * H) / alto) / 2 / Math.tan(T.MathUtils.degToRad(cam.fov / 2));
    cam.setViewOffset(W, H, -k.x, sitioLibre().sube - k.y, W, H); r.render(sc, cam);
  }

  // Stick derecho (o izquierdo con zoom): mover la página ampliada sin soltar el botón.
  let stickRaf = 0, tAntes = 0;
  function stickLoop(t) {
    stickRaf = 0;
    if (B.screen !== 'revista') return;
    const dt = Math.min(0.05, Math.max(0, ((t || 0) - tAntes) / 1000)); tAntes = t || 0;
    if (R.zoom > 1 && window.Input && Input.rightStick) {
      const s = Input.rightStick();
      if (s.x || s.y) { R.x -= s.x * 22; R.y -= s.y * 22; applyZoom(); }
    }
    pasoLibro(dt);
    stickRaf = requestAnimationFrame(stickLoop);
  }

  B.registerScreen('revista', {
    render: (el) => {
      R.el = el; el.classList.add('rv-screen', 'rv-reader-screen');
      el.innerHTML = `<div class="rv-reader"><div class="rv-stage"><div class="rv-spread"></div><div class="rv-abre">Abriendo la revista…</div></div>
        <div class="rv-bar"><span class="rv-bar-title"></span><span class="rv-bar-pos"></span><i class="rv-bar-prog"></i></div></div>`;
      const st = el.querySelector('.rv-stage');
      st.addEventListener('wheel', (e) => { e.preventDefault(); setZoom(Math.max(1, Math.min(4, +(R.zoom * (e.deltaY < 0 ? 1.25 : 0.8)).toFixed(2)))); }, { passive: false });
      let drag = null;
      st.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY, R.x, R.y, false]; });
      st.addEventListener('pointermove', (e) => { if (!drag || R.zoom <= 1) return; drag[4] = true; R.x = drag[2] + e.clientX - drag[0]; R.y = drag[3] + e.clientY - drag[1]; applyZoom(); });
      st.addEventListener('pointerup', (e) => {
        const moved = drag && drag[4]; drag = null; if (moved) return;
        if (R.zoom > 1) return setZoom(1);
        turn(e.clientX > window.innerWidth / 2 ? 1 : -1);
      });
      el.querySelector('.rv-spread').addEventListener('animationend', (e) => e.currentTarget.classList.remove('turn-hoja', 'turn-slide', 'fwd', 'bwd'));
      setTimeout(() => { paintReader(0); if (!stickRaf) stickRaf = requestAnimationFrame(stickLoop); });
    },
    onShow: () => {
      if (!stickRaf) stickRaf = requestAnimationFrame(stickLoop); if (!R.it || !R.count) return;
      if (R.el.querySelector('.rv-stage').classList.contains('libro') !== enLibro()) { if (!enLibro()) R.page = firstOf(R.page); paintReader(0); } // has cambiado la animación en el Editor de tema
    },
    get crumb() { return R.it && R.it.manual ? [R.it.series, 'Manual'] : R.it ? ['Revistas', R.it.series, label(R.it)] : ['Revistas']; },
    hints: () => (R.zoom > 1 ? [['✥', 'Mover'], ['A', 'Más zoom'], ['B', 'Quitar zoom']]
      : [['◀ ▶', 'Pasar página'], ...(R.it && R.it.manual ? [] : [['LB RB', R.it && R.it.guide ? 'Otra guía' : 'Otro número']]), ['A', 'Zoom'], ['X', R.spread ? 'Una página' : 'Dos páginas'], ['B', 'Volver']]),
    onAction(a) {
      const PAN = 90;
      if (R.zoom > 1) {
        if (a === 'left') { R.x += PAN; applyZoom(); return true; }
        if (a === 'right') { R.x -= PAN; applyZoom(); return true; }
        if (a === 'up') { R.y += PAN; applyZoom(); return true; }
        if (a === 'down') { R.y -= PAN; applyZoom(); return true; }
        if (a === 'back') { setZoom(1); B.play('back'); return true; }
      }
      if (a === 'accept') { setZoom(R.zoom >= 3 ? 1 : R.zoom + 1); B.play('move'); return true; }
      if (a === 'right' || a === 'pageNext') { turn(1); return true; }
      if (a === 'left' || a === 'pagePrev') { turn(-1); return true; }
      if (a === 'up' || a === 'down') return true;
      if (a === 'prev' || a === 'next') { otherIssue(a === 'next' ? 1 : -1); return true; }
      if (a === 'mark') { R.spread = !R.spread; R.zoom = 1; R.x = R.y = 0; if (!enLibro()) R.page = firstOf(R.page); B.play('move'); paintReader(0); return true; }
      if (a === 'back') { closeIssue(); cancelAnimationFrame(stickRaf); stickRaf = 0; return false; }
      return false;
    },
  });

  // 2.1.0: portadas de tus revistas (las que ya están dibujadas), para el panel de Revistas de los apartados (ext/paneles.js)
  window.RelicarioRevistas = { reload: load, openManual,
    // Desde la pestaña «Papel»: abre ese archivo en el lector. «sigue» dice si todavía se está en la ficha.
    openUrl: async (url, sigue) => { await load(); const it = allIssues().find((i) => i.url === url); if (!it) return false; if (sigue()) await openIssue(it, false, sigue); return !!(R.it === it); }, _test: { R, get K() { return K; }, get G() { return G; }, pasoLibro, openIssue, allIssues }, covers: (n) => allIssues().filter((i) => i.cover).slice(-n).map((i) => i.cover) };

  // ---------- Tarjeta de Explorar ----------
  B.registerExplore({ id: 'revistas', icon: '▥', name: 'Revistas y guías', color: '#7a5a2e', open: () => B.openScreen('revistas'),
    meta: () => resumen() || 'Tus revistas y guías',
    text: () => 'Hobby Consolas, Nintendo Acción, Superjuegos… Tus revistas en PDF o CBZ y las guías que te bajas, para hojearlas con el mando.' });
})();
