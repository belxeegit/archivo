// relicario 2.10.0 — Más IGDB en la ficha: clasificación por edades (PEGI, ESRB, CERO…), ilustraciones oficiales en
// alta, capturas y tráilers. Se piden al abrir la ficha (igdb.js extras(), caché en Relicario-datos/igdb-extras.json)
// y se SUMAN a lo que ya hay: el arte entra en la pestaña Arte con la etiqueta «IGDB» (sin repetir imágenes que ya
// estén) y los tráilers se añaden a la pestaña Tráilers (sin repetir vídeos de YouTube). Sin claves de IGDB no sale nada
// nuevo y todo sigue como antes.
// Dónde va cada cosa se elige en Ajustes → Pantalla (config.ui): igdbEdad 'notas' | 'caratula' | 'datos',
// igdbArte 'arriba' | 'mezcla', igdbTrailers 'miniaturas' | 'lista'. De serie, la primera de cada una.
(() => {
  const B = window.Boxshelf, api = window.boxshelf;
  if (!B || !api || !api.igdbExtras) return;
  const esc = (s) => B.esc(s);
  const ui = () => { try { return B.config.ui || {}; } catch (e) { return {}; } };
  const opt = (k, def) => ui()[k] || def;
  const mem = new Map(); // id del juego → datos de IGDB (o null) en esta sesión
  const arg = (g) => ({ id: g.id, title: g.title, platform: g.platform, igdbId: (g.igdb && g.igdb.id) || 0 });
  const ytId = (u) => { const m = /(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/)([\w-]{6,})/.exec(String(u || '')); return m ? m[1] : ''; };

  // ---------- Edades ----------
  const ORDER = ['PEGI', 'ESRB', 'USK', 'CERO', 'ACB', 'ClassInd', 'GRAC'];
  const DESC = { // descriptores más comunes, en español
    violence: 'Violencia', 'animated violence': 'Violencia animada', 'cartoon violence': 'Violencia de dibujos', 'fantasy violence': 'Violencia fantástica',
    'mild violence': 'Violencia leve', 'mild fantasy violence': 'Violencia fantástica leve', 'intense violence': 'Violencia intensa', blood: 'Sangre',
    'blood and gore': 'Sangre y vísceras', 'animated blood': 'Sangre animada', 'mild blood': 'Sangre leve', 'bad language': 'Lenguaje soez', language: 'Lenguaje',
    'mild language': 'Lenguaje leve', 'strong language': 'Lenguaje fuerte', fear: 'Miedo', horror: 'Terror', 'sexual content': 'Contenido sexual',
    'sexual themes': 'Temas sexuales', 'suggestive themes': 'Temas sugerentes', 'partial nudity': 'Desnudo parcial', nudity: 'Desnudos', drugs: 'Drogas',
    'use of drugs': 'Consumo de drogas', 'use of alcohol': 'Alcohol', 'alcohol reference': 'Referencias al alcohol', 'use of tobacco': 'Tabaco',
    gambling: 'Juego de azar', 'simulated gambling': 'Apuestas simuladas', discrimination: 'Discriminación', 'crude humor': 'Humor grosero',
    'comic mischief': 'Travesuras cómicas', 'in-game purchases': 'Compras en el juego', 'users interact': 'Los jugadores interactúan',
    'online interactions not rated by the esrb': 'Juego en línea sin clasificar',
  };
  const tr = (d) => DESC[String(d).toLowerCase().replace(/^(pegi|esrb|usk|cero|acb)[_ ]*/i, '').trim()] || d;
  const tone = (a) => {
    const r = String(a.rating).toUpperCase(), n = parseInt(r, 10);
    if (a.org === 'PEGI' || a.org === 'USK') return n >= 18 ? 'red' : n >= 12 ? 'amber' : 'green';
    if (a.org === 'ESRB') return ['M', 'AO'].includes(r) ? 'red' : ['T', 'E10+'].includes(r) ? 'amber' : r === 'RP' ? 'grey' : 'green';
    if (a.org === 'CERO') return ['D', 'Z'].includes(r) ? 'red' : ['B', 'C'].includes(r) ? 'amber' : 'green';
    return n >= 16 || /R18|MA15|18/.test(r) ? 'red' : n >= 12 || /^M$|PG/.test(r) ? 'amber' : 'green';
  };
  const ESRB_NAME = { EC: 'Primera infancia', E: 'Todos', 'E10+': 'Mayores de 10', T: 'Adolescentes', M: 'Mayores de 17', AO: 'Solo adultos', RP: 'Pendiente' };
  const sorted = (d) => (d && d.ages ? [...d.ages].sort((a, b) => (ORDER.indexOf(a.org) + 99) % 99 - (ORDER.indexOf(b.org) + 99) % 99) : []);
  const seal = (a, big) => `<span class="igx-seal ${tone(a)}${big ? ' big' : ''}" title="${esc(a.org + ' ' + a.rating)}"><b>${esc(a.rating)}</b><small>${esc(a.org)}</small></span>`;
  const descOf = (ages) => [...new Set(ages.flatMap((a) => a.desc.map(tr)))].slice(0, 6);

  function paintAges(g) {
    document.querySelectorAll('.igx-ages, .igx-cover-ages, .igx-meta').forEach((el) => el.remove());
    const d = mem.get(g.id), ages = sorted(d);
    if (!ages.length || B.game !== g) return;
    const where = opt('igdbEdad', 'notas');
    if (where === 'caratula') {
      const art = document.querySelector('.fe-art') || document.querySelector('#detail-cover');
      if (!art) return;
      const el = document.createElement('div');
      el.className = 'igx-cover-ages';
      el.innerHTML = ages.slice(0, 2).map((a) => seal(a, true)).join('');
      art.appendChild(el);
      return;
    }
    const body = document.querySelector('#tab-body');
    if (!body || B.tab !== 'info') return;
    if (where === 'datos') {
      const dl = body.querySelector('.info-meta');
      if (!dl) return;
      const el = document.createElement('div');
      el.className = 'igx-meta';
      const dsc = descOf(ages);
      el.innerHTML = `<dt>Edad</dt><dd><span class="igx-seals">${ages.map((a) => seal(a)).join('')}</span>${dsc.length ? `<span class="igx-desc">${esc(dsc.join(' · '))}</span>` : ''}</dd>`;
      dl.insertBefore(el, dl.children[1] || null); // detrás del año
      return;
    }
    // 'notas': en la fila de chips de arriba del Info, junto a la crítica y la duración
    const box = body.querySelector('.nq-box');
    const el = document.createElement('div');
    el.className = 'igx-ages';
    const main = ages[0], dsc = descOf([main]);
    el.innerHTML = `${ages.slice(0, 3).map((a) => seal(a)).join('')}<span class="igx-ages-txt">${esc(main.org === 'ESRB' ? ESRB_NAME[main.rating] || '' : /^\d+$/.test(main.rating) ? `Mayores de ${main.rating} años` : '')}${dsc.length ? `<small>${esc(dsc.join(' · '))}</small>` : ''}</span>`;
    if (box) box.insertBefore(el, box.firstChild); else body.insertBefore(el, body.firstChild);
  }

  // ---------- Arte y tráilers: se suman al juego ----------
  function mergeInto(g, d) {
    if (!d || g._igx) return false;
    g._igx = true;
    g.art = g.art || [];
    const has = new Set(g.art.map((a) => a.src));
    for (const a of d.artworks || []) if (!has.has(a.src)) { has.add(a.src); g.art.push({ type: 'artwork', src: a.src, label: 'IGDB', igdb: true }); }
    for (const s of d.screenshots || []) if (!has.has(s)) { has.add(s); g.art.push({ type: 'screenshot', src: s, label: 'IGDB', igdb: true, hd: true }); }
    g.trailers = g.trailers || [];
    const before = g.trailers.length, ids = new Set(g.trailers.map((t) => ytId(t.url)).filter(Boolean));
    for (const v of d.videos || []) if (!ids.has(v.id)) { ids.add(v.id); g.trailers.push({ url: 'https://www.youtube.com/watch?v=' + v.id, title: v.name || 'Tráiler', source: 'IGDB' }); }
    return before === 0 && g.trailers.length > 0 && !g.video; // la pestaña Tráilers aparece ahora
  }

  // Arte: con «arriba», las ilustraciones oficiales salen grandes encima de la cuadrícula (y no se repiten en ella).
  function paintArt(g) {
    const body = document.querySelector('#tab-body');
    if (!body || B.tab !== 'arte' || B.game !== g) return;
    body.querySelectorAll('.art-item[data-type="screenshot"]').forEach((el) => {
      const a = B.artOf(g)[+el.dataset.i];
      if (a && a.label === 'IGDB') el.classList.add('igx-hd'); // capturas en alta: sin pixelar
    });
    if (opt('igdbArte', 'arriba') !== 'arriba' || body.querySelector('.igx-official')) return;
    const all = B.artOf(g), off = all.map((a, i) => ({ a, i })).filter((x) => ['artwork', 'fanart'].includes(x.a.type) && x.a.label === 'IGDB');
    if (!off.length) return;
    off.forEach((x) => { const el = body.querySelector(`.art-item[data-i="${x.i}"]`); if (el) el.remove(); });
    const sec = document.createElement('section');
    sec.className = 'igx-official';
    sec.innerHTML = `<h3 class="igx-h">Ilustraciones oficiales <small>IGDB</small></h3>
      <div class="igx-official-grid">${off.map((x) => `<figure class="igx-big" data-nav data-src="${esc(x.a.src)}"><img src="${esc(x.a.src)}" alt="" loading="lazy"></figure>`).join('')}</div>
      ${body.querySelector('.art-item') ? '<h3 class="igx-h">Todo el arte</h3>' : ''}`;
    sec.querySelectorAll('.igx-big').forEach((el) => (el.onclick = () => B.openArt(el.dataset.src)));
    body.insertBefore(sec, body.firstChild);
    fadeIn(sec);
    B.focus(sec.querySelector('.igx-big'));
  }

  // Tráilers: con «miniaturas», cada tráiler de YouTube es una tarjeta con su imagen (los botones de siempre se quedan
  // debajo, escondidos, y la tarjeta los pulsa: así funcionan igual que antes).
  function paintTrailers(g) {
    const body = document.querySelector('#tab-body');
    if (!body || B.tab !== 'trailer' || B.game !== g) return;
    const list = body.querySelector('.trailer-list');
    if (!list || opt('igdbTrailers', 'miniaturas') !== 'miniaturas' || body.querySelector('.igx-yt')) return;
    const grid = document.createElement('div');
    grid.className = 'igx-yt';
    grid.innerHTML = g.trailers.map((t, i) => {
      const id = ytId(t.url);
      return `<button type="button" class="igx-yt-card" data-nav data-i="${i}"><span class="igx-yt-img">${id ? `<img src="https://i.ytimg.com/vi/${esc(id)}/hqdefault.jpg" alt="" loading="lazy">` : ''}<i>▶</i></span>
        <span class="igx-yt-t">${esc(t.title || 'Tráiler')}</span>${t.source ? `<small>${esc(t.source)}</small>` : ''}</button>`;
    }).join('');
    grid.querySelectorAll('.igx-yt-card').forEach((c) => (c.onclick = () => { const b = list.querySelector(`.trailer-btn[data-i="${c.dataset.i}"]`); if (b) b.click(); }));
    list.style.display = 'none';
    const hint = body.querySelector('.trailer-hint'); if (hint) hint.style.display = 'none';
    list.querySelectorAll('[data-nav]').forEach((b) => b.removeAttribute('data-nav'));
    list.before(grid);
    fadeIn(grid);
    if (!body.querySelector('video')) B.focus(grid.querySelector('.igx-yt-card'));
  }

  // Un poco después, para que la fila de notas (notas.js) ya esté puesta.
  const fadeIn = (root) => root.querySelectorAll('img').forEach((im) => { const f = () => im.classList.add('ld'); if (im.complete && im.naturalWidth) f(); else im.addEventListener('load', f, { once: true }); });
  function paint(g) { setTimeout(() => { if (B.game === g) { paintAges(g); paintArt(g); paintTrailers(g); } }, 0); }

  async function load(g) {
    if (!g || mem.has(g.id)) { if (g && mem.get(g.id)) { mergeInto(g, mem.get(g.id)); paint(g); } return; }
    mem.set(g.id, null);
    const r = await api.igdbExtras(arg(g)).catch(() => null);
    if (!(r && r.ok)) { mem.delete(g.id); return; } // sin claves o con fallo: se vuelve a intentar la próxima vez
    if (!r.data) return;
    mem.set(g.id, r.data);
    const newTab = mergeInto(g, r.data);
    if (B.game !== g || B.screen !== 'detail') return;
    if (newTab || ['arte', 'trailer'].includes(B.tab)) B.refresh(); // que salga la pestaña Tráilers y el arte nuevo
    paint(g);
  }

  // 5.10.0: las ilustraciones apaisadas de un juego, sin abrir su ficha ni tocar su arte (el menú de Mi perfil, yo.js).
  window.RelicarioIgdb = {
    async ilustraciones(g) {
      let d = mem.get(g.id);
      if (!d) { const r = await api.igdbExtras(arg(g)).catch(() => null); d = r && r.ok ? r.data : null; }
      return ((d && d.artworks) || []).filter((a) => !a.w || (a.w >= 1200 && a.w > a.h * 1.25)).map((a) => a.src);
    },
  };

  // ---------- Ajustes ----------
  const SETTINGS = [
    ['igdbEdad', 'Edad (IGDB) en la ficha', [['notas', 'Junto a las notas'], ['caratula', 'Sobre la carátula'], ['datos', 'En los datos']]],
    ['igdbArte', 'Ilustraciones de IGDB', [['arriba', 'Grandes arriba'], ['mezcla', 'Con el resto del arte']]],
    ['igdbTrailers', 'Tráilers en la ficha', [['miniaturas', 'Con miniatura'], ['lista', 'En lista']]],
  ];
  for (const [key, label, opts] of SETTINGS) B.registerSetting({
    label, section: 'pantalla',
    value: () => (opts.find((o) => o[0] === opt(key, opts[0][0])) || opts[0])[1],
    change: (d) => {
      const i = Math.max(0, opts.findIndex((o) => o[0] === opt(key, opts[0][0])));
      B.config.ui[key] = opts[(i + d + opts.length) % opts.length][0];
    },
  });

  B.on('game-open', (g) => load(g));
  B.on('tab', (id, g) => { if (g) paint(g); });
  B.on('version', (v, g) => { if (g) paint(g); });
  B.on('igdb-keys', () => { for (const [k, v] of mem) if (!v) mem.delete(k); });
})();
