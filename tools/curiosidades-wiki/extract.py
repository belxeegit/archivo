# Saca curiosidades de un artículo de Wikipedia en español (wikitexto).
import re, mwparserfromhell as mwp

PLAT = [  # (regex del nombre de la consola en «Videojuegos para X», id)
 (r'Nintendo Entertainment System|NES|Famicom', 'nes'), (r'Super Nintendo( Entertainment System)?|Super Famicom', 'snes'),
 (r'Nintendo 64', 'n64'), (r'Game Boy', 'gb'), (r'Game Boy Color', 'gbc'), (r'Game Boy Advance', 'gba'),
 (r'Nintendo DS|Nintendo DSi', 'nds'), (r'Nintendo 3DS|New Nintendo 3DS', '3ds'), (r'(Nintendo )?GameCube', 'gc'),
 (r'Wii', 'wii'), (r'Wii U', 'wiiu'), (r'Nintendo Switch', 'switch'), (r'Nintendo Switch 2', 'switch2'),
 (r'PlayStation', 'ps1'), (r'PlayStation 2', 'ps2'), (r'PlayStation 3', 'ps3'), (r'PlayStation 4', 'ps4'),
 (r'PlayStation 5', 'ps5'), (r'PlayStation Portable', 'psp'), (r'PlayStation Vita', 'psvita'),
 (r'Xbox', 'xbox'), (r'Xbox 360', 'x360'), (r'Xbox One', 'xone'), (r'Xbox Series X( y|/) ?Series S|Xbox Series X\|S', 'xsx'),
 (r'Dreamcast', 'dc'), (r'Sega Saturn|Saturn', 'saturn'), (r'(Sega )?Mega Drive|Sega Genesis', 'md'),
 (r'(Sega )?Master System', 'sms'), (r'(Sega )?Game Gear', 'gg'), (r'Sega CD|Mega-CD|Mega CD', 'segacd'),
 (r'Windows|Microsoft Windows', 'steam'),
]
PLAT_RX = [(re.compile(r'^(?:' + a + r')$', re.I), b) for a, b in PLAT]
CAT_RX = re.compile(r'\[\[\s*Categor[ií]a\s*:\s*Videojuegos para ([^\]|]+?)\s*(?:\|[^\]]*)?\]\]', re.I)

def platforms(text):
    out = []
    for m in CAT_RX.finditer(text):
        name = m.group(1).strip()
        if re.search(r'cancelad|Consola Virtual', name, re.I): continue
        for rx, pid in PLAT_RX:
            if rx.match(name):
                if pid not in out: out.append(pid)
                break
    return out

TRIVIA_H = re.compile(r'curiosidad|datos? curios|trivia|an[eé]cdota|secreto|huevos? de pascua|easter egg|contenido (eliminado|descartado|cortado|no usado|in[eé]dito|oculto|desbloqueable)|referencias? (culturales|a otros)|cameos?|errores|glitch|rumores', re.I)
BODY_H = re.compile(r'desarrollo|producci[oó]n|concepci[oó]n|dise[ñn]o|historia|m[uú]sica|banda sonora|audio|lanzamiento|ventas|comercial|recepci[oó]n|legado|influencia|impacto|premios|reconocimiento|localizaci[oó]n|traducci[oó]n|censura|controversia|pol[eé]mica|marketing|publicidad|versiones|diferencias|relanzamiento|adaptaci|proyectos de aficionados|speedrun|r[eé]cord', re.I)
SKIP_H = re.compile(r'referencias|notas|enlaces|v[eé]ase|bibliograf|fuentes|galer[ií]a|personajes|argumento|sinopsis|trama|sistema de juego|jugabilidad|modo de juego|controles|armas|niveles|mundos|enemigos|lista|reparto', re.I)

