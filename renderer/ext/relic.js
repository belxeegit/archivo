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
  const D = () => window.Diary;
  const diaryOf = (id) => { const d = D(); return (d && d.data && d.data.games && d.data.games[id]) || null; };
  const line = (g) => { const e = diaryOf(g.id); return [g.id, g.title, g.year || '¿?', platName(g.platform), g.genre || '', g.developer || '', g.region || '', (e && e.status) || ''].join(' | '); };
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
      if (a.estado) { const e = diaryOf(g.id), st = (e && e.status) || 'sin_marcar'; if (st !== a.estado) continue; }
      if (words.length) { const hay = norm(`${g.title} ${g.developer} ${g.publisher} ${g.genre}`); if (!words.every((w) => hay.includes(w))) continue; }
      const k = g.platform + '|' + norm(g.title).replace(/\(.*?\)/g, '').trim();
      if (seen.has(k)) continue; seen.add(k); out.push(g);
    }
    out.sort((x, y) => (!!y.cover - !!x.cover) || (x.year || 9999) - (y.year || 9999));
    const lim = Math.max(1, Math.min(+a.limite || 40, 80));
    if (!out.length) return 'No hay juegos así en el archivo. Prueba con menos filtros u otras palabras.';
    return `${out.length} juegos${out.length > lim ? ` (enseño ${lim})` : ''}. Formato: id | título | año | consola | género | desarrolla | región | estado en el diario\n` + out.slice(0, lim).map(line).join('\n');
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
      cur.length && 'Curiosidades del archivo:\n' + cur.map((x) => `- ${x.titulo ? x.titulo + (x.texto ? ': ' + x.texto : '') : x.texto + ' (Wikipedia)'}`).join('\n'),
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
        estado: { type: 'string', enum: ['pendiente', 'jugando', 'jugado', 'abandonado', 'sin_marcar'], description: 'Solo juegos con ese estado en el diario' },
        limite: { type: 'integer', description: 'Máximo de juegos (40 si no se dice, 80 como mucho)' } }, additionalProperties: false } },
    { name: 'ficha_juego', description: 'Datos de un juego del archivo: estudio, música, saga, versiones, descripción y curiosidades.',
      input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false } },
    { name: 'mis_canciones', description: 'Títulos de las canciones de la música de fondo del usuario, numeradas. Solo si pide poner una canción suya.',
      input_schema: { type: 'object', properties: {}, additionalProperties: false } },
    { name: 'mostrar_respuesta',
      description: 'Muestra la respuesta final en la pantalla. Llámala siempre al terminar, una sola vez.',
      input_schema: { type: 'object', additionalProperties: false, required: ['texto', 'juegos', 'seguir'], properties: {
        texto: { type: 'string', description: 'La respuesta, en 1 a 4 frases sencillas' },
        juegos: { type: 'array', description: 'Fichas del archivo que enseñar, en orden (hasta 8). Vacío si no hace falta.',
          items: { type: 'object', additionalProperties: false, required: ['id', 'por_que'], properties: {
            id: { type: 'string', description: 'id exacto de buscar_juegos' }, por_que: { type: 'string', description: '1 o 2 frases: por qué este' } } } },
        seguir: { type: 'array', description: '3 preguntas cortas para seguir (máx. 45 letras cada una)', items: { type: 'string' } },
        acciones: { type: 'array', description: 'Botones que el usuario confirma con A. Nada cambia hasta que los pulsa. Solo si lo pide.',
          items: { type: 'object', additionalProperties: false, required: ['tipo', 'boton'], properties: {
            tipo: { type: 'string', enum: ['diario', 'estanteria', 'abrir', 'musica'] },
            boton: { type: 'string', description: 'Texto corto del botón, p. ej. «Marcar 3 como jugados»' },
            ids: { type: 'array', items: { type: 'string' }, description: 'ids de juegos de buscar_juegos' },
            estado: { type: 'string', enum: ['pendiente', 'jugando', 'jugado', 'abandonado', 'sin_marcar'], description: 'diario' },
            fecha: { type: 'string', description: 'diario: AAAA-MM-DD del estado (si la dice)' },
            nota: { type: 'number', description: 'diario: de 0 a 5, de medio en medio' },
            favorito: { type: 'boolean', description: 'diario' },
            nombre: { type: 'string', description: 'estanteria: nombre (si ya existe, se añaden ahí)' },
            que: { type: 'string', enum: ['ficha', 'manual', 'musica', 'papel'], description: 'abrir: qué pestaña de la ficha (un solo id)' },
            cancion: { type: 'integer', description: 'musica: número de mis_canciones; sin él, la banda sonora del juego de ids' } } } } } } },
  ];
  const RUN = { buscar_juegos: buscar, ficha_juego: ficha,
    mis_canciones: () => { const l = window.Music ? window.Music.songs() : []; return l.length ? l.map((t, i) => `${i} | ${t}`).join('\n') : 'No tiene canciones puestas.'; } };

  async function diaryLines() {
    try {
      const d = await B.store.get('diary');
      const list = Object.entries((d && d.games) || {}).filter(([, e]) => e && e.status).sort((a, b) => String(b[1].date || '').localeCompare(String(a[1].date || ''))).slice(0, 15);
      return list.map(([id, e]) => `- ${id} | ${e.title} | ${platName(e.platform)} | ${e.status}${e.rating ? ` | nota ${e.rating / 2}/5` : ''}${e.favorite ? ' | favorito' : ''}${e.date ? ` | ${e.date}` : ''}`).join('\n');
    } catch (e) { return ''; }
  }
  const shelfLines = () => { const l = B.shelves ? B.shelves.list() : []; return l.length ? 'Sus estanterías: ' + l.map((x) => `«${x.name}» (${x.games.length})`).join(', ') : 'Aún no tiene estanterías.'; };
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
- Puedes proponer acciones (en «acciones» de mostrar_respuesta) cuando Juanjo pida: apuntar en su diario (estado, fecha, nota, favorito), crear una estantería o añadir juegos a una, abrir la ficha / manual / banda sonora / revistas de un juego, o poner música. No cambian nada hasta que él pulsa el botón; dile en el texto qué va a pasar. Busca antes los ids. «Me lo pasé» = jugado. Hoy es ${new Date().toISOString().slice(0, 10)}.
Consolas del archivo (id = nombre, juegos):
${plats().map((p) => `${p.id} = ${p.name} (${count[p.id] || 0})`).join('\n')}
Géneros que usa el archivo: ${Object.entries(genres).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([g]) => g).join('; ')}
${shelfLines()}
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
    if (b.name === 'mis_canciones') return 'Mirando tus canciones';
    return 'Pensando…';
  };

  // ---------- Chat de Relic ----------
  // El icono (renderer/ext/relic.png) se carga como blob: la ventana solo deja mostrar imágenes boxshelf:, data: y blob:.
  let ICON = '';
  // Desde la 2.12.2 el icono es el GIF animado de la estrella (ext/relic.gif); si falta, vuelven los ojitos (ext/relic.png).
  const loadIcon = (f) => fetch(f).then((r) => { if (!r.ok) throw 0; return r.blob(); });
  loadIcon('ext/relic.gif').catch(() => loadIcon('ext/relic.png'))
    .then((b) => { ICON = URL.createObjectURL(b); document.querySelectorAll('img[data-ri]').forEach((i) => (i.src = ICON)); }).catch(() => {});
  const SUGGEST = ['¿Qué RPG de Super Nintendo me recomiendas si me gustó Chrono Trigger?', 'Sorpréndeme con una joya poco conocida', '¿Qué juegos tienen las mejores bandas sonoras?', 'Algo parecido a lo último que he jugado'];
  const OSK = "1234567890qwertyuiopasdfghjklñzxcvbnm¿?.".split('');
  // Mensajes: {who: 'yo'|'relic', text, juegos?, seguir?, cost?, pending?, status?, error?}
  let root = null, log = [], conv = [], typed = '', typing = true, busy = 0;
  const pad = () => !!(navigator.getGamepads && [...navigator.getGamepads()].some(Boolean));
  const hints = () => { if (B.hints && B.screen === 'relic') B.hints(); };
  // ---------- Acciones (botones que se confirman con A) ----------
  const titles = (ids) => { const t = ids.map((id) => gameById(id)).filter(Boolean).map((g) => g.title); return t.length > 4 ? t.slice(0, 3).join(', ') + ` y ${t.length - 3} más` : t.join(', '); };
  const ST = { pendiente: 'pendiente', jugando: 'jugando', jugado: 'jugado', abandonado: 'abandonado', sin_marcar: 'sin marcar' };
  // Deja solo lo que se puede hacer (ids que existen, campos con sentido).
  function cleanActs(list) {
    return (Array.isArray(list) ? list : []).map((a) => {
      if (!a || typeof a !== 'object') return null;
      const ids = [...new Set((Array.isArray(a.ids) ? a.ids : []).filter((id) => gameById(id)))];
      const x = { ...a, ids, boton: String(a.boton || '').slice(0, 60) };
      if (a.tipo === 'diario') return ids.length && (ST[a.estado] || a.nota != null || a.favorito != null || a.fecha) ? x : null;
      if (a.tipo === 'estanteria') return ids.length && String(a.nombre || '').trim() ? { ...x, nombre: String(a.nombre).trim().slice(0, 40) } : null;
      if (a.tipo === 'abrir') return ids.length ? { ...x, ids: ids.slice(0, 1), que: ['ficha', 'manual', 'musica', 'papel'].includes(a.que) ? a.que : 'ficha' } : null;
      if (a.tipo === 'musica') return Number.isInteger(a.cancion) || ids.length ? x : null;
      return null;
    }).filter(Boolean).slice(0, 4);
  }
  function actDetail(a) {
    if (a.tipo === 'diario') return [a.estado && `${ST[a.estado] ? 'Como ' + ST[a.estado] : ''}${a.fecha ? ' el ' + D().fmtDateLong(a.fecha) : ''}`, a.nota != null && `nota ${String(a.nota).replace('.', ',')}/5`, a.favorito != null && (a.favorito ? 'favorito' : 'quitar favorito')].filter(Boolean).join(' · ') + ': ' + titles(a.ids);
    if (a.tipo === 'estanteria') return `«${a.nombre}»: ${titles(a.ids)}`;
    if (a.tipo === 'abrir') return titles(a.ids);
    if (a.tipo === 'musica') return Number.isInteger(a.cancion) ? ((window.Music && window.Music.songs()[a.cancion]) || '') : 'Banda sonora de ' + titles(a.ids);
    return '';
  }
  const okDate = (f) => (/^\d{4}-\d{2}-\d{2}$/.test(f || '') ? f : '');
  // Hace la acción. Devuelve una función para deshacerla (diario y estanterías) o null.
  function doAct(a) {
    if (a.tipo === 'diario') {
      const d = D(); if (!d) { B.toast('El diario no está disponible'); return null; }
      const snap = {};
      for (const id of a.ids) {
        const g = gameById(id), prev = d.data.games[id];
        snap[id] = prev ? JSON.parse(JSON.stringify(prev)) : null;
        const e = d.ensure(g), f = okDate(a.fecha);
        if (a.estado) { const st = a.estado === 'sin_marcar' ? '' : a.estado; if (e.status !== st) d.setStatus(g, st, f); else if (f && st) d.setDate(g, f); }
        else if (f && e.status) d.setDate(g, f);
        if (a.nota != null) { e.rating = Math.max(0, Math.min(10, Math.round(+a.nota * 2) || 0)); if (d.toca) d.toca(e, 'n'); }
        if (a.favorito != null) e.favorite = !!a.favorito;
        d.prune(id);
      }
      d.save(); B.refresh();
      B.toast(`Diario: ${a.ids.length === 1 ? titles(a.ids) : a.ids.length + ' juegos'} apuntado${a.ids.length === 1 ? '' : 's'}`);
      return () => { for (const id of a.ids) { if (snap[id]) d.data.games[id] = snap[id]; else delete d.data.games[id]; } d.save(); B.refresh(); B.toast('Deshecho'); };
    }
    if (a.tipo === 'estanteria') {
      if (!B.shelves) return null;
      const ex = B.shelves.list().find((x) => norm(x.name) === norm(a.nombre));
      if (ex) { const before = B.shelves.addGames(ex.id, a.ids); B.toast(`Añadidos a «${ex.name}»`); return () => { B.shelves.setGames(ex.id, before); B.toast('Deshecho'); }; }
      const id = B.shelves.add(a.nombre, a.ids); B.toast(`Estantería «${a.nombre}» creada · Explorar → Mis estanterías`);
      return () => { B.shelves.remove(id); B.toast('Deshecho'); };
    }
    if (a.tipo === 'abrir') {
      const g = gameById(a.ids[0]);
      B.openGame(g);
      if (a.que !== 'ficha') setTimeout(() => { if (!B.setTab(a.que)) B.toast(`${g.title} no tiene esa pestaña`); }, 60);
      return null;
    }
    if (a.tipo === 'musica') {
      if (Number.isInteger(a.cancion)) { if (!(window.Music && window.Music.playSong(a.cancion))) B.toast('No se pudo poner esa canción'); return null; }
      const g = gameById(a.ids[0]);
      if (!B.playSoundtrack(g)) B.toast(`${g.title} no tiene banda sonora que se pueda poner aquí`);
      return null;
    }
    return null;
  }
  function actsHtml(m, i) {
    return (m.acciones || []).length ? `<div class="rl-acts">${m.acciones.map((a, k) => {
      const done = m.done && m.done[k];
      return `<button type="button" class="rl-act${done ? ' rl-done' : ''}" data-nav data-am="${i}" data-a="${k}"><b>${done ? '✓ Hecho' : esc(a.boton || 'Hacer')}</b><span>${esc(actDetail(a))}</span>${done && m.undo && m.undo[k] ? '<em>A para deshacer</em>' : ''}</button>`;
    }).join('')}</div>` : '';
  }
  function pressAct(mi, k) {
    const m = log[mi], a = m && m.acciones[k]; if (!a) return;
    m.done = m.done || {}; m.undo = m.undo || {};
    if (m.done[k] && m.undo[k]) { B.play('back'); m.undo[k](); m.done[k] = false; m.undo[k] = null; return paint(`[data-am="${mi}"][data-a="${k}"]`); }
    B.play('accept');
    const u = doAct(a);
    if (a.tipo === 'diario' || a.tipo === 'estanteria') { m.done[k] = true; m.undo[k] = u; if (B.screen === 'relic') paint(`[data-am="${mi}"][data-a="${k}"]`); }
    // Si al apuntar en el diario sale un logro, Relic te felicita (sin llamar a la API).
    if (a.tipo === 'diario') setTimeout(() => {
      const fresh = freshAchievements(false);
      if (!fresh.length) return;
      log.push({ who: 'relic', local: true, text: `¡Enhorabuena! Acabas de conseguir ${fresh.length === 1 ? 'el logro' : 'los logros'} ${fresh.map((x) => `«${x.title}»`).join(' y ')}. 🏆` });
      if (B.screen === 'relic') paint(`[data-am="${mi}"][data-a="${k}"]`);
    }, 900);
  }

  // ---------- Saludo (se hace aquí, sin llamar a la API: no gasta nada) ----------
  const SEEN = 'relicario.relic.visto';
  // Logros sin felicitar todavía (la primera vez, solo los de los últimos 3 días). Los apunta como felicitados.
  function freshAchievements(firstTime) {
    const P = window.Profile; if (!P || !P.data) return [];
    let seen = null; try { seen = JSON.parse(localStorage.getItem(SEEN) || 'null'); } catch (e) { seen = null; }
    const recent = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
    const unl = (P.ACHIEVEMENTS || []).filter((a) => P.data.unlocked[a.id]);
    const fresh = unl.filter((a) => (Array.isArray(seen) ? !seen.includes(a.id) : firstTime && String(P.data.unlocked[a.id]) >= recent));
    localStorage.setItem(SEEN, JSON.stringify(unl.map((a) => a.id)));
    return fresh;
  }
  function greeting() {
    const P = window.Profile, d = D(), name = (P && P.data && P.data.name) || '';
    const h = new Date().getHours(), hola = h >= 6 && h < 13 ? 'Buenos días' : h >= 13 && h < 21 ? 'Buenas tardes' : 'Buenas noches';
    const parts = [`${hola}${name ? ', ' + name : ''}.`], acts = [], seguir = [];
    const fresh = freshAchievements(true);
    if (fresh.length) {
      parts.push(`¡Enhorabuena por ${fresh.length === 1 ? 'el logro' : 'los logros'} ${fresh.slice(0, 2).map((a) => `«${a.title}»`).join(' y ')}${fresh.length > 2 ? ` y ${fresh.length - 2} más` : ''}! 🏆`);
    }
    const playing = d && d.data ? Object.entries(d.data.games).filter(([id, e]) => e && e.status === 'jugando' && gameById(id)).sort((x, y) => String(x[1].date).localeCompare(String(y[1].date))) : [];
    if (playing.length) {
      const [id, e] = playing[0], g = gameById(id);
      const days = e.date ? Math.floor((Date.now() - d.parse(e.date).getTime()) / 864e5) : 0;
      parts.push(days >= 21 ? `Tienes ${g.title} a medias desde hace ${days} días. ¿Lo retomas o ya te lo pasaste?` : `¿Qué tal vas con ${g.title}?`);
      acts.push({ tipo: 'diario', boton: 'Ya me lo pasé', ids: [id], estado: 'jugado' }, { tipo: 'abrir', boton: 'Abrir su ficha', ids: [id], que: 'ficha' });
      seguir.push(`Algo parecido a ${g.title}`.slice(0, 45));
    }
    if (parts.length === 1) parts.push('Soy Relic. Pregúntame lo que quieras de tu archivo, o pídeme que apunte juegos en tu diario, que haga una estantería o que ponga música.');
    return { who: 'relic', text: parts.join(' '), acciones: acts, seguir: [...seguir, ...SUGGEST].slice(0, 4), local: true };
  }

  function msgHtml(m, i, last) {
    if (m.who === 'yo') return `<div class="rl-msg rl-yo"><p>${esc(m.text)}</p></div>`;
    const picks = (m.juegos || []).map((x) => ({ g: gameById(x.id), why: x.por_que })).filter((x) => x.g).slice(0, 8);
    return `<div class="rl-msg rl-relic${m.error ? ' rl-error' : ''}"><img class="rl-av${m.pending ? ' rl-pulse' : ''}" src="${ICON}" data-ri alt="">
      <div class="rl-body">${m.pending ? `<p class="rl-status">${esc(m.status || 'Pensando…')}</p>` : `<p>${esc(m.text)}</p>`}
      ${actsHtml(m, i)}
      ${picks.length ? `<div class="rl-games">${picks.map((x, k) => `<button type="button" class="rl-game" data-nav data-m="${i}" data-g="${k}"><span class="rl-cover">${x.g.cover ? `<img src="${esc(x.g.cover)}" alt="">` : `<i>${esc(x.g.title)}</i>`}</span>
        <b>${esc(x.g.title)}</b><em>${esc([x.g.year, platName(x.g.platform)].filter(Boolean).join(' · '))}</em></button>`).join('')}</div>` : ''}
      ${last && (m.seguir || []).length ? `<div class="rl-chips">${m.seguir.slice(0, m.local ? 4 : 3).map((f, k) => `<button type="button" class="rl-chip" data-nav data-f="${k}">${esc(f)}</button>`).join('')}</div>` : ''}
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
    root.querySelectorAll('[data-am]').forEach((b) => (b.onclick = () => pressAct(+b.dataset.am, +b.dataset.a)));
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
    else Object.assign(m, { text: r.texto, juegos: r.juegos, seguir: r.seguir, acciones: cleanActs(r.acciones), cost: r.cost });
    if (B.screen === 'relic') B.play(r.error ? 'back' : 'accept');
    paint();
  }
  B.registerScreen('relic', {
    render: (el) => { root = el; el.classList.add('rl-screen'); typing = true; if (!log.length) log.push(greeting()); paint(); setTimeout(() => { if (B.screen === 'relic') paint(); }, 0); },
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
        if (a === 'back' && log.some((m) => m.who === 'yo')) { typing = false; B.play('back'); paint(); return true; }
      }
      if (!typing && a === 'mark') { typing = true; B.play('accept'); paint(); return true; }
      if (a === 'prev') { busy++; log = [greeting()]; conv = []; typed = ''; typing = true; B.play('back'); paint(); B.toast('Charla nueva'); return true; }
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
    if (on) B.focus(orb); else { orb.classList.remove('focused'); if (B.focused === orb) { B.focus(null); if (B.mosaico) B.mosaico.vuelve(); } }
    if (B.hints) B.hints();
  }
  function openRelic() { orbFocus(false); B.play('accept'); B.openScreen('relic'); }
  B.on('action', (a, scr) => {
    if (scr !== 'platforms' || !enabled() || !hasApi) return false;
    showOrb();
    if (orbOn && B.focused !== orb) orbOn = false; // 3.18.0: el ratón se llevó el foco a otro sitio
    if (!orbOn) { if (a === 'up' && !(B.mosaico && B.mosaico.on && B.mosaico.puedeSubir())) { B.play('move'); orbFocus(true); return true; } return false; }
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
