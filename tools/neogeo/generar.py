#!/usr/bin/env python3
"""relicario: catálogo de Neo Geo (neogeo.json) y lista de ROMs (defaults/neogeo-roms.json).

Qué juegos hay y cómo se llama su ROM lo dice la lista de FinalBurn Neo; estudio, género, fecha, cajas, cartuchos y capturas, LaunchBox;
y las pantallas que falten, libretro-thumbnails. Las imágenes no se guardan: solo su dirección, como en las demás consolas.

    curl -L https://gamesdb.launchbox-app.com/Metadata.zip -o Metadata.zip
    curl -L "https://raw.githubusercontent.com/libretro/FBNeo/master/dats/FinalBurn%20Neo%20(ClrMame%20Pro%20XML,%20Neogeo%20only).dat" -o fbneo.dat
    git clone --depth 1 --filter=blob:none --no-checkout https://github.com/libretro-thumbnails/SNK_-_Neo_Geo.git thumbs
    pip install defusedxml
    python3 generar.py Metadata.zip fbneo.dat thumbs

El número de cada juego es el nombre de su ROM («neogeo-mslug»), así que no cambia al rehacerlo.
"""
import collections
import concurrent.futures
import json
import os
import re
import struct
import subprocess
import sys
import unicodedata
import urllib.parse
import urllib.request
import zipfile

from defusedxml import ElementTree as ET  # las listas vienen de fuera