SIGNALS = [  # (regex, puntos, tipo, título)
 (r'r[eé]cord(s)? Guinness|Libro Guinness|Guinness World Records', 6, 'anecdota', 'Récord Guinness'),
 (r'huevos? de pascua|easter eggs?', 6, 'secreto', 'Huevo de pascua'),
 (r'\b(se cancel[oó]|fue cancelad[oa]|cancelaci[oó]n)\b', 5, 'cortado', 'Lo que pudo ser'),
 (r'\b(originalmente|inicialmente|en un principio|en principio|en un inicio|en sus inicios)\b', 4, 'cortado', 'Al principio iba a ser distinto'),
 (r'\b(iba a|iban a|se plane[oó]|estaba previsto|estaba planeado|ten[ií]a previsto|pensaba incluir|se pens[oó] en)\b', 4, 'cortado', 'Lo que pudo ser'),
 (r'\b(se descart[oó]|fue descartad|fueron descartad|se elimin[oó]|fue eliminad|fueron eliminad|se suprimi[oó]|quedaron fuera|se quedaron fuera|recortad)', 5, 'cortado', 'Contenido cortado'),
 (r'\b(c[oó]digo secreto|truco|trucos|contrase[ñn]a|c[oó]digo Konami)\b', 4, 'truco', 'Truco'),
 (r'\b(secreto|oculto|oculta|escondid[oa]s?|desbloquea)\b', 3, 'secreto', 'Algo escondido'),
 (r'\bcensur', 5, 'anecdota', 'Censura'),
 (r'\b(prohibid[oa]|retirad[oa] del mercado|demanda|demand[oó]|pol[eé]mica|controversia)\b', 4, 'anecdota', 'Polémica'),
 (r'\b(el|la) (primer|primera|primero)\b|\bprimer (juego|videojuego|t[ií]tulo)|\bfue el primero\b', 4, 'anecdota', 'Fue el primero'),
 (r'\b(el|la) [uú]nic[oa]\b|\bel [uú]nico\b', 3, 'anecdota', 'Caso único'),
 (r'\b(millones de (copias|unidades|ejemplares)|m[aá]s vendid[oa])', 4, 'anecdota', 'Ventas'),
 (r'\b(inspir[oó]|inspirad[oa]s?|inspiraci[oó]n|se bas[oó]|basad[oa] en|homenaje|en honor a|parodia)\b', 4, 'anecdota', 'De dónde salió'),
 (r'\b(nombre|t[ií]tulo) (proviene|procede|viene|deriva|se debe|hace referencia)|\bse llam[oó] as[ií]\b|\bsignifica\b', 5, 'anecdota', 'El origen del nombre'),
 (r'\b(referencia a|cameo|aparece como|hace un cameo|aparici[oó]n especial)\b', 3, 'secreto', 'Un guiño'),
 (r'\b(error de programaci[oó]n|fallo de programaci[oó]n|glitch|bug)\b', 3, 'secreto', 'Un fallo famoso'),
 (r'\b(speedrun|speedrunners?)\b', 3, 'anecdota', 'Speedrun'),
 (r'\bpresupuesto\b|\bmillones de (d[oó]lares|yenes|euros)', 3, 'anecdota', 'Cómo se hizo'),
 (r'\b\d+ (artistas|programadores|personas|desarrolladores|miembros|empleados)\b', 3, 'anecdota', 'Cómo se hizo'),
 (r'\bnombre en clave\b|\bt[ií]tulo provisional\b|\bt[ií]tulo de trabajo\b', 5, 'cortado', 'Al principio iba a ser distinto'),
 (r'\b(prototipo|versi[oó]n beta|demo t[eé]cnica)\b', 2, 'cortado', 'Lo que pudo ser'),
 (r'\b(compus[oi]|compositor|banda sonora|orquesta|canci[oó]n)\b', 2, 'anecdota', 'La música'),
 (r'\b(doblaje|dobl[oó]|voz de|puso voz|actor de voz|actriz de voz)\b', 2, 'anecdota', 'Las voces'),
 (r'\b(meses|años|semanas) de desarrollo|\bdesarrollo dur[oó]|\btard[oó]\b.*\ben (desarrollarse|terminarse)|\bpersonas\b.*\bequipo\b|\bequipo de\b.*\bpersonas\b', 3, 'anecdota', 'Cómo se hizo'),
 (r'\b(Miyamoto|Kojima|Sakaguchi|Uematsu|Iwata|Aonuma|Sakurai|Kondo|Kamiya|Mikami|Ueda|Itoi|Horii|Toriyama|Yuji Naka|Naka)\b', 2, 'anecdota', 'Cómo se hizo'),
 (r'\b(motor gr[aá]fico|polígonos|memoria|megabits|kilobytes|megabytes|cartucho|chip)\b', 2, 'anecdota', 'Por dentro'),
 (r'\b(nunca (lleg[oó]|sali[oó])|solo (sali[oó]|se lanz[oó]|en Jap[oó]n)|exclusivamente en Jap[oó]n|no sali[oó] de Jap[oó]n)\b', 4, 'anecdota', 'Solo en Japón'),
 (r'\b(aficionados|fans)\b.*\b(traduc|parche|remake|port)', 3, 'anecdota', 'Cosa de fans'),
]
SIGNALS = [(re.compile(a, re.I), p, t, h) for a, p, t, h in SIGNALS]
BORING = re.compile(r'(puntuaci[oó]n|calificaci[oó]n|nota (de|media)|le otorg[oó]|le dio un|obtuvo un|sobre (10|100|cinco|diez)|/10|/100|\d+ de \d+ puntos|Metacritic|GameRankings|Famitsu|IGN|GameSpot|rese[ñn]a|cr[ií]tic[oa]s? (elogi|destac|alab)|el (sitio|portal) web|la revista|seg[uú]n (la|el) (revista|sitio))', re.I)
BAD_START = re.compile(r'^(Esto|Este|Esta|Estos|Estas|Ese|Esa|Esos|Esas|Aquel|Dicho|Dicha|Dichos|Ambos|Ambas|Allí|Ahí|Él|Ella|Ellos|Ellas|Le |Les |Lo |La cual|El cual|Posteriormente|Luego|Más tarde|Tras esto|Después de esto|En cambio|Por ello|Por eso|Por lo tanto|Así,|Así que|Entonces|Con esto|De este modo|De esta forma|Otro|Otra|Otros|Otras|El otro|La otra|Este último|Esta última|Por su parte|A su vez|En este|En esta|En ese|En esa|En dicho|En dicha|Según él|Según ella|Ver |Véase)\b')
STRIP_START = re.compile(r'^(Además|Asimismo|También|Igualmente|Sin embargo|No obstante|Por otro lado|Por otra parte|Curiosamente|De hecho|Cabe destacar que|Cabe mencionar que|Cabe señalar que|Es de destacar que|Hay que destacar que)\s*,?\s*', re.I)

