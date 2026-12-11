# OpinIA — documentazione

*Aggiornata al 24 novembre 2026.*

## 1. Che cos'è

Il progetto si chiama **OpinIA** dal 24 novembre 2026; prima si chiamava MATERIA COSTITUENTE.

**Il percorso.** Un'installazione in cui i visitatori dicono a voce un'opinione su un problema del Paese.

- La macchina la trascrive e il visitatore la conferma.
- Un modello linguistico locale (Qwen 2.5, tramite Ollama) ne estrae i concetti chiave e la collega a un articolo della Costituzione italiana, tra l'1 e il 54.

**La visualizzazione.**

- Ogni opinione riempie un cerchio nella colonna del proprio articolo.
- Le opinioni sono raccolte in turni di 15 minuti.
- Alla fine del turno l'articolo con più tasselli riceve una **modifica proposta**, scritta a partire dalle opinioni raccolte su quella materia.

Le modifiche sono scritte da un modello linguistico e non sono testi ufficiali. L'interfaccia lo dichiara.

## 2. Come si avvia

Per installarla da zero su un altro Mac, partendo solo da questa cartella, segui `GUIDA_NUOVO_MAC.md`. I pacchetti Python sono elencati in `requirements.txt`.

Il codice è anche su GitHub, nel repository **privato** https://github.com/tamafilofilotama-cpu/opinia. Le opinioni dei visitatori e le modifiche proposte non ci sono: le esclude `.gitignore`. Come salvare e scaricare le modifiche è spiegato in fondo a `GUIDA_NUOVO_MAC.md`.

**Serve**

- **Sistema:** un Mac con Python 3.13.
- **Pacchetti Python:** `flask`, `faster-whisper`, `ollama` e `av`.
- **Modello linguistico:** Ollama in esecuzione con il modello `qwen2.5` scaricato (`ollama pull qwen2.5`).
- **Trascrizione:** al primo avvio Whisper scarica il modello `large-v3-turbo`.

**Avvio**

```bash
cd ~/Desktop/opinia
```

```bash
source .venv/bin/activate && python macchina.py
```

Poi apri **http://localhost:8080** in Chrome. All'avvio il terminale scrive, tra l'altro:

- `Costituzione: 54 articoli in 5 aree; testo vigente presente per 54 articoli`
- `Archivio ripristinato: N opinioni da contributi.jsonl`

Se ci sono `cert.pem` e `key.pem` accanto allo script, il server parte in HTTPS. Serve solo per usare il microfono da un altro dispositivo, per esempio un telefono.

**Quando riavviare**

- Le modifiche a `macchina.py` o a `costituzione.json` richiedono il riavvio del server.
- Le modifiche ai file in `interfaccia/` richiedono solo di ricaricare la pagina.

## 3. Il percorso del visitatore

Tutta l'esperienza avviene dentro **il tondo**: un grande cerchio bianco al centro dello schermo, con testo nero, ricavato dal frame Figma "final" (file "speculiamo").

Le opinioni si raccolgono in **turni di 15 minuti**. In ogni turno il cerchio delle voci conta un **pallino per ogni opinione**, sull'articolo a cui è stata collegata. Allo scadere del turno, o premendo **FAST FORWARD**, l'articolo con più tasselli riceve il provvedimento. La panoramica a bolle non fa più parte dell'esperienza: il grafico è l'unica visualizzazione finale.

| Fase | Cosa si vede nel tondo | Come si esce |
|---|---|---|
| **Riposo (il grafico)** | Il cerchio delle voci del turno (vedi 7.1) mostra al centro l'**articolo più discusso** e, nell'anello interno, il **tempo del turno**; sotto c'è l'indicazione **Clicca per registrare** sopra **Add opinion**. In basso a destra c'è **FAST FORWARD ▸▸**. | Un clic nel tondo o Spazio avviano l'ascolto. FAST FORWARD chiude il turno. |
| **Ascolto** | Il grafico svanisce e sale un conto alla rovescia grigio da **1:00**. Sul bordo compare un'aura blu-lavanda-rosa che pulsa con il volume della voce. La frase si scrive **lettera per lettera** mentre si parla (anteprima del browser). In basso, piccolo: "TI ASCOLTO · TOCCA IL CERCHIO PER FINIRE". | Clic nel tondo o Spazio: fine. A zero si ferma da sola. Esc: annulla. |
| **Trascrizione** | Appena la persona finisce di parlare, l'aura si spegne e sul bordo compare l'**anello sfumato**, che gira finché Whisper lavora e frena quando arriva il testo. Il tempo si ferma. In basso un messaggio dice che cosa sta facendo la macchina ("Sto trascrivendo la tua voce…"). Le lettere diverse dall'anteprima compaiono a loro volta. | Automatica. |
| **Conferma** | Il testo di Whisper, "HO CAPITO COSÌ — CONTROLLA PRIMA DI INVIARE" e i pulsanti CONFERMA E INVIA (pieno, blu) e RIREGISTRA (bordo sfumato). | CONFERMA E INVIA fa ripartire il gradiente rotante e avvia l'analisi. RIREGISTRA avvia un nuovo ascolto. |
| **Avviso** | Silenzio o errore: il messaggio al posto della frase e il pulsante RIPROVA. | Clic nel tondo o RIPROVA: nuovo ascolto. Dopo 7 s: riposo. |
| **Analisi** | La frase resta e l'anello torna a girare. In basso il messaggio segue il passo vero ("Sto cercando i concetti chiave…", "Sto cercando l'articolo della Costituzione…") e sopra compaiono le **tappe del ragionamento**: che è un'opinione e non rumore, i concetti chiave, gli articoli vicini, poi l'articolo scelto con una frase che spiega perché. L'articolo scelto resta da leggere 2,4 s, poi partono i concetti. | Automatica. |
| **Concetti** | Appena arriva l'analisi, mentre l'anello frena, sotto ogni concetto si disegna un **tratto rosa sfumato**, uno ogni mezzo secondo, e il resto della frase si sfoca. Dopo un secondo il resto svanisce mentre le parole chiave scivolano **in colonna al centro del cerchio**, dove restano tre secondi. | Automatica. |
| **Il cerchio** | L'anello compare **ravvicinato** sulla colonna dell'articolo, appena sotto la frase. Le parole chiave svaniscono mentre il primo cerchio libero si riempie, con un alone; se l'opinione tocca due articoli la vista scorre dall'uno all'altro. Poi la vista si **allontana** piano fino all'anello intero, con le opinioni di tutti, e la scheda centrale ricompare. | Automatica. |
| **Provvedimento** | Alla scadenza o con FAST FORWARD le opinioni dell'articolo vincitore si staccano verso l'esterno, con il bordo blu pieno, e il resto dell'anello si attenua. Durante la stesura, le voci appaiono, fluttuano e svaniscono a turno. Quando la proposta è pronta, convergono verso il centro e il testo finale si apre da solo (vedi 7.2). | **Torna alle opinioni** riapre le trascrizioni integrali del turno. **NUOVO TURNO** (o il tasto **N**) fa ripartire il ciclo. |

