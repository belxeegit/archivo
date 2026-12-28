#!/usr/bin/env python3
"""relicario 5.2.1: rehace defaults/cajas-launchbox.json, la lista de contraportadas y lomos de PS4 y Switch que hay en LaunchBox.

    curl -L https://gamesdb.launchbox-app.com/Metadata.zip -o Metadata.zip
    python3 genera.py Metadata.zip ../../defaults/cajas-launchbox.json

De cada juego se queda una contraportada y un lomo, de la misma región si se puede. Cada fila: [[nombres], año, contraportada, región, lomo, región].
"""
import collections
import json
import sys
import xml.etree.ElementTree as ET
import zipfile

PLATFORMS = {'Sony Playstation 4': 'ps4', 'Nintendo Switch': 'switch'}
FACES = {'Box - Back': 0, 'Box - Back - Reconstructed': 0, 'Box - Spine': 1}
# Las portadas de IGDB suelen ser la europea o la americana. Las de Asia, solo si no hay otra.
REGIONS = ['Spain', 'Europe', 'United Kingdom', 'World', '', 'France', 'Germany', 'Italy', 'The Netherlands', 'Australia', 'North America', 'United States',
           'Canada', 'Brazil', 'South America', 'Russia']
AMERICA = {'North America', 'United States', 'Canada'}
ASIA = {'Asia', 'China', 'Hong Kong', 'Korea', 'Taiwan'}


def edition(region):
    return 'jp' if region == 'Japan' else 'asia' if region in ASIA else 'us' if region in AMERICA else 'wor' if region in ('World', '') else 'eu'


def rank(region):
    return REGIONS.index(region) if region in REGIONS else 99 if region == 'Japan' else 98 if region in ASIA else 50


def main(src, dst):
    games, names, images = {}, collections.defaultdict(list), collections.defaultdict(list)
    with zipfile.ZipFile(src) as z, z.open('Metadata.xml') as f:
        for _, e in ET.iterparse(f):
            if e.tag == 'Game':
                p = PLATFORMS.get(e.findtext('Platform'))
                if p:
                    year = e.findtext('ReleaseYear') or (e.findtext('ReleaseDate') or '')[:4]
                    games[e.findtext('DatabaseID')] = (p, e.findtext('Name'), int(year) if year.isdigit() else 0)
                e.clear()
            elif e.tag == 'GameImage':
                face = FACES.get(e.findtext('Type'))
                if face is not None:
                    images[e.findtext('DatabaseID')].append((face, e.findtext('Region') or '', e.findtext('Type').endswith('Reconstructed'), e.findtext('FileName')))
                e.clear()
            elif e.tag == 'GameAlternateName':
                names[e.findtext('DatabaseID')].append(e.findtext('AlternateName'))
                e.clear()
    out = {p: [] for p in PLATFORMS.values()}
    for i, (p, name, year) in sorted(games.items(), key=lambda x: (x[1][1] or '', int(x[0]))):
        # Las ediciones de coleccionista llevan otra caja, más grande.
        if not images[i] or not name or 'collector' in name.lower():
            continue
        by = [{}, {}]
        for face, region, rebuilt, file in sorted(images[i], key=lambda x: x[2]):
            by[face].setdefault(region, file)
        both = sorted(set(by[0]) & set(by[1]), key=rank)
        pick = []
        for face in (0, 1):
            order = sorted(by[face], key=rank)
            r = both[0] if both and rank(both[0]) < 98 else order[0] if order else None
            pick += ['', ''] if r is None else [by[face][r], edition(r)]
        out[p].append([list(dict.fromkeys(n for n in [name, *names[i]] if n)), year, *pick])
    with open(dst, 'w', encoding='utf8') as f:
        f.write('{\n' + ',\n'.join('%s:[\n%s\n]' % (json.dumps(p), ',\n'.join(json.dumps(g, ensure_ascii=False, separators=(',', ':')) for g in L)) for p, L in out.items()) + '\n}\n')
    print({p: (len(L), sum(1 for g in L if g[2]), sum(1 for g in L if g[4])) for p, L in out.items()})


main(*sys.argv[1:3])
