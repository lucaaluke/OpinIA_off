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


# ------------------------------------------------------------------------------
# PASSAGGIO MOSTRATO: le parole chiave a schermo sono parole dette davvero, quindi un taglio non deve cambiarne il senso
# ("non possiamo comprare casa" non può diventare "possiamo comprare casa").
# ------------------------------------------------------------------------------
PAROLA = re.compile(r"\w+(?:['’]\w+)*")
ARTICOLI_GRAMMATICALI = set("il lo la i gli le un uno una".split())
PREPOSIZIONI = set("""di a ad da in con su per tra fra del dello della dei degli delle al allo alla ai agli alle dal dallo dalla dai
dagli dalle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle""".split())
# all'inizio si tolgono solo i legami con la frase prima: "al sud", "se non hai", "quando piove" servono a capire
BORDO_SINISTRO = set("e ed o ma però che cui perché poi quindi allora anche così".split())
NEGAZIONI = set("non né senza neanche nemmeno neppure nessun nessuna nessuno niente".split())
QUANTITA = set("troppo troppa troppi troppe poco poca pochi poche molto molta molti molte tanto tanta tanti tante più meno".split())
# fra la negazione e il passaggio possono esserci solo parole di servizio: oltre, la negazione parla d'altro
DOPO_LA_NEGAZIONE = ARTICOLI_GRAMMATICALI | set("""mi ti ci vi si li ne me te ce ve se a ad più mai ancora ho hai ha abbiamo avete hanno
è era sono siamo erano posso puoi può possiamo potete possono potrei potrebbe voglio vuole vogliamo vogliono devo deve dobbiamo devono
dovrebbe dovrebbero riesco riesce riusciamo riescono dovuto potuto possibile giusto""".split())
ELISIONE_DI_SERVIZIO = re.compile(r"(?:[clnmtsv]|gl|ce l)['’](?:è|era|ho|ha|hai|hanno|abbiamo)", re.IGNORECASE)
BORDO_DESTRO = (ARTICOLI_GRAMMATICALI | PREPOSIZIONI | BORDO_SINISTRO
                | set("se come quando mentre non né senza chi mi ti ci vi si è sono".split()))
MAX_PAROLE_NEGAZIONE = 5


def passaggio_fedele(tratto, testo):
    """Il tratto senza parole appese ai bordi, con la negazione che lo regge e il suo articolo. Sempre un pezzo di testo."""
    inizio = testo.find(tratto)
    if not tratto or inizio < 0:
        return tratto
    fine = inizio + len(tratto)
    parole = list(PAROLA.finditer(testo))
    dentro = [i for i, p in enumerate(parole) if p.end() > inizio and p.start() < fine]
    if not dentro:
        return ""
    primo, ultimo = dentro[0], dentro[-1]
    detta = lambda i: parole[i].group(0).lower()
    unite = lambda i: not testo[parole[i].end():parole[i + 1].start()].strip()   # nessuna punteggiatura fra i e i + 1

    while primo < ultimo and detta(primo) in BORDO_SINISTRO:
        primo += 1
    while ultimo > primo and detta(ultimo) in BORDO_DESTRO:
        ultimo -= 1

    for i in range(primo - 1, max(-1, primo - 1 - MAX_PAROLE_NEGAZIONE), -1):
        if not unite(i):
            break
        if detta(i) in NEGAZIONI:
            primo = i - 1 if i and unite(i - 1) and detta(i - 1) == "chi" else i   # "chi non ha soldi"
            break
        if detta(i) not in DOPO_LA_NEGAZIONE and not ELISIONE_DI_SERVIZIO.fullmatch(detta(i)):
            break
    if detta(primo) not in NEGAZIONI | {"chi"}:
        if primo and unite(primo - 1) and detta(primo - 1) in QUANTITA:
            primo -= 1
        if primo and unite(primo - 1) and detta(primo - 1) in ARTICOLI_GRAMMATICALI:
            primo -= 1

    partenza = parole[primo].start()
    if primo == dentro[0] and partenza < inizio and not re.match(r"(?:l|un)['’]", detta(primo)):
        partenza = inizio   # "università" dentro "dell'università": la preposizione resta fuori
    return testo[partenza:parole[ultimo].end()]


