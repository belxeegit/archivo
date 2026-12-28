#!/usr/bin/env python3
"""Lo conocido que es cada juego, para el Bingo (renderer/ext/fama-datos.js).

Cuenta en cuántos sitios de Wikimedia (Wikipedias, sobre todo) tiene artículo cada videojuego, por consola, según Wikidata
(datos CC0, sin claves). Uso: python3 tools/fama-juegos/generar.py   (tarda un par de minutos)
"""
import json, os, re, time, unicodedata, urllib.parse, urllib.request

CONSOLAS = {
    'nes': 'Q172742 Q491640', 'snes': 'Q183259', 'n64': 'Q184839', 'gb': 'Q186437', 'gbc': 'Q203992', 'gba': 'Q188642',
    'nds': 'Q170323', '3ds': 'Q203597', 'gc': 'Q182172', 'wii': 'Q8079', 'switch': 'Q19610114', 'ps1': 'Q10677',
    'ps2': 'Q10680', 'ps3': 'Q10683', 'ps4': 'Q5014725', 'ps5': 'Q63184502', 'psp': 'Q170325', 'vita': 'Q188808',
    'dc': 'Q184198', 'x360': 'Q48263',
}
MINIMO = 6  # con menos no se guarda
SALIDA = os.path.join(os.path.dirname(__file__), '..', '..', 'renderer', 'ext', 'fama-datos.js')


def pide(q):
    datos = urllib.parse.urlencode({'query': q, 'format': 'json'}).encode()
    cab = {'User-Agent': 'generic-client/1.0', 'Accept': 'application/sparql-results+json'}
    for intento in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request('https://query.wikidata.org/sparql', data=datos, headers=cab), timeout=90) as r:
                return json.load(r)['results']['bindings']
        except Exception as e:  # noqa: BLE001 (Wikidata corta a veces: se repite)
            print('  otra vez:', e)
            time.sleep(15)
    raise SystemExit('Wikidata no responde')


def juegos(qids):
    q = '''SELECT ?g ?n ?l (GROUP_CONCAT(DISTINCT ?a;separator="|") AS ?al) WHERE { VALUES ?p { %s } ?g wdt:P400 ?p; wikibase:sitelinks ?n.
      FILTER(?n >= %d) ?g rdfs:label ?l. FILTER(lang(?l) = "en") OPTIONAL { ?g skos:altLabel ?a. FILTER(lang(?a) = "en") } } GROUP BY ?g ?n ?l''' % (
        ' '.join('wd:' + x for x in qids.split()), MINIMO)
    return [(int(x['n']['value']), x['l']['value'], [a for a in x['al']['value'].split('|') if a]) for x in pide(q)]


def clave(t):
    """La misma que clave() de FAMA en bingo.js."""
    t = re.sub(r'\s*[(\[].*?[)\]]', '', t)
    t = ''.join(c for c in unicodedata.normalize('NFD', t) if not unicodedata.combining(c)).lower().replace('&', ' and ')
    t = re.sub(r'[^a-z0-9]+', ' ', t)
    if 'pokemon' in t:
        t = re.sub(r'\b(version|edition)\b', ' ', t)
    return re.sub(r' +', ' ', re.sub(r'\b(the|a|an)\b', ' ', t)).strip()


def nombres(titulo, otros):
    out = {clave(titulo)} | {k for k in map(clave, otros) if len(k) >= 4}
    # «Pokémon Red and Blue» son dos juegos en el archivo: Red y Blue.
    m = re.match(r"^Pok[eé]mon (?!Mystery|Ranger)(.+?),? and (.+)$", titulo)
    if m:
        for x in re.split(r', ', m.group(1)) + [m.group(2)]:
            out.add(clave('Pokemon ' + x))
    # «Disney's Aladdin» y «Aladdin», «Tom Clancy's Splinter Cell» y «Splinter Cell».
    out |= {re.sub(r'^(disney|tom clancy|sid meier) s ', '', k) for k in out}
    return {k for k in out if k}


def main():
    datos = {}
    for pid, qids in CONSOLAS.items():
        por = {}
        for n, t, otros in juegos(qids):
            for k in nombres(t, otros):
                por[k] = max(por.get(k, 0), n)
        grupos = {}
        for k, n in por.items():
            grupos.setdefault(n, []).append(k)
        datos[pid] = {str(n): '|'.join(sorted(v)) for n, v in sorted(grupos.items())}
        print(pid, len(por))
    with open(SALIDA, 'w', encoding='utf-8') as f:
        f.write('// Lo conocido que es cada juego: en cuántas Wikipedias (y demás sitios de Wikimedia) tiene artículo. Sale de Wikidata (CC0)\n'
                '// con tools/fama-juegos/generar.py. consola → { nº de artículos: nombres }; con menos de %d no se apunta. Lo usa bingo.js.\n' % MINIMO)
        f.write('window.RelicarioFama = ' + json.dumps(datos, ensure_ascii=False, separators=(',', ':')) + ';\n')


main()
