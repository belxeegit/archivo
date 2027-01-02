// relicario — ficha de la banda sonora de cada juego, en vivo desde MusicBrainz (proceso principal).
// MusicBrainz tiene API abierta (1 petición por segundo, con un User-Agent que diga quién llama). Se busca el
// grupo de lanzamientos de tipo «Soundtrack» con el nombre del juego, y de su primer lanzamiento salen las pistas,
// los compositores y los enlaces oficiales para escuchar (Spotify, Apple Music, Bandcamp, YouTube…). La portada
// viene de Cover Art Archive. Se guarda en Relicario-datos/bandas-sonoras-info.json durante 30 días.
// VGMdb no tiene API pública y su espejo vgmdb.info no admite programas, así que de VGMdb solo hay un enlace.
const fs = require('fs');
const path = require('path');

const MB = process.env.ALEJANDRIA_MB_URL || 'https://musicbrainz.org/ws/2/';
const CAA = process.env.ALEJANDRIA_CAA_URL || 'https://coverartarchive.org/';

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();
const clean = (s) => String(s || '').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s+/g, ' ').trim();
const luc = (s) => clean(s).replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, '\\$1');

// Servicio de cada enlace de MusicBrainz, por su dirección.
const SERVICES = [
  [/spotify\.com/, 'Spotify'], [/music\.apple\.com|itunes\.apple\.com/, 'Apple Music'], [/bandcamp\.com/, 'Bandcamp'],
  [/music\.youtube\.com/, 'YouTube Music'], [/youtube\.com|youtu\.be/, 'YouTube'], [/deezer\.com/, 'Deezer'],
  [/tidal\.com/, 'Tidal'], [/music\.amazon|amazon\.[a-z.]+\/.*(music|dp)/, 'Amazon Music'], [/steampowered\.com/, 'Steam'],
  [/soundcloud\.com/, 'SoundCloud'], [/vgmdb\.net/, 'VGMdb'],
];
const serviceOf = (u) => (SERVICES.find(([re]) => re.test(u)) || [null, ''])[1];

// Dónde buscar ripeos de la música original (para reproducirlos con libgme desde tu carpeta). Se abre una búsqueda
// limitada a cada web, que no depende de cómo construya cada una sus direcciones.
// SPC, NSF, GBS y VGM son la música original de la consola y suenan con libgme. Del resto (N64, PS1, PS2, GBA, DS,
// GameCube, Wii, Dreamcast, 3DS) se enlaza KHInsider, que la tiene en MP3 o FLAC y suena igual.
const KHI = ['KHInsider (MP3/FLAC)', 'downloads.khinsider.com'];
const RIP_SITES = {
  snes: [['SNESmusic.org (SPC)', 'snesmusic.org'], KHI], nes: [['Zophar (NSF)', 'zophar.net'], KHI], gb: [['Zophar (GBS)', 'zophar.net'], KHI],
  gbc: [['Zophar (GBS)', 'zophar.net'], KHI], md: [['VGMRips (VGM)', 'vgmrips.net'], KHI],
  n64: [KHI], ps1: [KHI], ps2: [KHI], gba: [KHI], nds: [KHI], gc: [KHI], wii: [KHI], dc: [KHI], '3ds': [KHI], xbox: [KHI], neogeo: [['VGMRips (VGM)', 'vgmrips.net'], KHI],
};

