// relicario — creadores, estudios y sus fotos, desde Wikidata y Wikimedia Commons (proceso principal).
// Wikidata es abierta y de uso libre (CC0); las fotos de Commons llevan licencias libres. Se pide con un User-Agent
// que dice quién llama, como piden ellos.
//   game({title, year, platform}) → el juego en Wikidata: personas (dirige, produce, diseña, guion, música),
//       estudios (desarrolla, distribuye), saga y juego anterior/siguiente.
//   person(qid) → la persona y todos los juegos en los que trabajó (con su papel).
//   studio(name) → un estudio buscado por su nombre (para el logo en la pantalla de Estudios).
//   photo(qid, file, name) → la foto ya en disco: Relicario-datos/fotos-creadores/. Si dejas ahí tu propia foto
//       (<nombre>.jpg, por ejemplo «shigeru-miyamoto.jpg», o <qid>.jpg) manda la tuya.
// Todo se guarda en Relicario-datos/wikidata.json (30 días; lo no encontrado, 7 días).
const fs = require('fs');
const path = require('path');

const WD = process.env.RELICARIO_WD_URL || 'https://www.wikidata.org/w/api.php';
const WDQS = process.env.RELICARIO_WDQS_URL || 'https://query.wikidata.org/sparql';
const COMMONS = process.env.RELICARIO_COMMONS_URL || 'https://commons.wikimedia.org/wiki/Special:FilePath/';

const DAY = 864e5;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
const slug = (s) => norm(s).replace(/\s+/g, '-');

// Consolas en Wikidata (para elegir bien entre juegos con el mismo nombre).
const PLATFORM_QID = {
  nes: 'Q172742', snes: 'Q183259', n64: 'Q184839', gc: 'Q182172', wii: 'Q8079', switch: 'Q19610114', gb: 'Q186437',
  gbc: 'Q203992', gba: 'Q188642', nds: 'Q170323', '3ds': 'Q203597', sms: 'Q209868', md: 'Q10676', saturn: 'Q200912',
  dc: 'Q184198', ps1: 'Q10677', ps2: 'Q10680', ps3: 'Q10683', ps4: 'Q5014725', psp: 'Q170325', xbox: 'Q132020', x360: 'Q48263', neogeo: 'Q64428080',
};
const VIDEO_GAME = new Set(['Q7889', 'Q21125433', 'Q4393107', 'Q865493']); // videojuego, …, remake, compilación
const PEOPLE = { P57: 'director', P162: 'producer', P287: 'designer', P58: 'writer', P86: 'composer' };
const STUDIOS = { P178: 'developer', P123: 'publisher' };

