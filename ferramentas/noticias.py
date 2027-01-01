"""Junta manchetes recentes em noticias.json, por setor. Só usa a biblioteca padrão."""
import html, json, re, sys, unicodedata, urllib.request, urllib.parse
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime

def google(q, br=True):
    return "https://news.google.com/rss/search?" + urllib.parse.urlencode({"q": q, **({"hl": "pt-BR", "gl": "BR", "ceid": "BR:pt-419"} if br else {"hl": "en-US", "gl": "US", "ceid": "US:en"})})

# O Google Notícias só manda o título. O Bing manda também um pedaço do texto, e a Filó precisa dele para explicar sem adivinhar.
def bing(q, br=True):
    return "https://www.bing.com/news/search?" + urllib.parse.urlencode({"q": q, "format": "rss", "qft": 'sortbydate="1"', **({"setlang": "pt-BR", "cc": "BR"} if br else {"setlang": "en-US", "cc": "US"})})

# setor: (dias, máximo total, [(fonte, endereço, máximo por fonte, letras do resumo)])
# Agência Brasil, Câmara e Senado são públicas e deixam reproduzir o texto: delas vem um pedaço maior.
SETORES = {
    "tec": (4, 44, [
        ("MIT News", "https://news.mit.edu/rss/topic/artificial-intelligence2", 4, 350),
        ("MIT Technology Review", "https://www.technologyreview.com/feed/", 4, 350),
        ("OpenAI", "https://openai.com/news/rss.xml", 3, 350),
        ("Google", "https://blog.google/technology/ai/rss/", 3, 350),
        ("TechCrunch", "https://techcrunch.com/category/artificial-intelligence/feed/", 5, 350),
        ("Ars Technica", "https://arstechnica.com/feed/", 5, 350),
        ("The Verge", "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml", 4, 350),
        ("GitHub", "https://github.blog/feed/", 3, 350),
        ("IEEE Spectrum", "https://spectrum.ieee.org/feeds/feed.rss", 5, 350),
        ("G1", "https://g1.globo.com/rss/g1/tecnologia/", 5, 350),
        ("Tecnoblog", "https://tecnoblog.net/feed/", 6, 350),
        ("Olhar Digital", "https://olhardigital.com.br/feed/", 6, 350),
        ("Google DeepMind", "https://deepmind.google/blog/rss.xml", 3, 350)]),
    "brasil": (2, 48, [
        ("Agência Brasil", "https://agenciabrasil.ebc.com.br/rss/politica/feed.xml", 8, 1100),
        ("Agência Câmara", "https://www.camara.leg.br/noticias/rss/ultimas-noticias", 6, 1100),
        ("Agência Senado", "https://www12.senado.leg.br/noticias/feed/todasnoticias/RSS", 6, 1100),
        ("G1", "https://g1.globo.com/rss/g1/politica/", 7, 400),
        ("Folha", "https://feeds.folha.uol.com.br/poder/rss091.xml", 7, 400),
        ("Estadão", "https://www.estadao.com.br/arc/outboundfeeds/feeds/rss/sections/politica/", 7, 400),
        ("Gazeta do Povo", "https://www.gazetadopovo.com.br/feed/rss/republica.xml", 7, 400)]),
    "mundo": (2, 40, [
        ("Agência Brasil", "https://agenciabrasil.ebc.com.br/rss/internacional/feed.xml", 7, 1100),
        ("BBC", "https://feeds.bbci.co.uk/news/world/rss.xml", 9, 400),
        ("DW Brasil", "https://rss.dw.com/rdf/rss-br-all", 8, 400),
        ("G1", "https://g1.globo.com/rss/g1/mundo/", 8, 400),
        ("Folha", "https://feeds.folha.uol.com.br/mundo/rss091.xml", 8, 400)]),
    "europa": (14, 16, [("", bing(q), 15, 500) for q in (
        "visto Portugal brasileiros", "cidadania portuguesa brasileiros", "imigração Portugal AIMA", "visto Espanha brasileiros", "Alemanha visto trabalho brasileiros", "cidadania italiana brasileiros", "morar na Europa brasileiros visto", "nômade digital visto Europa", "ETIAS brasileiros")]
        + [("", google(q + " when:14d"), 40, 0) for q in (
        "visto brasileiros (Portugal OR Espanha OR Alemanha)", "imigração Portugal AIMA", "imigração Espanha visto residência", "Alemanha visto trabalho estrangeiros",
        "brasileiros cidadania (Itália OR Portugal OR Espanha)", "Europa visto trabalho (Irlanda OR Itália OR Holanda OR França) brasileiros", "\"nômade digital\" visto Europa", "ETIAS OR Schengen brasileiros")]),
    "xangai": (30, 16, [("", bing(q, br), 15, 500) for q, br in (
        ("Shanghai international students scholarship", False), ("Shanghai foreigners visa work", False), ("China K visa", False), ("China work permit foreigners", False), ("bolsa de estudos China brasileiros", True), ("visto China brasileiros", True))]
        + [("", google(q + " when:30d", br), 40, 0) for q, br in (
        ("Shanghai (visa OR scholarship OR foreigners OR \"international students\")", False), ("China (\"K visa\" OR \"work permit\" OR \"foreign talent\")", False),
        ("China scholarship international students 2027", False), ("bolsa de estudos China brasileiros", True), ("China visto brasileiros", True), ("Xangai brasileiros estudar OR trabalhar", True))]),
}
EUROPA = r"portugal|portugu|espanh|alemanh|\balem[ãa]|it[áa]lia|irlanda|holanda|fran[çc]a|europ|schengen|etias"
FILTRO = {
    "europa": lambda t: re.search(r"\bvistos?\b|imigra|nacionalidade|cidadania|n[oôó]made|resid[eê]ncia|\baima\b|etias|schengen|golden visa|blue card|estrangeiros", t, re.I) and re.search(EUROPA, t, re.I) and not re.search(r"dubai|[áa]fric|angola|moçambi|turista|futebol|jogador|militar|guiana|hor[óo]scopo", t, re.I),
    "xangai": lambda t: not re.search(r"touris|inbound|turist|revoga", t, re.I) and (re.search(r"shanghai|xangai", t, re.I) and re.search(r"visa|visto|scholarship|bolsa de estudo|foreign|estrangeir|expat|work permit|international student|intl student|talent|estudar|interc[âa]mbio", t, re.I)
        or re.search(r"\bk[- ]visa|china.*(work permit|visa polic|visa[- ]free|foreign (talent|workers|employees)|scholarship)|(visto|bolsas? de estudos?|interc[âa]mbio).*\bchin|\bchin.*(\bvistos?\b|bolsas? de estudos?|interc[âa]mbio)", t, re.I)),
}
# Em "morar fora", a mesma notícia sai em vários jornais: fica só uma.
SEM_IGUAIS = ("europa", "xangai")
def palavras(t): return {w[:6] for w in re.findall(r"\w{4,}", unicodedata.normalize("NFD", t.lower()).encode("ascii", "ignore").decode())}
def parecida(a, b): return len(a & b) >= 3 and len(a & b) / max(1, min(len(a), len(b))) >= .5
AGORA = datetime.now(timezone.utc)

