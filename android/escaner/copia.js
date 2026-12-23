// relicario escáner (1.5) — «copia ligera»: una versión pequeña del archivo guardada en el móvil, para ver las fichas
// y reconocer cajas sin el PC y sin internet. La prepara el PC (copia.js en la raíz del proyecto) por consola:
//   <consola>.json.gz (datos), <consola>.pack (carátulas y capturas en JPEG pequeño), <consola>.huellas (para reconocer).
// Java (RelicarioCopia) los baja a la memoria de la app y los sirve en /copia/… (las imágenes, en /copia/img/<consola>/<desde>/<largo>).
// Aquí está la parte sin pantallas: qué hay en el móvil, leer los datos, bajar/borrar y reconocer (en un Worker).
(function () {
  'use strict';
  const J = window.RelicarioCopia || null;
  const KEY = 'rel.copia';
  const readMeta = () => { try { return JSON.parse(localStorage.getItem(KEY)) || { plats: {} }; } catch (e) { return { plats: {} }; } };
  let meta = readMeta();
  const saveMeta = () => localStorage.setItem(KEY, JSON.stringify(meta));

  // ---------- Qué hay en el móvil ----------
  function plats() {
    // Solo las que tienen los tres archivos (por si se borró algo a mano o falló una bajada)
    const have = new Set();
    if (J) { try { for (const [n] of JSON.parse(J.files())) have.add(n); } catch (e) { /* nada */ } }
    return Object.entries(meta.plats).filter(([id]) => !J || ['.json.gz', '.pack', '.huellas'].every((x) => have.has(id + x)))
      .map(([id, p]) => ({ id, ...p })).sort((a, b) => a.name.localeCompare(b.name));
  }
  const has = () => plats().length > 0;
  const totals = () => plats().reduce((t, p) => ({ plats: t.plats + 1, games: t.games + (p.count || 0), size: t.size + (p.size || 0) }), { plats: 0, games: 0, size: 0 });

  async function gunzip(url) {
    const r = await fetch(url, { cache: 'no-store' });
    if (!r.ok) throw new Error('no está ' + url);
    return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }

  // ---------- Datos de los juegos ----------
  let data = null, loading = null;
  // Con la revisión en la dirección: si la copia cambia, el móvil no enseña una imagen vieja guardada
  const img = (p, e, rev) => (e ? `/copia/img/${encodeURIComponent(p)}/${e[1]}/${e[2]}?r=${encodeURIComponent(rev || '')}` : '');
  function load() {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    loading = (async () => {
      const byId = new Map(), list = [];
      for (const p of plats()) {
        try {
          const j = JSON.parse(new TextDecoder().decode(await gunzip(`/copia/${p.id}.json.gz`)));
          for (const g of j.games || []) {
            g.p = p.id; g.pn = (j.platform && j.platform.name) || p.name;
            g.cover = img(p.id, g.c, p.rev);
            g.art = [g.c ? { type: 'box_front', src: g.cover } : null, ...(g.a || []).map((a) => ({ type: a[0], src: img(p.id, a, p.rev) }))].filter(Boolean);
            byId.set(g.id, g); list.push(g);
          }
        } catch (e) { console.log('copia: no se pudo leer', p.id, e.message); }
      }
      data = { byId, list };
      loading = null;
      return data;
    })();
    return loading;
  }
  const game = (id) => (data ? data.byId.get(String(id)) || null : null);
  const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  function search(q, max = 60) {
    if (!data) return [];
    const w = norm(q).replace(/[^a-z0-9ñ ]+/g, ' ').split(/\s+/).filter(Boolean);
    if (!w.length) return [];
    const out = [];
    for (const g of data.list) {
      const t = norm(g.t).replace(/[^a-z0-9ñ ]+/g, ' ');
      if (w.every((x) => t.includes(x))) { out.push(g); if (out.length >= max) break; }
    }
    return out;
  }
  // Juegos de la misma saga (por la saga del archivo o, si no tiene, por el título), en las consolas que tienes.
  function saga(g) {
    if (!data || !g) return [];
    const fr = g.fr ? norm(g.fr) : '';
    return data.list.filter((x) => x !== g && ((fr && x.fr && norm(x.fr) === fr) || (g.sg && x.sg === g.sg)))
      .sort((a, b) => (a.y || 9999) - (b.y || 9999) || a.t.localeCompare(b.t)).slice(0, 60);
  }

  // ---------- Reconocer la caja en el propio móvil ----------
  const WORKER = `
let idx = null;
onmessage = (e) => {
  const m = e.data;
  if (m.load) {
    idx = Huella.createIndex();
    for (const buf of m.load) {
      const u = new Uint8Array(buf);
      if (new TextDecoder().decode(u.subarray(0, 6)) !== 'RELH1\\n') continue;
      const n = new DataView(buf).getUint32(6, true), head = JSON.parse(new TextDecoder().decode(u.subarray(10, 10 + n)));
      const body = new Int8Array(buf, 10 + n, head.count * Huella.D);
      for (let i = 0; i < head.count; i++) idx.add(head.keys[i], body.subarray(i * Huella.D, (i + 1) * Huella.D), head.ar[i]);
    }
    postMessage({ id: m.id, size: idx.size });
  }
  if (m.search) {
    const r = idx ? idx.search(m.search, { top: 3, keyOf: (k) => k.split('|')[0] }) : [];
    postMessage({ id: m.id, results: r.map((x) => ({ key: x.key, score: x.score })) });
  }
};`;
  let worker = null, workerSig = '', workerReady = null, wseq = 0;
  const waits = new Map();
  function ask(msg, transfer) {
    const id = ++wseq;
    return new Promise((res) => { waits.set(id, res); worker.postMessage({ ...msg, id }, transfer || []); });
  }
  function ensureWorker() {
    const sig = plats().map((p) => p.id + ':' + p.rev).join(',');
    if (worker && sig === workerSig) return workerReady;
    if (worker) { worker.terminate(); for (const r of waits.values()) r({ results: [] }); waits.clear(); } // lo pendiente no se queda colgado
    workerSig = sig;
    workerReady = (async () => {
      const code = await (await fetch('huella.js')).text();
      worker = new Worker(URL.createObjectURL(new Blob([code, '\n', WORKER], { type: 'text/javascript' })));
      worker.onmessage = (e) => { const r = waits.get(e.data.id); if (r) { waits.delete(e.data.id); r(e.data); } };
      const bufs = [];
      for (const p of plats()) { try { bufs.push(await gunzip(`/copia/${p.id}.huellas`)); } catch (e) { /* esa no */ } }
      return ask({ load: bufs }, bufs);
    })();
    return workerReady;
  }
  // canvas → [{ id, version, title, platform, year, region, score, thumb, local: true }]
  async function recognize(canvas) {
    await Promise.all([ensureWorker(), load()]);
    const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const r = await ask({ search: { width: d.width, height: d.height, data: d.data } });
    return (r.results || []).map((x) => {
      const [id, vid] = x.key.split('|'), g = game(id); if (!g) return null;
      const v = (g.v || []).find((a) => a[0] === vid);
      return { id, version: vid || '', title: g.t, platform: g.pn, year: g.y || '', region: (v && v[2]) || g.reg || '', score: x.score, thumb: g.cover, local: true };
    }).filter(Boolean);
  }

  // ---------- Bajar del PC y borrar ----------
  const dls = new Map(); let dseq = 0;
  window.__dlProgress = (id, n, total) => { const d = dls.get(id); if (d && d.progress) d.progress(n, total); };
  window.__dlDone = (id, ok, n) => { const d = dls.get(id); if (d) { dls.delete(id); d.done(!!ok, n); } };
  function downloadFile(url, headers, name, progress) {
    const id = 'd' + (++dseq);
    return new Promise((done) => { dls.set(id, { progress, done }); J.download(id, url, JSON.stringify(headers), name); });
  }
  // Baja una consola ya preparada en el PC. info: la de GET /copia (con built.rev/files). onBytes(n): bytes de esta consola.
  async function fetchPlatform(host, token, info, onBytes) {
    if (!J) throw new Error('Solo en la app del móvil');
    const files = info.built.files || {};
    let base = 0;
    for (const [ext, k] of [['.json.gz', 'json'], ['.huellas', 'huellas'], ['.pack', 'pack']]) {
      const ok = await downloadFile(`http://${host}/copia/${encodeURIComponent(info.id)}${ext}`, { 'X-Relicario-Token': token }, info.id + ext + '.new', (n) => onBytes(base + n));
      if (!ok) throw new Error('Se cortó la bajada de ' + info.name);
      base += files[k] || 0; onBytes(base);
    }
    if (!J.commit(info.id)) throw new Error('No se pudo guardar ' + info.name);
    meta.plats[info.id] = { name: info.name, count: info.built.count, rev: info.built.rev, at: Date.now(), size: info.built.size };
    saveMeta(); data = null;
  }
  function remove(id) {
    if (J) J.remove(id);
    delete meta.plats[id]; saveMeta(); data = null;
  }
  const freeSpace = () => { try { return J ? Number(J.freeSpace()) : 0; } catch (e) { return 0; } };

  window.RelCopia = {
    available: !!J, plats, has, totals, load, game, search, saga, recognize, fetchPlatform, downloadFile, remove, freeSpace,
    get meta() { return meta; }, setMeta(k, v) { meta[k] = v; saveMeta(); },
  };
})();