HERE = os.path.dirname(os.path.abspath(__file__))
LB = 'https://images.launchbox-app.com/'
LIBRETRO = 'https://raw.githubusercontent.com/libretro-thumbnails/SNK_-_Neo_Geo/master/'
# No son juegos, o son demos de aficionados.
FUERA = {'4play', 'neogeo', 'neodemo', 'neo2500', 'syscheck', 'sgz', 'beast', 'ranggyu', 'inthehunt', 'bdudes'}
# De los hechos después por aficionados y estudios pequeños, los que se vendieron en cartucho.
NUEVOS = {'xenocrisis', 'cyborgforce', 'captainbarrel', 'sbp', 'knightsch'}
# Nombre en FinalBurn Neo → como se conoce (con « - » delante del subtítulo, como en las demás consolas).
TITULO = {
    'mslug': 'Metal Slug', 'mslug2': 'Metal Slug 2', 'mslugx': 'Metal Slug X', 'doubledr': 'Double Dragon', 'ironclad': 'Ironclad', 'b2b': 'Bang Bang Busters',
    'marukodq': 'Chibi Maruko-chan - Maruko Deluxe Quiz', 'pnyaa': 'Pochi & Nyaa', 'pbobblen': 'Puzzle Bobble', 'pbobbl2n': 'Puzzle Bobble 2', 'strhoop': 'Street Hoop',
    'eightman': 'Eight Man', 'magdrop2': 'Magical Drop II', 'moshougi': 'Shogi no Tatsujin - Master of Shogi', 'quizdai2': 'Quiz Meitantei Neo & Geo - Quiz Daisousa Sen Part 2',
    'neocup98': "Neo Geo Cup '98 - The Road to the Victory", 'vliner': 'V-Liner', 'puzzledp': 'Puzzle De Pon!', 'tophuntr': 'Top Hunter - Roddy & Cathy',
    'dragonsh': "Dragon's Heaven", 'sbp': 'Super Bubble Pop', 'knightsch': "Knight's Chance", 'gowcaizr': 'Voltage Fighter Gowcaizer',
    'preisle2': 'Prehistoric Isle 2', 'matrim': 'Matrimelee', 'minasan': 'Minasan no Okagesama desu! Daisugoroku Taikai', 'panicbom': 'Panic Bomber',
    'legendos': 'Legend of Success Joe', 'gururin': 'Gururin', 'janshin': 'Jyanshin Densetsu - Quest of Jongmaster',
}
# Los que LaunchBox llama de otra manera.
LLAMADO = {
    '2020bb': ['Super Baseball 2020'], 'strhoop': ['Street Slam'], 'sonicwi3': ['Sonic Wings 3'], 'ironclad': ['Ironclad'], 'eightman': ['EightMan'],
    'svc': ['SVC Chaos: SNK vs. Capcom'], 'panicbom': ['Bomberman: Panic Bomber'], 'b2b': ['Bang 2 Busters'], 'pbobbl2n': ['Bust-A-Move Again'], 'puzzldpr': ['Puzzle De Pon! R', 'Puzzle de Pon! R'],
    'marukodq': ['Chibi Maruko-chan: Deluxe Quiz'], 'moshougi': ['Syougi No Tatsujin: Master of Syougi'], 'minasan': ['Minasan no Okagesama Desu! Dai Sugoroku Taikai'],
    'janshin': ['Jyanshin Densetsu: Quest of Jongmaster'], 'samsh5sp': ['Samurai Shodown V: Special'], 'kof2002': ['The King of Fighters 2002: Challenge to Ultimate Battle'],
    'neocup98': ["Neo Geo Cup '98: The Road to the Victory"], 'captainbarrel': ['Captain Barrel'], 'gowcaizr': ['Voltage Fighter: Gowcaizer'], 'ninjamas': ["Ninja Master's: Haoh Ninpo Cho"],
    'ssideki4': ['The Ultimate 11: SNK Football Championship'], 'quizdai2': ['Quiz Meitantei Neo & Geo: Quiz Daisousa Sen part 2'],
}
# Solo salieron en Japón.
JAPON = {'bakatono', 'marukodq', 'minasan', 'mahretsu', 'quizdais', 'quizdai2', 'quizkof', 'moshougi', 'janshin', 'neobombe', 'pnyaa', 'gururin', 'dragonsh'}
SAGAS = [('Metal Slug', r'^Metal Slug'), ('The King of Fighters', r'King of Fighters'), ('Fatal Fury', r'^Fatal Fury|Real Bout|^Garou'), ('Samurai Shodown', r'^Samurai'),
         ('Art of Fighting', r'^Art of F'), ('World Heroes', r'^World Heroes'), ('The Last Blade', r'^The Last Blade'), ('Super Sidekicks', r'Sidekicks|Ultimate 11'), ('Sengoku', r'^Sengoku'),
         ('King of the Monsters', r'^King of the M'), ('Puzzle Bobble', r'^Puzzle Bobble'), ('Magical Drop', r'^Magical Drop'), ('Aero Fighters', r'^Aero Fi'), ('Shock Troopers', r'^Shock T'),
         ('Baseball Stars', r'^Baseball Stars'), ('Stakes Winner', r'^Stakes'), ('Double Dragon', r'^Double Dragon'), ('Bomberman', r'Bomber'), ('Breakers', r'^Breakers'), ('Strikers', r'^Strikers'),
         ('Puzzle De Pon!', r'^Puzzle De'), ('Crossed Swords', r'^Crossed'), ('Quiz Daisousa Sen', r'Daisousa')]
GENEROS = {'Fighting': 'Fighting', 'Shooter': 'Shooter', 'Puzzle': 'Puzzle', 'Sports': 'Sports', 'Platform': 'Platform', 'Action': 'Action', "Beat 'em Up": "Beat'em Up",
           'Racing': 'Racing', 'Board Game': 'Board', 'Casino': 'Gambling', 'Quiz': 'Quiz', 'Role-Playing': 'Role-playing (RPG)'}
ORDEN_G = ["Beat'em Up", 'Fighting', 'Racing', 'Sports', 'Quiz', 'Board', 'Gambling', 'Puzzle', 'Shooter', 'Platform', 'Role-playing (RPG)', 'Action']
GENERO = {'mslug': 'Shooter', 'neobombe': 'Action'}
TIPOS = {'Box - Front': 'box_front', 'Box - Front - Reconstructed': 'box_front', 'Box - Back': 'box_back', 'Box - Back - Reconstructed': 'box_back', 'Box - Spine': 'box_spine',
         'Cart - Front': 'media', 'Clear Logo': 'logo', 'Screenshot - Gameplay': 'screenshot', 'Screenshot - Game Title': 'title_screen', 'Arcade - Marquee': 'marquee',
         'Fanart - Background': 'fanart', 'Advertisement Flyer - Front': 'flyer', 'Fanart - Box - Front': 'fan_box'}