PRETERITE_START = re.compile(r'^(?!(?:Se|No|Nintendo|Sony|Sega|Capcom|Konami|Square|Rare|Microsoft|Atari|Namco|Bandai|Hudson|Taito|Enix|Ubisoft|Activision|Eidos|Valve|Bungie|Naughty|Insomniac|Game Freak|HAL|Retro|Treasure|Ocarina|Mario|Link|Zelda|Sonic|Crash|Halo)\b)[A-ZÁÉÍÓÚ][a-záéíóúñ]+(ó|ió|aron|ieron|aba|aban|ía|ían)\b')
CONTEXT_START = re.compile(r'^(En aquel momento|Por aquel entonces|En ese momento|En aquel entonces|En esa época|Para ello|Para esto|Por este motivo|Por esta razón|Por ese motivo|Debido a esto|Debido a ello|A pesar de ello|A pesar de esto|A pesar de eso|Aun así|Aún así|Finalmente|Al final|Al mismo tiempo|Mientras tanto|Durante este|Durante esta|Durante ese|Durante esa|Con ello|Con esto|Gracias a esto|Gracias a ello|En respuesta|Como resultado|Como consecuencia|En consecuencia|Al respecto|Sobre esto|Sobre ello|Respecto a esto|Tal y como|Como se|Del mismo modo|De igual manera|De igual forma|Igual que|Junto a esto|En total|En definitiva|En resumen|Al igual que|En comparación)\b', re.I)
CONTEXT_ANY = re.compile(r'\b(dicho|dicha|dichos|dichas|este último|esta última|estos últimos|ello|esto|eso|aquel|aquella|aquellos|aquellas|el mismo año|ese mismo|esa misma|el anterior|la anterior|lo anterior|mencionad[oa]s?|citad[oa]s? anteriormente|lo cual|la cual)\b', re.I)
PRESS = re.compile(r'\b(IGN|GameSpot|Entertainment Weekly|Edge|Nintendo Power|Electronic Gaming Monthly|EGM|GamePro|Eurogamer|Game Informer|Hobby Consolas|Meristation|MeriStation|1UP|1UP\.com|Kotaku|Polygon|Destructoid|GameTrailers|Computer and Video Games|CVG|Official Nintendo Magazine|Nintendo Life|Jeuxvideo|Gamekult|Allgame|AllGame|GameZone|GamesRadar|PC Gamer|X-Play|Vandal|3DJuegos|Micromanía|Superjuegos|Nintendo Acción|Revista Oficial|redactor|redactora|editor de|reseñ|análisis de|analista|crítico|crítica especializada|la prensa)\b', re.I)