def limpo(s, n):
    s = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html.unescape(html.unescape(s or "")))).strip()
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0] + "..."

def data(s):
    s = (s or "").strip()
    try: d = parsedate_to_datetime(s)
    except Exception:
        try: d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except ValueError: return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)

def ler(setor, nome, url, maximo, letras, dias):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; bancinha-noticias)"})
    raiz = ET.fromstring(urllib.request.urlopen(req, timeout=25).read())
    saida = []
    for it in raiz.iter():
        if it.tag.split("}")[-1] not in ("item", "entry"): continue
        c = {}
        for f in it:
            k = f.tag.split("}")[-1]
            v = f.get("href") if k == "link" and f.get("href") else (f.text or "")
            if v.strip(): c.setdefault(k, v)
        d = data(c.get("pubDate") or c.get("published") or c.get("date") or c.get("updated"))
        link = (c.get("link") or "").strip()
        if "redir.folha.com.br" in link and "*" in link: link = link.split("*", 1)[1]
        if "bing.com/news/apiclick" in link: link = link.replace("http://", "https://", 1)
        if not d or not link.startswith("https://") or d > AGORA + timedelta(hours=6) or AGORA - d > timedelta(days=dias): continue
        if "bing.com/news/apiclick" in link: link = (urllib.parse.parse_qs(urllib.parse.urlparse(link).query).get("url") or [""])[0].replace("http://", "https://", 1)
        t, fonte = limpo(c.get("title"), 200), nome or limpo(c.get("source") or c.get("Source"), 40)
        if not nome and fonte and t.endswith(" - " + fonte): t = t[:-len(fonte) - 3]
        if not t or (setor in FILTRO and not FILTRO[setor](t)): continue
        r = max((limpo(c.get(k), letras) for k in ("subtitle", "description", "summary", "encoded")), key=len) if letras else ""
        saida.append({"t": t, "l": link, "f": fonte, "d": d.astimezone(timezone.utc).date().isoformat(), "r": r, "_": d.timestamp()})
    return sorted(saida, key=lambda x: -x["_"])[:maximo]

try: velho = json.load(open("noticias.json", encoding="utf-8"))
except Exception: velho = {}
novo = {"em": AGORA.isoformat(timespec="seconds")}
for setor, (dias, total, fontes) in SETORES.items():
    itens, vistos = [], set()
    for nome, url, maximo, letras in fontes:
        try:
            x = ler(setor, nome, url, maximo, letras, dias); print(setor, nome or "Google Notícias", len(x))
            for i in x:
                k = re.sub(r"\W+", "", i["t"].lower())[:60]
                if k not in vistos and i["l"] not in vistos: vistos.update((k, i["l"])); itens.append(i)
        except Exception as e:
            print("falhou:", setor, nome, type(e).__name__, str(e)[:90])
    itens.sort(key=lambda x: -x["_"])
    if setor in SEM_IGUAIS:
        fica = []
        for x in itens:
            p = palavras(x["t"])
            igual = next((i for i, (_, q) in enumerate(fica) if parecida(p, q)), None)
            if igual is None: fica.append((x, p))
            elif x["r"] and not fica[igual][0]["r"]: fica[igual] = (x, p)
        itens = [x for x, _ in fica]
    for x in itens: del x["_"]
    novo[setor] = itens[:total] or velho.get(setor, [])
if not any(novo[s] for s in ("tec", "brasil", "mundo")): sys.exit("Nenhuma fonte respondeu; o arquivo antigo fica como está.")
json.dump(novo, open("noticias.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
