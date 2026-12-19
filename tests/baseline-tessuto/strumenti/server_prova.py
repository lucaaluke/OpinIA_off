# Server di prova per la baseline del tessuto: serve interfaccia/ e tests/ e risponde con dati finti, tutti in memoria.
# Non legge né scrive l'archivio delle opinioni, il turno o i provvedimenti veri, e non usa Whisper né Ollama.
# uso: PORTA=8767 python3 -I tests/baseline-tessuto/strumenti/server_prova.py <cartella del repository>
# POCHE=1: un turno appena cominciato, con sei opinioni. TOCCATI=34,4,18: gli articoli dell'opinione di chi parla.
# ATTESA_BOZZA=1.5: i secondi in più per scrivere la bozza dopo l'analisi. BOZZA=0: il server non la manda (quello vero la manda sempre).
# TAPPA_PERSA=1: la bozza arriva solo con la risposta, come se l'ultima lettura di /avanzamento si fosse persa.
# CONTRARIE=2: quante voci di ogni articolo sono contro la sua proposta. OPPOSTE=34,40: gli articoli con voci alla pari, senza proposta.
import json, os, random, re, sys, time, mimetypes
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from urllib.parse import parse_qs, urlsplit

RADICE = os.path.abspath(sys.argv[1])
# opinioni per articolo (1-54) del turno finto
CONTI = [5,3,16,7,2,0,2,2,6,3,6,0,2,2,9,5,2,2,2,0,13,2,0,4,2,0,5,2,3,2,4,11,3,6,5,10,2,4,2,3,6,2,3,0,0,2,2,5,3,2,2,0,4,2]
if os.environ.get('POCHE'):
    CONTI = [0] * 54
    for a in (3, 34, 34, 36, 32, 9):
        CONTI[a - 1] += 1
with open(os.path.join(RADICE, 'costituzione.json'), encoding='utf-8') as f:
    ARTICOLI = {str(a["numero"]): a for a in json.load(f)["articoli"] if int(a["numero"]) <= 54}
DURATA, RESTA = 900, 369
INDICE = {n: {"titolo": a["titolo"], "argomento": a["argomento"].split(",")[0].strip(), "area": a["area"]}
          for n, a in ARTICOLI.items()}
# Le opinioni finte, sempre le stesse: una su cinque tocca due articoli, i temi sono le parole chiave dell'articolo.
caso = random.Random(7)
def opinioni_finte():
    mancano = {str(i + 1): n for i, n in enumerate(CONTI) if n}
    voci = []
    while mancano:
        a = caso.choice([c for c, n in mancano.items() for _ in range(n)])
        articoli = [a]
        altri = [c for c in mancano if c != a]
        if altri and caso.random() < .22:
            articoli.append(caso.choice(altri))
        temi = []
        for c in articoli:
            mancano[c] -= 1
            if not mancano[c]:
                del mancano[c]
            chiavi = [k.strip() for k in ARTICOLI[c]["argomento"].split(",")][:3]
            temi.append({"tema": chiavi[min(len(chiavi) - 1, int(caso.random() ** 1.8 * len(chiavi)))], "articolo": c})
        voci.append({"id": len(voci) + 1, "articoli": articoli, "temi": temi})
    for v, t in zip(voci, sorted(caso.uniform(5, DURATA - RESTA) for _ in voci)):
        v["momento"] = round(t, 1)
    return voci
VOCI = opinioni_finte()
PROVVISORI = {}
# Il turno finto si può chiudere e riaprire; la stesura dura ATTESA_STESURA secondi.
TURNO = {"numero": 2, "stato": "aperto", "vincitore": None}
ATTESA_STESURA = float(os.environ.get('ATTESA_STESURA', '4'))
FRASI = ["Vorrei che la scuola pubblica fosse davvero gratuita per tutti, libri compresi.", "Studiare fuori sede costa troppo.",
         "Molti ragazzi bravi smettono perché la famiglia non ce la fa.", "Servono borse di studio che arrivino in tempo.",
         "Le mense e i trasporti per chi studia dovrebbero essere garantiti, soprattutto nei paesi piccoli dove la scuola più vicina è a un'ora di autobus."]
def provvedimento(codice, n):
    commi = [c.strip() for c in ARTICOLI[codice]["testo"].split("\n") if c.strip()]
    return {"numero": codice, "articolo": "Art. " + codice, "titolo_articolo": ARTICOLI[codice]["titolo"], "nuovo_diritto": False,
            "intervento": "Aggiungere in fine il seguente comma:", "titolo": "Libri e trasporti gratuiti per chi studia",
            "testo": "La Repubblica garantisce a chi frequenta la scuola pubblica i libri di testo e il trasporto, senza costi per le famiglie.",
            "sintesi": "Libri e trasporti gratuiti.", "basato_su": n, "orario": "18:00:00",
            "confronto": {"prima": "\n\n".join(commi), "prefisso": "\n\n".join([*commi, ""]), "suffisso": ""}}