**Comandi per chi gestisce l'installazione**

- **FAST FORWARD ▸▸** (in basso a destra): chiude subito il turno e attiva il provvedimento.
- **NUOVO TURNO**, o il tasto **N**, a turno concluso: riparte un countdown di 15:00 con il grafico vuoto.
- **Esc:** annulla la registrazione o torna al grafico.
- **Tasto indietro di Chrome:** fa lo stesso passo indietro di Esc e non esce dalla pagina.
- **Spazio:** come premere il cerchio. Un pulsante fisico che simula lo Spazio funziona allo stesso modo.
- **+ SIMULA OPINIONE e AZZERA:** sono invisibili e compaiono passando il mouse nell'angolo in basso a sinistra. SIMULA aggiunge un'opinione di prova al turno. AZZERA chiede una seconda conferma, mette da parte l'archivio con data e ora nel nome, senza cancellarlo, e fa ripartire il turno.

## 4. Che cosa succede dietro

### 4.1 Voce → testo

1. **Registrazione.** Il browser registra tutto l'audio della sessione.
2. **Anteprima dal vivo.** Mentre il visitatore parla, il riconoscimento vocale del browser mostra le parole nell'anello.
   - In Chrome questo passa dai server di Google.
   - È una scelta voluta, del 19 novembre: è meglio dirlo ai visitatori con un cartello.
   - Il testo di Google serve solo come anteprima, e come riserva nel caso raro in cui Whisper non restituisca nulla.
3. **Trascrizione vera (`/trascrivi`).** Alla fine, l'audio va al server locale, che lo trascrive con **Whisper large-v3-turbo** sul processore.
   - Impostazioni: italiano fisso, filtro dei silenzi, una frase di contesto, un elenco di parole attese (stipendi, precariato, affitti, bollette…).
   - Il file temporaneo viene cancellato subito dopo.
   - Il silenzio non diventa mai un'opinione.
4. **Conferma.** Solo il testo confermato prosegue. Prima della conferma non si salva nulla.

### 4.2 Testo → concetti → articolo (`/analizza`)

**Filtro del rumore.** Prima di tutto `comprensibile()` ferma parole sconnesse, saluti e prove del microfono. Una sola parola ripetuta almeno tre volte è rumore anche senza chiederlo a Qwen. Se poi Qwen non trova nessun concetto, l'opinione non viene salvata e la persona legge "Non ho capito bene la tua opinione…". Nel dubbio l'opinione passa. Se Ollama è spento compare invece l'avviso di servizio non disponibile.

1. **Concetti.** Qwen indica da 1 a 3 concetti concreti: un pezzo copiato dal testo e un'etichetta breve, per esempio «passa ogni ora» → "autobus rari".
   - Le etichette già usate da altri visitatori gli vengono proposte, così le opinioni simili si raccolgono sotto lo stesso concetto.
2. **Controllo offese.** Nella stessa risposta Qwen dice se l'opinione insulta persone o gruppi.
   - Raccontare una discriminazione subita, o denunciare razzismo o abusi, non è un'offesa.
   - Una segnalazione viene ricontrollata con una seconda domanda dedicata. L'opinione è rifiutata solo se anche il secondo controllo conferma.
3. **Preselezione.** Le parole dell'opinione e delle etichette vengono confrontate con titolo e parole chiave di ogni articolo, e si tengono i 12 candidati più vicini.
4. **Scelta.** Qwen sceglie un articolo e un'alternativa tra i candidati, oppure tra tutti i 54 articoli se i candidati sono troppo pochi. Le regole principali:
   - si sceglie in base al problema denunciato, non al contesto;
   - i temi istituzionali (Parlamento, Presidente, Regioni, giustizia) vanno sul principio o sul diritto più vicino.
5. **Nessun articolo nuovo.** Con `NUOVI_ARTICOLI = False` (in `macchina.py`) ogni opinione va a uno dei 54 articoli. Se Qwen risponde "nessuno", `articolo_piu_vicino()` gli chiede quello più affine. Se neanche così c'è un articolo, l'opinione non viene salvata.
   - Con `NUOVI_ARTICOLI = True` torna il comportamento precedente: una richiesta che nessun articolo tratta crea un articolo "N-bis" (poi "N-ter" e così via) dopo quello più affine.
   - Gli articoli nuovi creati in passato restano nell'archivio, ma non ricevono più provvedimenti.
6. **Archivio.** L'opinione viene aggiunta a `contributi.jsonl`, una riga per opinione, solo sull'articolo scelto.
7. **Alternativa.** La risposta contiene anche `alternativa`: il secondo articolo indicato da Qwen, oppure il candidato più vicino dopo quello scelto. Per un nuovo diritto è l'articolo affine. Serve solo per la seconda pillola: l'opinione non viene contata lì.

### 4.3 Articolo → modifica proposta (`/provvedimento/<numero>`)

**Quando nasce.** Alla fine del turno, per l'articolo vincitore.

**Cosa riceve Qwen**

- il **testo vigente** dell'articolo, comma per comma;
- **solo le opinioni del turno** su quell'articolo (le 15 più recenti). Se un'opinione tocca più articoli, solo i passaggi che riguardano questo;
- i concetti più ricorrenti in quelle opinioni.

Non riceve la stesura precedente: gli errori di un turno non passano al successivo.