TOPE = {'box_front': 2, 'box_back': 1, 'box_spine': 1, 'media': 2, 'logo': 1, 'screenshot': 4, 'title_screen': 1, 'marquee': 1, 'fanart': 2, 'flyer': 2}


def norm(t):
    t = unicodedata.normalize('NFD', t or '').encode('ascii', 'ignore').decode().lower().replace('&', 'and')
    return re.sub(r'[^a-z0-9]', '', t)


def lee_dat(path):
    juegos, clones = [], collections.defaultdict(list)
    for x in ET.parse(path).getroot().iter('game'):
        n, de, k = x.get('name'), x.get('cloneof'), x.findtext('comment') or ''
        if de:
            if not k:  # otra versión oficial del mismo juego; ni trucados ni piratas
                clones[de].append(n)
            continue
        if n in FUERA or (k and not k.startswith('Prototype') and n not in NUEVOS):
            continue
        d = x.findtext('description')
        serie = re.search(r'\b((?:NG|AL|AD|MO|SA|DE)M-\w+)', d)
        partes = [re.sub(r'\s*\([^)]*\)', '', p).strip() for p in re.split(r'\s/\s', d)]
        juegos.append({'rom': n, 'titulo': TITULO.get(n, partes[0]), 'otro': partes[1] if len(partes) > 1 else '', 'serie': serie.group(1) if serie else '',
                       'anio': int(x.findtext('year')) if (x.findtext('year') or '').isdigit() else None, 'hace': x.findtext('manufacturer') or '', 'desc': d, 'proto': k.startswith('Prototype')})
    return juegos, clones


def lee_lb(path):
    G, N, I = {}, collections.defaultdict(list), collections.defaultdict(list)
    with zipfile.ZipFile(path) as z, z.open('Metadata.xml') as f:
        for _, e in ET.iterparse(f):
            if e.tag == 'Game':
                if e.findtext('Platform') in ('SNK Neo Geo AES', 'SNK Neo Geo MVS'):
                    G[e.findtext('DatabaseID')] = {c.tag: c.text for c in e}
                e.clear()
            elif e.tag == 'GameImage':
                if e.findtext('Type') in TIPOS:
                    I[e.findtext('DatabaseID')].append((e.findtext('Type'), e.findtext('Region') or '', e.findtext('FileName')))
                e.clear()
            elif e.tag == 'GameAlternateName':
                N[e.findtext('DatabaseID')].append(e.findtext('AlternateName'))
                e.clear()
    return G, N, {k: I[k] for k in G}


def medida(url):
    """(ancho, alto) leyendo solo el principio de la imagen; None si no se puede."""
    for tope in (65535, 1500000):
        try:
            r = urllib.request.Request(url, headers={'User-Agent': 'relicario-catalogo', 'Range': f'bytes=0-{tope}'})
            b = urllib.request.urlopen(r, timeout=40).read()
        except Exception:
            return None
        if b[:4] == b'\x89PNG':
            return struct.unpack('>II', b[16:24])
        i = 2
        while b[:2] == b'\xff\xd8' and i + 9 < len(b):
            if b[i] != 0xFF:
                i += 1
                continue
            m = b[i + 1]
            if 0xC0 <= m <= 0xCF and m not in (0xC4, 0xC8, 0xCC):
                h, w = struct.unpack('>HH', b[i + 5:i + 9])
                return w, h
            i += 2 if m in (0xFF, 0x01) or 0xD0 <= m <= 0xD8 else 2 + struct.unpack('>H', b[i + 2:i + 4])[0]
    return None