TOCCATI = os.environ.get('TOCCATI', '34').split(',')
TESTO = "Vorrei che la scuola pubblica fosse davvero gratuita per tutti, libri compresi."
ANALISI = {"testo": TESTO, "concetti": ["scuola pubblica", "gratuita"], "articolo": "Art. " + TOCCATI[0],
           "titolo_articolo": ARTICOLI[TOCCATI[0]]["titolo"], "alternativa": "",
           "assegnazioni": [{"articolo": "Art. " + a, "titolo_articolo": ARTICOLI[a]["titolo"]} for a in TOCCATI]}
ATTESA_TRASCRIZIONE = 2.0   # secondi: il tempo dei modelli, simulato
ATTESA_ANALISI = float(os.environ.get('ATTESA_ANALISI', '3'))
# Le tappe del ragionamento come le manda macchina.py: quando arrivano (quota dell'analisi), il passo e i messaggi.
VICINI = list(dict.fromkeys(TOCCATI + ["34", "33", "30", "9"]))[:5]
TAPPE = [
    (.05, "concetti", {"testo": "È un'opinione comprensibile, non rumore.", "nota": "", "tipo": "capita"}),
    (.55, "articolo", {"testo": "Concetti chiave: " + " · ".join(ANALISI["concetti"]), "nota": "", "tipo": "concetti",
                       "concetti": ANALISI["concetti"]}),
    (.55, "articolo", {"testo": "Articoli vicini per le parole: " + ", ".join(VICINI), "nota": "Ora scelgo quello giusto.",
                       "tipo": "candidati", "articoli": [{"codice": a, "titolo": ARTICOLI[a]["titolo"]} for a in VICINI]}),
] + [(1., "articolo", {"testo": f"Scelgo l'Art. {a} · {ARTICOLI[a]['titolo']}", "tipo": "scelta", "articolo": a, "titolo": ARTICOLI[a]["titolo"],
                       "nota": "Chiede che l'istruzione sia davvero gratuita per tutti, libri compresi." if a == "34" else ""}) for a in TOCCATI]
# La bozza arriva dopo l'archiviazione, come in macchina.py: una sola, più generale, se gli articoli sono più di uno.
ATTESA_BOZZA = float(os.environ.get('ATTESA_BOZZA', '1.5')) if os.environ.get('BOZZA', '1') != '0' else 0
if ATTESA_BOZZA:
    UNO = len(TOCCATI) == 1
    TAPPE.append((1 + ATTESA_BOZZA / ATTESA_ANALISI, "articolo", {
        "testo": "Nella scuola dell’obbligo i libri di testo sarebbero gratis per tutti." if UNO else
                 "Nella scuola dell’obbligo libri, mensa e trasporto sarebbero gratuiti.",
        "regola": "Lo Stato li comprerebbe con un fondo nazionale e le scuole li darebbero in comodato, da restituire a fine anno." if UNO else
                  "Una legge coprirebbe questi costi con un fondo nazionale e le Regioni risponderebbero dei servizi, con controlli ogni anno.",
        "nota": "Scritta dall’IA a partire dalla tua richiesta.", "tipo": "bozza", "codici": TOCCATI, "ipotesi": False, "nuovo": False}))
inizi = {}   # chiave di avanzamento → (rotta, quando è partita)