**Cosa restituisce**

- dove intervenire;
- il testo della modifica (massimo 45 parole);
- una sintesi;
- un titolo breve.

**Controlli sulla stesura.** Qwen riceve l'errore e riprova, fino a `TENTATIVI_STESURA` (4) volte.

- **Riferimenti:** se cita parole o commi che non esistono, l'indicazione diventa "Aggiungere in fine il seguente comma:".
- **Solo commi interi:** le aggiunte a metà di un comma diventano un comma nuovo (`aggiunta_come_comma()`), che deve reggersi da solo.
- **Niente testo ricopiato:** un'aggiunta è scartata se ha 7 o più parole di fila già presenti nell'articolo.
- **Coerenza:** con una seconda domanda (`incoerenza()`), Qwen dice a quale opinione risponde la proposta e se va contro chi ha parlato. Se non risponde a nessuna, o è dannosa, è scartata.
- **Formule generiche** ("La Repubblica promuove…"): si cerca una stesura più precisa. Una proposta coerente ma generica si usa solo se non ne esce una migliore.

Se nessuna stesura va bene, compare "Provvedimento non disponibile" con il pulsante **Riprova**.

**Quando viene riscritta.** Quando le opinioni non sono le stesse dell'ultima stesura (campo `opinioni_id`), oppure se era stata scritta prima che fosse disponibile il testo vigente. In `provvedimenti.json` resta l'ultima modifica di ogni articolo, anche dopo il riavvio.

### 4.4 Il turno e il provvedimento

- **Durata e stato:** il turno dura `DURATA_TURNO_SECONDI = 15 * 60` (in `macchina.py`). Lo stato è salvato in `turno.json`, accanto all'archivio, quindi riavviare il server non azzera il countdown. Il primo turno parte alla prima apertura della pagina.
- **Cosa conta:** il turno conta solo le opinioni archiviate dopo il suo inizio, un tassello per opinione.
- **Fine del turno:** il server sceglie l'articolo con più tasselli. Se più articoli condividono il massimo, sorteggia il vincitore fra questi. La stessa regola vale allo scadere del timer e con FAST FORWARD. Il provvedimento usa solo le opinioni di quel turno sull'articolo scelto (punto 4.3). Sono fissate alla chiusura, quindi avviare subito un turno nuovo non le cambia.
- **Anteprima con Add opinion:** le opinioni di prova partecipano alla scelta del vincitore nel browser. Alla chiusura del turno, il modello genera una proposta per l'articolo vincitore usando le opinioni del turno e contributi sintetici per quell'articolo. **Vedi provvedimento** apre la proposta di prova senza archiviarla.
- **Turno concluso:** resta fermo finché non si avvia un nuovo turno. Le opinioni date in quel momento non vengono contate nel turno concluso.

### 4.5 Il messaggio durante l'attesa

Durante la trascrizione e l'analisi l'anello sfumato gira e in basso, nel tondo, un messaggio dice che cosa sta facendo la macchina.

- **Chiave.** Il browser crea una chiave per ogni richiesta, la manda con l'intestazione `X-Avanzamento` e intanto legge `GET /avanzamento/<chiave>` ogni 300 ms.
- **Passi veri.** Il server segna il passo in corso:
  - trascrizione: `coda` (solo se un'altra trascrizione è in corso), `trascrizione`;
  - analisi: `concetti`, `articolo`, eventualmente `nuovo_diritto`.
- **Messaggi.** Sono in `MESSAGGI_PASSI`, in `materia.js`. Prima della prima risposta del server l'analisi mostra "Sto elaborando il tuo pensiero…".
- **Tappe.** Durante l'analisi `/avanzamento` restituisce anche `tappe`: i risultati veri di ogni passaggio, aggiunti da `segna_tappa()` in `analizza_testo()` (opinione comprensibile, concetti e temi, articoli vicini per le parole, articolo scelto). La frase sotto l'articolo scelto è il campo `motivo` (`motivi` per più temi) che Qwen scrive nella stessa risposta in cui sceglie l'articolo, dopo il numero; `pulisci_motivo()` la riduce a una frase sola e la scarta se manca o supera 22 parole. È una spiegazione scritta dal modello, non il suo percorso interno. Il tondo mostra le tappe una alla volta (`mostraTappa()`, al massimo 3, le precedenti attenuate). L'ultima arriva insieme alla risposta, quindi il browser legge `/avanzamento` un'ultima volta e lascia `TAPPA_FINALE_MS` per leggerla.
- **Aspetto.** Il messaggio (`#tondoElabora`, stili in `materia.css`) prende il posto della scritta grigia in basso, più grande, con un riflesso che lo attraversa. Con "riduci movimento" attivo il riflesso e la rotazione sono spenti.

Tempi misurati il 26 novembre, a modelli caricati: trascrizione circa 5 s per 7,5 s di voce; concetti circa 6 s; articolo circa 1 s. La prima analisi dopo l'avvio di Ollama è molto più lenta (oltre 20 s), perché Qwen si carica in memoria.

## 5. Perimetro: articoli 1–54 in 5 gruppi

Dal 20 novembre la macchina usa solo i Principi fondamentali e la Parte I della Costituzione:

| Gruppo | Articoli |
|---|---|
| Principi fondamentali | 1–12 |
| Rapporti civili (Titolo I) | 13–28 |
| Rapporti etico-sociali (Titolo II) | 29–34 |
| Rapporti economici (Titolo III) | 35–47 |
| Rapporti politici (Titolo IV) | 48–54 |

**Dove si imposta.** Il limite è un solo numero in `macchina.py`: `ARTICOLO_MASSIMO = 54`. `costituzione.json` contiene ancora tutti i 139 articoli, quindi per allargare basta cambiare quel numero e riavviare.

**Opinioni fuori perimetro.** Se all'avvio il server avvisa che nell'archivio ci sono opinioni su articoli oltre il limite, si riassegnano con:

```bash
python3 riassegna_articoli.py
```

Senza opzioni mostra soltanto cosa cambierebbe. Con `--scrivi` fa una copia dell'archivio e poi lo aggiorna; il server va fermato prima. Il 20 novembre sono state riassegnate così 5 opinioni reali (artt. 83, 117, 118, 119), e la copia originale è `contributi_prima_riassegnazione_20261120_174651.jsonl`, ora nella cartella d'archivio.

## 6. La Costituzione nei dati (`costituzione.json`)

Per ogni articolo il file contiene:

- **numero**, **titolo** e **area** (il gruppo).
- **argomento:** parole chiave scritte a mano che orientano la preselezione. La prima parola chiave è anche il sottotitolo mostrato nell'interfaccia.
- **testo:** il testo vigente ufficiale da **Normattiva**, scaricato il 19 novembre 2026, un comma per riga.
  - Le lettere a), b)… restano nel comma che le introduce.
  - Un comma abrogato resta come segnaposto, così la numerazione non cambia.
