import ipaddress


def indirizzo_loopback(valore):
    try:
        return ipaddress.ip_address(valore or "").is_loopback
    except ValueError:
        return False


def scegli_vincitore(conteggi):
    """Restituisce il codice con più opinioni; a parità vince la più recente."""
    if not conteggi:
        return None
    return max(conteggi.items(), key=lambda voce: (voce[1]["n"], voce[1]["ultimo"]))[0]
