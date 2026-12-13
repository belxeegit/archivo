import json, sys, os, glob
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import extract
OUT = '/home/user/cu/out2'
def work(row):
    try:
        t = open(f'{OUT}/texts/{row["id"]}.txt', encoding='utf-8').read()
        row['items'] = extract.extract(row['title'], t, maxn=60, min_score=1)
    except Exception as e:
        row['items'] = []; row['err'] = str(e)
    return row
if __name__ == '__main__':
    rows, reds = [], []
    for f in sorted(glob.glob(f'{OUT}/p*.jsonl')):
        for l in open(f, encoding='utf-8'):
            d = json.loads(l)
            (reds if 'r' in d else rows).append(d)
    with Pool(4) as p: res = p.map(work, rows, chunksize=20)
    with open('/home/user/cu/out3.jsonl', 'w', encoding='utf-8') as fo:
        for d in reds + res: fo.write(json.dumps(d, ensure_ascii=False) + '\n')
    print(len(res), sum(1 for r in res if r.get('err')))