- **vigore_dal:** la data della versione in vigore.
- **abrogato:** vale `true` per i 5 articoli abrogati (fuori perimetro).

Il 21 novembre sono state aggiunte parole chiave in fondo agli articoli che ora accolgono temi un tempo in altre parti della Costituzione:

- **trasporti:** artt. 16 e 43;
- **alluvioni ed energia:** artt. 9 e 44;
- **sprechi, costi della politica, correnti e raccomandazioni:** artt. 54 e 51;
- **debito pubblico:** art. 53;
- **elezione diretta, referendum e iniziativa popolare:** artt. 1, 48 e 50.

## 7. La visualizzazione (`interfaccia/`)

**Palette.** Blu #4E73F5, pervinca #8B89E8, lavanda #DFC2F2 e rosa #FFDDE2 su crema #F4F2EC, con il testo in blu notte #19214A. Il carattere è Neue Haas Grotesk Display Pro.

**Organismi.** Sono disegnati in WebGL in due passaggi:

1. le macchie di densità (corpo, cellule, luce, alone);
2. una mappa di colore con riflesso di vetro, leggero moto liquido e grana.

La crescita di un organismo segue il numero di opinioni:

| Opinioni | Cosa succede |
|---|---|
| 1–12 | Cellule sull'anello. |
| 13–24 | Gemme su steli all'esterno. |
| 25–40 | Cellule interne. |
| Oltre 40 | Le cellule esistenti diventano più grandi. |

Il raggio dell'anello cresce con il logaritmo del numero di opinioni.

La panoramica a bolle (organismi, gruppi, dettaglio, registro) è ancora nel codice ma **non viene più mostrata**: `DISEGNA_ORGANISMI = false` in `materia.js` e le sue parti sono nascoste nel CSS. Le note che seguono descrivono come funzionava.

**Disposizione su due livelli.**

- **Gruppi:** al primo livello i 5 gruppi stanno ciascuno nella sua zona: Principi al centro, Civili in alto a sinistra, Etico-sociali in alto a destra, Economici in basso a destra, Politici in basso a sinistra.
  - La grandezza di un gruppo cresce con il numero di opinioni, partendo da una base che lascia spazio alle scritte.
- **Articoli:** dentro un gruppo, i suoi articoli si spargono su tutto lo schermo a distanze diverse.
- **Stabilità:** la disposizione dipende dall'articolo, quindi è la stessa a ogni ricarica.
- **Movimento:** a riposo ogni organismo galleggia piano; sotto il cursore si muove un po' di più.

Tutto questo è in `materia.js`: `MACRO` elenca i gruppi, `NUCLEI` le loro posizioni, `disponi()` e `disposizione()` calcolano la disposizione.

**Impostazioni del movimento.** In cima a `organismi.js`:

| Impostazione | Valore | Cosa regola |
|---|---|---|
| `MOTO` | 0.85 | Correnti liquide. |
| `VETRO` | 0.8 | Riflessi. |
| `VELOCITA` e `AMPIEZZA` | 1.5 e 1.4 | Movimento a riposo. |
| `VELOCITA_HOVER` e `AMPIEZZA_HOVER` | 1.3 e 1.2 | Movimento in più sotto il cursore. |

**Tempi.** In cima a `materia.js`:

| Impostazione | Valore | Cosa regola |
|---|---|---|
| `DURATA_MAX_SECONDI` | 60 | Durata massima di una registrazione. |
| `SECONDI_ESITO` | 15 | Quanto restano i due articoli prima di passare alla panoramica. |
| `SECONDI_AVVISO` | 7 | Quanto resta un avviso di errore. |
| `SECONDI_INATTIVITA` | 75 | Dopo quanto la panoramica e il dettaglio tornano all'inizio. |

**7.1 Il cerchio delle voci.** È la panoramica di tutte le opinioni del turno, la schermata di riposo e quella da cui si prende il provvedimento. Viene dal file Figma "speculiamo", nodo 6423:231 (`preparaSpicchi()` in `materia.js`, stili nel blocco "Il cerchio delle voci" di `materia.css`). Sta su fondo blu notte e prende quasi tutta l'altezza dello schermo; sul suo bordo c'è un velo del tessuto (7.3).

- **I 5 gruppi.** I 54 articoli stanno in cerchio, in senso orario, divisi nei gruppi della Costituzione (`MACRO`). Ogni gruppo ha un arco con il nome e il totale delle sue opinioni. Tra due gruppi c'è uno stacco, più largo in alto e in basso.
- **Un pallino per opinione.** Ogni articolo è un raggio. Le opinioni del turno sono pallini che vanno dall'interno verso l'esterno, ognuno un po' più piccolo del precedente. Oltre 16 opinioni l'etichetta dice quante sono in più ("art. 3 +4"). Un articolo senza opinioni ha un cerchio vuoto. Tre cerchi tratteggiati segnano la 5ª, la 10ª e la 15ª opinione.
- **Colori.** Ogni pallino è lavanda, pervinca o blu, sempre lo stesso per articolo e posto (`coloriPanoramica()`); in ogni articolo i colori vanno dal lavanda all'interno al blu all'esterno, come nel file. Per ora il colore non ha un significato.
- **Il più discusso.** Al centro c'è sempre un solo articolo ("Art. 3"): il più discusso; a pari merito quello discusso per ultimo, secondo l'ordine delle opinioni nell'archivio e di quelle appena entrate (`segnaDiscusso()`). L'alone rosa sta sul suo gruppo (`aggiornaRilievo()`). A turno concluso al centro c'è il vincitore, che il server sceglie ancora a sorte fra i primi a pari merito.
- **Il tempo del turno.** Un anello di tacche dentro il cerchio, dall'alto in senso orario: piene per il tempo passato, chiare per quello che resta, con un arco che segue il tempo passato (`aggiornaTimer()`). Nel file Figma la lunghezza delle tacche sembra dire quante opinioni sono arrivate in ogni momento: per farlo servirebbero gli orari delle opinioni in `/turno`.
- **Nuovi diritti** (solo con `NUOVI_ARTICOLI = True`). Un nuovo articolo ("51-bis") prende un posto subito dopo il suo articolo affine, nello stesso gruppo.
- **Misure.** Il viewBox usa i pixel del frame Figma (disco di 813), così i token in px valgono così come sono. Raggi e pallini stanno in un livello scalato come nel file (disco di 960): `PANO_R_RAGGI`, `PANO_GUIDE`, `PANO_PUNTO`, `PANO_RIDUZIONE` e gli stacchi `PANO_STACCO`, in cima alla sezione in `materia.js`.

