import ipaddress
import random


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
