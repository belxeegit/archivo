// relicario — Relic, el asistente de IA. Se abre con el circulito del globo en el menú de consolas (▲ desde la fila,
// o con el ratón). Es un chat: escribes y Relic te responde con lo que hay en tu archivo.
// Usa la API de Claude con la clave de Juanjo (Ajustes → Relic; se guarda cifrada en cuentas.json y la
// llamada se hace en main.js, así la ventana nunca ve la clave). Claude busca en el archivo con dos herramientas
// (buscar_juegos y ficha_juego) que se ejecutan aquí con la biblioteca cargada, y responde con mostrar_respuesta:
// un texto corto, fichas del archivo (ids) con el porqué de cada una y preguntas para seguir.
// Se apaga en Ajustes → Relic.
// El gasto del mes va en Relicario-datos/usuario/asistente.json.
(() => {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api) return;
  const esc = (s) => B.esc(s);
  const norm = (s) => B.norm(s);
  const KEY = 'relicario.asistente';
  const enabled = () => localStorage.getItem(KEY) !== 'no';
  const hasApi = !!api.iaAsk;

  // ---------- Modelos, precios y gasto ----------
  // Precios en dólares por millón de tokens (entrada, salida, lectura de caché, escritura de caché).
  const MODELS = [
    { id: 'claude-opus-5-5', name: 'Claude Opus 5.5', note: 'el mejor', p: [4, 20, 0.2, 5] },
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', note: 'el más barato', p: [0.1, 0.5, 0.01, 0.125] },
  ];
  const LIMITS = [2, 5, 10, 20, 0]; // 0 = sin límite
  const prefs = () => { try { return { model: MODELS[0].id, limit: 5, ...JSON.parse(localStorage.getItem(KEY + '.prefs') || '{}') }; } catch (e) { return { model: MODELS[0].id, limit: 5 }; } };
  const setPrefs = (p) => localStorage.setItem(KEY + '.prefs', JSON.stringify({ ...prefs(), ...p }));
  const modelOf = (id) => MODELS.find((m) => m.id === id) || MODELS[0];
  const month = () => new Date().toISOString().slice(0, 7);
  let spend = { month: month(), dollars: 0, questions: 0 };
  Promise.resolve(B.store.get('asistente')).then((d) => { if (d && d.month === month()) spend = { ...spend, ...d }; }).catch(() => {});
  function costOf(usage, modelId) {
    const p = modelOf(modelId).p, u = usage || {};
    return ((u.input_tokens || 0) * p[0] + (u.output_tokens || 0) * p[1] + (u.cache_read_input_tokens || 0) * p[2] + (u.cache_creation_input_tokens || 0) * p[3]) / 1e6;
  }
  function addSpend(d, q) {
    if (spend.month !== month()) spend = { month: month(), dollars: 0, questions: 0 };
    spend.dollars += d; spend.questions += q;
    B.store.set('asistente', spend);
  }
  const money = (d) => d.toLocaleString('es', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' $';
  const cents = (d) => { const c = d * 100; return c < 0.1 ? 'menos de 0,1 céntimos' : '≈ ' + c.toLocaleString('es', { maximumFractionDigits: c < 1 ? 1 : 0 }) + ' céntimos'; };

  // ---------- Herramientas: buscar en el archivo ----------
  const games = () => B.library.games || [];
  const plats = () => B.library.platforms || [];
  const platName = (id) => (plats().find((p) => p.id === id) || {}).name || id;
  const gameById = (id) => games().find((g) => g.id === id);
  function platMatch(q) {
    const n = norm(q); if (!n) return null;
    return new Set(plats().filter((p) => norm(p.id) === n || norm(p.name).includes(n) || n.includes(norm(p.name))).map((p) => p.id));
  }
  const line = (g) => [g.id, g.title, g.year || '¿?', platName(g.platform), g.genre || '', g.developer || '', g.region || ''].join(' | ');
  function buscar(a) {
    const words = norm(a.texto || '').split(/\s+/).filter(Boolean);
    const ps = a.consola ? platMatch(a.consola) : null;
    const gen = norm(a.genero || ''), st = norm(a.estudio || '');
    const seen = new Set(), out = [];
    for (const g of games()) {
      if (ps && !ps.has(g.platform)) continue;
      if (gen && !norm(g.genre).includes(gen)) continue;
      if (st && !norm(`${g.developer} ${g.publisher}`).includes(st)) continue;
      if (a.desde && (!g.year || g.year < a.desde)) continue;
      if (a.hasta && (!g.year || g.year > a.hasta)) continue;
      if (words.length) { const hay = norm(`${g.title} ${g.developer} ${g.publisher} ${g.genre}`); if (!words.every((w) => hay.includes(w))) continue; }
      const k = g.platform + '|' + norm(g.title).replace(/\(.*?\)/g, '').trim();
      if (seen.has(k)) continue; seen.add(k); out.push(g);
    }
    out.sort((x, y) => (!!y.cover - !!x.cover) || (x.year || 9999) - (y.year || 9999));
    const lim = Math.max(1, Math.min(+a.limite || 40, 80));
    if (!out.length) return 'No hay juegos así en el archivo. Prueba con menos filtros u otras palabras.';
    return `${out.length} juegos${out.length > lim ? ` (enseño ${lim})` : ''}. Formato: id | título | año | consola | género | desarrolla | región\n` + out.slice(0, lim).map(line).join('\n');
  }
  function ficha(a) {
    const g = gameById(a.id);
    if (!g) return 'No hay ningún juego con ese id.';
    const saga = B.sagaOf(g);
    const cur = window.Curiosidades ? window.Curiosidades.itemsFor(g).slice(0, 6) : [];
    const comp = [...new Set((g.soundtracks || []).map((s) => s.composers).filter(Boolean))].join(', ');
    return [
      `${g.title} (${platName(g.platform)}, ${g.year || 'año desconocido'})`,
      g.genre && `Género: ${g.genre}`, g.developer && `Desarrolla: ${g.developer}`, g.publisher && `Distribuye: ${g.publisher}`,
      g.players && `Jugadores: ${g.players}`, comp && `Música: ${comp}`, saga && saga.name && `Saga: ${saga.name}`,
      (g.versions || []).length > 1 && `Versiones: ${[...new Set(g.versions.map((v) => v.region).filter(Boolean))].join(', ')}`,
      g.description && `Descripción: ${String(g.description).slice(0, 1500)}`,
      cur.length && 'Curiosidades del archivo:\n' + cur.map((x) => `- ${x.titulo}${x.texto ? ': ' + x.texto : ''}`).join('\n'),
    ].filter(Boolean).join('\n');
  }
  const TOOLS = [
    { name: 'buscar_juegos', description: 'Busca juegos en el archivo del usuario. Devuelve una línea por juego con su id. Todos los filtros son opcionales y se combinan.',
      input_schema: { type: 'object', properties: {
        texto: { type: 'string', description: 'Palabras del título, estudio o género' },
        consola: { type: 'string', description: 'Nombre o id de la consola, p. ej. «Super Nintendo» o «snes»' },
        genero: { type: 'string', description: 'Parte del género tal como sale en el archivo, p. ej. «Role-playing» o «Platform»' },
        estudio: { type: 'string', description: 'Desarrolladora o distribuidora' },
        desde: { type: 'integer' }, hasta: { type: 'integer' },
        limite: { type: 'integer', description: 'Máximo de juegos (40 si no se dice, 80 como mucho)' } }, additionalProperties: false } },
    { name: 'ficha_juego', description: 'Datos de un juego del archivo: estudio, música, saga, versiones, descripción y curiosidades.',
      input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false } },
    { name: 'mostrar_respuesta', strict: true,
      description: 'Muestra la respuesta final en la pantalla. Llámala siempre al terminar, una sola vez.',
      input_schema: { type: 'object', additionalProperties: false, required: ['texto', 'juegos', 'seguir'], properties: {
        texto: { type: 'string', description: 'La respuesta, en 1 a 4 frases sencillas' },
        juegos: { type: 'array', description: 'Fichas del archivo que enseñar, en orden (hasta 8). Vacío si no hace falta.',
          items: { type: 'object', additionalProperties: false, required: ['id', 'por_que'], properties: {
            id: { type: 'string', description: 'id exacto de buscar_juegos' }, por_que: { type: 'string', description: '1 o 2 frases: por qué este' } } } },
        seguir: { type: 'array', description: '3 preguntas cortas para seguir (máx. 45 letras cada una)', items: { type: 'string' } } } } },
  ];
  const RUN = { buscar_juegos: buscar, ficha_juego: ficha };

  async function diaryLines() {
    try {
      const d = await B.store.get('diary');
      const list = Object.entries((d && d.games) || {}).filter(([, e]) => e && e.status).sort((a, b) => String(b[1].date || '').localeCompare(String(a[1].date || ''))).slice(0, 15);
      return list.map(([id, e]) => `- ${id} | ${e.title} | ${platName(e.platform)} | ${e.status}${e.rating ? ` | nota ${e.rating / 2}/5` : ''}${e.favorite ? ' | favorito' : ''}${e.date ? ` | ${e.date}` : ''}`).join('\n');
    } catch (e) { return ''; }
  }
  async function systemPrompt() {
    const count = {}; games().forEach((g) => (count[g.platform] = (count[g.platform] || 0) + 1));
    const genres = {}; games().forEach((g) => g.genre && (genres[g.genre] = (genres[g.genre] || 0) + 1));
    const diary = await diaryLines();
    return `Te llamas Relic y eres el asistente de «relicario», un archivo o enciclopedia de videojuegos de consola que se maneja con mando en la tele. No sirve para jugar: guarda fichas, arte, manuales y bandas sonoras.
Hablas con Juanjo, en español de España, sencillo y cercano. Respuestas cortas: se leen en una tele desde el sofá. Si te saludan o charlan, contesta con naturalidad (juegos vacío).
Reglas:
- Para recomendar o enseñar juegos, búscalos antes con buscar_juegos y usa solo ids que te haya devuelto. No inventes juegos ni ids.
- Si te preguntan algo de un juego concreto, mira su ficha con ficha_juego si hace falta.
- Puedes usar lo que sabes de historia de los videojuegos, pero si no estás seguro de un dato, dilo o no lo des.
- Termina SIEMPRE llamando a mostrar_respuesta una sola vez. No escribas la respuesta fuera de esa herramienta.
- En «por_que», di algo concreto de ese juego (quién lo hizo, cómo se juega, una curiosidad), no frases genéricas.
Consolas del archivo (id = nombre, juegos):
${plats().map((p) => `${p.id} = ${p.name} (${count[p.id] || 0})`).join('\n')}
Géneros que usa el archivo: ${Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([g]) => g).join('; ')}
${diary ? `Lo último que Juanjo ha apuntado en su diario de juegos (id | título | consola | estado…):\n${diary}` : 'Juanjo aún no ha apuntado juegos en su diario.'}`;
  }

  // Una pregunta: bucle de herramientas hasta que Claude llama a mostrar_respuesta (máx. 8 vueltas).
  async function run(conv, question, onStep) {
    const p = prefs();
    if (p.limit && spend.month === month() && spend.dollars >= p.limit) return { error: 'tope', message: `Ya has gastado ${money(spend.dollars)} este mes, el máximo que pusiste. Cámbialo en Ajustes → Relic.` };
    const system = await systemPrompt();
    conv.push({ role: 'user', content: question });
    let cost = 0;
    try {
      for (let turn = 0; turn < 8; turn++) {
        const r = await api.iaAsk({ model: p.model, system, messages: conv, tools: TOOLS });
        if (!r || !r.ok) { conv.pop(); return r || { error: 'otro', message: 'Sin respuesta.' }; }
        cost += costOf(r.usage, r.model || p.model);
        conv.push({ role: 'assistant', content: r.content });
        if (r.stop_reason === 'refusal') return { error: 'rechazo', message: 'Claude no ha querido responder a esto. Prueba a preguntarlo de otra forma.', cost };
        const uses = r.content.filter((b) => b.type === 'tool_use');
        const fin = uses.find((b) => b.name === 'mostrar_respuesta');
        if (fin) {
          conv.push({ role: 'user', content: uses.map((b) => ({ type: 'tool_result', tool_use_id: b.id, content: 'Mostrado.' })) });
          return { ...fin.input, cost };
        }
        if (!uses.length) {
          const text = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
          return { texto: text || 'No he sabido responder a eso.', juegos: [], seguir: [], cost };
        }
        const results = uses.map((b) => {
          if (onStep) onStep(b);
          let out; try { out = RUN[b.name] ? RUN[b.name](b.input || {}) : 'Herramienta desconocida.'; } catch (e) { out = 'Error: ' + e.message; }
          return { type: 'tool_result', tool_use_id: b.id, content: String(out) };
        });
        conv.push({ role: 'user', content: results });
      }
      return { error: 'otro', message: 'Claude ha dado demasiadas vueltas. Prueba a preguntarlo más concreto.', cost };
    } finally { if (cost) addSpend(cost, 1); }
  }
  const stepText = (b) => {
    const i = b.input || {};
    if (b.name === 'buscar_juegos') return 'Buscando en tu archivo: ' + ([i.texto, i.genero, i.consola, i.estudio, i.desde && i.hasta ? `${i.desde}–${i.hasta}` : i.desde || i.hasta].filter(Boolean).join(' · ') || 'todo');
    if (b.name === 'ficha_juego') { const g = gameById(i.id); return 'Leyendo la ficha de ' + (g ? g.title : 'un juego'); }
    return 'Pensando…';
  };

  // ---------- Chat de Relic ----------
  // El icono (renderer/ext/relic.png) se carga como blob: la ventana solo deja mostrar imágenes boxshelf:, data: y blob:.
  let ICON = '';
  fetch('ext/relic.png').then((r) => r.blob()).then((b) => { ICON = URL.createObjectURL(b); document.querySelectorAll('img[data-ri]').forEach((i) => (i.src = ICON)); }).catch(() => {});
  const SUGGEST = ['¿Qué RPG de Super Nintendo me recomiendas si me gustó Chrono Trigger?', 'Sorpréndeme con una joya poco conocida', '¿Qué juegos tienen las mejores bandas sonoras?', 'Algo parecido a lo último que he jugado'];
  const OSK = "1234567890qwertyuiopasdfghjklñzxcvbnm¿?.".split('');
  // Mensajes: {who: 'yo'|'relic', text, juegos?, seguir?, cost?, pending?, status?, error?}
  let root = null, log = [], conv = [], typed = '', typing = true, busy = 0;
  const pad = () => !!(navigator.getGamepads && [...navigator.getGamepads()].some(Boolean));
  const hints = () => { if (B.hints && B.screen === 'relic') B.hints(); };
  function msgHtml(m, i, last) {
    if (m.who === 'yo') return `<div class="rl-msg rl-yo"><p>${esc(m.text)}</p></div>`;
    const picks = (m.juegos || []).map((x) => ({ g: gameById(x.id), why: x.por_que })).filter((x) => x.g).slice(0, 8);
    return `<div class="rl-msg rl-relic${m.error ? ' rl-error' : ''}"><img class="rl-av${m.pending ? ' rl-pulse' : ''}" src="${ICON}" data-ri alt="">
      <div class="rl-body">${m.pending ? `<p class="rl-status">${esc(m.status || 'Pensando…')}</p>` : `<p>${esc(m.text)}</p>`}
      ${picks.length ? `<div class="rl-games">${picks.map((x, k) => `<button type="button" class="rl-game" data-nav data-m="${i}" data-g="${k}"><span class="rl-cover">${x.g.cover ? `<img src="${esc(x.g.cover)}" alt="">` : `<i>${esc(x.g.title)}</i>`}</span>
        <b>${esc(x.g.title)}</b><em>${esc([x.g.year, platName(x.g.platform)].filter(Boolean).join(' · '))}</em></button>`).join('')}</div>` : ''}
      ${last && (m.seguir || []).length ? `<div class="rl-chips">${m.seguir.slice(0, 3).map((f, k) => `<button type="button" class="rl-chip" data-nav data-f="${k}">${esc(f)}</button>`).join('')}</div>` : ''}
      ${m.cost ? `<small class="rl-cost">${cents(m.cost)}</small>` : ''}</div></div>`;
  }
  function paint(focusSel) {
    if (!root || !root.isConnected) return;
    const lastRelic = log.map((m) => m.who).lastIndexOf('relic');
    const sp = spend.month === month() ? spend.dollars : 0;
    root.innerHTML = `<div class="rl-page${typing ? ' rl-typing' : ''}">
      <header class="rl-head"><img class="rl-icon" src="${ICON}" data-ri alt=""><div><h1 class="rl-title">Relic</h1><p class="rl-sub">${esc(modelOf(prefs().model).name)} · este mes ${money(sp)}</p></div></header>
      <div class="rl-log">${log.length ? log.map((m, i) => msgHtml(m, i, i === lastRelic)).join('')
        : `<div class="rl-msg rl-relic"><img class="rl-av" src="${ICON}" data-ri alt=""><div class="rl-body"><p>¡Hola! Soy Relic. Pregúntame lo que quieras de tu archivo: qué jugar, quién hizo un juego, la historia de una saga…</p>
          <div class="rl-chips">${SUGGEST.map((q, k) => `<button type="button" class="rl-chip" data-nav data-s="${k}">${esc(q)}</button>`).join('')}</div></div></div>`}</div>
      <div class="rl-bar"><div class="rl-field" data-nav data-act="type"><input class="rl-input" autocomplete="off" spellcheck="false" placeholder="Escribe tu mensaje para Relic…" value="${esc(typed)}"></div>
        <button type="button" class="rl-send" data-nav data-act="send">Enviar</button></div>
      ${typing && pad() ? `<div class="osk-mini rl-osk">${OSK.map((k) => `<button type="button" data-nav data-k="${esc(k)}">${esc(k)}</button>`).join('')}
        <button type="button" data-nav data-k=" " class="wide">Espacio <kbd>Y</kbd></button><button type="button" data-nav data-k="del" class="wide">⌫ <kbd>X</kbd></button><button type="button" data-nav data-k="ok" class="wide ok">Enviar <kbd>Start</kbd></button></div>` : ''}
    </div>`;
    const inp = root.querySelector('.rl-input');
    inp.oninput = () => { typed = inp.value; };
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } };
    root.querySelector('[data-act="type"]').onclick = () => { if (!typing) { typing = true; paint(); } };
    root.querySelector('[data-act="send"]').onclick = () => send();
    root.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => key(b.dataset.k)));
    root.querySelectorAll('[data-s]').forEach((b) => (b.onclick = () => send(SUGGEST[+b.dataset.s])));
    root.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => send(log[lastRelic].seguir[+b.dataset.f])));
    root.querySelectorAll('.rl-game').forEach((b) => {
      const m = log[+b.dataset.m], x = (m.juegos || []).map((j) => ({ g: gameById(j.id), why: j.por_que })).filter((j) => j.g)[+b.dataset.g];
      b.onclick = () => { B.play('accept'); B.openGame(x.g); };
      b.addEventListener('bs-focus', () => { b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); const bd = B.backdropOf(x.g); if (bd && bd.src) B.setBackground('rl-' + x.g.id, bd.src); });
    });
    const lg = root.querySelector('.rl-log'); lg.scrollTop = lg.scrollHeight;
    if (B.screen === 'relic') {
      if (focusSel) B.focus(root.querySelector(focusSel));
      else if (typing && pad()) B.focus(root.querySelector('[data-k="q"]'));
      else if (typing) { B.focus(root.querySelector('[data-act="type"]')); inp.focus(); setTimeout(() => inp.isConnected && inp.focus(), 60); setTimeout(() => inp.isConnected && inp.focus(), 450); }
      else B.focus([...root.querySelectorAll('.rl-msg:last-child [data-nav]')][0] || root.querySelector('[data-act="type"]'));
    }
    hints();
  }
  function key(k) {
    if (k === 'ok') return send();
    typed = k === 'del' ? typed.slice(0, -1) : (k === ' ' && (!typed || typed.endsWith(' '))) ? typed : typed + k;
    const inp = root.querySelector('.rl-input'); if (inp) inp.value = typed;
    B.play('move');
  }
  async function send(text) {
    const q = String(text != null ? text : typed).trim();
    if (q.length < 2) { B.toast('Escribe tu mensaje'); return; }
    if (log.some((m) => m.pending)) return;
    B.play('accept');
    typed = ''; typing = false;
    log.push({ who: 'yo', text: q });
    const m = { who: 'relic', pending: true, status: 'Pensando…' }; log.push(m);
    const my = ++busy; paint();
    const r = await run(conv, q, (b) => { m.status = stepText(b); const st = root && root.querySelector('.rl-msg:last-child .rl-status'); if (st) st.textContent = m.status; });
    if (my !== busy) return;
    m.pending = false;
    if (r.error) { m.error = true; m.text = r.message; if (r.error === 'sinclave' || r.error === 'clave') m.text += ' Ponla en Ajustes → Relic.'; }
    else Object.assign(m, { text: r.texto, juegos: r.juegos, seguir: r.seguir, cost: r.cost });
    if (B.screen === 'relic') B.play(r.error ? 'back' : 'accept');
    paint();
  }
  B.registerScreen('relic', {
    render: (el) => { root = el; el.classList.add('rl-screen'); typing = true; paint(); setTimeout(() => { if (B.screen === 'relic') paint(); }, 0); },
    crumb: ['Relic'],
    get hints() {
      if (typing && pad()) return [['A', 'Escribir'], ['X', 'Borrar'], ['Y', 'Espacio'], ['Start', 'Enviar'], ['B', 'Cerrar teclado']];
      return [['A', 'Elegir'], ['X', 'Escribir'], ['LB', 'Nueva charla'], ['B', 'Volver']];
    },
    onAction(a) {
      if (typing && pad()) {
        if (a === 'mark') { key('del'); return true; }
        if (a === 'music') { key(' '); return true; }
        if (a === 'menu') { send(); return true; }
        if (a === 'back' && log.length) { typing = false; B.play('back'); paint(); return true; }
      }
      if (!typing && a === 'mark') { typing = true; B.play('accept'); paint(); return true; }
      if (a === 'prev') { busy++; log = []; conv = []; typed = ''; typing = true; B.play('back'); paint(); B.toast('Charla nueva'); return true; }
      return false;
    },
  });

  // ---------- El circulito de Relic en el menú de consolas ----------
  let orb = null, orbOn = false;
  function placeOrb() {
    const scr = document.querySelector('.screen[data-screen="platforms"]');
    if (!scr || orb) return;
    orb = document.createElement('button');
    orb.type = 'button'; orb.className = 'rl-orb'; orb.title = 'Relic';
    orb.innerHTML = `<img src="${ICON}" data-ri alt=""><span>Relic</span>`;
    orb.onclick = () => openRelic();
    scr.appendChild(orb);
  }
  const showOrb = () => { placeOrb(); if (orb) orb.hidden = !enabled() || !hasApi; };
  function orbFocus(on) {
    orbOn = on; if (!orb) return;
    if (on) B.focus(orb); else { orb.classList.remove('focused'); if (B.focused === orb) B.focus(null); }
    if (B.hints) B.hints();
  }
  function openRelic() { orbFocus(false); B.play('accept'); B.openScreen('relic'); }
  B.on('action', (a, scr) => {
    if (scr !== 'platforms' || !enabled() || !hasApi) return false;
    showOrb();
    if (!orbOn) { if (a === 'up') { B.play('move'); orbFocus(true); return true; } return false; }
    if (a === 'accept') { openRelic(); return true; }
    if (a === 'down' || a === 'back') { B.play('move'); orbFocus(false); return true; }
    if (a === 'left' || a === 'right') { orbFocus(false); return false; }
    return true;
  });
  setTimeout(showOrb, 0); setTimeout(showOrb, 1500);

  // ---------- Ajustes → Relic ----------
  let keyState = { ready: false, tail: '' }, testMsg = '', setEl = null;
  async function renderSettings(el) {
    setEl = el;
    keyState.ready = api.iaReady ? await api.iaReady() : false;
    const p = prefs(), m = modelOf(p.model);
    const sp = spend.month === month() ? spend : { dollars: 0, questions: 0 };
    const rows = [
      ['on', 'Activado', enabled() ? 'Sí' : 'No'],
      ['paste', 'Clave de la API de Claude', keyState.ready ? `Puesta${keyState.tail ? ' · …' + keyState.tail : ''} · A para pegar otra` : 'Sin poner · cópiala y pulsa A para pegarla'],
      ['type', 'Escribir la clave con el teclado', ''],
      ['model', 'Modelo', `${m.name} (${m.note})`],
      ['limit', 'Gasto máximo al mes', p.limit ? p.limit + ' $' : 'Sin límite'],
      ['test', 'Probar la clave', testMsg],
    ];
    el.innerHTML = `<h1 class="settings-title">Relic</h1>
      <p class="acc-help">Relic es tu asistente de IA. Usa la API de Claude con tu propia clave (la creas en console.anthropic.com → API keys). Va aparte de tu plan de Claude: se paga por uso, unos céntimos por pregunta. La clave se guarda cifrada en este PC.</p>
      <div class="acc-list">${rows.map(([k, l, v]) => `<button type="button" class="setting" data-nav data-ia="${k}"><span class="setting-label">${esc(l)}</span><span class="setting-value">${esc(v)}</span></button>`).join('')}</div>
      <div class="ia-key-edit" hidden><input class="acc-input ia-key-input" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…"><p class="acc-edit-help">Pega o escribe la clave y pulsa Intro. Esc para cancelar.</p></div>
      <div class="ia-spend"><div><b>${money(sp.dollars)}</b><span>Este mes</span></div><div><b>${sp.questions}</b><span>Preguntas</span></div>${p.limit ? `<div><b>${money(Math.max(0, p.limit - sp.dollars))}</b><span>Te quedan</span></div>` : ''}</div>`;
    const on = (k, fn) => { const b = el.querySelector(`[data-ia="${k}"]`); b.onclick = async () => { B.play('accept'); await fn(); await renderSettings(el); B.focus(el.querySelector(`[data-ia="${k}"]`)); }; };
    on('on', () => { localStorage.setItem(KEY, enabled() ? 'no' : 'si'); B.toast(enabled() ? 'Relic activado' : 'Relic apagado'); showOrb(); });
    on('paste', async () => { const r = await api.iaKeyPaste(); if (r && r.ok) { keyState.tail = r.tail; testMsg = ''; B.toast('Clave guardada'); } else B.toast('En el portapapeles no hay una clave (empieza por sk-ant-)'); });
    on('model', () => { const i = MODELS.findIndex((x) => x.id === prefs().model); setPrefs({ model: MODELS[(i + 1) % MODELS.length].id }); });
    on('limit', () => { const i = LIMITS.indexOf(prefs().limit); setPrefs({ limit: LIMITS[(i + 1) % LIMITS.length] }); });
    on('test', async () => { testMsg = 'Probando…'; const r = await api.iaTest(prefs().model); testMsg = r && r.ok ? `Funciona · ${r.name}` : (r && r.message) || 'No funciona'; });
    el.querySelector('[data-ia="type"]').onclick = () => {
      const box = el.querySelector('.ia-key-edit'), inp = box.querySelector('input');
      box.hidden = false; inp.value = ''; inp.focus();
      inp.onkeydown = async (e) => {
        if (e.key === 'Escape') { box.hidden = true; B.focus(el.querySelector('[data-ia="type"]')); return; }
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const v = inp.value.trim();
        if (v && !/^sk-ant-/.test(v)) { B.toast('La clave empieza por sk-ant-'); return; }
        await api.accountsSet('anthropic.apiKey', v); keyState.tail = v.slice(-4); testMsg = '';
        B.toast(v ? 'Clave guardada' : 'Clave borrada');
        await renderSettings(el); B.focus(el.querySelector('[data-ia="test"]'));
      };
    };
    if (!el.contains(B.focused)) B.focus(el.querySelector('[data-ia]'));
  }
  if (hasApi) {
    B.registerScreen('asistente-ajustes', { crumb: ['Ajustes', 'Relic'], render: (el) => { renderSettings(el); }, hints: [['A', 'Cambiar'], ['B', 'Volver']] });
    B.registerSetting({ label: 'Relic (asistente de IA)', value: () => (enabled() ? modelOf(prefs().model).name : 'Apagado'), accept: () => B.openScreen('asistente-ajustes') });
  }

  window.Relic = { enabled, open: openRelic, send, tools: RUN };
})();
