import json, re, sys, glob, gzip, unicodedata, collections
OUTS = ['/home/user/cu/out3.jsonl']
def normT(t):
    s = unicodedata.normalize('NFD', str(t or '')); s = ''.join(c for c in s if not unicodedata.combining(c)).lower()
    s = re.sub(r'\(.*?\)|\[.*?\]', ' ', s).replace('&', ' and ')
    s = re.sub(r'[^a-z0-9]+', ' ', s); s = re.sub(r'\bthe\b', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()
def variants(k):
    out = {k}
    k2 = re.sub(r'\s(version|edition|edicion|versione|edicion especial)$', '', k)
    out.add(k2)
    out.add(re.sub(r'\b(edicion|edition|version) ', '', k))
    return {x for x in out if x}
def splits(k):
    out = set()
    parts = re.split(r' y | and |, ', k)
    if len(parts) < 2: return out
    left = parts[0].split()
    for part in parts:
        w = part.split()
        if not w: continue
        if w[0] == left[0] or len(w) >= len(left): out.add(part)
        else: out.add(' '.join(left[:len(left) - len(w)] + w))
    return out

en = json.load(open('/home/user/cu/dump/en.json'))
games, redirs = [], collections.defaultdict(list)
for f in OUTS:
    for l in open(f, encoding='utf-8'):
        d = json.loads(l)
        if 'r' in d: redirs[d['t']].append(d['r'])
        else: games.append(d)
print('artículos', len(games), 'redirecciones', sum(map(len, redirs.values())), file=sys.stderr)

RELEASE = re.compile(r'\b(se (lanz[oó]|public[oó]|estren[oó]|puso a la venta|anunci[oó])|fue (lanzad|publicad|anunciad|estrenad|puest)[oa]s?|sali[oó] a la venta|lleg[oó] a las tiendas|anunci[oó]|present[oó]|revel[oó])\b', re.I)
DATE = re.compile(r'\b\d{1,2} de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b|\b(en|de) (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre) de \d{4}', re.I)
SALES = re.compile(r'(copias|unidades|ejemplares|vendid|ventas)', re.I)
CTX = re.compile(r'^(Los|Las) (dos|tres|cuatro|cinco|seis|siete|ambos)\b|^(Ambos|Ninguno|Todos ellos|Cada uno)\b|\b(primer objetivo|el objetivo del juego|el jugador debe|los jugadores deben)\b', re.I)
DELAY = re.compile(r'(previst|programad|supon[ií]a|planead|fijad)[oa]?s?\b[^.]{0,80}\b(lanz|venta|salir|publica|estren)|\b(retras[oó]|retrasad[oa]|pospuest[oa]|aplazad[oa])\b', re.I)
REVIEW = re.compile(r'\b(anot[oó]|calific[oó]|puntu[oó]|le dio (un|una)|otorg[oó] (un|una)|escribiendo)\b|\b\d+(,\d)? (de|sobre) (5|10|100)\b', re.I)
CTX2 = re.compile(r'^(El|La|Los|Las) (primer[oa]?s?|segund[oa]s?|tercer[oa]?s?|anterior|siguiente|último|última|original)\b(?! (juego|videojuego|título|entrega|versión))|^A diferencia de(l| la) (primer|anterior|original)', re.I)
PLOT_SEC = re.compile(r'historia|argumento|trama|sinopsis|personajes|ambientaci', re.I)
DEV_SEC = re.compile(r'desarrollo|producci|dise|concepci', re.I)
def pick(items, maxn=6, ms=4):
    out, lab, sales = [], collections.Counter(), 0
    for c in sorted(items, key=lambda c: -c['score']):
        s = c['score']; t = c['texto']
        if CTX.search(t) or CTX2.search(t) or DELAY.search(t) or REVIEW.search(t): continue
        if PLOT_SEC.search(c['sec']) and not DEV_SEC.search(c['sec']) and c['label'] in ('Desarrollo',): continue
        if RELEASE.search(t) and DATE.search(t) and c['tipo'] == 'anecdota' and not re.search(r'Guinness|cancel|r[eé]cord|primer (juego|videojuego)', t, re.I): s -= 4
        if re.search(r'VGChartz|seg[uú]n (datos|cifras) de|NPD Group|Media Create', t): s -= 2
        if s < ms: continue
        if SALES.search(t) and re.search(r'millones|\d', t):
            if sales >= 1: continue
            sales += 1
        if lab[c['label']] >= 2: continue
        if any(t[:50] == o['texto'][:50] for o in out): continue
        lab[c['label']] += 1; out.append(c)
        if len(out) >= maxn: break
    return out

# Catálogos (los 14 de GitHub + la biblioteca SNES/N64)
cat = []
for f in glob.glob('/home/user/cu/cat/*.json.gz'): cat += json.load(gzip.open(f))['games']
cat += json.load(open('/mnt/project-files/boxshelf/biblioteca/games.json'))['games']
catk = collections.defaultdict(list); catpre = collections.defaultdict(list)
for g in cat:
    for v in variants(normT(g['title'])): catk[(g['platform'], v)].append(g['title'])
    if ' - ' in g['title']:
        pre = normT(g['title'].split(' - ')[0])
        if len(pre.split()) >= 2: catpre[(g['platform'], pre)].append(g['title'])

# Primero, qué títulos del catálogo casan exactamente con algún artículo (esos no se dan por prefijo a otro).
exact_hit = {}
for a in games:
    if not a.get('ficha'): continue
    names = [re.sub(r'\s*\((videojuego|juego)[^)]*\)\s*$', '', a['title'])] + ([en[a['id']]] if a['id'] in en else []) + list(redirs.get(a['title'], []))
    for n in names:
        for v in variants(normT(n)):
            for p in a['plats']:
                for t in catk.get((p, v), []): exact_hit[(p, normT(t))] = True
entries, matched_games = [], 0
for a in games:
    if not a.get('ficha'): continue
    items = pick(a['items'], ms=3.5 if a['len'] > 60000 else 4)
    if not items: continue
    base = re.sub(r'\s*\((videojuego|juego)[^)]*\)\s*$', '', a['title'])
    names = [base]
    if a['id'] in en: names.append(re.sub(r'\s*\((video ?game)[^)]*\)\s*$', '', en[a['id']]))
    alt = list(redirs.get(a['title'], []))
    keys = set()
    for n in names + alt:
        k = normT(n); keys |= variants(k)
        # «A y B» / «A and B» / «A, B y C» → cada uno (Pokémon Rojo y Azul → pokemon rojo, pokemon azul)
        for s in splits(k): keys |= variants(s)
    plats = set(a['plats']) | ({'gbc'} if 'gb' in a['plats'] else set()) | ({'gb'} if 'gbc' in a['plats'] else set())
    catt = []
    for p in plats:
        for k in keys:
            catt += catk.get((p, k), [])
            if len(k.split()) >= 2: catt += [t for t in catpre.get((p, k), []) if not exact_hit.get((p, normT(t)))]
    if catt: matched_games += 1
    tit = []
    for t in names + sorted(set(catt)):
        if normT(t) and normT(t) not in {normT(x) for x in tit}: tit.append(t)
    plist = sorted(plats)
    entries.append({'t': tit, 'p': plist, 'w': a['title'], 'i': [[c['tipo'], c['label'], c['texto']] for c in items], '_len': a['len'], '_cat': bool(catt)})
print('entradas', len(entries), 'con juego del catálogo', matched_games, 'curiosidades', sum(len(e['i']) for e in entries), file=sys.stderr)
json.dump(entries, open('/home/user/cu/entries.json', 'w'), ensure_ascii=False)
