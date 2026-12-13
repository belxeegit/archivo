import bz2, re, sys, json, html, os
sys.path.insert(0, os.path.dirname(__file__))
import extract
DUMP, IDX, LO, HI, OUT = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
PART = OUT
import pickle
cache = IDX + '.offs.pkl'
if os.path.exists(cache): offs = pickle.load(open(cache, 'rb'))
else:
    offs = sorted({int(l.split(':', 1)[0]) for l in bz2.open(IDX, 'rt', encoding='utf-8')}); pickle.dump(offs, open(cache, 'wb'))
TOTAL = 5461440147
offs = offs + [TOTAL]
idx = [i for i in range(len(offs) - 1) if LO <= offs[i] < HI]
a, b = idx[0], idx[-1] + 1
PAGE = re.compile(r'<page>(.*?)</page>', re.S)
fo = open(OUT, 'w', encoding='utf-8')
cnt = games = 0
with open(DUMP, 'rb') as f:
    for i in range(a, b):
        f.seek(offs[i]); data = f.read(offs[i + 1] - offs[i])
        try: xml = bz2.decompress(data).decode('utf-8', 'replace')
        except Exception: continue
        for m in PAGE.finditer(xml):
            p = m.group(1)
            ns = re.search(r'<ns>(\d+)</ns>', p)
            if not ns or ns.group(1) != '0': continue
            title = html.unescape(re.search(r'<title>(.*?)</title>', p).group(1))
            pid = re.search(r'<id>(\d+)</id>', p).group(1)
            r = re.search(r'<redirect title="(.*?)"', p)
            if r:
                fo.write(json.dumps({'r': title, 't': html.unescape(r.group(1))}, ensure_ascii=False) + '\n'); continue
            tm = re.search(r'<text[^>]*>(.*?)</text>', p, re.S)
            if not tm: continue
            text = html.unescape(tm.group(1))
            if 'Videojuegos para' not in text: continue
            plats = extract.platforms(text)
            if not plats or plats == ['steam']: continue
            open(os.path.join(os.path.dirname(OUT), 'texts', pid + '.txt'), 'w', encoding='utf-8').write(text)
            items = []
            games += 1
            fo.write(json.dumps({'id': pid, 'title': title, 'plats': plats, 'len': len(text), 'ficha': bool(re.search(r'\{\{\s*(Ficha de videojuego|Infobox video ?game)', text, re.I)), 'items': items}, ensure_ascii=False) + '\n')
        cnt += 1
        if cnt % 2000 == 0: print(PART, cnt, b - a, games, flush=True)
fo.close()
print('fin', PART, games)