def region(r):
    return 'Japan' if r == 'Japan' else 'Europe' if r in ('Europe', 'Spain') else 'USA' if r in ('North America', 'United States', 'Canada') else 'World' if r in ('', 'World') else r


def main(meta, dat, thumbs):
    juegos, clones = lee_dat(dat)
    G, N, I = lee_lb(meta)
    por = collections.defaultdict(list)
    for k, g in G.items():
        for n in dict.fromkeys([g['Name'], *N[k]]):
            if norm(n):
                por[norm(n)].append((g['Platform'].endswith('MVS'), n != g['Name'], k))
    nombres = subprocess.run(['git', '-C', thumbs, 'ls-tree', '-r', '-z', 'HEAD', '--name-only'], capture_output=True, text=True, check=True).stdout.split('\0')
    lib = collections.defaultdict(dict)
    for f in nombres:
        if '/' in f:
            d, n = f.split('/', 1)
            # el nombre de FinalBurn Neo sin lo que va entre paréntesis
            lib[d].setdefault(norm(re.split(r'\s_\s', re.sub(r'\s*[\[(].*?[\])]', '', n[:-4]))[0]), f)
    usados, urls, filas = set(), set(), []
    for j in juegos:
        ids = []
        for t in [*LLAMADO.get(j['rom'], []), j['titulo'], re.sub(r'\s*\([^)]*\)', '', j['desc'].split(' / ')[0]), j['otro']]:
            for _, _, k in sorted(por.get(norm(t), [])) if t else []:
                if k not in ids:
                    ids.append(k)
            if ids:
                break
        # la ficha de la consola y, detrás, la de la recreativa, que a veces trae lo que falta
        for k in list(ids):
            for mvs, _, q in por.get(norm(G[k]['Name']), []):
                if q not in ids:
                    ids.append(q)
        usados |= set(ids)
        j['ids'] = ids
        imgs = [(TIPOS[t], 'Reconstructed' in t, region(r), LB + f) for k in ids for t, r, f in I[k]]
        j['imgs'] = imgs
        urls |= {u for t, _, _, u in imgs if t in ('box_front', 'box_back', 'box_spine', 'media', 'flyer', 'fan_box')}
        filas.append(j)
    print('sin ficha en LaunchBox:', [j['rom'] for j in filas if not j['ids']])
    print('de LaunchBox sin usar:', [G[k]['Name'] for k in G if k not in usados])
    cache = os.path.join(os.path.dirname(os.path.abspath(meta)), 'medidas.json')
    M = json.load(open(cache)) if os.path.exists(cache) else {}
    faltan = [u for u in urls if not M.get(u)]
    with concurrent.futures.ThreadPoolExecutor(12) as ex:
        for u, m in zip(faltan, ex.map(medida, faltan)):
            M[u] = m
    json.dump(M, open(cache, 'w'))
    print('imágenes medidas:', len(M), 'sin medida:', sum(1 for u in urls if not M.get(u)))
    salida = []
    for j in filas:
        salida.append(ficha(j, G, M, lib))
    salida.sort(key=lambda g: g['title'])
    empresas = collections.defaultdict(lambda: [set(), set()])
    for g in salida:
        for rol in ('developer', 'publisher'):
            if g[rol]:
                empresas[g[rol]][0].add(rol)
                empresas[g[rol]][1].add(g['id'])
    d = {'platforms': [PLATAFORMA],
         'entities': [{'id': 'neogeo-e-' + norm(n), 'kind': 'company', 'name': n, 'roles': sorted(r), 'games': len(s), 'country': '', 'description': '', 'image': ''} for n, (r, s) in sorted(empresas.items())],
         'games': salida}
    with open(os.path.join(HERE, 'neogeo.json'), 'w', encoding='utf8') as f:
        f.write('{"platforms":' + json.dumps(d['platforms'], ensure_ascii=False) + ',\n"entities":' + json.dumps(d['entities'], ensure_ascii=False) + ',\n"games":[\n' + ',\n'.join(json.dumps(g, ensure_ascii=False, separators=(',', ':')) for g in salida) + '\n]}\n')
    with open(os.path.join(HERE, '..', '..', 'defaults', 'neogeo-roms.json'), 'w', encoding='utf8') as f:
        f.write('{\n' + ',\n'.join(json.dumps(j['rom']) + ':' + json.dumps([j['titulo'], *sorted(clones[j['rom']])], ensure_ascii=False) for j in sorted(filas, key=lambda j: j['rom'])) + '\n}\n')
    print(len(salida), 'juegos;', sum(1 for g in salida if g['coverUrl']), 'con portada;', {k: sum(1 for g in salida if any(a['type'] == k for a in g['art'])) for k in TOPE})
    print('sin portada:', [g['title'] for g in salida if not g['coverUrl']])