def separa_materie_distinte(candidati_per_concetto, quanti=3):
    """Rete di sicurezza quando il modello mette tutti i concetti in UNA sola materia.

    candidati_per_concetto: per ogni concetto, gli articoli suggeriti dalle sue parole (il più vicino per primo),
    oppure una lista vuota / None se le parole non danno appigli.
    Divide i concetti solo se puntano ad articoli nettamente diversi: il primo candidato di un gruppo non deve
    comparire tra i primi `quanti` candidati dell'altro, e viceversa. I concetti senza appigli restano nel primo gruppo.
    Restituisce i gruppi di indici (come le materie), oppure None se non c'è niente da dividere.
    """
    gruppi = {}   # primo candidato -> indici dei concetti
    vicini = {}   # primo candidato -> tutti i candidati vicini di quel gruppo
    senza = []
    for i, candidati in enumerate(candidati_per_concetto):
        candidati = list(candidati or [])[:quanti]
        if not candidati:
            senza.append(i)
            continue
        primo = candidati[0]
        gruppi.setdefault(primo, []).append(i)
        vicini.setdefault(primo, set()).update(candidati)
    if len(gruppi) < 2:
        return None
    primi = list(gruppi)
    for a in primi:
        for b in primi:
            if a != b and a in vicini[b]:
                return None   # due gruppi si somigliano: meglio non dividere
    risultato = [sorted(indici) for indici in gruppi.values()]
    risultato[0] = sorted(risultato[0] + senza)
    return risultato


PAROLE_DI_FILA_RICOPIATE = 7   # da qui in su, le stesse parole di fila non sono un caso: è l'articolo ricopiato
FORMULA_GENERICA = re.compile(
    r"(?:^|[.;]\s)\W*(?:la repubblica|lo stato|la legge)\s+(?:\w+\s+e\s+)?"
    r"(?:promuov|favorisc|incentiv|sostien|incoraggi|si impegn|riconosc\w+ l.importanza)", re.IGNORECASE)


def parole_ricopiate(testo_nuovo, testo_vigente):
    """Il pezzo più lungo di testo_nuovo (in parole di fila) che c'è già identico nel testo vigente."""
    def parole(testo):
        return re.findall(r"\w+", testo.lower())
    nuove, vigenti = parole(testo_nuovo), parole(testo_vigente)
    migliore, fine = 0, 0
    precedente = [0] * (len(vigenti) + 1)
    for i, parola in enumerate(nuove, 1):
        riga = [0] * (len(vigenti) + 1)
        for j, altra in enumerate(vigenti, 1):
            if parola == altra:
                riga[j] = precedente[j - 1] + 1
                if riga[j] > migliore:
                    migliore, fine = riga[j], i
        precedente = riga
    return nuove[fine - migliore:fine]


def difetti_modifica(testo, testo_vigente="", sostituzione=False, comma_intero=False):
    """Che cosa non va nel testo di una modifica, detto in modo che il modello possa correggerlo. Lista vuota: va bene.
    Una sostituzione può riprendere le parole che sostituisce; un'aggiunta no. Un comma intero deve reggersi da solo."""
    difetti = []
    if not sostituzione:
        ricopiate = parole_ricopiate(testo, testo_vigente)
        if len(ricopiate) >= PAROLE_DI_FILA_RICOPIATE:
            difetti.append(f"ricopia parole che l'articolo ha già («{' '.join(ricopiate[:12])}»): scrivi SOLO parole nuove")
    if comma_intero and not testo.lstrip(" «\"“")[:1].isupper():
        difetti.append("è un pezzo di frase: scrivi un comma completo, con soggetto e verbo, che cominci con la maiuscola")
    return difetti


def formula_generica(testo):
    """"La Repubblica promuove..." e simili: un difetto di stile, non di sostanza."""
    return bool(FORMULA_GENERICA.search(testo))


