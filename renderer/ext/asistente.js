// relicario — Asistente de IA: «Pregúntale al archivo».
// Usa la API de Claude con la clave de Juanjo (Ajustes → Asistente de IA; se guarda cifrada en cuentas.json y la
// llamada se hace en main.js, así la ventana nunca ve la clave). Claude busca en el archivo con dos herramientas
// (buscar_juegos y ficha_juego) que se ejecutan aquí con la biblioteca cargada, y responde con mostrar_respuesta:
// un texto corto, fichas del archivo (ids) con el porqué de cada una y preguntas para seguir.
// Dónde sale: tarjeta «Asistente» en Explorar y pestaña «Preguntar» en la ficha. Se apaga en Ajustes.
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
    return `Eres el asistente de «relicario», un archivo o enciclopedia de videojuegos de consola que se maneja con mando en la tele. No sirve para jugar: guarda fichas, arte, manuales y bandas sonoras.
Hablas con Juanjo, en español de España, sencillo y cercano. Respuestas cortas: se leen en una tele desde el sofá.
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
    if (p.limit && spend.month === month() && spend.dollars >= p.limit) return { error: 'tope', message: `Ya has gastado ${money(spend.dollars)} este mes, el máximo que pusiste. Cámbialo en Ajustes → Asistente de IA.` };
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

  // ---------- Pantalla «Asistente» ----------
  const QUICK = [
    ['✦', '¿Qué RPG de Super Nintendo me recomiendas si me gustó Chrono Trigger?'],
    ['◈', 'Sorpréndeme con una joya poco conocida del archivo'],
    ['♪', '¿Qué juegos tienen las mejores bandas sonoras?'],
    ['◷', 'Algo para una tarde corta, de menos de 5 horas'],
    ['≈', 'Recomiéndame algo parecido a lo último que he jugado'],
    ['❏', 'Cuéntame la historia de Square en los años 90'],
  ];
  const OSK = "1234567890qwertyuiopasdfghjklñzxcvbnm¿?.".split('');
  let root = null, state = 'inicio', typed = '', conv = [], answer = null, lastQ = '', status = '', err = null, busy = 0;

  function head() {
    return `<header class="ia-head"><div class="ia-orb"><i>✦</i></div><div><div class="ia-kick">Asistente · ${esc(modelOf(prefs().model).name)}</div>
      <h1 class="ia-title">Pregúntale al archivo</h1><p class="ia-sub">Te recomiendo juegos de tu archivo y te cuento su historia. Elige una pregunta o escribe la tuya.</p></div></header>`;
  }
  function render(el) { root = el; el.classList.add('ia-screen'); paint(); }
  const hints = () => { if (B.hints && B.screen === 'asistente') B.hints(); };
  function paint() {
    if (!root || !root.isConnected) return;
    if (state === 'respuesta') { paintAnswer(); return hints(); }
    if (state === 'pensando') { paintThinking(); return hints(); }
    const writing = state === 'escribiendo';
    root.innerHTML = `<div class="ia-page${writing ? ' ia-writing' : ''}">${head()}
      ${err ? `<div class="ia-err"><b>${esc(err.message)}</b>${err.error === 'sinclave' || err.error === 'clave' ? '<button type="button" class="ia-btn" data-nav data-act="settings">Ir a Ajustes → Asistente de IA</button>' : ''}</div>` : ''}
      ${writing ? `<div class="ia-field"><span class="ia-field-ic">✎</span><input class="ia-input" autocomplete="off" spellcheck="false" placeholder="Escribe tu pregunta…" value="${esc(typed)}"></div>`
        : `<div class="ia-quick">${QUICK.map(([ic, t], i) => `<button type="button" class="ia-q" data-nav data-q="${i}"><span class="ia-q-ic">${ic}</span><span>${esc(t)}</span></button>`).join('')}</div>
      <div class="ia-actions"><button type="button" class="ia-btn" data-nav data-act="write"><kbd>X</kbd> Escribir mi pregunta</button></div>`}
      <p class="ia-note">Usa tu clave de la API de Claude · este mes: ${money(spend.month === month() ? spend.dollars : 0)}</p>
      ${writing ? `<div class="osk-mini ia-osk"><div class="osk-sug">${QUICK.slice(0, 3).map(([, t], i) => `<button type="button" data-nav data-sug="${i}"><b>${esc(t)}</b><small>Pregunta rápida</small></button>`).join('')}</div>
        ${OSK.map((k) => `<button type="button" data-nav data-k="${esc(k)}">${esc(k)}</button>`).join('')}
        <button type="button" data-nav data-k=" " class="wide">Espacio <kbd>Y</kbd></button><button type="button" data-nav data-k="del" class="wide">⌫ <kbd>X</kbd></button><button type="button" data-nav data-k="ok" class="wide ok">Preguntar</button></div>` : ''}
    </div>`;
    root.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => { B.play('accept'); conv = []; ask(QUICK[+b.dataset.q][1]); }));
    const w = root.querySelector('[data-act="write"]'); if (w) w.onclick = () => { B.play('accept'); write(); };
    const s = root.querySelector('[data-act="settings"]'); if (s) s.onclick = () => { B.play('accept'); B.openScreen('asistente-ajustes'); };
    const inp = root.querySelector('.ia-input');
    if (inp) {
      inp.oninput = () => { typed = inp.value; };
      inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } };
    }
    root.querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => key(b.dataset.k)));
    root.querySelectorAll('[data-sug]').forEach((b) => (b.onclick = () => { B.play('accept'); conv = []; ask(QUICK[+b.dataset.sug][1]); }));
    const bg = games().find((g) => g.cover && B.backdropOf(g)); if (bg && state === 'inicio') { const bd = B.backdropOf(bg); B.setBackground('ia-inicio', bd.src); }
    if (B.screen === 'asistente') {
      const pad = navigator.getGamepads && [...navigator.getGamepads()].some(Boolean);
      if (writing && !pad && inp) inp.focus(); else B.focus(root.querySelector(writing ? '[data-k="q"]' : err ? '.ia-err [data-nav], [data-q]' : '[data-q]'));
    }
    hints();
  }
  function key(k) {
    if (k === 'ok') return submit();
    typed = k === 'del' ? typed.slice(0, -1) : (k === ' ' && (!typed || typed.endsWith(' '))) ? typed : typed + k;
    const inp = root.querySelector('.ia-input'); if (inp) inp.value = typed;
    B.play('move');
  }
  function submit() { const q = typed.trim(); if (q.length < 3) { B.toast('Escribe una pregunta'); return; } B.play('accept'); conv = []; ask(q); }
  function write() { state = 'escribiendo'; typed = ''; err = null; paint(); }
  async function ask(q) {
    lastQ = q; state = 'pensando'; status = 'Pensando…'; err = null; const my = ++busy; paint();
    const r = await run(conv, q, (b) => { if (my !== busy) return; status = stepText(b); const st = root && root.querySelector('.ia-status'); if (st) st.textContent = status; });
    if (my !== busy) return;
    if (r.error) { err = r; state = 'inicio'; conv = []; B.play('back'); paint(); return; }
    answer = { q, ...r }; state = 'respuesta'; B.play('accept'); paint();
  }
  function paintThinking() {
    root.innerHTML = `<div class="ia-page ia-ans"><div class="ia-you"><span>Tú</span>${esc(lastQ)}</div>
      <div class="ia-think"><div class="ia-orb ia-pulse"><i>✦</i></div><p class="ia-status">${esc(status)}</p></div></div>`;
  }
  function paintAnswer() {
    const picks = (answer.juegos || []).map((x) => ({ g: gameById(x.id), why: x.por_que })).filter((x) => x.g).slice(0, 8);
    root.innerHTML = `<div class="ia-page ia-ans${picks.length ? '' : ' ia-noart'}">
      <div class="ia-you"><span>Tú</span>${esc(answer.q)}</div>
      <div class="ia-reply"><div class="ia-orb sm"><i>✦</i></div><p>${esc(answer.texto)}</p></div>
      ${picks.length ? `<div class="ia-rail">${picks.map((x, i) => `<button type="button" class="ia-game" data-nav data-i="${i}"><span class="ia-n">${i + 1}</span><span class="ia-cover">${x.g.cover ? `<img src="${esc(x.g.cover)}" alt="">` : `<i>${esc(x.g.title)}</i>`}</span>
        <em>${esc([x.g.year, platName(x.g.platform)].filter(Boolean).join(' · '))}</em></button>`).join('')}</div>
      <footer class="ia-foot"><div class="ia-logo"></div><div class="ia-foot-txt"><b class="ia-gt"></b><p class="ia-why"></p></div></footer>` : '<div class="ia-spacer"></div>'}
      <div class="ia-follow"><small>Seguir preguntando</small>${(answer.seguir || []).slice(0, 3).map((f, i) => `<button type="button" class="ia-chip" data-nav data-f="${i}">${esc(f)}</button>`).join('')}
        <button type="button" class="ia-chip" data-nav data-act="write">✎ Otra pregunta</button><span class="ia-cost">${esc(modelOf(prefs().model).name)} · ${cents(answer.cost || 0)}</span></div>
    </div>`;
    root.querySelectorAll('.ia-game').forEach((b) => {
      const x = picks[+b.dataset.i];
      b.onclick = () => { B.play('accept'); B.openGame(x.g); };
      b.addEventListener('bs-focus', () => { foot(x); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); });
    });
    root.querySelectorAll('[data-f]').forEach((b) => (b.onclick = () => { B.play('accept'); ask(answer.seguir[+b.dataset.f]); }));
    root.querySelector('[data-act="write"]').onclick = () => { B.play('accept'); write(); };
    if (B.screen === 'asistente') B.focus(root.querySelector('.ia-game') || root.querySelector('.ia-chip'));
  }
  function foot(x) {
    const lg = B.logoOf(x.g);
    root.querySelector('.ia-logo').innerHTML = lg ? `<img src="${esc(lg)}" alt="">` : '';
    root.querySelector('.ia-gt').textContent = x.g.title;
    root.querySelector('.ia-why').textContent = x.why || '';
    const bd = B.backdropOf(x.g);
    if (bd && bd.src) B.setBackground('ia-' + x.g.id, bd.src);
  }

  B.registerScreen('asistente', {
    render,
    get crumb() { return ['Explorar', 'Asistente']; },
    get hints() {
      if (state === 'respuesta') return [['◀ ▶', 'Juegos'], ['A', 'Ver ficha'], ['X', 'Otra pregunta'], ['B', 'Volver']];
      if (state === 'escribiendo') return [['A', 'Escribir'], ['X', 'Borrar'], ['Y', 'Espacio'], ['Start', 'Preguntar'], ['B', 'Cerrar teclado']];
      if (state === 'pensando') return [['B', 'Cancelar']];
      return [['A', 'Preguntar'], ['X', 'Escribir'], ['B', 'Volver']];
    },
    onAction(a) {
      if (state === 'escribiendo') {
        if (a === 'mark') { key('del'); return true; }
        if (a === 'music') { key(' '); return true; }
        if (a === 'menu') { submit(); return true; }
      }
      if (a === 'back' && state !== 'inicio') { busy++; state = 'inicio'; err = null; B.play('back'); paint(); return true; }
      if (a === 'mark' && state !== 'pensando') { B.play('accept'); write(); return true; }
      return false;
    },
  });

  // ---------- Pestaña «Preguntar» en la ficha ----------
  const GAME_Q = ['¿Por qué es tan conocido?', 'Recomiéndame juegos parecidos a este', '¿Qué versión es la mejor y por qué?', 'Cuéntame una curiosidad'];
  const tabCache = new Map(); // id del juego → {q, r | pending | error}
  function tabHtml(g) {
    const c = tabCache.get(g.id);
    const picks = c && c.r ? (c.r.juegos || []).map((x) => ({ g: gameById(x.id), why: x.por_que })).filter((x) => x.g && x.g.id !== g.id).slice(0, 6) : [];
    return `<div class="ia-tab">
      <p class="ia-tab-help">Pregúntale a Claude sobre este juego.</p>
      <div class="ia-tab-qs">${GAME_Q.map((q, i) => `<button type="button" class="ia-tq${c && c.q === q ? ' on' : ''}" data-nav data-tq="${i}"><span>✦</span>${esc(q)}</button>`).join('')}</div>
      ${!c ? '' : c.pending ? `<div class="ia-tab-ans"><small>Claude</small><p class="ia-status">${esc(c.status || 'Pensando…')}</p></div>`
        : c.error ? `<div class="ia-tab-ans ia-tab-err"><p>${esc(c.error.message)}</p></div>`
        : `<div class="ia-tab-ans" data-nav><small>Claude · ${cents(c.r.cost || 0)}</small><p>${esc(c.r.texto)}</p>
          ${picks.length ? `<div class="ia-tab-games">${picks.map((x, i) => `<button type="button" class="ia-tg" data-nav data-tg="${i}" title="${esc(x.why)}">${x.g.cover ? `<img src="${esc(x.g.cover)}" alt="">` : ''}<b>${esc(x.g.title)}</b><em>${esc([x.g.year, platName(x.g.platform)].filter(Boolean).join(' · '))}</em></button>`).join('')}</div>` : ''}</div>`}
    </div>`;
  }
  function tabWire(body, g) {
    body.querySelectorAll('[data-tq]').forEach((b) => (b.onclick = () => tabAsk(body, g, GAME_Q[+b.dataset.tq])));
    const c = tabCache.get(g.id);
    body.querySelectorAll('[data-tg]').forEach((b) => (b.onclick = () => {
      const x = (c.r.juegos || []).map((j) => gameById(j.id)).filter((x) => x && x.id !== g.id)[+b.dataset.tg];
      if (x) { B.play('accept'); B.openGame(x); }
    }));
  }
  function tabRepaint(body, g, focusSel) {
    const box = body.querySelector('.ia-tab'); if (!box || !box.isConnected || !B.game || B.game.id !== g.id) return;
    box.outerHTML = tabHtml(g); tabWire(body, g);
    if (focusSel) B.focus(body.querySelector(focusSel));
  }
  async function tabAsk(body, g, q) {
    const c0 = tabCache.get(g.id); if (c0 && c0.pending) return;
    B.play('accept');
    const c = { q, pending: true, status: 'Pensando…' }; tabCache.set(g.id, c);
    const qi = GAME_Q.indexOf(q);
    tabRepaint(body, g, `[data-tq="${qi}"]`);
    const ctx = `Estoy viendo la ficha de «${g.title}» (id ${g.id}, ${platName(g.platform)}${g.year ? ', ' + g.year : ''}). ${q}`;
    const r = await run([], ctx, (b) => { c.status = stepText(b); const st = body.querySelector('.ia-tab .ia-status'); if (st) st.textContent = c.status; });
    c.pending = false;
    if (r.error) c.error = r; else c.r = r;
    tabRepaint(body, g, body.contains(B.focused) ? null : `[data-tq="${qi}"]`);
  }
  B.registerTab({
    id: 'preguntar', label: 'Preguntar',
    show: () => enabled() && hasApi,
    render: (g) => tabHtml(g),
    wire: tabWire,
    hints: [['A', 'Preguntar'], ['LB RB', 'Pestaña'], ['B', 'Volver']],
  });

  // ---------- Ajustes → Asistente de IA ----------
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
    el.innerHTML = `<h1 class="settings-title">Asistente de IA</h1>
      <p class="acc-help">Usa la API de Claude con tu propia clave (la creas en console.anthropic.com → API keys). Va aparte de tu plan de Claude: se paga por uso, unos céntimos por pregunta. La clave se guarda cifrada en este PC.</p>
      <div class="acc-list">${rows.map(([k, l, v]) => `<button type="button" class="setting" data-nav data-ia="${k}"><span class="setting-label">${esc(l)}</span><span class="setting-value">${esc(v)}</span></button>`).join('')}</div>
      <div class="ia-key-edit" hidden><input class="acc-input ia-key-input" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-…"><p class="acc-edit-help">Pega o escribe la clave y pulsa Intro. Esc para cancelar.</p></div>
      <div class="ia-spend"><div><b>${money(sp.dollars)}</b><span>Este mes</span></div><div><b>${sp.questions}</b><span>Preguntas</span></div>${p.limit ? `<div><b>${money(Math.max(0, p.limit - sp.dollars))}</b><span>Te quedan</span></div>` : ''}</div>`;
    const on = (k, fn) => { const b = el.querySelector(`[data-ia="${k}"]`); b.onclick = async () => { B.play('accept'); await fn(); await renderSettings(el); B.focus(el.querySelector(`[data-ia="${k}"]`)); }; };
    on('on', () => { localStorage.setItem(KEY, enabled() ? 'no' : 'si'); B.toast(enabled() ? 'Asistente activado' : 'Asistente apagado'); });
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
    B.registerScreen('asistente-ajustes', { crumb: ['Ajustes', 'Asistente de IA'], render: (el) => { renderSettings(el); }, hints: [['A', 'Cambiar'], ['B', 'Volver']] });
    B.registerSetting({ label: 'Asistente de IA', value: () => (enabled() ? modelOf(prefs().model).name : 'Apagado'), accept: () => B.openScreen('asistente-ajustes') });
  }

  window.Asistente = { enabled, ask: (q) => { conv = []; return ask(q); }, tools: RUN };
})();