class Gestore(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def manda(self, corpo, tipo='application/json', codice=200):
        if isinstance(corpo, (dict, list)):
            corpo = json.dumps(corpo).encode()
        self.send_response(codice)
        self.send_header('Content-Type', tipo)
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(corpo)

    def file(self, percorso):
        f = os.path.normpath(os.path.join(RADICE, percorso))
        if not f.startswith(RADICE + os.sep) or not os.path.isfile(f):
            return self.manda(b'', 'text/plain', 404)
        with open(f, 'rb') as d:
            return self.manda(d.read(), mimetypes.guess_type(f)[0] or 'application/octet-stream')

    def do_GET(self):
        p = self.path.split('?')[0]
        if p == '/':
            return self.file('interfaccia/materia.html')
        if p.startswith('/interfaccia/') or p.startswith('/tests/'):
            return self.file(p.lstrip('/'))
        if p == '/turno':
            conti = {}
            for v in VOCI:
                for a in v["articoli"]:
                    conti[a] = conti.get(a, 0) + 1
            dati = {**TURNO, "precedente": "9", "adesso": time.time(), "resta": RESTA, "durata": DURATA,
                    "in_pausa": False, "motivo": None, "opinioni": len(VOCI), "voci": VOCI,
                    "articoli": [{"codice": a, "n": n, "titolo": ARTICOLI[a]["titolo"]} for a, n in conti.items()]}
            if parse_qs(urlsplit(self.path).query).get("indice") == ["1"]:
                dati["indice"] = INDICE
            return self.manda(dati)
        if p == '/provvedimento/precedente':
            return self.manda({**provvedimento("9", 3), "titolo": "Tempi certi contro l’inquinamento",
                               "testo": "Le amministrazioni pubblicano ogni anno i dati sull’inquinamento e fissano un termine per ridurlo.", "opinioni": FRASI[1:4]})
        if p.startswith('/articolo/'):
            codice = p.rsplit('/', 1)[1]
            if codice not in ARTICOLI:
                return self.manda({}, codice=404)
            n = sum(codice in v["articoli"] for v in VOCI)
            versione = (TURNO["numero"], codice, n)
            opposte = codice in os.environ.get('OPPOSTE', '').split(',')
            if n and not opposte and versione not in PROVVISORI:
                time.sleep(ATTESA_STESURA)
                PROVVISORI[versione] = provvedimento(codice, n)["testo"]
            return self.manda({"numero": int(codice), "titolo": ARTICOLI[codice]["titolo"], "turno": versione[0],
                               "opinioni": n, "basato_su": n, "aggiornato": True, "provvedimento": PROVVISORI.get(versione),
                               "opposte": opposte, "contrarie": min(n - 1, int(os.environ.get('CONTRARIE', '0'))) if n else 0})
        if '/opinioni/' in p:
            n = sum(p.rsplit('/', 1)[1] in v["articoli"] for v in VOCI)
            frasi = [FRASI[i % len(FRASI)] for i in range(n)]
            return self.manda({"opinioni": frasi, "frasi_prova": FRASI[:3]} if 'anteprima' in self.path else frasi)
        if p.startswith('/avanzamento/'):
            rotta, inizio = inizi.get(p.rsplit('/', 1)[1], (None, 0))
            if rotta is None:
                return self.manda({}, codice=404)
            quota = (time.time() - inizio) / ATTESA_ANALISI
            arrivate = [t for t in TAPPE if t[0] <= quota] if rotta == '/analizza' else []
            passo = 'trascrizione' if rotta == '/trascrivi' else arrivate[-1][1] if arrivate else 'concetti'
            persa = lambda t: os.environ.get('TAPPA_PERSA') and t["tipo"] == "bozza"
            return self.manda({"passo": passo, "tappe": [t[2] for t in arrivate if not persa(t[2])]})
        if p in ('/dati', '/provvedimenti', '/concetti'):
            return self.manda([] if p != '/provvedimenti' else {})
        if p == '/articoli':
            return self.manda(INDICE)
        return self.manda({}, codice=404)

    def do_POST(self):
        p = self.path.split('?')[0]
        n = int(self.headers.get('Content-Length') or 0)
        if self.headers.get('X-Avanzamento'):
            inizi[self.headers['X-Avanzamento']] = (p, time.time())
        if n:
            self.rfile.read(n)   # l'audio o il testo: letti e scartati
        if p == '/trascrivi':
            time.sleep(ATTESA_TRASCRIZIONE)
            return self.manda({"testo": TESTO})
        if p in ('/turno/avanti', '/turno/nuovo'):
            conti = {a: sum(a in v["articoli"] for v in VOCI) for v in VOCI for a in v["articoli"]}
            if p == '/turno/nuovo':
                VOCI.clear()
                TURNO.update(numero=TURNO["numero"] + 1, stato="aperto", vincitore=None)
            else:
                TURNO.update(stato="concluso", vincitore=max(conti, key=conti.get) if conti else None)
            self.path = '/turno'
            return self.do_GET()
        if '/provvedimento' in p:
            time.sleep(ATTESA_STESURA)
            codice = p.rsplit('/', 1)[1]
            if codice in os.environ.get('OPPOSTE', '').split(','):
                return self.manda({"errore": "Le opinioni su questo articolo chiedono cose opposte: nessuna proposta."}, codice=409)
            return self.manda(provvedimento(codice, sum(codice in v["articoli"] for v in VOCI)))
        if p == '/analizza':
            time.sleep(ATTESA_ANALISI + ATTESA_BOZZA)
            VOCI.append({"id": len(VOCI) + 1, "articoli": TOCCATI, "momento": DURATA - RESTA,
                         "temi": [{"tema": c, "articolo": TOCCATI[min(i, len(TOCCATI) - 1)]} for i, c in enumerate(ANALISI["concetti"])]})
            return self.manda({**ANALISI, "id": len(VOCI), **({"bozza": TAPPE[-1][2]} if ATTESA_BOZZA else {})})
        return self.manda({}, codice=404)


ThreadingHTTPServer(('127.0.0.1', int(os.environ.get('PORTA', '8767'))), Gestore).serve_forever()