- **La ruota dell'assegnazione.** Quando arriva un'opinione (e con Add opinion), la curva degli articoli dell'assegnazione è il cerchio delle voci visto da vicino: il centro della ruota sta fuori dal disco, dove nel Figma (frame 12–13.5) c'è il centro della curva, e il primo pallino cade sulla curva. La ruota gira fino a portare l'articolo scelto in orizzontale, il logo entra nel posto vuoto della sua opinione nuova, che si riempie, e al posto dell'etichetta compare la scheda "Articolo NN / titolo". Poi la ruota si allontana e si raddrizza fino alla panoramica completa, in un solo movimento. Per gli articoli della metà sinistra del cerchio la ruota sta a destra e tutto si specchia, così si raddrizza al massimo di un quarto di giro. Codice: `ruotaAssegnazione()` e `preparaRuota()` in `materia.js`, il ramo `ruota` di `animaAssegnazione()` in `articoli/animazione.js`, stili nel blocco "La ruota dell'assegnazione" di `materia.css`. Misure in `RUOTA_CENTRO`, `RUOTA_SCALA`, `RUOTA_PASSI` (articoli che girano prima di quello scelto) e `RUOTA_ALLONTANA_MS`; il posto del logo mentre la ruota gira in `LOGO_RUOTA`. Se è collegato Arduino (si aspetta il tasto azione) o se il sistema chiede meno movimento resta l'assegnazione di prima, con la curva disegnata, e il grafico compare dopo, ravvicinato sul pallino che entra (`muoviVista()`, `inquadratura()`, `SP_ZOOM`, `SP_SOSTA_RAVVICINATA_MS`, `SP_PASSA_MS`, `SP_ALLONTANA_MS`).

**7.2 Il provvedimento finale.** In ordine di importanza:

- **Intestazione:** l'articolo e il suo titolo, piccoli e in maiuscolo.
- **Titolo della proposta:** grande, è la cosa che cambia.
- **Tipo di modifica:** un'etichetta: comma aggiunto, comma aggiunto in fine, parole aggiunte, parole sostituite, comma sostituito, nuovo articolo. La calcola `tipoModifica()` dal confronto che manda il server.
- **Solo la modifica, non l'articolo intero:** il testo nuovo è grande, con il tratto rosa. L'eventuale testo tolto è piccolo e barrato. Se il testo nuovo riprende frasi già presenti, `veriCambiamenti()` evidenzia solo le parole cambiate.
- **Scorrimento:** se il testo è lungo, scorre da solo fino alla modifica (`portaAllaModifica()`).

**7.3 Il tessuto.** È il tratto vivo dell'esperienza, **dentro il cerchio**: una seta nei colori del progetto, disegnata in WebGL dal modulo `interfaccia/tessuto/` (l'app lo avvia da `interfaccia/tessuto.js`) sulla tela `#tessuto` (stili nei blocchi "il tessuto" e "prova: la seta protagonista" di `materia.css`). Fuori dal cerchio non c'è: lì resta il fondo blu notte vuoto.

- **Dove sta.** Nel tondo, subito sopra la sua superficie (`.pano-sfondo`) e sotto testi e grafico. Durante l'accesso la stessa tela passa nel disco dell'accesso, sopra `.accesso-superficie`, e torna nel tondo quando l'accesso si chiude: è sempre la stessa seta, che non si ricrea mai.
- **Com'è fatta.** Pieghe lunghe in diagonale, mosse da un vento a tre strati e illuminate come da una finestra, con il lucido doppio del raso (uno largo e uno stretto) e una grana leggera. Il colore segue la luce lungo la rampa dei token blu → pervinca → lavanda → rosa → neutral-100: l'ombra di ogni colore è il colore prima (seta cangiante).
- **Quanto occupa il disco.** Dipende dalla fase. Nell'ascolto lo riempie tutto ed è la protagonista; dove servono testi la seta resta piena ma schiarisce il centro (`chiarore`), o si ritira verso il bordo con un orlo mosso dalle pieghe (`centro`, `pieno`); nella panoramica resta un velo sul bordo, per non disturbare i dati.

| Fase | Umore | Cosa fa |
|---|---|---|
| Accesso, in attesa della tessera | quiete | Seta sul bordo, l'orlo va e viene piano; il centro resta al logo. |
| Accesso, dopo la tessera | benvenuto | Riempie quasi il disco, con toni caldi e il centro chiaro per i testi. |
| Pronto | invito | Quasi piena, il centro chiaro per il tempo e l'invito. |
| Ascolto | voce | Piena, protagonista; segue la voce (sotto). |
| Trascrizione, conferma, avviso | sospeso | Si ritira verso il bordo e lascia leggere la frase. |
| Analisi | lettura | Rampa fredda, centro chiaro; le increspature vanno verso il centro. |
| Assegnazione, mentre gira la ruota | giro | Velo leggero che si torce e si scioglie quando la ruota torna alla panoramica. |
| Panoramica (inizio, concetti) | coro | Solo un velo caldo sul bordo. |
| Esito, dettaglio, panoramica a organismi | altro | Velo leggero. |