def clean_wikicode(text):
    text = re.sub(r'<ref[^>/]*/>', '', text)
    text = re.sub(r'<ref[^>]*>.*?</ref>', '', text, flags=re.S | re.I)
    text = re.sub(r'<!--.*?-->', '', text, flags=re.S)
    return text

KEEP_TPL = re.compile(r'^(esd|lang|nihongo|nowrap|cita|sic|small|abbr|ill|interlanguage link|enlace interlingüístico|ei|en|ja|tooltip|subst:.*)$', re.I)
def tpl_text(t):
    n = str(t.name).strip().lower()
    if n in ('esd', 'nowrap', 'small', 'sic'):
        return t.params[0].value.strip_code().strip() if t.params else ''
    if n in ('lang', 'ill', 'enlace interlingüístico', 'ei', 'interlanguage link', 'nihongo'):
        if n == 'lang' and len(t.params) >= 2: return t.params[1].value.strip_code().strip()
        return t.params[0].value.strip_code().strip() if t.params else ''
    if n in ('abbr', 'tooltip'):
        return t.params[0].value.strip_code().strip() if t.params else ''
    if n in ('fecha', 'fecha de lanzamiento', 'date'):
        return None
    return ''

BAD_TPL_LEFT = object()
def to_plain(wikicode):
    code = mwp.parse(str(wikicode))
    for t in list(code.filter_templates(recursive=False)):
        try:
            r = tpl_text(t)
        except Exception:
            r = ''
        if r is None:
            try: code.replace(t, ' ␀ ')  # marca: había una fecha/plantilla con datos → frase no fiable
            except ValueError: pass
        else:
            try: code.replace(t, r)
            except ValueError: pass
    for tag in list(code.filter_tags(recursive=False)):
        nm = str(tag.tag).lower()
        if nm in ('gallery', 'table', 'math', 'timeline', 'div', 'center', 'blockquote', 'poem', 'score', 'sup', 'sub'):
            try: code.replace(tag, ' ␀ ' if nm in ('sup', 'sub', 'math') else '')
            except ValueError: pass
    s = code.strip_code(normalize=True, collapse=True)
    s = re.sub(r"'{2,}", '', s)
    s = re.sub(r'\[\[(?:Archivo|File|Imagen|Image):[^\]]*\]\]', '', s)
    s = re.sub(r'\{\|.*?\|\}', '', s, flags=re.S)
    s = s.replace(' ', ' ')
    return s

