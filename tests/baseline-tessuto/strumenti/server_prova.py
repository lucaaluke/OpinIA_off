# Server di prova per la baseline del tessuto: serve interfaccia/ e tests/ e risponde con dati finti, tutti in memoria.
# Non legge né scrive l'archivio delle opinioni, il turno o i provvedimenti veri, e non usa Whisper né Ollama.
# uso: PORTA=8767 python3 -I tests/baseline-tessuto/strumenti/server_prova.py <cartella del repository>
import json, os, sys, time, mimetypes
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

RADICE = os.path.abspath(sys.argv[1])
# opinioni per articolo (1-54) del turno finto
CONTI = [5,3,16,7,2,0,2,2,6,3,6,0,2,2,9,5,2,2,2,0,13,2,0,4,2,0,5,2,3,2,4,11,3,6,5,10,2,4,2,3,6,2,3,0,0,2,2,5,3,2,2,0,4,2]
TESTO = "Vorrei che la scuola pubblica fosse davvero gratuita per tutti, libri compresi."
ANALISI = {"testo": TESTO, "concetti": ["scuola pubblica", "gratuita"], "articolo": "Art. 34",
           "titolo_articolo": "Diritto allo studio", "alternativa": ""}
ATTESA_TRASCRIZIONE, ATTESA_ANALISI = 2.0, 3.0   # secondi: il tempo dei modelli, simulato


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
            return self.manda({"numero": 1, "stato": "aperto", "adesso": time.time(), "resta": 369, "durata": 900,
                               "in_pausa": False, "vincitore": None, "motivo": None, "opinioni": sum(CONTI),
                               "articoli": [{"codice": str(i + 1), "n": n, "titolo": ""} for i, n in enumerate(CONTI) if n]})
        if p.startswith('/avanzamento/'):
            return self.manda({"passo": "concetti", "tappe": []})
        if p in ('/dati', '/provvedimenti', '/concetti'):
            return self.manda([] if p != '/provvedimenti' else {})
        if p == '/articoli':
            return self.manda({})
        return self.manda({}, codice=404)

    def do_POST(self):
        p = self.path.split('?')[0]
        n = int(self.headers.get('Content-Length') or 0)
        if n:
            self.rfile.read(n)   # l'audio o il testo: letti e scartati
        if p == '/trascrivi':
            time.sleep(ATTESA_TRASCRIZIONE)
            return self.manda({"testo": TESTO})
        if p == '/analizza':
            time.sleep(ATTESA_ANALISI)
            return self.manda(ANALISI)
        return self.manda({}, codice=404)


ThreadingHTTPServer(('127.0.0.1', int(os.environ.get('PORTA', '8767'))), Gestore).serve_forever()
