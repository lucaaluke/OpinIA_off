"""
Misura il percorso dalla frase all'articolo (e alla bozza) con le funzioni di produzione, come nella webapp.

    python3 valuta.py                                   le 104 opinioni di opinioni_prova.json
    python3 valuta.py --casi tests/casi_senso.json --bozza    i casi sul senso, con la bozza personale
    python3 valuta.py --solo 10,22,59                   solo alcuni
    python3 valuta.py --ripeti 3                        quanto cambia l'esito a parità di frase
    python3 valuta.py --progetto ../altra_copia         la stessa misura su un'altra versione del codice
    python3 valuta.py --opzione NESSUN_NESSO=1          con un'opzione di macchina.py cambiata

Serve Ollama con qwen2.5. Il codice gira in una copia temporanea: Whisper non si carica, il server non parte e l'archivio,
il turno e i provvedimenti veri non si aprono. Al modello arriva solo il testo della frase.
Le misure automatiche riguardano articoli, temi, astensioni e tempi. Se una tesi, un titolo o una bozza dicono davvero
quello che la persona sostiene lo può giudicare solo chi legge: il file salvato affianca l'esito al senso atteso.
"""
import argparse
import contextlib
import hashlib
import importlib.util
import io
import json
import re
import shutil
import statistics
import sys
import tempfile
import time
from pathlib import Path
from unittest.mock import MagicMock, patch

QUI = Path(__file__).resolve().parent
FILE = ("macchina.py", "opinia_core.py", "costituzione.json")


class Registratore:
    """Il client di Ollama, con la risposta grezza e i tempi di ogni chiamata."""
    def __init__(self, client, nomi, chiamate):
        self.client, self.nomi, self.chiamate = client, nomi, chiamate

    def chat(self, **domanda):
        inizio = time.perf_counter()
        r = self.client.chat(**domanda)
        self.chiamate.append({"passo": self.nomi.get(domanda["messages"][0]["content"], "?"), "risposta": r["message"]["content"],
                              "secondi": round(time.perf_counter() - inizio, 2),
                              "token_richiesta": r.get("prompt_eval_count"), "token_risposta": r.get("eval_count")})
        return r


@contextlib.contextmanager
def macchina(progetto):
    """Il modulo macchina.py di una cartella, caricato da una copia temporanea."""
    with tempfile.TemporaryDirectory(prefix="opinia_valuta_") as copia:
        for nome in FILE:
            shutil.copyfile(Path(progetto) / nome, Path(copia) / nome)
        sys.path.insert(0, copia)
        sys.modules.pop("opinia_core", None)
        try:
            with patch.dict(sys.modules, {"faster_whisper": MagicMock(), "av": MagicMock()}), contextlib.redirect_stdout(io.StringIO()):
                spec = importlib.util.spec_from_file_location("macchina_valutata", Path(copia) / "macchina.py")
                m = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(m)
            yield m
        finally:
            sys.path.remove(copia)


