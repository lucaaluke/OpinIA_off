"""
Misura quanto bene il sistema colloca le opinioni di prova (opinioni_prova.json).

    python3 valuta.py              tutte le opinioni
    python3 valuta.py --quante 20  solo le prime 20 (prova veloce)

Usa le stesse funzioni di macchina.py (concetti + scelta dell'articolo) con Qwen tramite Ollama.
Whisper NON viene caricato e l'archivio reale (contributi.jsonl) NON viene toccato: tutto resta in memoria.
Il dettaglio di ogni opinione viene salvato in valutazione_<data_ora>.json.
"""
import argparse
import contextlib
import io
import json
import os
import sys
import time
import types
from datetime import datetime

CARTELLA = os.path.dirname(os.path.abspath(__file__))

# Whisper sostituito da un finto modello: qui non serve trascrivere nulla
finto_whisper = types.ModuleType("faster_whisper")
finto_whisper.WhisperModel = lambda *a, **k: None
sys.modules["faster_whisper"] = finto_whisper

sys.path.insert(0, CARTELLA)
with contextlib.redirect_stdout(io.StringIO()):
    import macchina as m

m.contributi_archiviati.clear()                                    # si parte da un archivio vuoto, solo in memoria
m.ARCHIVIO_FILE = os.path.join(CARTELLA, "_non_usato_da_valuta.jsonl")   # sicurezza: nessuna scrittura sul file vero


def etichetta_simile(trovate, attese):
    """Somiglianza grezza: almeno una radice in comune tra un'etichetta trovata e una attesa."""
    radici_attese = set().union(*(m.radici(e) for e in attese)) if attese else set()
    return any(m.radici(t) & radici_attese for t in trovate)


def main():
    parser = argparse.ArgumentParser(description="Valuta il sistema sulle opinioni di prova")
    parser.add_argument("--quante", type=int, default=0, help="valuta solo le prime N opinioni")
    parser.add_argument("--non-salvare", action="store_true", help="mostra il risultato senza creare un file JSON")
    args = parser.parse_args()

    with open(os.path.join(CARTELLA, "opinioni_prova.json"), encoding="utf-8") as f:
        opinioni = json.load(f)["opinioni"]
    if args.quante:
        opinioni = opinioni[:args.quante]

    risultati = []
    inizio = time.time()
    for i, op in enumerate(opinioni, 1):
        t = time.time()
        log = io.StringIO()
        try:
            with contextlib.redirect_stdout(log):
                concetti, etichette, offensivo = m.estrai_concetti(op["testo"])
                numero = m.scegli_articolo(op["testo"], etichette)   # 0 = nessun articolo: diventerebbe un nuovo diritto
        except m.AnalisiFallita as e:
            print(f"\nOllama non risponde ({e}). È aperto?")
            return
        # come nell'uso reale: le opinioni precedenti alimentano le etichette suggerite
        m.contributi_archiviati.append({"concetti": concetti, "etichette": etichette, "articolo": f"Art. {numero}"})

        giusto = numero in op["articoli_attesi"]
        r = {
            "id": op["id"], "testo": op["testo"],
            "articolo": numero, "articoli_attesi": op["articoli_attesi"], "articolo_giusto": giusto,
            "concetti": concetti, "etichette": etichette, "etichette_attese": op["etichette_attese"],
            "etichetta_simile": etichetta_simile(etichette, op["etichette_attese"]),
            "offensivo": offensivo,
            "nuovo_diritto": numero == 0,
            "indice_completo": "indice completo" in log.getvalue() or "Candidati:" not in log.getvalue(),
            "secondi": round(time.time() - t, 1),
        }
        risultati.append(r)
        segno = "✓" if giusto else "✗"
        print(f"{i:>3}/{len(opinioni)} {segno} {'NUOVO ' if not numero else 'Art. ' + str(numero):<8} atteso {op['articoli_attesi']}  "
              f"{', '.join(etichette) or '— nessun concetto'}  [{r['secondi']}s]")

    n = len(risultati)
    giusti = sum(r["articolo_giusto"] for r in risultati)
    con_concetti = sum(bool(r["concetti"]) for r in risultati)
    simili = sum(r["etichetta_simile"] for r in risultati)
    completo = sum(r["indice_completo"] for r in risultati)

    print("\n" + "=" * 70)
    print(f"ARTICOLO GIUSTO:            {giusti}/{n}  ({100 * giusti / n:.0f}%)")
    print(f"ALMENO UN CONCETTO:         {con_concetti}/{n}  ({100 * con_concetti / n:.0f}%)")
    print(f"ETICHETTA VICINA ALL'ATTESA: {simili}/{n}  ({100 * simili / n:.0f}%)  (misura grezza)")
    print(f"PASSATE ALL'INDICE COMPLETO: {completo}/{n}")
    print(f"TRATTATE COME NUOVO DIRITTO: {sum(r['nuovo_diritto'] for r in risultati)}/{n}  (dovrebbero essere 0: sono tutte opinioni serie)")
    print(f"SEGNALATE COME OFFENSIVE:    {sum(r['offensivo'] for r in risultati)}/{n}  (dovrebbero essere 0)")
    print(f"TEMPO MEDIO PER OPINIONE:   {(time.time() - inizio) / n:.1f}s")

    diffuse = sorted(m.diffusione_concetti().values(), reverse=True)[:15]
    print("\nETICHETTE PIÙ CONDIVISE:", ", ".join(f"{forma} ×{k}" for k, forma in diffuse if k > 1) or "nessuna")

    sbagliati = [r for r in risultati if not r["articolo_giusto"]]
    if sbagliati:
        print("\nARTICOLI SBAGLIATI:")
        for r in sbagliati:
            titolo = m.ARTICOLI[r["articolo"]]["titolo"] if r["articolo"] else "nuovo diritto"
            print(f"  #{r['id']:<3} Art. {r['articolo']} ({titolo}) invece di {r['articoli_attesi']}: {r['testo']}")
    senza = [r for r in risultati if not r["concetti"]]
    if senza:
        print("\nSENZA CONCETTI:")
        for r in senza:
            print(f"  #{r['id']:<3} {r['testo']}")

    if not args.non_salvare:
        nome = os.path.join(CARTELLA, "valutazione_" + datetime.now().strftime("%Y%m%d_%H%M%S") + ".json")
        with open(nome, "w", encoding="utf-8") as f:
            json.dump({"modello": "qwen2.5", "opinioni": n, "articoli_giusti": giusti, "con_concetti": con_concetti,
                       "etichette_simili": simili, "dettaglio": risultati}, f, ensure_ascii=False, indent=1)
        print(f"\nDettaglio salvato in {os.path.basename(nome)}")


if __name__ == "__main__":
    main()
