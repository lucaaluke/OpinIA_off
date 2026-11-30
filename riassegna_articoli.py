"""Riassegna a un articolo dentro il perimetro (ARTICOLO_MASSIMO in macchina.py) le opinioni archiviate
su articoli che ne sono fuori. Qwen sceglie il nuovo articolo con le stesse regole delle opinioni nuove;
testo, ora, concetti ed etichette restano quelli originali.

    python3 riassegna_articoli.py            # mostra cosa cambierebbe, senza scrivere nulla
    python3 riassegna_articoli.py --scrivi   # fa una copia dell'archivio e poi lo aggiorna

Il server sulla 8080 va fermato prima di usare --scrivi e riavviato dopo.
"""
import json
import os
import re
import shutil
import sys
from datetime import datetime

import macchina as m

scrivi = "--scrivi" in sys.argv
altri = [a for a in sys.argv[1:] if not a.startswith("--")]
archivio = os.path.abspath(altri[0]) if altri else m.ARCHIVIO_FILE

# l'archivio da trattare è anche quello che Qwen consulta per i nuovi diritti già proposti
m.contributi_archiviati.clear()
m.ARCHIVIO_FILE = archivio
m.carica_archivio()


def numero_base(articolo):
    trovato = re.search(r"\d+", str(articolo))
    return int(trovato.group(0)) if trovato else 0


with open(archivio, "r", encoding="utf-8") as f:
    righe = [r for r in f.read().splitlines() if r.strip()]

nuove, cambiate = [], 0
for riga in righe:
    dati = json.loads(riga)
    fuori = numero_base(dati.get("articolo")) > m.ARTICOLO_MASSIMO or \
        (dati.get("nuovo_diritto") and numero_base(dati.get("affine")) > m.ARTICOLO_MASSIMO)
    if fuori:
        prima = f'{dati["articolo"]} ({dati.get("titolo_articolo", "")})'
        numero = m.scegli_articolo(dati["testo"], dati.get("etichette") or dati.get("concetti") or [])
        if numero:
            voce = m.ARTICOLI[numero]
            dati.update(articolo=m.normalizza_articolo(f"Art. {numero}"), titolo_articolo=voce["titolo"], tema=voce["area"])
            dati.pop("nuovo_diritto", None)
            dati.pop("affine", None)
        elif not m.NUOVI_ARTICOLI:
            print(f'\n#{dati.get("id")} "{dati["testo"][:90]}"\n   {prima}: nessun articolo adatto, resta com\'è')
            nuove.append(json.dumps(dati, ensure_ascii=False))
            continue
        else:
            articolo, titolo, affine = m.proponi_nuovo_diritto(dati["testo"])
            dati.update(articolo=articolo, titolo_articolo=titolo, tema=m.ARTICOLI[affine]["area"],
                        nuovo_diritto=True, affine=affine)
        cambiate += 1
        print(f'\n#{dati.get("id")} "{dati["testo"][:90]}"\n   {prima}  ->  {dati["articolo"]} ({dati["titolo_articolo"]})')
    nuove.append(json.dumps(dati, ensure_ascii=False))

print(f"\n{cambiate} opinioni da riassegnare su {len(righe)}.")
if not scrivi or not cambiate:
    if cambiate:
        print("Nessuna modifica scritta: rilancia con --scrivi per aggiornare l'archivio.")
    sys.exit(0)

copia = archivio.replace(".jsonl", "") + "_prima_riassegnazione_" + datetime.now().strftime("%Y%m%d_%H%M%S") + ".jsonl"
shutil.copy2(archivio, copia)
with open(archivio + ".tmp", "w", encoding="utf-8") as f:
    f.write("\n".join(nuove) + "\n")
os.replace(archivio + ".tmp", archivio)
print(f"Archivio aggiornato. Copia dell'originale: {os.path.basename(copia)}")