function createWiki({ net, dataDir, version, log }) {
  const UA = `Relicario/${version} (archivo personal de videojuegos; Electron)`;
  const cacheFile = () => path.join(dataDir(), 'wikidata.json');
  const photoDir = () => path.join(dataDir(), 'fotos-creadores');
  let cache = null, dirty = null;
  const load = () => { if (!cache) { try { cache = JSON.parse(fs.readFileSync(cacheFile(), 'utf8')); } catch (e) { cache = {}; } } return cache; };
  const save = () => { clearTimeout(dirty); dirty = setTimeout(() => { try { fs.writeFileSync(cacheFile(), JSON.stringify(cache)); } catch (e) { /* nada */ } }, 800); };
  const cached = (key) => { const c = load()[key]; if (!c) return null; const age = Date.now() - c.at; return age < (c.v ? 30 : 7) * DAY ? c : null; };
  const put = (key, v) => { load()[key] = { at: Date.now(), v }; save(); return v; };

  // Una petición cada 250 ms como mucho (Wikidata pide no saturar).
  let last = 0;
  async function get(url, json = true) {
    const wait = last + 250 - Date.now(); if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const res = await net.fetch(url, { headers: { 'User-Agent': UA, Accept: json ? 'application/json, application/sparql-results+json' : '*/*' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return json ? res.json() : Buffer.from(await res.arrayBuffer());
  }
  const api = (params) => get(WD + '?' + new URLSearchParams({ format: 'json', origin: '*', ...params }));
  async function entities(ids) {
    const out = {};
    for (let i = 0; i < ids.length; i += 50) {
      const r = await api({ action: 'wbgetentities', ids: ids.slice(i, i + 50).join('|'), props: 'labels|descriptions|claims|sitelinks', languages: 'es|en|mul', languagefallback: '1', sitefilter: 'eswiki|enwiki' });
      Object.assign(out, r.entities || {});
    }
    return out;
  }
  const claims = (e, p) => ((e && e.claims && e.claims[p]) || []).filter((c) => c.rank !== 'deprecated').map((c) => c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value).filter(Boolean);
  const ids = (e, p) => claims(e, p).map((v) => v.id).filter(Boolean);
  // Desde 2024 Wikidata guarda muchos nombres (empresas, juegos) solo como «mul» (válido en todos los idiomas).
  const anyOf = (m) => (m ? (m.es || m.en || m.mul || Object.values(m)[0] || {}).value || '' : '');
  const label = (e) => anyOf(e && e.labels);
  const desc = (e) => anyOf(e && e.descriptions);
  const year = (e, p = 'P577') => { const t = claims(e, p).map((v) => v.time).filter(Boolean).sort()[0]; return t ? +t.slice(1, 5) : 0; };
  const wiki = (e) => (e && e.sitelinks && (e.sitelinks.eswiki || e.sitelinks.enwiki)) ? `https://${e.sitelinks.eswiki ? 'es' : 'en'}.wikipedia.org/wiki/${encodeURIComponent((e.sitelinks.eswiki || e.sitelinks.enwiki).title.replace(/ /g, '_'))}` : '';
  const brief = (qid, e) => ({ qid, name: label(e), desc: desc(e), image: (claims(e, 'P18')[0] || ''), logo: (claims(e, 'P154')[0] || ''),
    born: year(e, 'P569'), founded: year(e, 'P571'), wiki: wiki(e) });

  async function search(text, lang = 'en') {
    const r = await api({ action: 'wbsearchentities', search: text, language: lang, uselang: lang, type: 'item', limit: '12' });
    // También el texto con el que coincidió (puede ser un alias: «Nintendo EAD», «Zelda: OoT»…).
    const hits = (r.search || []); hits.forEach((x) => { matched[x.id] = (matched[x.id] || []).concat(x.match && x.match.text ? [x.match.text] : []); });
    return hits.map((s) => s.id);
  }
  const matched = {};
  // ¿«b» es «a» con algo más? Si lo que sobra es un número (secuela: «Mario Party 2», «… II»), NO es el mismo juego.
  const extends_ = (a, b) => { if (!a || !b || a === b || !b.startsWith(a + ' ')) return false; return !/^(\d+|[ivx]+)\b/.test(b.slice(a.length + 1)); };
  // Estudios: «Eurocom Entertainment Software» = «Eurocom»; «Konami Computer Entertainment Tokyo» = «Konami».
  const GENERIC = new Set(['entertainment', 'software', 'games', 'game', 'studio', 'studios', 'interactive', 'digital', 'productions', 'co', 'inc', 'ltd', 'corporation', 'corp', 'company', 'japan', 'america', 'europe', 'of', 'and', 'the', 'computer', 'media', 'group', 'division', 'team', 'development', 'design']);
  const core = (n) => n.split(' ').filter((w) => w.length > 1 && !GENERIC.has(w));
  const sameStudio = (a, b) => { if (!a || !b) return false; if (a === b || a.startsWith(b + ' ') || b.startsWith(a + ' ')) return true; const x = core(a), y = core(b); return !!x.length && !!y.length && x[0] === y[0]; };
  // Variantes del título: «The Legend of Zelda - Ocarina of Time» → «The Legend of Zelda: Ocarina of Time».
  const variants = (t) => {
    const c = String(t || '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s+/g, ' ').trim();
    return [...new Set([c.replace(/\s+-\s+/g, ': '), c, c.split(/\s+-\s+|:\s+/)[0]])].filter(Boolean);
  };

  async function game(g) {
    const key = 'g3:' + norm(g.title) + '|' + (g.platform || '') + '|' + (g.year || '');
    const c = cached(key); if (c) return c.v;
    let best = null, bestScore = -1, all = {};
    const cands = [];
    for (const v of variants(g.title).slice(0, 2)) {
      const found = await search(v);
      if (!found.length) continue;
      const es = await entities(found); Object.assign(all, es);
      for (const id of found) {
        const e = es[id]; if (!e) continue;
        if (!ids(e, 'P31').some((x) => VIDEO_GAME.has(x))) continue;
        const names = [...Object.values(e.labels || {}).map((l) => l.value), ...(matched[id] || [])].map(norm);
        const nv = norm(v);
        const s0 = names.includes(nv) ? 10 : names.some((n) => extends_(nv, n) || extends_(n, nv)) ? 4 : 0;
        let s = s0;
        const pls = ids(e, 'P400');
        let pl = '?';
        if (PLATFORM_QID[g.platform] && pls.includes(PLATFORM_QID[g.platform])) { s += 6; pl = 'yes'; }
        else if (PLATFORM_QID[g.platform] && pls.length) { s -= 4; pl = 'no'; } // es de otras consolas (p. ej. el remake)
        const y = year(e); if (g.year && y) s += y === +g.year ? 3 : Math.abs(y - g.year) <= 1 ? 2 : Math.abs(y - g.year) > 3 ? -6 : 0;
        if (!cands.some((c) => c.id === id)) cands.push({ id, s, pl, hit: null, named: s0 > 0 });
      }
      // Se comprueba con el estudio que trae el archivo (desarrolla/distribuye): si coincide, es ese juego.
      cands.sort((a, b) => b.s - a.s);
      const top = cands.slice(0, 4);
      const studioIds = [...new Set(top.flatMap((c) => [...ids(all[c.id], 'P178'), ...ids(all[c.id], 'P123')]))];
      const known = [g.developer, g.publisher].join(' / ').split(/\s*(?:\/|,|;| & )\s*/).map(norm).filter(Boolean);
      if (studioIds.length && known.length) {
        const st = await entities(studioIds);
        for (const c of top) {
          if (c.checked) continue; c.checked = true;
          const mine = [...ids(all[c.id], 'P178'), ...ids(all[c.id], 'P123')].map((q) => norm(label(st[q]))).filter(Boolean);
          if (!mine.length) continue;
          const hit = mine.some((m) => known.some((k) => sameStudio(k, m)));
          c.hit = hit; c.s += hit ? 6 : -3;
        }
      }
      // Solo vale si el nombre coincide y, si Wikidata dice que es de otras consolas, el estudio lo confirma.
      for (const c of cands) if (c.named && c.s > bestScore && (c.pl !== 'no' || c.hit)) { best = c.id; bestScore = c.s; }
      if (bestScore >= 16) break;
    }
    if (!best || bestScore < 8) return put(key, null);
    const e = all[best];
    const roles = new Map();
    const add = (qid, role, kind) => { const r = roles.get(qid) || { kind, roles: [] }; if (!r.roles.includes(role)) r.roles.push(role); roles.set(qid, r); };
    for (const [p, role] of Object.entries(PEOPLE)) for (const q of ids(e, p)) add(q, role, 'person');
    for (const [p, role] of Object.entries(STUDIOS)) for (const q of ids(e, p)) add(q, role, 'studio');
    const links = { series: ids(e, 'P179'), follows: ids(e, 'P155'), followedBy: ids(e, 'P156') };
    const rel = await entities([...new Set([...roles.keys(), ...links.series, ...links.follows, ...links.followedBy])]);
    const people = [], studios = [];
    for (const [q, r] of roles) {
      const x = rel[q]; if (!x) continue;
      // Algunos juegos ponen un estudio como «director»: si no es una persona (P31 = humano), va con los estudios.
      const human = ids(x, 'P31').includes('Q5');
      (r.kind === 'person' && human ? people : studios).push({ ...brief(q, x), roles: r.roles });
    }
    const named = (list) => list.map((q) => ({ qid: q, name: label(rel[q]) })).filter((x) => x.name);
    return put(key, { qid: best, title: label(e), year: year(e), wiki: wiki(e), people, studios,
      series: named(links.series), follows: named(links.follows), followedBy: named(links.followedBy) });
  }

  // La persona (o el estudio) y todos sus juegos, con una consulta SPARQL.
  async function person(qid) {
    if (!/^Q\d+$/.test(qid)) throw new Error('qid no válido');
    const key = 'p2:' + qid;
    const c = cached(key); if (c) return c.v;
    const es = await entities([qid]);
    const me = brief(qid, es[qid]);
    const props = Object.keys(PEOPLE).map((p) => 'wdt:' + p).join(' ');
    const q = `SELECT ?g ?en ?es ?prop (MIN(?d) AS ?date) (GROUP_CONCAT(DISTINCT ?pl; separator="|") AS ?pls) WHERE {
      VALUES ?prop { ${props} wdt:P178 wdt:P123 }
      ?g ?prop wd:${qid} . ?g wdt:P31 ?t . VALUES ?t { wd:Q7889 wd:Q21125433 wd:Q4393107 wd:Q865493 }
      OPTIONAL { ?g wdt:P577 ?d } OPTIONAL { ?g wdt:P400 ?pl }
      OPTIONAL { ?g rdfs:label ?en FILTER(LANG(?en) = "en") } OPTIONAL { ?g rdfs:label ?es FILTER(LANG(?es) = "es") }
      OPTIONAL { ?g rdfs:label ?mul FILTER(LANG(?mul) = "mul") }
    } GROUP BY ?g ?en ?es ?mul ?prop LIMIT 3000`;
    const r = await get(WDQS + '?' + new URLSearchParams({ query: q, format: 'json' }));
    const P = Object.fromEntries([...Object.entries(PEOPLE), ...Object.entries(STUDIOS)]);
    const QP = Object.fromEntries(Object.entries(PLATFORM_QID).map(([k, v]) => [v, k]));
    const works = new Map();
    for (const b of (r.results && r.results.bindings) || []) {
      const g = b.g.value.split('/').pop();
      const w = works.get(g) || { qid: g, title: (b.en || b.mul || b.es || {}).value || '', alt: (b.es || {}).value || '', year: b.date ? +b.date.value.slice(0, 4) : 0,
        platforms: ((b.pls || {}).value || '').split('|').map((u) => QP[u.split('/').pop()]).filter(Boolean), roles: [] };
      const role = P[b.prop.value.split('/').pop()];
      if (role && !w.roles.includes(role)) w.roles.push(role);
      works.set(g, w);
    }
    return put(key, { ...me, works: [...works.values()].filter((w) => w.title) });
  }

  // Estudio por su nombre: el primero que sea una empresa (o tenga logo) y hable de videojuegos.
  async function studio(name) {
    const key = 's3:' + norm(name);
    const c = cached(key); if (c) return c.v;
    const clean = String(name || '').replace(/[?？�]+/g, ' ').replace(/\b(co|corp|corporation|inc|ltd|limited|llc|k\.?k|gmbh|s\.?a|plc)\b\.?,?/gi, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return put(key, null);
    const found = await search(clean);
    if (!found.length) return put(key, null);
    const es = await entities(found.slice(0, 8));
    for (const id of found.slice(0, 8)) {
      const e = es[id]; if (!e) continue;
      const d = norm((e.descriptions && ((e.descriptions.en || {}).value || '') + ' ' + ((e.descriptions.es || {}).value || '')) || '');
      const names = [...Object.values(e.labels || {}).map((l) => l.value), ...(matched[id] || [])].map(norm);
      if (!names.some((n) => n === norm(clean) || n.startsWith(norm(clean) + ' '))) continue;
      if (!/video ?game|videojuego|game|juego|company|empresa|developer|publisher|desarroll|distribu|studio|estudio/.test(d) && !claims(e, 'P154').length) continue;
      if (ids(e, 'P31').includes('Q5')) continue;
      return put(key, brief(id, e));
    }
    return put(key, null);
  }

  // Foto: la tuya si la hay; si no, la de Commons (una vez, a 640 px).
  const exts = ['.jpg', '.jpeg', '.png', '.webp'];
  const own = (base) => exts.map((x) => path.join(photoDir(), base + x)).find((f) => fs.existsSync(f));
  const failed = new Set();
  async function photo(qid, file, name) {
    const mine = (name && own(slug(name))) || (qid && own(String(qid)));
    if (mine) return mine;
    if (!file || !qid || failed.has(qid)) return '';
    const dest = path.join(photoDir(), '.wiki', qid + (/\.svg$/i.test(file) ? '.png' : path.extname(file).toLowerCase().replace('.jpeg', '.jpg') || '.jpg'));
    if (fs.existsSync(dest)) return dest;
    try {
      const buf = await get(COMMONS + encodeURIComponent(file.replace(/ /g, '_')) + '?width=640', false);
      if (buf.length < 500) throw new Error('archivo demasiado pequeño');
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest + '.part', buf); fs.renameSync(dest + '.part', dest);
      return dest;
    } catch (e) { failed.add(qid); log('Foto de', name || qid, 'no descargada:', e.message); return ''; }
  }

  return { game, person, studio, photo, photoDir };
}

module.exports = { createWiki, norm };