def solo_una_parola_ripetuta(radici_in_ordine):
    """Almeno tre parole piene, ma sempre la stessa ("sbagliato sbagliato sbagliato"): è rumore."""
    return len(radici_in_ordine) >= 3 and len(set(radici_in_ordine)) == 1


def aggiunta_come_comma(intervento):
    """Le parole aggiunte a metà di un comma spesso non stanno in piedi (o ne cambiano il senso): ogni aggiunta
    diventa un comma intero, dopo quello citato o in fine. Le sostituzioni restano come sono."""
    if "sostitu" in intervento.lower() or not re.search(r'[«"“]', intervento):
        return intervento
    comma = re.search(r"\b(\w+)\s+comma\b", re.sub(r'[«"“][^»"”]*[»"”]', "", intervento), re.IGNORECASE)
    return f"Dopo il {comma[1].lower()} comma, inserire il seguente:" if comma else "Aggiungere in fine il seguente comma:"


MOTIVO_MAX_PAROLE = 22   # chiediamo al modello 15 parole: oltre 22 la frase è un'altra cosa e non si mostra


def pulisci_motivo(testo):
    """La frase con cui Qwen spiega perché ha scelto un articolo, pronta da mostrare: una sola frase, con la maiuscola
    iniziale e il punto finale. "" se non c'è niente di utile."""
    if not isinstance(testo, str):
        return ""
    t = re.sub(r"\s+", " ", testo).strip().strip('"“”«»\'').strip()
    t = re.sub(r"^(perch[eé]|poich[eé]|in quanto)\s+", "", t, flags=re.IGNORECASE)
    t = re.split(r"(?<=[.!?;])\s", t, maxsplit=1)[0].rstrip(" .;:!?,")
    if not 3 <= len(t.split()) <= MOTIVO_MAX_PAROLE or t.count(",") >= 3:
        return ""   # troppo corta, troppo lunga, o un elenco (il modello a volte ricopia gli argomenti dell'indice)
    return t[0].upper() + t[1:] + "."


# La bozza è una proposta in due parti: l'effetto (che cosa cambierebbe, detto in modo semplice) e la regola (come ci
# si arriverebbe: chi è obbligato, con quale strumento, entro quali limiti). Chiediamo 12 e 20 parole perché Qwen ne
# scrive sempre qualcuna in più: oltre questi limiti nel tondo non si legge nel tempo della sosta.
EFFETTO_PAROLE, REGOLA_PAROLE = (4, 20), (8, 36)
BOZZA_RICOPIATA = 8      # parole di fila prese dall'opinione: la bozza deve proporre, non ripetere la frase
# il riferimento all'articolo lo dà l'etichetta sopra la bozza: un numero scritto dal modello potrebbe essere sbagliato
# e i decreti sono gergo: per chi legge basta "una legge"
RIFERIMENTI = re.compile(r"\b(?:articol[oi]|comm[ai]|decret\w*|d\.?\s?lgs|dpr)\b|\blegge\s+(?:n\.?\s*)?\d|\d+/\d{2,4}", re.IGNORECASE)
# l'effetto è un'ipotesi: almeno un verbo al condizionale (sarebbe, avresti, potrebbero), mai una promessa al futuro
CONDIZIONALE = re.compile(r"\w+(?:rebbe|rebbero|resti|rei|remmo|reste)\b", re.IGNORECASE)
# il modello non conosce la situazione di oggi: medie, statistiche e fonti sarebbero inventate
# e le cifre di bilancio non le può stimare: un parametro per persona ("9 euro l'ora", "entro 30 giorni") sì, "500 milioni" no
DATI_DEL_PRESENTE = re.compile(r"\b(?:oggi|attualmente|in media|secondo|istat|statistic\w*|studi|ricerche|milion[ei]|miliard[oi])\b",
                               re.IGNORECASE)
# una proposta, non una consolazione
RASSICURAZIONI = re.compile(r"\b(?:finalmente|tranquill\w*|seren\w*|felic\w*|sollievo|preoccup\w*|grazie|ciao|complimenti)\b"
                            r"|vivr\w* meglio", re.IGNORECASE)