- **La voce.** Durante l'ascolto il tessuto legge `--livello` e risponde in tre modi: il volume gonfia la seta dal centro come un respiro (la luce scorre sul rilievo), la colora e la muove; ogni sillaba, cioè un salto del volume sopra la sua media, è una raffica di vento che accelera e alza le pieghe e poi si calma da sola (`RAFFICA`); a voce alta le pieghe hanno un tetto (`PIEGHE_MAX`), perché oltre diventano taglienti. Le increspature non nascono nel centro, così non disegnano anelli.
- **Prova: la seta protagonista.** Con `data-prova="tessuto"` sul body (in `materia.html`) sopra la seta non nascono più cerchi: niente bolle dell'accesso (restano i testi), niente anello del tempo né ombra interna nell'ascolto, niente bolla dell'analisi (resta la scritta, la bolla tiene il suo posto invisibile perché da lì si misurano scritte e logo). Il tempo che resta nell'ascolto si legge come numero in alto (`#tondoTempo`); i testi posati sulla seta hanno un alone chiaro, come la scheda sulla ruota. Il logo dell'assegnazione compare dalla seta mentre si apre nelle parentesi, invece di partire dalla bolla (`dallaSeta` in `articoli/animazione.js`). Togliendo l'attributo torna tutto com'era, cerchi compresi.
- **Regolazioni.** In `interfaccia/tessuto/`: la tabella `UMORI` e `TAU_UMORE` in `umori.js` (centro, pieno, chiarore, intensità, luce, tinta, pieghe, onde, giro, velocità e respiro di ogni umore), `VOCE`, `RAFFICA` e `PIEGHE_MAX` in `voce.js`; grana, pieghe, luce, riflessi, orlo, vento e moltiplicatori di movimento e voce nel materiale `seta` di `materiali.js`, con intervalli e significato di ogni parametro. Si regolano dal vivo nel banco di prova `interfaccia/materiali.html` (con la macchina avviata: `http://127.0.0.1:8080/interfaccia/materiali.html`), che esporta e importa i preset; la guida completa, con l'API e come aggiungere materiali e fasi, è `interfaccia/tessuto/README.md`. Per movimento e intensità non ci sono token: questi valori sono scelte di disegno. I colori invece sono solo token (`--color-blue-500`, `--color-pervinca`, `--color-lavanda`, `--color-rosa`, `--color-neutral-100`).
- **Meno movimento e riserve.** Con "riduci movimento" la seta sta ferma: niente raffiche, respiro, increspature né cupola; cambia solo da un umore all'altro e schiarisce con la voce. Se WebGL manca, o la scheda grafica perde il contesto, la tela resta trasparente e il disco è quello di sempre; quando il contesto torna, la seta riappare.
- **Prestazioni.** La tela ha la misura del disco; oltre 2,4 milioni di pixel si disegna più piccola (`PIXEL_MAX`). Nelle prove il flusso completo e l'ascolto con la voce vanno a 60 fotogrammi al secondo senza scatti.

**Il tondo.** HTML in `materia.html` (sezione `#tondo`), stili in `materia.css` (blocco "IL TONDO"), logica in `materia.js`:

- **Funzioni:** `tondoFrase()` per le lettere; `avviaElaborazione()`, `giraAnello()` e `frenaAnello()` per l'attesa; `mostraConcetti()` e `raccogliConcetti()` per i tratti e le parole che si raccolgono al centro; `preparaSpicchi()`, `alimentaSpicchi()` e `muoviVista()` per il cerchio delle voci (SVG `#tondoGrafico`), il pallino che entra e lo zoom; `leggiTurno()`, `aggiornaTimer()`, `mostraDecisione()` e `avantiVeloce()` per il turno, l'anello del tempo, il provvedimento e FAST FORWARD.
- **Misure:** sono tutte frazioni del diametro `--d` (`min(88vmin, 1400px)`, su telefono `min(94vw, 88dvh)`), come nel frame Figma di 3000 px.
- **Grafiche:** quelle esportate da Figma (aura e anello) sono in `interfaccia/tondo/`.
- **Tempi:** durate e curve delle animazioni vengono dal file Figma. Le scritte arrivano lettera per lettera, una ogni 31 ms. Il tratto rosa si disegna in 0,9 s. L'anello compare in 1,9 s e gira a un giro ogni 3,6 s finché la macchina lavora, poi frena in 0,6 s, mentre partono già i concetti. Le scritte del cerchio delle voci usano `text-rendering: geometricPrecision`: senza, durante lo zoom Chrome le reimpagina e ridisegna a ogni fotogramma, e l'allontanamento va a scatti. Le pillole compaiono in 0,5 s ciascuna. I tempi complessivi seguono invece quelli reali: quanto parla la persona, quanto impiegano Whisper e Qwen.
- **Prove:** dalla console del browser, `Materia.provaConcetti({testo, concetti, articolo, titolo_articolo, alternativa})` fa partire concetti, tassello e grafico senza registrare; `Materia.provaSpicchi('Art. 32', 'grande')` mostra il grafico del turno fermo, piccolo o grande.

Le interfacce sperimentali precedenti sono state rimosse dal server: resta una sola interfaccia supportata, servita dalla cartella `interfaccia/`.

## 8. File del progetto