SENT_SPLIT = re.compile(r'(?<=[.!?»”"])\s+(?=[A-ZÁÉÍÓÚÑ¿¡«“"0-9])')
ABBR = re.compile(r'\b(EE\. ?UU|Sr|Sra|Dr|Dra|etc|aprox|n\.º|núm|vol|ed|p|pp|Jr|Inc|Co|Ltd|St|vs|a\. ?C|d\. ?C)\.$', re.I)

def sentences(par):
    parts = SENT_SPLIT.split(par)
    out, buf = [], ''
    for p in parts:
        buf = (buf + ' ' + p).strip() if buf else p
        if ABBR.search(buf) or re.search(r'\b[A-Z]\.$', buf):
            continue
        out.append(buf); buf = ''
    if buf: out.append(buf)
    return out

def good_sentence(s, title_words):
    if '␀' in s: return None
    s = s.strip().strip('*#:; ').strip()
    s = STRIP_START.sub('', s)
    if not s: return None
    s = s[0].upper() + s[1:]
    if len(s) < 55 or len(s) > 340: return None
    if not re.search(r'[.!?»”"]$', s): return None
    if BAD_START.match(s): return None
    if re.search(r'\(\s*\)|\(\s*[,;]|\s[,.;:]|\[|\]|\{|\}|\|\s|=|https?:|www\.|\s{2,}|<|>|^\W', s): return None
    if s.count('«') != s.count('»') or s.count('(') != s.count(')') or s.count('"') % 2: return None
    if re.search(r'\b(citation needed|cita requerida|sin referencias)\b', s, re.I): return None
    if re.search(r'\b(mencionad[oa]s? anteriormente|ya mencionad|antes mencionad|como se ha dicho|véase|ver más abajo|a continuación|siguiente[s]?:)', s, re.I): return None
    if s.endswith(':'): return None
    if PRETERITE_START.match(s): return None
    if CONTEXT_START.match(s): return None
    if CONTEXT_ANY.search(s): return None
    if PRESS.search(s): return None
    return s

HEAD_RX = re.compile(r'^(={2,6})\s*(.*?)\s*\1\s*$', re.M)
def sections(code):
    """[(ruta de títulos, wikitexto)] por sección, nivel por nivel (a mano: una etiqueta sin cerrar no se come el resto)."""
    text = str(code)
    out, path, last, lastpath = [], [], 0, [(1, 'intro')]
    for m in HEAD_RX.finditer(text):
        out.append(([p[1] for p in lastpath], text[last:m.start()]))
        lvl = len(m.group(1)); name = re.sub(r"'{2,}|\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", lambda x: x.group(1) or '', m.group(2)).strip()
        path = [p for p in path if p[0] < lvl] + [(lvl, name)]
        lastpath = [(1, 'intro')] + path; last = m.end()
    out.append(([p[1] for p in lastpath], text[last:]))
    return out

MIN_SCORE = 5
DEFN = re.compile(r'\b(es un (videojuego|juego)|es una (secuela|precuela|aventura|entrega)|fue desarrollad[oa] por|desarrollad[oa] por .{0,80} y (publicad|distribuid)|forma parte de la (saga|serie)|es la (primera|segunda|tercera|cuarta|quinta) entrega|es el (primer|segundo|tercer|cuarto|quinto) (juego|título|videojuego|capítulo)|se sit[uú]a|la historia (sigue|narra|transcurre)|el jugador (controla|asume|toma))', re.I)
LABELS = [
 (r'curiosidad|datos? curios|trivia|an[eé]cdota', 'Curiosidades'), (r'huevos? de pascua|easter|secreto|oculto|desbloqueable|cameo|referencias', 'Secretos'),
 (r'contenido (eliminado|descartado|cortado|no usado|in[eé]dito)|cancel|beta|prototipo', 'Contenido cortado'),
 (r'errores|glitch|speedrun|r[eé]cord', 'Errores y récords'), (r'rumores', 'Rumores'),
 (r'censura|controversia|pol[eé]mica', 'Polémica'), (r'localizaci|traducci', 'Traducción'),
 (r'm[uú]sica|banda sonora|audio|sonido', 'Música'), (r'doblaje|reparto|voces', 'Voces'),
 (r'ventas|comercial', 'Ventas'), (r'premios|reconocim', 'Premios'), (r'recepci[oó]n', 'Recepción'),
 (r'legado|influencia|impacto|sucesor', 'Legado'), (r'aficionados|fans|descompil', 'Cosa de fans'),
 (r'lanzamiento|marketing|publicidad|promoci', 'Lanzamiento'), (r'versiones|diferencias|relanzamiento|reedici|adaptaci|port', 'Versiones'),
 (r'desarrollo|producci[oó]n|concepci[oó]n|dise[ñn]o|historia', 'Desarrollo'),
]
LABELS = [(re.compile(a, re.I), b) for a, b in LABELS]
def sec_label(path, trivia):
    for n in reversed(path):
        for rx, lab in LABELS:
            if rx.search(n): return lab
    return 'Curiosidades' if trivia else 'Desarrollo'