PLATAFORMA = {'id': 'neogeo', 'name': 'Neo Geo', 'maker': 'SNK', 'year': 1990, 'logo': '', 'icon': 'media/_platforms/neogeo_icon.png', 'iconMono': 'media/_platforms/neogeo_icon_mono.png', 'photo': '',
              'photoUrl': 'https://commons.wikimedia.org/wiki/Special:FilePath/Neo-Geo-AES-Console-Set.jpg?width=1280',
              'photoCredit': 'Neo Geo AES · Evan-Amos, Wikimedia Commons, CC BY-SA 3.0', 'trailers': [],
              'iconUrl': 'https://raw.githubusercontent.com/libretro/retroarch-assets/master/xmb/systematic/png/SNK%20-%20Neo%20Geo.png',
              'iconMonoUrl': 'https://raw.githubusercontent.com/libretro/retroarch-assets/master/xmb/monochrome/png/SNK%20-%20Neo%20Geo.png', 'logoUrl': ''}


def ficha(j, G, M, lib):
    rom, lb = j['rom'], [G[k] for k in j['ids']]
    de = lambda campo: next((g[campo] for g in lb if g.get(campo)), '')
    fecha = de('ReleaseDate')[:10].split('-') if de('ReleaseDate') else []
    anio = j['anio'] or (int(fecha[0]) if fecha else None)
    mismo = len(fecha) == 3 and int(fecha[0]) == anio and fecha[1:] != ['01', '01']
    gs = {GENEROS[x.strip()] for x in de('Genres').split(';') if x.strip() in GENEROS}
    genero = GENERO.get(rom) or next((x for x in ORDEN_G if x in gs), '')
    japones = rom in JAPON
    # Qué caja vale: la de la AES (más alta que ancha). Entre varias, la escaneada antes que la rehecha, y la grande antes que la pequeña.
    def orden(tipo, reg):
        l = [(u, rec, r) for t, rec, r, u in j['imgs'] if t == tipo]
        pr = ['Japan', 'World', 'USA', 'Europe'] if reg == 'Japan' else ['USA', 'Europe', 'World', 'Japan']
        def nota(x):
            m = M.get(x[0]) or (0, 0)
            buena = CAJA[0] <= m[0] / m[1] <= CAJA[1] if tipo in ('box_front', 'box_back') and m[1] else True
            return (not buena, pr.index(x[2]) if x[2] in pr else 9, max(m) < 900, x[1], -min(max(m), 2400))
        return sorted(dict.fromkeys(l), key=nota)
    cuenta, art = collections.Counter(), []
    def pon(tipo, url, donde, fuente, destino=art):
        if any(a['url'] == url for a in destino):
            return None
        ext = url.rsplit('.', 1)[-1].lower()
        q = next((a for a in art if a['url'] == url), None)
        if not q:
            cuenta[tipo] += 1
        src = q['src'] if q else f'media/neogeo/{tipo}/{rom}_{cuenta[tipo]}.{ext}'
        a = {'type': tipo, 'src': src, 'url': url, 'label': f'{donde} · {fuente}' if destino is art else fuente}
        destino.append(a)
        return a
    def version(nombre, titulo, reg, pref):
        v = {'id': f'neogeo-{rom}' + ('' if pref else '-jp'), 'name': nombre, 'title': titulo, 'region': reg, 'languages': '', 'serial': j['serie'], 'flags': '', 'preferred': pref, 'cover': '', 'logo': '', 'coverUrl': '', 'logoUrl': '', 'art': []}
        for tipo in TOPE:
            l = orden(tipo, 'Japan' if reg == 'Japan' else 'USA')
            suyas = [x for x in l if (x[2] == 'Japan') == (reg == 'Japan')] if tipo in ('box_front', 'box_back', 'box_spine', 'media') else l
            for u, _, r in (suyas or (l if pref else []))[:TOPE[tipo] if pref else 1]:
                m = M.get(u)
                # Traseras: fuera las que no tienen la forma de la caja (las muy anchas traen también el lomo) y la de The Irritating Maze, que es un dibujo en 3D.
                if tipo == 'box_back' and (rom == 'irrmaze' or m and m[1] and not CAJA[0] <= m[0] / m[1] <= 0.83):
                    continue
                pon(tipo, u, r, 'LaunchBox')
                pon(tipo, u, r, 'LaunchBox', v['art'])
        return v
    vs = [version(rom, j['titulo'], 'Japan' if japones else 'World', True)]
    if not japones and any(t == 'box_front' and r == 'Japan' for t, _, r, _ in j['imgs']):
        vs.append(version((j['otro'] or j['titulo']) + ' (Japan)', j['otro'] or j['titulo'], 'Japan', False))
    # Lo que no tenga LaunchBox, de libretro
    for tipo, carpeta in (('box_front', 'Named_Boxarts'), ('screenshot', 'Named_Snaps'), ('title_screen', 'Named_Titles')):
        if any(a['type'] == tipo for a in art):
            continue
        f = next((lib[carpeta][k] for k in (norm(re.split(r'\s/\s', re.sub(r'\s*\([^)]*\)', '', j['desc']))[0]), norm(j['titulo'])) if k in lib[carpeta]), None)
        if f:
            u = LIBRETRO + urllib.parse.quote(f)
            pon(tipo, u, 'World', 'libretro'); pon(tipo, u, 'World', 'libretro', vs[0]['art'])
    for v in vs:
        for k, tipo in (('cover', 'box_front'), ('logo', 'logo')):
            a = next((a for a in v['art'] if a['type'] == tipo), None)
            if a:
                v[k], v[k + 'Url'] = a['src'], a['url']
    art.sort(key=lambda a: list(TOPE).index(a['type']))
    limpia = lambda t: re.sub(r'\s*(Co\.|Corp\.|Corporation|\(.*\))$', '', (t or '').split(' / ')[0]).strip()
    return {'id': 'neogeo-' + rom, 'platform': 'neogeo', 'title': j['titulo'], 'year': anio, 'month': int(fecha[1]) if mismo else None, 'day': int(fecha[2]) if mismo else None,
            'franchise': next((n for n, r in SAGAS if re.search(r, j['titulo'])), ''), 'developer': limpia(de('Developer').split(';')[0] if de('Developer') else '') or limpia(j['hace']),
            'publisher': limpia(de('Publisher').split(';')[0] if de('Publisher') else '') or limpia(j['hace']), 'genre': genero, 'players': de('MaxPlayers') or '', 'region': vs[0]['region'], 'description': '',
            'cover': vs[0]['cover'], 'background': '', 'manual': '', 'screenshots': [a['src'] for a in art if a['type'] in ('screenshot', 'title_screen')], 'art': art, 'versions': vs,
            'coverUrl': vs[0]['coverUrl'], 'logo': vs[0]['logo'], 'logoUrl': vs[0]['logoUrl'], 'soundtracks': []}


CAJA = (0.6, 0.95)
if __name__ == '__main__':
    main(*sys.argv[1:4])