def prova(m, caso, chiamate, bozza):
    """Un'opinione dall'inizio alla fine, isolata da quelle prima."""
    m.contributi_archiviati.clear()
    chiamate.clear()
    voce = {"passo": None, "tappe": [], "motivi": {}, "aggiornato": 0}
    segnaposto = m._avanzamento_corrente.set(voce)
    log, inizio = io.StringIO(), time.perf_counter()
    r = {"id": str(caso["id"]), "testo": caso["testo"], "esito": "archiviata", "articoli": [], "concetti": [], "etichette": [], "temi": []}
    try:
        with contextlib.redirect_stdout(log):
            try:
                dati = m.analizza_testo(caso["testo"])
            except m.ModelloNonDisponibile:
                raise
            except (m.OpinioneNonCompresa, m.OpinioneRifiutata, m.AnalisiFallita) as e:
                dati, r["esito"] = None, type(e).__name__
            r["secondi"] = round(time.perf_counter() - inizio, 2)
            if dati:
                r.update({k: dati.get(k) or [] for k in ("concetti", "etichette", "temi")},
                         articoli=[int(re.search(r"\d+", a["articolo"])[0]) for a in dati["assegnazioni"]])
                if bozza:
                    inizio = time.perf_counter()
                    m.scrivi_bozza(dati)
                    tappa = next((t for t in voce["tappe"] if t["tipo"] == "bozza"), None)
                    r["bozza"] = {k: tappa[k] for k in ("testo", "regola", "nota") if k in tappa} if tappa else None
                    r["bozza_di_riserva"] = "\nBozza di riserva" in log.getvalue()   # il modello non ne ha data una buona
                    r["secondi_bozza"] = round(time.perf_counter() - inizio, 2)
    finally:
        m._avanzamento_corrente.reset(segnaposto)
    nota = next((t["nota"] for t in voce["tappe"] if t["tipo"] == "concetti"), "")
    quanti = re.match(r"(\d+) temi distinti", nota)
    r["n_temi"] = int(quanti[1]) if quanti else int(r["esito"] == "archiviata")
    # quanti articoli vedono le sole parole in comune: la ricerca di partenza, a parità di testo e titoli
    r["primi_12"] = m.articoli_candidati(" ".join([caso["testo"], *dict.fromkeys(r["etichette"])])) or []
    r.update(motivi=voce["motivi"], chiamate=list(chiamate), log=[x for x in log.getvalue().splitlines() if x.strip()][1:])
    return r


def percentile(valori, quota):
    valori = sorted(valori)
    return valori[min(len(valori) - 1, round(quota * (len(valori) - 1)))]