# la regola deve dire chi la fa rispettare o con quale strumento
ISTITUZIONE = re.compile(r"\b(?:stato|repubblica|regioni|regione|comuni|comune|parlamento|governo|ministero|leggi?|norma|"
                         r"obblig\w*|asl|aziend\w* sanitari\w*|servizio sanitario|scuol\w* pubblic\w*|pubblic\w*|fond[oi]|"
                         r"autorità|ispettor\w*|controll\w*|sanzion\w*|multe?)\b", re.IGNORECASE)
# Le cifre dell'opinione descrivono il problema ("settecento euro per una stanza"): se tornano nell'effetto il modello le
# ha quasi sempre trasformate nell'obiettivo. "sei" e "una" mancano perché sono anche verbo e articolo.
NUMERI_IN_LETTERE = {p: n for n, p in enumerate("_ _ due tre quattro cinque _ sette otto nove dieci undici dodici".split()) if p != "_"}
NUMERI_IN_LETTERE.update({"quindici": 15, "venti": 20, "trenta": 30, "quaranta": 40, "cinquanta": 50, "sessanta": 60,
                          "settanta": 70, "ottanta": 80, "novanta": 90, "cento": 100, "mille": 1000})
NUMERI_IN_LETTERE.update({p + "cento": 100 * n for p, n in (("due", 2), ("tre", 3), ("quattro", 4), ("cinque", 5), ("sei", 6),
                                                           ("sette", 7), ("otto", 8), ("nove", 9))})


def cifre(testo):
    """Le quantità nominate in un testo, scritte in cifre o in lettere: {700, 10}."""
    parole = re.findall(r"\w+", (testo or "").lower())
    return {int(p) for p in parole if p.isdigit()} | {NUMERI_IN_LETTERE[p] for p in parole if p in NUMERI_IN_LETTERE}


# "un stipendio" è l'errore che Qwen fa più spesso: davanti a s impura, z, gn, ps, pn e x l'articolo è "uno"
UN_IMPURO = re.compile(r"\b([Uu])n (?=s[bcdfgklmnpqrtvz]|z|gn|ps|pn|x)", re.IGNORECASE)


def _frase(testo, parole):
    """Testo del modello ripulito: spazi, virgolette, apostrofo tipografico come nel resto dell'interfaccia, maiuscola
    iniziale, punto finale. "" se la lunghezza non va."""
    if not isinstance(testo, str):
        return ""
    t = re.sub(r"\s+", " ", testo).strip().strip('"“”«»\'').strip().replace("!", ".")
    t = UN_IMPURO.sub(lambda m: m[1] + "no ", t).replace("'", "’").rstrip(" .;:,")
    if not t or "?" in t or not parole[0] <= len(t.split()) <= parole[1]:
        return ""
    return t[0].upper() + t[1:] + "."


def pulisci_bozza(effetto, regola, opinione=""):
    """La proposta da mostrare a chi ha parlato: {"effetto": ..., "regola": ...}, oppure None se non va mostrata.
    Le cifre sono ammesse come parametri della regola (un tempo massimo, una soglia). Sono scartati i dati sulla
    situazione di oggi, i riferimenti a leggi e articoli, le rassicurazioni, una regola senza un soggetto o uno strumento
    pubblico e le frasi copiate dall'opinione."""
    effetto, regola = _frase(effetto, EFFETTO_PAROLE), _frase(regola, REGOLA_PAROLE)
    if not effetto or not regola:
        return None
    insieme = effetto + " " + regola
    if RIFERIMENTI.search(insieme) or DATI_DEL_PRESENTE.search(insieme) or RASSICURAZIONI.search(insieme):
        return None
    if not CONDIZIONALE.search(effetto) or not ISTITUZIONE.search(regola) or cifre(effetto) & cifre(opinione):
        return None
    if len(parole_ricopiate(insieme, opinione or "")) >= BOZZA_RICOPIATA:
        return None
    return {"effetto": effetto, "regola": regola}