def classify(s):
    score, tipo, head = 0, 'anecdota', None
    best = 0
    for rx, p, t, h in SIGNALS:
        if rx.search(s):
            score += p
            if p > best: best, tipo, head = p, t, h
    return score, tipo, head

def extract(title, text, maxn=6, min_score=None):
    ms = MIN_SCORE if min_score is None else min_score
    text = clean_wikicode(text)
    code = mwp.parse(text)
    tw = set(re.findall(r'\w+', title.lower()))
    cands = []
    seen = set()
    for path, body in sections(code):
        names = ' / '.join(path)
        intro = path == ['intro']
        if intro: body = re.sub(r'\{\{\s*(Ficha|Infobox)[\s\S]*?\n\}\}', '', body, count=1, flags=re.I)
        if not intro and any(SKIP_H.search(n) for n in path[1:]) and not any(TRIVIA_H.search(n) for n in path):
            continue
        trivia = any(TRIVIA_H.search(n) for n in path)
        if not intro and not trivia and not any(BODY_H.search(n) for n in path[1:]):
            continue
        # párrafos y viñetas
        lines = []
        for ln in body.split('\n'):
            l = ln.strip()
            if not l or l.startswith(('{|', '|', '!', '[[Archivo', '[[File', '[[Imagen', '{{', '}}', '<gallery')): 
                if l.startswith('{{') and not l.endswith('}}'):
                    pass
                continue
            lines.append(l)
        for l in lines:
            bullet = l.startswith(('*', '#'))
            plain = to_plain(l.lstrip('*#:; '))
            plain = re.sub(r'\s+', ' ', plain).strip()
            if not plain: continue
            sents = [plain] if (trivia and bullet and len(plain) <= 340) else sentences(plain)
            for i, s in enumerate(sents):
                g = good_sentence(s, tw)
                if not g: continue
                key = g[:60]
                if key in seen: continue
                seen.add(key)
                sc, tipo, head = classify(g)
                if BORING.search(g): sc -= 6
                if trivia: sc += 4
                if intro:
                    if DEFN.search(g): continue
                    sc -= 1
                if re.search(r'\d', g): sc += 1
                if i == 0 and not bullet: sc += 0.5
                if re.search(r'\b(cr[ií]tica|cr[ií]ticos)\b', g, re.I): sc -= 2
                if re.search(r'\bfue (lanzad|publicad|puesto a la venta)[oa]? (el|en)\b', g) and sc < 6: sc -= 3
                if head is None:
                    if trivia: head = 'Curiosidad'
                    else: continue
                cands.append({'score': sc, 'tipo': tipo, 'titulo': head, 'texto': g, 'sec': names, 'label': sec_label(path, trivia)})
    cands.sort(key=lambda c: -c['score'])
    out, heads = [], {}
    for c in cands:
        if c['score'] < ms: break
        if min_score is None and heads.get(c['label'], 0) >= 2: continue
        heads[c['label']] = heads.get(c['label'], 0) + 1
        out.append(c)
        if len(out) >= maxn: break
    return out