def misure(casi, righe):
    """{nome: "numeratore/denominatore"}: con i denominatori, perché poche decine di frasi non fanno una percentuale."""
    coppie = list(zip(casi, righe))
    collegabili = [(c, r) for c, r in coppie if c["esito_atteso"] == "collega"]
    altri = [(c, r) for c, r in coppie if c["esito_atteso"] != "collega"]
    ammessi = lambda c: [set(t["articoli_ammessi"]) for t in c["temi_attesi"]]
    collegamenti = [(a, set().union(*ammessi(c), set())) for c, r in coppie for a in r["articoli"]]
    temi = [(t, r) for c, r in collegabili for t in ammessi(c)]
    frazione = lambda elenco: f"{sum(map(bool, elenco))}/{len(elenco)}"
    tempi = [r["secondi"] for _, r in coppie]
    esito = {
        "frasi con tutti i temi sull'articolo giusto": frazione([all(t & set(r["articoli"]) for t in ammessi(c)) and set(r["articoli"]) <= set().union(*ammessi(c))
                                                                 for c, r in collegabili]),
        "temi attesi collegati": frazione([t & set(r["articoli"]) for t, r in temi]),
        "collegamenti emessi pertinenti": frazione([a in giusti for a, giusti in collegamenti]),
        "articolo giusto fra i primi 12 per le parole": frazione([t & set(r["primi_12"][:12]) for t, r in temi]),
        "frasi con temi persi": frazione([r["n_temi"] < len(c["temi_attesi"]) for c, r in collegabili]),
        "frasi con temi in più": frazione([r["n_temi"] > len(c["temi_attesi"]) for c, r in collegabili]),
        "astensioni sbagliate": frazione([r["esito"] != "archiviata" for _, r in collegabili]),
        "astensioni giuste": frazione([r["esito"] != "archiviata" for _, r in altri]),
        "tempo dell'analisi, mediana e p95": f"{statistics.median(tempi):.1f} s, {percentile(tempi, .95):.1f} s",
    }
    if any("secondi_bozza" in r for r in righe):
        scritte = [r for r in righe if "secondi_bozza" in r]
        esito["bozze mostrate"] = frazione([r["bozza"] for r in scritte])
        esito["di cui di riserva"] = frazione([r["bozza_di_riserva"] for r in scritte])
        esito["tempo della bozza, mediana e p95"] = (f"{statistics.median([r['secondi_bozza'] for r in scritte]):.1f} s, "
                                                     f"{percentile([r['secondi_bozza'] for r in scritte], .95):.1f} s")
    return esito


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--casi", type=Path, default=QUI / "opinioni_prova.json")
    p.add_argument("--progetto", type=Path, default=QUI, help="la cartella con macchina.py da misurare")
    p.add_argument("--solo", default="", help="id separati da virgole")
    p.add_argument("--quante", type=int, default=0, help="solo le prime N frasi")
    p.add_argument("--ripeti", type=int, default=1)
    p.add_argument("--bozza", action="store_true", help="scrive anche la bozza personale")
    p.add_argument("--opzione", action="append", default=[], metavar="NOME=VALORE")
    p.add_argument("--output", type=Path, help="il file dei risultati (altrimenti valutazione_<data_ora>.json)")
    p.add_argument("--non-salvare", action="store_true")
    args = p.parse_args()
    if args.output and args.output.exists():
        p.error("il file di output esiste già")

    dati = json.loads(args.casi.read_text(encoding="utf-8"))
    casi = dati.get("casi") or [{"id": o["id"], "testo": o["testo"], "esito_atteso": "collega",
                                 "temi_attesi": [{"articoli_ammessi": o["articoli_attesi"], "titolo_esempio": ", ".join(o["etichette_attese"])}]}
                                for o in dati["opinioni"]]
    solo = set(filter(None, args.solo.split(",")))
    casi = [c for c in casi if not solo or str(c["id"]) in solo][:args.quante or None]

    chiamate, giri = [], []
    with macchina(args.progetto) as m:
        for opzione in args.opzione:
            nome, valore = opzione.split("=", 1)
            if not hasattr(m, nome):
                p.error(f"macchina.py non ha l'opzione {nome}")
            setattr(m, nome, json.loads(valore))
        nomi = {v: k.removeprefix("ISTRUZIONI_").lower() for k, v in vars(m).items() if k.startswith("ISTRUZIONI") and isinstance(v, str)}
        m.ollama_client, m.ollama_bozza = (Registratore(c, nomi, chiamate) for c in (m.ollama_client, m.ollama_bozza))
        try:
            for giro in range(args.ripeti):
                righe = []
                giri.append(righe)
                for c in casi:
                    r = prova(m, c, chiamate, args.bozza)
                    righe.append(r)
                    attesi = " ".join(str(t["articoli_ammessi"]) for t in c["temi_attesi"]) or c["esito_atteso"]
                    print(f"{r['id']:>4}  {r['articoli'] or r['esito']}  (atteso {attesi})  {' / '.join(r['concetti'])}  <{'; '.join(dict.fromkeys(r['etichette']))}>  {r['secondi']} s",
                          flush=True)
        except m.ModelloNonDisponibile as e:
            sys.exit(f"Ollama non risponde ({e}). È aperto, con qwen2.5?")

    risultato = {nome: valore for nome, valore in misure(casi, giri[0]).items()}
    if args.ripeti > 1:
        uguali = lambda *campi: sum(len({json.dumps([g[i][k] for k in campi], ensure_ascii=False) for g in giri}) == 1 for i in range(len(casi)))
        risultato[f"stesso articolo in {args.ripeti} giri"] = f"{uguali('esito', 'articoli')}/{len(casi)}"
        risultato[f"stessi passaggi e titoli in {args.ripeti} giri"] = f"{uguali('concetti', 'etichette')}/{len(casi)}"
    print("\n" + "\n".join(f"{nome + ':':<52}{valore}" for nome, valore in risultato.items()))

    if not args.non_salvare:
        uscita = args.output or QUI / f"valutazione_{time.strftime('%Y%m%d_%H%M%S')}.json"
        uscita.write_text(json.dumps({
            "modello": "qwen2.5", "casi": args.casi.name, "opzioni": args.opzione, "misure": risultato,
            "sha256": {nome: hashlib.sha256((args.progetto / nome).read_bytes()).hexdigest() for nome in FILE},
            "dettaglio": [{"atteso": {k: v for k, v in c.items() if k not in ("id", "testo")}, **r} for righe in giri for c, r in zip(casi, righe)],
        }, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(f"\nDettaglio in {uscita}")


if __name__ == "__main__":
    main()
