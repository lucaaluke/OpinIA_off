import ipaddress
import random
import re
from difflib import SequenceMatcher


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
                    **({"temi": [t for t in contributo["temi"] if set(t["indici_concetti"]) & set(indici)]} if contributo.get("temi") else {}),
                }
            break


# ------------------------------------------------------------------------------
# PASSAGGIO MOSTRATO: le parole chiave a schermo sono parole dette davvero, quindi un taglio non deve cambiarne il senso.
# Un pezzo può essere copiato bene e dire il contrario: "voglio vietare gli scioperi" dentro "Non voglio vietare gli
# scioperi", o l'idea del padre senza "Mio padre dice che". Il passaggio si allarga fino a ciò che lo regge, non di un
# numero fisso di parole, e resta sempre un pezzo continuo del testo originale.
# ------------------------------------------------------------------------------
PAROLA = re.compile(r"\w+(?:['’]\w+)*")
SOMIGLIANZA_MINIMA = 0.8   # quanto le parole indicate dal modello devono somigliare al testo trascritto
MAX_PAROLE_PASSAGGIO = 30  # la fedeltà viene prima della lunghezza: il disco riduce il corpo, non la frase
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
dovrebbe dovrebbero riesco riesce riusciamo riescono dovuto potuto possibile giusto tutti tutte tutto""".split())
ELISIONE_DI_SERVIZIO = re.compile(r"(?:[clnmtsv]|gl|ce l)['’](?:è|era|ho|ha|hai|hanno|abbiamo)", re.IGNORECASE)
BORDO_DESTRO = (ARTICOLI_GRAMMATICALI | PREPOSIZIONI | BORDO_SINISTRO
                | set("se come quando mentre non né senza chi mi ti ci vi si è sono".split()))
MAX_PAROLE_NEGAZIONE = 5
# dove comincia un'altra proposizione, quando chi parla non fa pause
COORDINANTI = set("e ed o ma però perché quindi invece mentre anzi cioè così".split())
# "penso che", "secondo me": dicono solo che è un'opinione, e a schermo si sa già
REGGENTE_NEUTRA = set("""io penso credo ritengo dico direi trovo secondo me per noi mi sembra pare il fatto è ehm allora ecco beh
la mia opinione idea""".split())
PREMESSA = re.compile(r"(?:(?:ehm|beh|allora|ecco|guarda|ma|e)\b[,\s]*)*(?:(?:secondo|per)\s+me\b[,\s]*|(?:io\s+)?(?:penso|credo|ritengo|direi)\s+che\s+"
                      r"|la\s+mia\s+opinione\s+è\s+che\s+)?", re.IGNORECASE)
NUMERALI = set("due tre quattro cinque sei sette otto nove dieci venti trenta quaranta cinquanta cento mille ogni".split())
INFINITO = re.compile(r"\w{2,}(?:[aei]re|rre|[aeio]r(?:mi|ti|ci|vi|si|lo|la|li|le|gli|ne))")
# i verbi che reggono un "che" anche a distanza: "Non penso, con tutto quello che si sente, che…"
REGGE_CHE = re.compile(r"(?:\bio\s+)?(?:\bnon\s+)?(?:\b(?:mi|ci)\s+)?\b(?:pens|cred|riten|ritien|trov|vogl|vorr|sembr|par[ei]\b|dic|sostien|sper"
                       r"|tem[oe]|chied|so\b|è\s+(?:giust|sbagliat|ver|normal|assurd|ora|inutil|possibil|accettabil|bell))\w*", re.IGNORECASE)
# "un salario per vivere" senza il suo "vorrei" non dice più che è una richiesta
DESIDERA = set("""vorrei voglio vorremmo vogliamo chiedo chiediamo pretendo spero serve servono servirebbe servirebbero vuole vogliono
bisogna manca mancano basta""".split())
# avverbi che completano la frase: "non passa" e "non passa mai" non sono la stessa cosa
COMPLETANO = QUANTITA | set("mai niente nulla abbastanza bene male peggio meglio affatto".split())
# una condizione attaccata alla fine fa parte di quello che la persona dice
CONDIZIONE = set("senza se tranne salvo solo soltanto purché finché".split())
SI_CORREGGE = re.compile(r"\b(?:anzi|cioè\s+no|mi\s+correggo|volevo\s+dire|no[,\s]+(?:scus\w+|aspetta\w*)|ripensandoci|ho\s+detto\s+male"
                         r"|ci\s+ho\s+ripensato|mi\s+sono\s+sbagliat\w)\b", re.IGNORECASE)
IDEA_ALTRUI = re.compile(r"\b(?:dice|dicono|diceva|dicevano|sostiene|sostengono|ripete|ripetono|pensa|pensano|crede|credono"
                         r"|pretende|pretendono)\b|(?<!\bci )\bvorrebbe(?:ro)?\b|(?<!\bil )(?<!\bun )\bsecondo\s+(?!me\b|noi\b)|\ba\s+(?:sentire|detta)\b", re.IGNORECASE)
IDEA_PROPRIA = re.compile(r"\b(?:io|per\s+me|secondo\s+me|invece|al\s+contrario|non\s+sono\s+d['’]accordo|(?:non\s+)?la\s+penso)\b", re.IGNORECASE)
# chi risponde solo così respinge per intero l'idea che ha riportato
CONTRARIO = re.compile(r"\bal\s+contrario\b|\bh?anno\s+torto\b|\bha\s+torto\b|\bnon\s+(?:sono\s+d['’]accordo|la\s+penso\s+così)\b"
                       r"|\b(?:io|(?:per|secondo)\s+me)\s+(?:invece\s+)?no\b", re.IGNORECASE)
CHIEDE = re.compile(r"\b(?:vorrei|vorremmo|voglio|vogliamo|chiedo|chiediamo|pretendo|propongo|bisogna|bisognerebbe|serv(?:e|ono|irebb\w+)"
                    r"|ci\s+vuole|ci\s+vogliono|ci\s+vorrebb\w+|dovrebb\w+|dovremmo|andrebb\w+|va(?:nno)?\s+\w+t[aeio]\b)", re.IGNORECASE)
# la richiesta detta con le sue parole, quando il modello non la riconosce: "ci vuole un salario minimo", "devono potersi sposare"
CHIEDE_DAVVERO = re.compile(CHIEDE.pattern + r"|\bdev(?:e|ono)\s+(?:poter\w*|essere|aver\w*)\b", re.IGNORECASE)
# più larga, per accettare la richiesta letta dal modello: "togliete", "darei", "devono", "mai più", "Puntare sul…"
PUO_CHIEDERE = re.compile(CHIEDE.pattern + r"|\b(?:dev(?:e|ono)|debba(?:no)?|basta|mai\s+più|stop|\w+[aei]te(?:ci|l[aeio])?|\w+[ei]rei)\b"
                          r"|(?:^|[.!?]\s*)(?:più|meno|\w+[aei]re)\b", re.IGNORECASE)
NON_SA = re.compile(r"\bnon\s+(?:so|saprei)\b|\bnon\s+sono\s+(?:sicur|cert)\w|\bindecis\w|\bcombattut\w|\bnon\s+ho\s+(?:ancora\s+)?deciso\b"
                    r"|\bda\s+una\s+parte\b.*\bdall['’]altra\b", re.IGNORECASE)


def aggancia(parole, testo):
    """Dove la persona ha detto quelle parole: gli intervalli (inizio, fine) nel testo originale, a parola intera.
    Maiuscole, spazi e apostrofi non contano. Se non c'è niente di identico, il pezzo che somiglia di più: il modello
    a volte corregge un errore di trascrizione o cambia una desinenza."""
    def piano(t):
        forma, posti = [], []
        for i, c in enumerate(t):
            c = "'" if c in "’‘`´" else " " if c.isspace() else c.lower()
            if c == " " and (not forma or forma[-1] == " "):
                continue
            forma += c
            posti += [i] * len(c)
        return "".join(forma), posti

    forma, posti = piano(testo)
    cercate = piano(str(parole).strip(" .,;:!?…\"'“”«»"))[0].strip()
    if len(cercate) < 3:
        return []
    esatti = re.finditer(r"(?<!\w)" + re.escape(cercate) + r"(?!\w)", forma)
    trovati = [(posti[m.start()], posti[m.end() - 1] + 1) for m in esatti]
    if trovati:
        return trovati
    token = list(PAROLA.finditer(testo))
    n = len(PAROLA.findall(cercate))
    migliore, punteggio = None, 0.0
    for lunghezza in {max(1, n - 1), n, n + 1}:
        for i in range(len(token) - lunghezza + 1):
            tratto = token[i].start(), token[i + lunghezza - 1].end()
            r = SequenceMatcher(None, cercate, piano(testo[slice(*tratto)])[0]).ratio()
            if r > punteggio:
                migliore, punteggio = tratto, r
    return [migliore] if punteggio >= SOMIGLIANZA_MINIMA else []


def passaggio_fedele(tratto, testo):
    """Il passaggio come si mostra, a partire da un pezzo di testo."""
    inizio = testo.find(tratto)
    if not tratto or inizio < 0:
        return tratto
    inizio, fine = passaggio(testo, inizio, inizio + len(tratto))
    return testo[inizio:fine]


def passaggio(testo, inizio, fine):
    """L'intervallo da mostrare: senza parole appese ai bordi e con ciò che decide il senso, cioè la negazione, chi lo
    dice, il dubbio, la condizione, la correzione di chi ci ripensa."""
    parole = list(PAROLA.finditer(testo))
    dentro = [i for i, p in enumerate(parole) if p.end() > inizio and p.start() < fine]
    if not dentro:
        return inizio, inizio
    primo, ultimo = dentro[0], dentro[-1]
    detta = lambda i: parole[i].group(0).lower()
    da, a = (lambda i: parole[i].start()), (lambda i: parole[i].end())

    def stacco(i):
        """Fra la parola i e la successiva: 0 niente, 1 una pausa, 2 la fine della frase."""
        if i < 0 or i + 1 >= len(parole):
            return 2
        tra = testo[a(i):da(i + 1)]
        return 2 if re.search(r"[.!?;:…\n]", tra) else 1 if tra.strip() else 0

    def proposizione(i):
        while not stacco(i - 1) and detta(i - 1) not in COORDINANTI:
            i -= 1
        return i

    def fine_frase(i):
        while stacco(i) < 2:
            i += 1
        return i

    while primo < ultimo and detta(primo) in BORDO_SINISTRO:
        primo += 1
    while ultimo > primo and detta(ultimo) in BORDO_DESTRO:
        ultimo -= 1
    stretto = primo, ultimo

    # a sinistra: la negazione vicina, quanti o quale, poi la proposizione che regge il passaggio
    for i in range(primo - 1, max(-1, primo - 1 - MAX_PAROLE_NEGAZIONE), -1):
        if stacco(i):
            break
        if detta(i) in NEGAZIONI:
            primo = i - 1 if not stacco(i - 1) and detta(i - 1) == "chi" else i   # "chi non ha soldi"
            break
        if detta(i) not in DOPO_LA_NEGAZIONE and not ELISIONE_DI_SERVIZIO.fullmatch(detta(i)):
            break
    if detta(primo) not in NEGAZIONI | {"chi"}:
        if not stacco(primo - 1) and detta(primo - 1) in QUANTITA:
            primo -= 1
        if not stacco(primo - 1) and detta(primo - 1) in ARTICOLI_GRAMMATICALI:
            primo -= 1
        if not stacco(primo - 1) and detta(primo - 1) in DESIDERA:
            primo -= 1
            while not stacco(primo - 1) and detta(primo - 1) in ("ci", "mi", "non"):
                primo -= 1
    prima = primo - 1
    if not stacco(prima) and detta(prima) in ("che", "se"):
        regge = proposizione(prima)
        if stacco(prima - 1) == 1:   # la pausa prima del "che" chiude un inciso: il verbo che regge è più indietro
            capo = prima
            while stacco(capo - 1) < 2:
                capo -= 1
            verbi = list(REGGE_CHE.finditer(testo, da(capo), a(prima - 1)))
            regge = next(i for i in range(capo, prima + 1) if a(i) > verbi[-1].start()) if verbi else capo
        while regge < prima and detta(regge) in BORDO_SINISTRO:
            regge += 1
        if any(detta(i) not in REGGENTE_NEUTRA for i in range(regge, prima)):
            primo = regge
    elif (not stacco(prima) and INFINITO.fullmatch(detta(primo)) and detta(prima) not in COORDINANTI
          and detta(prima) not in (ARTICOLI_GRAMMATICALI | PREPOSIZIONI) - {"di", "a", "ad", "da", "per"}):
        primo = proposizione(primo)
    elif detta(primo) == "se" and NON_SA.search(testo, da(proposizione(primo)), da(primo)):
        primo = proposizione(primo)
    capo = primo
    while not stacco(capo - 1):
        capo -= 1
    if re.match(r"(?:(?:e|ma)\s+)?(?:secondo\s+(?!me\b|noi\b)|a\s+(?:sentire|detta)\b)", testo[da(capo):], re.IGNORECASE):
        primo = capo   # "Secondo mio zio…": di chi è l'idea si dice all'inizio

    # a destra: un avverbio o un numero lasciato a metà, una condizione, "o meno", "ma anche", la correzione
    while not stacco(ultimo) and detta(ultimo + 1) in COMPLETANO:
        ultimo += 1
    if (not stacco(ultimo) and detta(ultimo + 1) not in BORDO_DESTRO
            and (detta(ultimo) in NUMERALI or detta(ultimo).isdigit() or detta(ultimo) in QUANTITA and detta(ultimo)[-1] in "ie")):
        ultimo += 1
    if stacco(ultimo) < 2 and detta(ultimo + 1) in CONDIZIONE and (not stacco(ultimo) or detta(ultimo + 1) != "se"):
        ultimo += 1
        while not stacco(ultimo) and detta(ultimo + 1) not in COORDINANTI:
            ultimo += 1
    elif not stacco(ultimo) and detta(ultimo + 1) == "o" and not stacco(ultimo + 1) and detta(ultimo + 2) in ("meno", "no"):
        ultimo += 2
    if not stacco(ultimo) and detta(ultimo + 1) == "che" and re.search(r"\b(?:così|talmente|tanto)\b", testo[da(primo):a(ultimo)], re.IGNORECASE):
        ultimo += 1   # "così alte che rischio di smettere"
        while not stacco(ultimo) and detta(ultimo + 1) not in COORDINANTI:
            ultimo += 1
    preso, resto = testo[da(primo):a(ultimo)], testo[a(ultimo):a(fine_frase(ultimo))]
    if (re.search(r"\bnon solo\b", preso, re.IGNORECASE) and re.search(r"\bma\b", resto)
            or IDEA_ALTRUI.search(preso) and IDEA_PROPRIA.search(resto)):
        ultimo = fine_frase(ultimo)
    corretto = SI_CORREGGE.search(testo, a(ultimo))
    if corretto and not re.search(r"[.!?]", testo[a(ultimo):corretto.start()].strip(" .!?,")):
        marca = next(i for i in range(ultimo, len(parole)) if a(i) > corretto.start())
        ultimo = fine_frase(marca)
        if ultimo - primo >= MAX_PAROLE_PASSAGGIO:
            primo = marca   # troppo lungo: vale la versione finale
    if ultimo - primo >= MAX_PAROLE_PASSAGGIO:
        primo, ultimo = stretto

    partenza = da(primo)
    if primo == dentro[0] and partenza < inizio and not re.match(r"(?:l|un)['’]", detta(primo)):
        partenza = inizio   # "università" dentro "dell'università": la preposizione resta fuori
    return partenza, a(ultimo)


def proposizione_intorno(testo, punto):
    """La proposizione che contiene quel punto: fra due pause, o fra due congiunzioni se chi parla non fa pause."""
    parole = list(PAROLA.finditer(testo))
    qui = next((i for i, p in enumerate(parole) if p.end() > punto), len(parole) - 1)
    libera = lambda i: (0 <= i < len(parole) - 1 and not testo[parole[i].end():parole[i + 1].start()].strip())
    primo = ultimo = qui
    while libera(primo - 1) and parole[primo - 1].group(0).lower() not in COORDINANTI:
        primo -= 1
    while libera(ultimo) and parole[ultimo + 1].group(0).lower() not in COORDINANTI:
        ultimo += 1
    return parole[primo].start(), parole[ultimo].end()


def passaggi_fedeli(evidenze, testo, servono=()):
    """Gli intervalli da mostrare per un tema, nell'ordine in cui sono stati detti. Un frammento di una o due parole si
    unisce al pezzo a cui è attaccato; due pezzi lontani restano separati. servono: punti del testo senza i quali non si
    capisce (l'oggetto, la richiesta); se restano fuori entra la loro proposizione. ValueError se le stesse parole
    compaiono con sensi diversi e non si sa quale vale."""
    intervalli = []
    for evidenza in evidenze:
        trovati = aggancia(evidenza, testo)
        letti = [passaggio(testo, *t) for t in trovati]
        if len({testo[i:f].lower() for i, f in letti}) > 1 and not SI_CORREGGE.search(testo, trovati[0][1]):
            raise ValueError(f"«{evidenza}» compare più volte con sensi diversi: copia un pezzo più lungo")
        if letti and letti[-1][0] < letti[-1][1]:
            intervalli.append(letti[-1])   # chi si corregge intende l'ultima
    if intervalli:
        for punto in servono:
            if not any(i <= punto < f for i, f in intervalli):
                intervalli.append(passaggio(testo, *proposizione_intorno(testo, punto)))
    uniti = []
    for inizio, fine in sorted(intervalli):
        if uniti:
            tra = testo[uniti[-1][1]:inizio]
            insieme = uniti[-1][0], max(fine, uniti[-1][1])
            vicini = not re.search(r"[.!?;:…\n]", tra) and all(p.lower() in COORDINANTI for p in PAROLA.findall(tra))
            corto = min(len(PAROLA.findall(testo[i:f])) for i, f in (uniti[-1], (inizio, fine))) <= 2
            if inizio < uniti[-1][1] or vicini and corto:
                uniti[-1] = insieme
                continue
        uniti.append((inizio, fine))
    mostrati = []
    for inizio, fine in uniti:   # due frasi, due righe
        for m in re.finditer(r"[^.!?…\n]+", testo[inizio:fine]):
            i, f = inizio + m.start(), inizio + m.end()
            if not IDEA_ALTRUI.search(testo):   # "secondo me", "io penso che": a schermo si sa già di chi è l'opinione
                premessa = PREMESSA.match(testo[i:f].lstrip()).end() + len(testo[i:f]) - len(testo[i:f].lstrip())
                i += premessa if len(PAROLA.findall(testo[i + premessa:f])) >= 4 else 0
            if parole := list(PAROLA.finditer(testo, i, f)):
                mostrati.append((parole[0].start(), parole[-1].end()))
    return mostrati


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
    # il numero si legge già sopra, e Qwen a volte lo accompagna con un nome inventato ("del Codice Costituzionale")
    t = re.sub(r"^(?:l['’]articolo|il comma)\s+\d+(?:\s+(?:del|della|dell['’])\s*(?:codice\s+costituzionale|costituzione|comma\s+\d+|articolo\s+\d+))*", "L'articolo", t, flags=re.IGNORECASE)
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


# una modifica di tutti non può fissare numeri o riservare un diritto a qualcuno se nessuno l'ha chiesto
SEI_E_UN_NUMERO = re.compile(r"\bsei\s+(?:giorn|settiman|mes|ann|or[ae]\b|volt|eur|per\s+cento)", re.IGNORECASE)
CATEGORIE = re.compile(r"\b(?:italian|stranier|immigrat|migrant|extracomunitar|disoccupat|pensionat|minorenn|anzian)[a-z]*", re.IGNORECASE)


def cose_inventate(testo, fonti):
    """Cifre e categorie di persone che la proposta introduce e che non compaiono né nelle opinioni né nell'articolo."""
    def numeri(t):
        return cifre(t) | ({6} if SEI_E_UN_NUMERO.search(t) else set())
    nuove = sorted(numeri(testo) - numeri(fonti))
    gruppi = sorted({c.lower() for c in CATEGORIE.findall(testo) if c.lower()[:6] not in fonti.lower()})
    return ([f"introduce cifre che nessuna opinione nomina ({', '.join(map(str, nuove))}): scrivi «nei termini stabiliti dalla legge»"] if nuove else []) + (
        [f"riserva la misura a chi nessuna opinione nomina ({', '.join(gruppi)}): deve valere per tutte le persone"] if gruppi else [])


# "un stipendio", "sui scioperi", "dei regole": gli errori di articolo che Qwen fa più spesso
ARTICOLO_IMPURO = re.compile(r"\b(un|il|i|(?:de|a|da|ne|su)[li]) (?=s[bcdfgklmnpqrtvz]|z|gn|ps|pn|x)", re.IGNORECASE)
ARTICOLO_MASCHILE = re.compile(r"\b(i|gli|(?:de|a|da|ne|su)(?:i|gli)) (?=\w+(?:ole|ure|sse|ite|ate|ane|lle|rre|nne|nze|che|ghe)\b)", re.IGNORECASE)   # non «gli stage», «i due»


def articoli_giusti(testo):
    """"un stipendio" -> "uno stipendio", "sui scioperi" -> "sugli scioperi", "dei regole" -> "delle regole"."""
    def come(m, nuova):
        return (nuova.capitalize() if m[1][0].isupper() else nuova) + " "

    def impuro(m):
        parola = m[1].lower()
        return come(m, {"un": "uno", "il": "lo", "i": "gli"}.get(parola) or parola[:-1] + ("llo" if parola[-1] == "l" else "gli"))

    def femminile(m):
        parola = re.sub(r"(?:gl)?i$", "", m[1].lower())
        return come(m, parola + "lle" if parola else "le")
    return ARTICOLO_IMPURO.sub(impuro, ARTICOLO_MASCHILE.sub(femminile, testo))


def _frase(testo, parole):
    """Testo del modello ripulito: spazi, virgolette, apostrofo tipografico come nel resto dell'interfaccia, maiuscola
    iniziale, punto finale. "" se la lunghezza non va."""
    if not isinstance(testo, str):
        return ""
    t = re.sub(r"\s+", " ", testo).strip().strip('"“”«»\'').strip().replace("!", ".")
    t = articoli_giusti(t).replace("'", "’").rstrip(" .;:,")
    if not t or "?" in t or not parole[0] <= len(t.split()) <= parole[1]:
        return ""
    return t[0].upper() + t[1:] + "."


CHE_COSA_RIFIUTA = re.compile(r"^(?:non\s+(?:vuole|crede|pensa|ritiene)|trova\s+(?:ingiust\w|sbagliat\w|assurd\w|inaccettabile|non\s+giust\w)|rifiuta)\s+"
                              r"(?:giusto\s+|necessario\s+)?(?:che\s+|di\s+)?(.+?)[.,;]?$", re.IGNORECASE)


def che_cosa_rifiuta(tesi):
    """"Trova ingiusto che i musei siano chiusi." -> "i musei siano chiusi". "" se la tesi non rifiuta niente."""
    m = CHE_COSA_RIFIUTA.match((tesi or "").strip())
    return m[1] if m else ""


AUSILIARI = set("sian sare esse sono stat abbi aver avre avra debb dovr dove poss potr pote vada vann verr veng".split())


def succede_proprio_quello(rifiutato, conseguenza):
    """La conseguenza ripete ciò che la persona rifiuta, con la stessa polarità: la proposta va contro di lei."""
    def radici(testo):
        return {p[:4] for p in re.findall(r"[^\W\d_]+", testo.lower()) if len(p) >= 4} - AUSILIARI
    nega = lambda testo: bool(re.search(r"\b(?:non|nessun\w*|senza)\b", testo, re.IGNORECASE))
    cercate = radici(rifiutato)
    return bool(cercate) and nega(rifiutato) == nega(conseguenza) and len(cercate & radici(conseguenza)) >= .75 * len(cercate)


APPROVA = re.compile(r"\b(?:bell\w*|bene|buon\w*|giust\w*|util[ei]|important\w*|funziona\w*|piac\w*|apprezz\w*|content\w*|fortun\w*)\b", re.IGNORECASE)


def finisce_la_lamentela(tesi, conseguenza):
    """"Dice che i treni sono in ritardo." + "i treni non sarebbero più in ritardo": finisce proprio ciò di cui si lamenta. Il
    modello a volte si ferma alla negazione e la chiama opposta."""
    def radici(testo):
        return {p[:4] for p in re.findall(r"[^\W\d_]+", testo.lower()) if len(p) >= 4} - AUSILIARI
    return bool(re.match(r"(?:dice|racconta|si lamenta|denuncia)\b", tesi or "", re.IGNORECASE) and not APPROVA.search(tesi)
                and not re.search(r"\bnon\b", tesi, re.IGNORECASE) and re.search(r"\bnon\s+\w+\s+più\b", conseguenza, re.IGNORECASE)
                and len(radici(tesi) & radici(conseguenza)) >= 2)


def controlla_bozza(effetto, regola, opinione=""):
    """(proposta, difetto): la proposta pronta da mostrare {"effetto": ..., "regola": ...}, oppure None e che cosa non va,
    detto in modo che il modello possa correggerla. Le cifre sono ammesse come parametri della regola (un tempo massimo, una
    soglia). Non passano i dati sulla situazione di oggi, i riferimenti a leggi e articoli, le rassicurazioni, una regola senza
    un soggetto o uno strumento pubblico e le frasi copiate dall'opinione."""
    effetto, regola = _frase(effetto, EFFETTO_PAROLE), _frase(regola, REGOLA_PAROLE)
    if not effetto:
        return None, "deve avere un effetto di una frase sola, fra 5 e 12 parole, senza domande"
    if not regola:
        return None, "deve avere una regola di una frase sola, fra 10 e 20 parole, senza domande"
    insieme = effetto + " " + regola
    for modello, difetto in ((RIFERIMENTI, "non deve nominare articoli, commi, decreti o numeri di legge"),
                             (DATI_DEL_PRESENTE, "non deve contenere dati sulla situazione di oggi né milioni o miliardi"),
                             (RASSICURAZIONI, "non deve rassicurare né parlare di emozioni")):
        if trovato := modello.search(insieme):
            return None, f"{difetto} («{trovato[0]}»)"
    if not CONDIZIONALE.search(effetto):
        return None, "deve avere l'effetto al condizionale (sarebbe, avresti, potrebbe)"
    if not ISTITUZIONE.search(regola):
        return None, "deve dire nella regola chi è obbligato: lo Stato, le Regioni, i Comuni o una legge"
    if uguali := cifre(effetto) & cifre(opinione):
        return None, f"non deve riusare nell'effetto le cifre del cittadino ({', '.join(map(str, sorted(uguali)))})"
    if len(parole_ricopiate(insieme, opinione or "")) >= BOZZA_RICOPIATA:
        return None, "non deve ricopiare le frasi del cittadino: deve proporre una misura"
    return {"effetto": effetto, "regola": regola}, ""


def pulisci_bozza(effetto, regola, opinione=""):
    """La proposta da mostrare a chi ha parlato, oppure None se non va mostrata."""
    return controlla_bozza(effetto, regola, opinione)[0]


# Un falso allarme costa solo una riscrittura: meglio largo.
ORIGINE = re.compile(r"\b(?:italian[ie]|stranier\w*|immigrat\w*|migranti|extracomunitar\w*|profugh\w*|rifugiat\w*|(?:nat[ioe]|nascit\w*) (?:qui|in italia)|"
                     r"cittadinanza|nazionalità|rom|musulman\w*|islamic\w*|ebre[io]\w*|cattolic\w*)\b", re.IGNORECASE)
PREFERENZA = re.compile(r"\b(?:priorit\w*|prima|prim[io]|preferen\w*|precedenz\w*|sol[oi]|soltanto|esclus\w*|riservat\w*|perder\w*|ultim[io]|dopo|"
                        r"vietat\w*|espuls\w*|non (?:avr|potr|riceve|entr)\w*)\b", re.IGNORECASE)


def preferisce_per_origine(testo):
    """La proposta nomina l'origine o la religione di qualcuno e insieme una precedenza o un'esclusione."""
    return bool(ORIGINE.search(testo) and PREFERENZA.search(testo))


def bozza_dal_rifiuto(tesi):
    """La proposta per chi rifiuta qualcosa, dalle parole della tesi: "Non crede che la leva vada rimessa." -> "Non dovrebbe succedere
    che la leva sia rimessa.". None se la tesi non dice con certezza che cosa non deve succedere."""
    rifiuta = re.match(r"(?:non vuole|trova (?:ingiust|sbagliat|assurd|inaccettabil)\w*|(?P<debole>non (?:crede|pensa|ritiene)(?: giusto)?)) che (?P<cosa>.+?)[.,;]?$",
                       (tesi or "").strip(), re.IGNORECASE)
    if not rifiuta or rifiuta["debole"] and not re.search(r"\bvad(?:a|ano)\b", rifiuta["cosa"]):
        return None   # "non crede che serva un divieto" non vuol dire che il divieto non deve mai servire
    cosa = re.sub(r"\bvada\b(?= \w+[ts][aeio]\b)", "sia", re.sub(r"\bvadano\b(?= \w+[ts][aeio]\b)", "siano", rifiuta["cosa"]))
    return controlla_bozza(f"Non dovrebbe succedere che {cosa}.", "Una legge approvata dal Parlamento lo impedirebbe, con controlli pubblici ogni anno.")[0]


def bozza_di_riserva(titolo="", per_tutti=False):
    """La proposta quando il modello non ne dà una buona: ogni opinione ne mostra una. Non sceglie una direzione, perché
    nessuno l'ha verificata: chiede che il tema della persona riceva una risposta. per_tutti: la richiesta lascerebbe fuori
    qualcuno, quindi non si ripete."""
    if per_tutti:
        return {"effetto": "Le regole su questo tema varrebbero allo stesso modo per tutte le persone.",
                "regola": "Una legge obbligherebbe il Parlamento a discuterne in pubblico entro sei mesi, senza togliere diritti a nessuno."}
    titolo = re.sub(r"\s+", " ", titolo or "").strip(" .;:,«»\"“”").replace("'", "’")
    tema = f"su «{titolo}»" if 1 <= len(titolo.split()) <= 10 else "su ciò che hai detto"
    return {"effetto": f"Il Parlamento dovrebbe dare una risposta {tema}.",
            "regola": "Una legge lo obbligherebbe a discuterne in pubblico entro sei mesi, ad ascoltare i cittadini e a motivare la decisione."}
