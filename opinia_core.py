import ipaddress
import random
import re


def indirizzo_loopback(valore):
    try:
        return ipaddress.ip_address(valore or "").is_loopback
    except ValueError:
        return False


def scegli_vincitore(conteggi):
    """Restituisce il codice con più opinioni, sorteggiando solo fra i primi a pari merito."""
    if not conteggi:
        return None
    massimo = max(voce["n"] for voce in conteggi.values())
    primi = [codice for codice, voce in conteggi.items() if voce["n"] == massimo]
    return primi[0] if len(primi) == 1 else random.choice(primi)


def codice_articolo(articolo):
    return re.sub(r"^art\.?\s*", "", str(articolo).strip(), flags=re.IGNORECASE).lower()


def assegnazioni_contributo(contributo):
    """Le opinioni già archiviate hanno un solo articolo e nessuna assegnazione esplicita."""
    return contributo.get("assegnazioni") or [contributo]


def opinioni_per_articolo(contributi, codice):
    """Una voce per opinione, con la frase intera e i soli concetti dell'articolo."""
    for contributo in contributi:
        for assegnazione in assegnazioni_contributo(contributo):
            if codice_articolo(assegnazione["articolo"]) != codice:
                continue
            if "indici_concetti" not in assegnazione:
                yield contributo
            else:
                indici = assegnazione["indici_concetti"]
                concetti, etichette = contributo["concetti"], contributo.get("etichette", [])
                yield {
                    **contributo, **assegnazione,
                    "concetti": [concetti[i] for i in indici],
                    "etichette": [etichette[i] if i < len(etichette) else concetti[i] for i in indici],
                }
            break