| File | A cosa serve |
|---|---|
| `macchina.py` | Il server: trascrizione, analisi con Qwen, archivio, modifiche, rotte. |
| `opinia_core.py` | Regole pure e testabili: indirizzi locali e scelta del vincitore del turno. |
| `costituzione.json` | Gli articoli: titoli, parole chiave, gruppi, testo vigente. |
| `interfaccia/materia.html`, `materia.css`, `materia.js` | L'interfaccia principale. |
| `interfaccia/organismi.js` | Forma, crescita e disegno WebGL degli organismi. |
| `interfaccia/tessuto.js` | Punto d'ingresso del tessuto per l'app: avvia `interfaccia/tessuto/adattatore.js`. |
| `interfaccia/tessuto/` | Il tessuto: la seta in WebGL dentro il cerchio. `Tessuto.js` compone umore e voce a ogni fotogramma, `renderer.js` disegna, `shader/` contiene il GLSL, `token.js` legge i colori, `umori.js` e `voce.js` le tabelle, `materiali.js` il materiale e i preset, `adattatore.js` lo collega alle fasi e ai dischi. Guida: `README.md`. |
| `interfaccia/materiali.html`, `interfaccia/materiali.js` | Banco di prova del tessuto: lo stesso disco dell'app con un pannello per regolare il materiale, la voce simulata e i preset. Non avvia il flusso dell'app e non è collegato da `materia.html`. |
| `interfaccia/vendor/tweakpane/` | Tweakpane 4.0.5 e il plugin essentials 0.2.1 (MIT), usati solo dal banco di prova. |
| `contributi.jsonl` | **L'archivio delle opinioni reali.** Va protetto. |
| `turno.json` | Il turno di 15 minuti in corso: inizio, stato, vincitore. Si crea da solo. |
| `provvedimenti.json` | Le modifiche proposte già scritte. |
| `opinioni_prova.json` | 104 opinioni di prova scritte a mano, con gli articoli accettabili. |
| `valuta.py` | Misura la precisione sulle opinioni di prova, senza toccare l'archivio. |
| `riassegna_articoli.py` | Riassegna le opinioni fuori perimetro. |
| `valutazione_*.json` | Il dettaglio dell'ultima misura (le precedenti sono nella cartella d'archivio). |
| `requirements.txt` | I pacchetti Python da installare. |
| `GUIDA_NUOVO_MAC.md` | Come installare tutto su un altro Mac. |
| `LAVORARE_SUL_PROGETTO.md` | Il flusso di lavoro: modifiche in VS Code, condivisione con GitHub Desktop. |
| `.vscode/` | Impostazioni condivise di VS Code: niente riformattazione automatica, comandi pronti (avvia, apri, controlla, misura), debug con F5. |
| `tests/` | Controlli automatici delle regole di sicurezza e della scelta del vincitore. |

**Archivio fuori dalla cartella.** Le versioni precedenti di `macchina.py`, gli archivi di opinioni messi da parte, le copie di `costituzione.json` e delle opinioni di prova, le misure vecchie e la registrazione di prova `ultimo_vocale.webm` sono in `prototipo_macchina_qwen_archivio_2026-11-23`, accanto alla cartella del progetto, dal 23 novembre.

**Copie di sicurezza nuove.** AZZERA crea `contributi_fino_al_*.jsonl` nella cartella del progetto; `riassegna_articoli.py --scrivi` crea `contributi_prima_riassegnazione_*.jsonl`.

## 9. Rotte del server

| Rotta | Cosa fa |
|---|---|
| `GET /` | L'interfaccia principale. |
| `GET /interfaccia/<file>` | I file dell'interfaccia. |
| `POST /trascrivi` | Audio → testo (non salva nulla). |
| `POST /analizza` | Testo confermato (JSON `{"testo": …}`) → concetti, articolo, archiviazione. |
| `GET /avanzamento/<chiave>` | In che passo è la trascrizione o l'analisi avviata con l'intestazione `X-Avanzamento: <chiave>`, e le tappe dell'analisi già concluse (`tappe`: testo, nota, tipo). |
| `GET /dati` | Tutte le opinioni archiviate. |
| `GET /turno` | Il turno in corso: tempo che resta, tasselli per articolo, stato, vincitore. |
| `GET /turno/<numero>/opinioni/<codice>` | Testi delle opinioni che compongono la barra indicata nel turno concluso. Con `anteprima=1` restituisce anche le frasi di prova. |
| `POST /turno/<numero>/provvedimento-prova/<codice>` | Stesura di prova per la barra selezionata, con il numero di opinioni simulate indicato in `opinioni_prova`. |
| `POST /turno/avanti` | FAST FORWARD: chiude subito il turno e sceglie l'articolo con più tasselli. |
| `POST /turno/nuovo` | Avvia un nuovo turno di 15 minuti. |
| `POST /turno/pausa` | Mette in pausa o riprende il timer del turno. |
| `GET /articoli` | Titolo, argomento e gruppo dei 54 articoli. |
| `GET /concetti` | I concetti più detti. |
| `GET /provvedimenti` | Le modifiche già scritte. |
| `POST /provvedimento/<numero>` | Scrive (o restituisce) la modifica di un articolo. |
| `POST /azzera` | Svuota l'archivio, mettendo da parte il file. |
| `POST /test_td` | Opinione simulata (comando SIMULA). |

TouchDesigner è collegabile via UDP sulla porta 7000, ma è spento (`TD_ATTIVO = False`).

## 10. Dati e privacy

- **Opinioni:** archivio e modifiche restano sul computer, nei file JSON della cartella.
- **Audio:** viene salvato solo in un file temporaneo per la trascrizione e cancellato subito.
- **Unico dato che esce dal computer:** l'anteprima delle parole in Chrome, che passa da Google.
- **Prove:** si fanno su un'istanza separata (porta 8081, archivio in una cartella temporanea). L'archivio reale viene confrontato byte per byte con una copia prima e dopo.

## 11. Misure

`valuta.py` fa analizzare a Qwen le 104 opinioni di prova e conta quante volte l'articolo scelto è tra quelli accettabili.

```bash
python3 valuta.py
```

| Data | Situazione | Articolo giusto |
|---|---|---|
| 17 nov | Tutti i 139 articoli | 92/104 (88%) |
| 21 nov | Solo artt. 1–54, prima delle correzioni | 87/104 (84%): 72/80 sui temi rimasti, 15/24 sui temi istituzionali spostati |
| 21 nov | Dopo le correzioni (offese, parole chiave, regole di scelta) | **94/104 (90%)**: 73/80 sui temi rimasti, 21/24 sui temi istituzionali spostati |
| 24 nov | Dopo la correzione dei concetti scartati (secondo tentativo con correzione, pezzi lunghi accorciati) | 92/104 (88%); concetti trovati in **104/104** (prima 102) |
| 24 nov | Dopo la regola sull'art. 37 e le parole chiave per gravidanza e lavoro | **94/104 (90%)**; concetti trovati in **104/104** |

**Dopo le correzioni**

