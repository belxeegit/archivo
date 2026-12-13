import json, datetime
E = json.load(open('/home/user/cu/entries.json'))
E.sort(key=lambda e: e['w'].lower())
out = [{'t': e['t'], 'p': e['p'], 'w': e['w'], 'i': e['i']} for e in E]
n = sum(len(e['i']) for e in out)
head = ('// relicario 2.7.0 — Curiosidades sacadas de Wikipedia en español (volcado del 2 de diciembre de 2026).\n'
        f'// {len(out)} juegos, {n} curiosidades. Cada una es una frase del artículo del juego, tal cual; «w» es el artículo.\n'
        '// Texto de Wikipedia bajo licencia CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/deed.es).\n'
        '// Se genera con tools/curiosidades-wiki (no editar a mano; las tuyas van en Relicario-datos/usuario/curiosidades.json).\n')
body = 'window.RELICARIO_CURIOSIDADES_WIKI = {"fuente":"es.wikipedia.org","volcado":"2026-12-02","juegos":[\n' + ',\n'.join(json.dumps(e, ensure_ascii=False, separators=(',', ':')) for e in out) + '\n]};\n'
import os
os.makedirs('/home/user/archivo/renderer/curiosidades', exist_ok=True)
open('/home/user/archivo/renderer/curiosidades/wikipedia.js', 'w', encoding='utf-8').write(head + body)
print(len(out), n, len(head + body.encode('utf-8').decode()) )