function createOst({ net, dataDir, version = '', log = () => {} }) {
  const UA = `Relicario/${version || '0'} ( https://github.com/belxeegit/archivo )`;
  const file = () => path.join(dataDir(), 'bandas-sonoras-info.json');
  const read = () => { try { return JSON.parse(fs.readFileSync(file(), 'utf8')); } catch (e) { return {}; } };
  let last = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  async function mb(p) {
    const gap = 1100 - (Date.now() - last); if (gap > 0) await wait(gap);
    last = Date.now();
    const r = await net.fetch(MB + p + (p.includes('?') ? '&' : '?') + 'fmt=json', { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (r.status === 503) { await wait(2000); last = Date.now(); const r2 = await net.fetch(MB + p + (p.includes('?') ? '&' : '?') + 'fmt=json', { headers: { 'User-Agent': UA } }); if (!r2.ok) throw new Error('MusicBrainz está saturado; prueba en un rato'); return r2.json(); }
    if (!r.ok) throw new Error('MusicBrainz respondió ' + r.status);
    return r.json();
  }

  function links(g) {
    const q = encodeURIComponent(clean(g.title));
    const search = [
      { name: 'YouTube Music', url: 'https://music.youtube.com/search?q=' + encodeURIComponent(clean(g.title) + ' soundtrack') },
      { name: 'VGMdb', url: 'https://vgmdb.net/search?q=' + q },
    ];
    const rips = (RIP_SITES[g.platform] || []).map(([name, site]) => ({ name, url: 'https://duckduckgo.com/?q=' + encodeURIComponent(`site:${site} ${clean(g.title)}`) }));
    return { search, rips };
  }

  // Busca la banda sonora. Devuelve { albums: [{title, date, composers, cover, tracks:[{n, disc, title, length}], listen:[{name,url}], mbid}], search, rips }
  async function find(g, { refresh = false } = {}) {
    const all = read();
    const hit = all[g.id];
    if (hit && !refresh && Date.now() - hit.at < 30 * 864e5) return { albums: hit.albums, ...links(g) };
    const title = clean(g.title);
    if (title.length < 2) return { albums: [], ...links(g) };
    const want = norm(title);
    const r = await mb('release-group?limit=15&query=' + encodeURIComponent(`releasegroup:"${luc(title)}" AND secondarytype:soundtrack`));
    const groups = (r['release-groups'] || [])
      .filter((x) => (x['secondary-types'] || []).includes('Soundtrack'))
      .map((x) => ({ x, n: norm(x.title) }))
      .filter(({ n }) => n.includes(want) || (want.includes(n) && n.length > 3))
      .sort((a, b) => (a.n.length - b.n.length) || String(a.x['first-release-date'] || '9').localeCompare(String(b.x['first-release-date'] || '9')))
      .slice(0, 3).map(({ x }) => x);
    const albums = [];
    for (const rg of groups) {
      try {
        const full = await mb(`release-group/${rg.id}?inc=releases+url-rels`);
        const rels = (full.releases || []).slice().sort((a, b) => String(a.date || '9').localeCompare(String(b.date || '9')));
        const rel = rels[0];
        let tracks = [], composers = [], listen = [];
        const addLinks = (list) => {
          for (const l of list || []) {
            const u = l.url && l.url.resource; if (!u) continue;
            const name = serviceOf(u); if (!name || listen.some((x) => x.name === name)) continue;
            listen.push({ name, url: u });
          }
        };
        addLinks(full.relations);
        if (rel) {
          const d = await mb(`release/${rel.id}?inc=recordings+artist-credits+artist-rels+url-rels`);
          addLinks(d.relations);
          composers = [...new Set((d.relations || []).filter((x) => /composer|compos/i.test(x.type) && x.artist).map((x) => x.artist.name))];
          if (!composers.length) composers = (d['artist-credit'] || []).map((a) => a.name).filter((n) => !/various/i.test(n));
          for (const m of d.media || []) for (const t of m.tracks || []) {
            tracks.push({ disc: m.position || 1, n: t.number || String(t.position || ''), title: t.title || (t.recording && t.recording.title) || '', length: t.length ? Math.round(t.length / 1000) : 0 });
          }
        }
        albums.push({
          mbid: rg.id, title: rg.title, date: rg['first-release-date'] || (rel && rel.date) || '',
          composers: composers.slice(0, 6), tracks, listen,
          cover: CAA + 'release-group/' + rg.id + '/front-250',
          page: 'https://musicbrainz.org/release-group/' + rg.id,
        });
      } catch (e) { log('MusicBrainz', rg.id, e.message); }
    }
    all[g.id] = { at: Date.now(), albums };
    try { fs.writeFileSync(file(), JSON.stringify(all)); } catch (e) { /* nada */ }
    return { albums, ...links(g) };
  }

  return { find, links };
}

module.exports = { createOst };