- Nessuna opinione seria è stata rifiutata come offensiva. L'opinione sul razzismo ora va sull'art. 3.
- Nessuna opinione è stata trattata per errore come nuovo diritto.
- In 104 opinioni su 104 sono stati trovati concetti.

**Attenzione:** alcune parole chiave aggiunte coincidono con parole delle opinioni di prova (per esempio "allevamenti intensivi"). Sui temi istituzionali il miglioramento reale con i visitatori potrebbe essere un po' più basso di quello misurato.

Nell'ultima misura il tempo medio di analisi è stato di 3,3 secondi per opinione (concetti + articolo), esclusa la trascrizione.

Gli errori rimasti riguardano soprattutto i confini tra sanità e assistenza sociale, scuola e libertà d'insegnamento, casa popolare e proprietà. Il dettaglio dell'ultima misura salvata prima di questa correzione è in `valutazione_20261124_110320.json`; la verifica 94/104 è stata eseguita con `valuta.py --non-salvare`.

## 12. Cronologia delle cose fatte

- **Fino al 17 nov.**
  - La trascrizione si conferma prima dell'invio (CONFERMA E INVIA / RIREGISTRA).
  - Parole attese per Whisper.
  - Opinioni di prova e script di misura.
  - L'archivio sopravvive al riavvio.
- **18 nov.**
  - Nuova interfaccia dalle 4 immagini di riferimento: fondo crema, testo blu notte, concetti evidenziati e in volo, esito con scala nicchia/popolare, panoramica con registro, dettaglio in 4 sezioni.
  - Organismi radiali in WebGL.
  - Le modifiche hanno un titolo breve e vengono salvate su file.
  - La precedente vista viene conservata temporaneamente durante la transizione grafica.
- **18–19 nov.**
  - **Inizio e panoramica:** la schermata iniziale mostra solo il cerchio, che lascia il posto al timer; c'è il link "ESPLORA LA MATERIA". La panoramica è minimale, con il registro a richiesta e i comandi di servizio nascosti.
  - **Organismi:** meno gelatinosi, poi più fluidi; "ART." davanti ai numeri; disposizione sparsa e irregolare; più movimento a riposo e in hover.
  - **Testo vigente:** il testo ufficiale da Normattiva è nel file degli articoli, con un controllo che impedisce di citare parole o commi inesistenti.
- **20 nov.**
  - Perimetro ristretto agli articoli 1–54 in 5 gruppi.
  - Regole per i temi istituzionali.
  - Riassegnazione delle 5 opinioni fuori perimetro.
  - Gli organismi si raccolgono per gruppo.
- **21 nov.**
  - Opinioni di prova adeguate al nuovo perimetro.
  - Correzione dei falsi allarmi di offesa: un'opinione sul razzismo subito veniva rifiutata.
  - Parole chiave per i temi spostati.
  - Regola "problema, non contesto".
  - Panoramica a due livelli: prima i 5 gruppi come grandi organismi, poi entrando gli articoli del gruppo, poi il dettaglio.
  - Il tasto indietro di Chrome resta dentro la pagina.
- **23 nov.**
  - La fase della voce è ridisegnata dal frame Figma "final": il tondo bianco, il conto alla rovescia, l'aura che pulsa con la voce, la frase lettera per lettera, il tratto rosa sotto i concetti, l'anello che gira e due articoli in pillola. La conferma con RIREGISTRA resta. Dopo i due articoli si va alla panoramica.
  - Qwen restituisce anche un articolo alternativo, mostrato nella seconda pillola.
  - Pulizia della cartella: versioni vecchie, copie di sicurezza, misure vecchie e la registrazione di prova spostate in `prototipo_macchina_qwen_archivio_2026-11-23`.
  - Aggiunti `GUIDA_NUOVO_MAC.md` e `requirements.txt`; la guida è stata seguita passo per passo su una copia pulita della cartella.
- **24 nov.**
  - Progetto su GitHub, in un repository privato, senza i dati dei visitatori.
  - Nuovo nome: **OpinIA** (prima MATERIA COSTITUENTE), nell'interfaccia, nel titolo della pagina e nei documenti.
  - L'anello sfumato del tondo parte appena la persona finisce di parlare, non più quando si staccano i concetti.
  - Concetti più affidabili: se Qwen indica parole che nella frase non ci sono, riprova sapendo l'errore; un pezzo di frase lungo viene accorciato invece di essere scartato. Prima alcune opinioni (per esempio sulle attese in sanità) finivano senza nessun concetto evidenziato.
  - Classifica circolare a spicchi nel tondo, ispirata al poster dei 100 metri olimpici: le parole chiave si dispongono al bordo, volano nello spicchio del loro articolo e il grafico si ingrandisce mostrando tutti gli articoli.
  - Il grafico diventa la schermata finale e di riposo; la panoramica a bolle e le due pillole non si mostrano più.
  - Turni di 15 minuti con countdown al centro del grafico, FAST FORWARD e NUOVO TURNO; un tassello per opinione; allo scadere l'articolo con più tasselli riceve il provvedimento, mostrato nel tondo.

## 13. Limiti noti e prossimi passi

- **Microfono.** Va provato nello spazio vero, con il microfono definitivo. Per un microfono poco visibile e fisso il consiglio è una capsula cardioide a incasso, o un microfono piatto da superficie, entro 10–20 cm dalla bocca. A un metro serve uno shotgun puntato su un punto segnato, o un array con riduzione del rumore.
- **Font.** Il browser cerca Neue Haas Grotesk Display Pro o la versione Display Trial tra i caratteri installati. Senza Neue Haas usa Helvetica Neue o un sans-serif di sistema.
- **Modalità chiosco.** Avvio automatico di server e Chrome a schermo intero, permesso del microfono già concesso, niente stop dello schermo.
- **Avviso ai visitatori.** Un cartello o una nota sull'anteprima vocale che passa da Google.
- **Qualità delle modifiche.** A volte la modifica ripete in parte un comma già esistente: si può aggiungere un controllo.
- **Velocità di Whisper.** Misurare l'attesa reale e valutare una versione che usa il chip grafico del Mac.
- **Controlli non fatti.** Non sono stati verificati di persona il ritorno automatico dopo l'esito e quello dopo 75 secondi di inattività.
