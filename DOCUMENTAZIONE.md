# OpinIA — documentazione

*Aggiornata al 24 novembre 2026.*

## 1. Che cos'è

Il progetto si chiama **OpinIA** dal 24 novembre 2026; prima si chiamava MATERIA COSTITUENTE.

**Il percorso.** Un'installazione in cui i visitatori dicono a voce un'opinione su un problema del Paese.

- La macchina la trascrive e comincia subito a leggerla, senza chiedere conferma.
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
| **Riposo (la panoramica)** | Tutte le opinioni del turno. Al centro si legge l'articolo selezionato, a sinistra la legenda e a destra i temi. | Scorri per scegliere un articolo. Un gesto continuo percorre più articoli. Clic sul disco o Invio per il dettaglio. **Registra un’opinione** o Spazio per preparare una nuova registrazione. |
| **Dettaglio della ruota** | Nel disco bianco compaiono il numero e il titolo dell'articolo, il provvedimento provvisorio e il numero di opinioni su cui si basa. | Clic, Invio o Esc riportano alla stessa selezione. |
| **Ascolto** | Il grafico si allontana e la seta riempie il disco, mossa dalla voce. In alto scorre il tempo, da **1:00**. Le parole emergono **una alla volta** mentre si parla (anteprima del browser) e la seta si illumina attorno a loro: lo spazio per leggere cresce con la frase. | Clic nel tondo o Spazio: fine, e parte subito l'analisi. A zero si ferma da sola. Esc: annulla. |
| **Avviso** | Silenzio o errore: il messaggio al posto della frase e il pulsante RIPROVA. | Clic nel tondo o RIPROVA: nuovo ascolto. Dopo 7 s: riposo. |
| **Analisi** | Le parole dette si dissolvono, senza conferma, e al centro compare la luce. Whisper trascrive mentre scorrono le prime frasi, e il testo va subito all'analisi. La luce è un **gradiente che respira**: finché la macchina lavora la luce ha due misure standard, raccolta e aperta, chiara solo attorno al testo, che resta sempre nella parte chiara: si raccoglie mentre una frase esce e si apre mentre la nuova entra, con lo stesso passo del testo. I passi sono le parole chiave, gli articoli possibili e l'articolo scelto con una frase che spiega perché. Ogni lavoro si racconta in tre frasi. Per l’associazione si leggono «Cerco nella Costituzione…», «Scorro gli articoli uno per uno…» e «Cerco l’articolo corrispondente…». Mentre sceglie l'articolo, l'evidenza passa da un articolo possibile all'altro senza fermarsi su nessuno. Quando l'associazione è completa riempie tutto il cerchio. Poi «Se la tua voce entrasse nell'articolo…» sale e lascia apparire una **prima bozza**: che cosa cambierebbe, parola per parola, e sotto la regola che lo renderebbe possibile (vedi 4.6). | Automatica. |
| **Collocazione** | La luce prende colore e il cerchio **è la pallina** dell'opinione vista da vicinissimo: la scena si allontana, entrano le opinioni vicine, poi gli articoli, infine le scritte. È un movimento solo, senza soste, che accelera in modo esponenziale e rallenta solo per posarsi (`creaCollasso()` in `ragionamento.js`, `tempi.collasso` e `finale.esponente`, `atterraggio`, `riempimento`, `attrazione`). Se tocca più articoli, le altre palline affiorano nello stesso momento. | Automatica. Con Arduino collegato si aspetta il tasto azione. |
| **Provvedimento** | Alla scadenza o con FAST FORWARD resta acceso l'articolo vincitore. Le sue palline vanno al centro e si fondono in una luce sola; mentre Qwen scrive si leggono le opinioni, una alla volta; poi la luce riempie il cerchio e il testo emerge parola per parola (vedi 7.2). | **Le opinioni** mostra tutte le voci, **La panoramica** torna al disegno. **NUOVO TURNO** (o il tasto **N**) fa ripartire il ciclo. |

**Comandi per chi gestisce l'installazione**

- **FAST FORWARD ▸▸** (in basso a destra): chiude subito il turno e porta al provvedimento.
- **◂◂ PROVVEDIMENTO PRECEDENTE** (sopra FAST FORWARD): rilegge quello del turno prima, senza toccare il turno in corso. Compare solo se ce n'è uno.
- **NUOVO TURNO**, o il tasto **N**, a turno concluso: riparte un turno di 15 minuti con la panoramica vuota.
- **Esc:** annulla la registrazione o torna al grafico.
- **Tasto indietro di Chrome:** fa lo stesso passo indietro di Esc e non esce dalla pagina.
- **Spazio** mantiene il comando della registrazione. Per aprire e chiudere il dettaglio dalla tastiera si usa Invio.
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
4. **Nessuna conferma.** Dal 17 dicembre il testo di Whisper va subito all'analisi, senza farlo rileggere: la trascrizione si fa mentre il tondo mostra le prime frasi del ragionamento (`fermaAscolto()`, `trascrivi()`, `inviaOpinione()` in `materia.js`). Se la trascrizione o l'analisi falliscono compare l'avviso con **Riprova**. Non si salva nulla finché l'analisi non accetta l'opinione.

### 4.2 Testo → temi → articolo (`/analizza`)

**Filtro del rumore.** Prima di tutto `comprensibile()` ferma parole sconnesse, saluti e prove del microfono. Una sola parola ripetuta almeno tre volte è rumore anche senza chiederlo a Qwen. Nel dubbio l'opinione passa. Se Ollama è spento compare invece l'avviso di servizio non disponibile.

**Manca la cosa di cui si parla.** Una frase come «Non è giusto, dovrebbero cambiarlo» si capisce ma non dice che cosa. Non si indovina: la persona legge che deve dire la cosa che vorrebbe cambiare, e non si salva niente (`OpinioneDaChiarire`).

1. **Lettura.** `leggi_temi()` chiede a Qwen di leggere l'intervento fino in fondo e di trovare la posizione finale di chi parla. La risposta ha una forma imposta da Ollama (`SCHEMA_LETTURA`), a temperatura 0, e si controlla comunque in Python. I temi sono al massimo 3. Per ciascuno restano distinte:
   - le **evidenze**, uno o due pezzi copiati dal testo: sono le parole chiave mostrate nel tondo;
   - la **tesi**, che cosa sostiene chi parla, in terza persona: guida la scelta dell'articolo e le bozze, non si mostra;
   - la **richiesta** esplicita, vuota se la persona racconta, giudica o si lamenta soltanto. Se Qwen non la riconosce si usano le parole della persona («ci vuole un salario minimo»);
   - il **titolo**, una sintesi per l'elenco «Di cosa si parla» accanto alla ruota. Non è una citazione.
2. **Controlli sul senso.** Un pezzo copiato bene può dire il contrario: «voglio vietare gli scioperi» sta dentro «Non voglio vietare gli scioperi».
   - `passaggi_fedeli()` in `opinia_core.py` aggancia le evidenze al testo originale e le allarga fino a ciò che le regge: una negazione anche lontana, «Mio padre dice che», un dubbio, una condizione attaccata («senza contratto fisso»), la correzione di chi ci ripensa. Aggiunge l'oggetto o la richiesta se sono rimasti fuori. Mostra sempre pezzi continui del testo e tiene separati quelli lontani. Se le stesse parole compaiono con sensi diversi, si rilegge.
   - Quando la persona riporta l'idea di un altro o si corregge, `senso_tradito()` verifica la tesi: con una regola se risponde «la penso al contrario», altrimenti con una seconda domanda a Qwen (coerente, contraddetto, incompleto, incerto).
   - Una rilettura sola, che dice al modello che cosa manca. Se il difetto resta la tesi non si usa, si mostrano le parole della persona, e la bozza parte da quelle (4.6).
   - Una richiesta che la persona non ha formulato si scarta.
   - Il titolo si chiede a parte, dalla tesi verificata (`titola()`). `titolo_leggibile()` lo rifiuta se perde la negazione, se prende posizione al posto della persona o se contiene parole che non ha detto. Allora resta la cosa di cui parla, oppure l'argomento dell'articolo.
   - Le etichette degli altri visitatori non vengono proposte a Qwen. Nell'elenco due titoli contano insieme solo se sono uguali.
3. **Controllo offese.** Nella stessa risposta Qwen dice se l'intervento insulta persone o gruppi.
   - Raccontare una discriminazione subita, o denunciare razzismo o abusi, non è un'offesa.
   - Una segnalazione viene ricontrollata con una seconda domanda dedicata. L'opinione è rifiutata solo se anche il secondo controllo conferma. Se Ollama non risponde compare l'avviso di servizio, non l'accusa.
4. **Scelta dell'articolo, un tema alla volta.** Quanti temi ci sono lo decide la lettura, non gli articoli.
   - `articoli_vicini()`: guardando l'indice dei 54 articoli Qwen nomina la materia e indica i due più vicini. Le parole in comune (titolo, argomenti e, con peso minore, testo vigente) danno solo un suggerimento. Nella prova del 18 dicembre l'articolo giusto dei sette errori non era mai fra i candidati scelti per parole.
   - `scegli_fra()`: fra quei pochi Qwen sceglie guardando gli argomenti, e risponde solo con il numero o con 0. Con il testo davanti scartava articoli giusti perché la norma non nomina la cosa (i treni nell'art. 16). Conta il problema, non la posizione: chi difende e chi contesta la stessa regola vanno sullo stesso articolo.
   - `leggi_articolo()`: solo adesso legge il testo vigente dell'articolo scelto, e indica il comma, una frase di motivo su ciò che il comma dice davvero e se è una questione pubblica o solo un gusto personale. Il numero del comma si verifica in codice.
   - Se nessuno va bene il confronto si allarga una volta ad altri due. Un'alternativa debole non si promuove da sé.
   - I testi dei 54 articoli insieme superano il contesto di 8.192 token e Ollama li taglierebbe senza avvisare: per questo si leggono pochi alla volta.
5. **Nessun articolo nuovo.** Con `NUOVI_ARTICOLI = False` (in `macchina.py`) ogni opinione va a uno dei 54 articoli. Se anche il confronto allargato dice "nessuno" si prende l'articolo che ha fra gli argomenti una cosa detta dalla persona (`articolo_nominato()`), altrimenti il meno lontano secondo Qwen (`articolo_piu_vicino()`). L'opinione si salva con `nesso: false` e la bozza parte da ciò che la persona ha detto, senza il testo dell'articolo, come per un gusto personale.
   - **Esperimento spento.** Con `OPINIA_NESSUN_NESSO=1` (`NESSUN_NESSO`) una frase di cui nessun articolo parla davvero, come «sui treni i sedili starebbero meglio blu», non viene forzata: la persona legge perché e non si salva niente. È uno stato a sé, diverso dallo 0 dei nuovi articoli.
   - Con `NUOVI_ARTICOLI = True` torna il comportamento precedente: una richiesta che nessun articolo tratta crea un articolo "N-bis" (poi "N-ter" e così via) dopo quello più affine.
   - Gli articoli nuovi creati in passato restano nell'archivio, ma non ricevono più provvedimenti.
6. **Archivio.** L'opinione viene aggiunta a `contributi.jsonl` in una sola riga con tutte le assegnazioni. Dal 18 dicembre la riga ha anche `temi` (titolo, tesi, richiesta, dubbio, articolo, comma, nesso). Le opinioni precedenti non lo hanno e si leggono come prima.
7. **Alternativa.** La risposta contiene anche `alternativa`: il più vicino fra gli articoli letti e non scelti, se c'è un tema solo. Per un nuovo diritto è l'articolo affine. Serve solo per la seconda pillola: l'opinione non viene contata lì.

### 4.3 Provvedimento provvisorio e provvedimento di fine turno

Aprendo il dettaglio, `GET /articolo/<numero>` consulta solo l'articolo selezionato. Il server ricava le opinioni dai contributi compresi fra gli id del turno con `opinioni_del_turno()` e `opinioni_per_articolo()`. Il testo e la versione della proposta restano in `turno.json`, sotto `provvisori`, fino al turno nuovo. La versione è l'impronta SHA-256 di id, testi, concetti ed etichette delle opinioni associate. Le aggiunte tramite `POST /analizza` cambiano l'impronta solo degli articoli toccati. La verifica avviene alla successiva apertura. Lo scroll e le letture periodiche del turno non avviano stesure provvisorie.

Se mancano opinioni, il server restituisce il conteggio zero senza chiamare Qwen. Se la stesura fallisce, restituisce l'ultima versione dello stesso turno con `aggiornato: false`, oppure un testo nullo se non ne esiste una. L'interfaccia distingue il totale raccolto (`opinioni`) dalle voci effettivamente usate (`basato_su`). La prossima apertura riprova. Due letture simultanee dello stesso articolo condividono la stesura riuscita. Il cambio di turno impedisce il salvataggio di una risposta tardiva.

Alla chiusura del turno resta la stesura del vincitore. Se la versione coincide può riusare il provvisorio, e viceversa. Solo l'esito entra in `provvedimenti.json` e nello storico dei turni.

**Cosa riceve Qwen**

- il **testo vigente** dell'articolo, comma per comma.
- **tutte le opinioni del turno** su quell'articolo, ognuna intera: in un frammento si perderebbero una negazione lontana o una correzione in fondo. Accanto, fra parentesi quadre, che cosa riguarda questo articolo, la tesi verificata e la richiesta, o che non c'è una richiesta precisa. Oltre 5.000 byte di voci, `voci_per_stesura()` le raggruppa e chiede a Qwen sintesi successive per rispettare il contesto di 8.192 token. Il limite di 15 resta solo sui contributi sintetici del comando di prova a fine turno.
- i temi nominati, con la precisazione che il numero conta chi ne parla, non chi è d'accordo.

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
- **Niente di inventato:** `cose_inventate()` scarta cifre e categorie di persone («30 giorni», «gli italiani») che non compaiono né nelle opinioni né nell'articolo. Al loro posto si chiede «nei termini stabiliti dalla legge».
- **Coerenza:** con una seconda domanda (`giudica_proposta()`) Qwen dice per ogni opinione se la proposta le è a favore, contro o non la tocca, e se è dannosa. Senza nessuno a favore è scartata.
- **Posizioni opposte:** se qualcuno è contro, `conta_posizioni()` confronta le posizioni una per una, perché il giudizio d'insieme si accorge del conflitto ma conta male. Il numero delle contrarie resta nella proposta (`contrarie`) e si legge nel dettaglio della ruota. Se sono tante quante le favorevoli in due stesure diverse, non nasce nessuna proposta e la persona legge che le opinioni chiedono cose opposte. L'esito si ricorda finché non arriva un'altra voce.
- **Formule generiche** ("La Repubblica promuove…"): si cerca una stesura più precisa. Una proposta coerente ma generica si usa solo se non ne esce una migliore.

Se nessuna stesura va bene, a fine turno compare "Provvedimento non disponibile" con il pulsante **Riprova**.

Gli esiti salvati prima dell'introduzione dell'impronta si riconoscono ancora da `opinioni_id` e dalla disponibilità del testo vigente alla stesura.

### 4.4 Il turno e il provvedimento

- **Durata e stato:** il turno dura `DURATA_TURNO_SECONDI = 15 * 60` (in `macchina.py`). Lo stato è salvato in `turno.json`, accanto all'archivio, quindi riavviare il server non azzera il tempo. Nella panoramica il tempo non si vede: il turno si chiude comunque da solo alla scadenza. Il primo turno parte alla prima apertura della pagina.
- **Cosa conta:** il turno conta solo le opinioni archiviate dopo il suo inizio, un tassello per opinione.
- **Fine del turno:** il server sceglie l'articolo con più tasselli. Se più articoli condividono il massimo, sorteggia il vincitore fra questi. La stessa regola vale allo scadere del timer e con FAST FORWARD. Il provvedimento usa solo le opinioni di quel turno sull'articolo scelto (punto 4.3). Sono fissate alla chiusura, quindi avviare subito un turno nuovo non le cambia.
- **Anteprima con Add opinion:** le opinioni di prova partecipano alla scelta del vincitore nel browser. Alla chiusura del turno, il modello genera una proposta per l'articolo vincitore usando le opinioni del turno e contributi sintetici per quell'articolo. **Vedi provvedimento** apre la proposta di prova senza archiviarla.
- **Turno concluso:** resta fermo finché non si avvia un nuovo turno. Le opinioni date in quel momento non vengono contate nel turno concluso.

### 4.5 Il messaggio durante l'attesa

Dalla fine dell'ascolto il tondo mostra il ragionamento (`ragionamento.js`): le frasi della lettura coprono anche la trascrizione, poi arrivano le tappe vere dell'analisi.

- **Chiave.** Il browser crea una chiave per ogni richiesta, la manda con l'intestazione `X-Avanzamento` e intanto legge `GET /avanzamento/<chiave>` ogni 300 ms.
- **Passi veri.** Il server segna il passo in corso:
  - trascrizione: `coda` (solo se un'altra trascrizione è in corso), `trascrizione`; il tondo però non li chiede più, perché la chiave va solo con `/analizza`;
  - analisi: `concetti`, `articolo`, eventualmente `nuovo_diritto`.
- **Messaggi.** Sono in `MESSAGGI_PASSI`, in `materia.js`. Finché il server non dice di più il ragionamento legge le frasi della lettura (`LETTURA`).
- **Tappe.** Durante l'analisi `/avanzamento` restituisce anche `tappe`: i risultati veri di ogni passaggio, aggiunti da `segna_tappa()` in `analizza_testo()` (opinione comprensibile, concetti e temi, articoli vicini per le parole, articolo scelto). La frase sotto l'articolo scelto è il campo `motivo` (`motivi` per più temi) che Qwen scrive nella stessa risposta in cui sceglie l'articolo, dopo il numero; `pulisci_motivo()` la riduce a una frase sola e la scarta se manca o supera 22 parole. È una spiegazione scritta dal modello, non il suo percorso interno. Il tondo mostra le tappe una alla volta (`messaggi()` in `ragionamento.js`), ciascuna per il tempo che serve a leggerla. Ogni tappa ha un `tipo` e i suoi dati (`concetti`, `articoli`, `articolo` e `titolo`), da cui il tondo compone le righe. L'ultima tappa arriva insieme alla risposta, quindi il browser legge `/avanzamento` un'ultima volta.
- **Nel ragionamento.** Ogni messaggio di lavoro (`LETTURA`, `RICERCA`, `NUOVO_DIRITTO`) è preceduto da due frasi (`PENSIERI` in `ragionamento.js`). Per l’associazione Qwen guarda l’indice dei 54 articoli, poi legge il testo dei pochi più vicini e sceglie. Si leggono sempre tutte, anche quando il risultato è già pronto, e anche il messaggio generico del server non si salta più quando porta le sue frasi. Frasi e risultati usano `componi()` in `transizioni.js`. Il bagliore segue le stesse curve (`CURVE_TESTO`) e le stesse durate. Si raccoglie in uscita (`USCITA`, 380 ms) e si apre durante la comparsa (`tempi.ingresso`, 1450 ms). Nel banco **Comparsa testi** vale per entrambi. Ogni frase resta visibile per `tempi.lettura.pensiero` (**Frase ferma**), l'ultima attende anche l'eventuale risposta del server. Il titolo «Le tue parole chiave» entra insieme alle parole chiave, dopo l'espirazione, così la luce cresce una volta sola come con gli articoli vicini. Lettura e associazione respirano allo stesso modo anche dove cominciano e finiscono (`leggi()`): la prima frase di un lavoro parte dalla misura raccolta, e la luce ci arriva espirando con la curva dell'uscita anche dalle parole chiave, più ampie (`espira()` della coda); un risultato prende la sua misura solo quando comincia a entrare, e gli articoli vicini entrano sotto «Cerco l'articolo corrispondente…» dopo che la luce ha espirato, come le parole chiave dopo «Leggo la tua opinione…». Le misure sono standard (`minimoLuce()`, `aperturaLuce()`): `crescita.raccolta` e `crescita.aperta`, uguali per tutte le frasi e dentro il disco, così il bianco resta attorno al testo. Il testo con il suo margine (`crescita.margine`) allarga l'aperta solo se non ci starebbe, e la raccolta la segue: il respiro ha sempre la stessa ampiezza. Etichette, parole chiave e candidati non respirano e restano alla misura raccolta, allargata dal loro testo. Le frasi di lavoro mantengono un colore fisso. Solo «Leggo le opinioni…» nel dettaglio della ruota pulsa (`attesa-colore`). I tre punti del font compaiono uno alla volta ogni 400 ms e ripartono insieme da zero, senza spostare la frase. Con movimento ridotto il colore rimane costante e i tre punti sono sempre visibili. Sugli articoli vicini `soppesa()` accende un articolo alla volta, in ordine di lettura e a passo costante (`tempi.soppesa`, **Sguardo per articolo** nel banco), finché arriva la scelta. La tappa resta almeno il tempo di un giro completo e il numero scelto parte dal colore che ha in quel momento. Lo sguardo rappresenta l'attesa della scelta, non il percorso interno del modello. Con "riduci movimento" le frasi cambiano senza movimento, il bagliore non respira e lo sguardo non c'è.
- **Aspetto.** Il testo è centrato nel disco. `tipografia.js` tiene insieme gruppi brevi come «un fondo» e «30 giorni». Il browser bilancia le righe alla larghezza disponibile. La composizione riguarda solo lo schermo.

Tempi misurati il 26 novembre, a modelli caricati: trascrizione circa 5 s per 7,5 s di voce; concetti circa 6 s; articolo circa 1 s. La prima analisi dopo l'avvio di Ollama è molto più lenta (oltre 20 s), perché Qwen si carica in memoria.

### 4.6 La bozza: una proposta, non una promessa

Prima di vedere la propria pallina nella panoramica, chi ha parlato legge una proposta in due parti, al condizionale. L'**effetto** dice in parole semplici che cosa cambierebbe, con un risultato verificabile: «Per una visita dal cardiologo avresti un appuntamento entro tre mesi». La **regola** lo giustifica: chi è obbligato, con quale strumento, entro quali limiti e che cosa succede se non la rispetta. Per esempio: «Lo Stato dovrebbe stabilire per legge un massimo di tre mesi per le visite mediche urgenti, con controlli ogni anno». Con più articoli la misura è una sola, più generale. La panoramica non cambia.

- **Quando.** `scrivi_bozza()` in `macchina.py`, dopo l'archiviazione, per ogni opinione, anche con SIMULA. Il risultato è una tappa `bozza` con l'effetto in `testo`, la `regola`, i `codici` e `nuovo`. Il tondo la mostra dopo gli articoli: nella sequenza arriva circa 15 s dopo la fine dell'analisi, quindi il modello ha tempo di scriverla.
- **Su che cosa si basa.** Il prompt `ISTRUZIONI_BOZZA` riceve l'opinione, la tesi verificata, la richiesta se c'è, che cosa la misura non deve far succedere (se la persona rifiuta qualcosa) e il **comma vigente** scelto (`costituzione.json`, da Normattiva). Conta la direzione di chi parla, anche quando contesta l'articolo. Il modello scrive prima la regola e poi l'effetto che ne discende.
- **C'è sempre.** Dal 19 dicembre ogni opinione archiviata mostra la sua modifica ipotetica (richiesta dell'utente). Nessun controllo può più concludersi senza una proposta:
  - una proposta scartata torna al modello con il motivo, fino a tre tentativi;
  - a chi è indeciso si propone come decidere (dati, una prova, una consultazione), senza scegliere al posto suo; senza una tesi verificata valgono le parole della persona; se l'articolo non parla del tema il testo vigente non entra nel prompt;
  - se la proposta va contro una persona che rifiuta qualcosa («non crede che la leva vada rimessa») la compone `bozza_dal_rifiuto()` dalla tesi: «Non dovrebbe succedere che la leva obbligatoria sia rimessa». Negli altri casi il modello riprova senza il testo dell'articolo, che di solito lo ha portato fuori strada;
  - una richiesta che toglierebbe qualcosa ad altri diventa una misura per lo stesso bisogno che vale per tutti;
  - se il modello è spento, tarda o sbaglia sempre resta `bozza_di_riserva()`, che nomina il tema e chiede una risposta pubblica, senza scegliere una direzione.

  La bozza arriva come tappa e anche nel campo `bozza` della risposta: se l'ultima lettura di `/avanzamento` si perde, l'interfaccia la prende da lì.
- **Di chi è.** Sotto la regola una riga piccola dice da dove viene la proposta: «Scritta dall'IA a partire dalla tua richiesta», «Un'ipotesi dell'IA a partire da ciò che hai raccontato» se la persona non ha chiesto una soluzione, «Riscritta perché valga per tutte le persone», oppure «Una proposta di partenza: l'IA non ne ha trovata una più precisa».
- **Cifre.** Sono ammesse come parametri della proposta (un tempo massimo, una soglia, «8 euro all'ora»). Non sono ammessi dati sulla situazione di oggi (medie, statistiche, fonti), cifre di bilancio (milioni, miliardi) né leggi citate per numero: il modello non li conosce e li inventerebbe. Se l'effetto riusa una cifra dell'opinione, quasi sempre ha trasformato il problema nell'obiettivo («settecento euro per una stanza» → «tetto a 700 euro») e viene scartato.
- **Non archiviata.** Non entra in `contributi.jsonl` né nel provvedimento. Nella risposta di `/analizza` serve solo allo schermo.
- **Controlli.** `controlla_bozza()` in `opinia_core.py` dà la proposta pulita o il motivo dello scarto. Vuole effetto (4–20 parole, con un verbo al condizionale) e regola (8–36 parole, con un soggetto o uno strumento pubblico). Scarta domande, rassicurazioni («finalmente», «tranquillo»), articoli, commi e decreti, i dati e le cifre descritti sopra e otto o più parole copiate dall'opinione. Corregge «un» davanti a s impura e usa l'apostrofo tipografico. Poi `bozza_contraria()` controlla la direzione: Qwen segue volentieri il testo dell'articolo anche contro chi parla (a «non è giusto che chi guadagna di più paghi più tasse» proponeva più tasse). Su 26 coppie di prova non ha respinto nessuna proposta giusta e ne ha riconosciute 6 sbagliate su 9; le altre tre ripetevano la cosa rifiutata e le ferma il confronto delle parole, fatto pezzo per pezzo («pagherebbe più tasse, ma non oltre il 45%»). Chi si lamenta non vuole la cosa di cui si lamenta: il prompt lo dice, riceve anche la richiesta, e `finisce_la_lamentela()` riconosce «non sarebbe più in ritardo». Infine `bozza_esclude()` chiede a Qwen se la proposta toglie diritti o lascia fuori qualcuno per chi è; una precedenza per origine o religione si ferma già dalle parole (`preferisce_per_origine()`), perché il modello ne ha lasciata passare una.
- **Tempi.** Ogni chiamata ha un limite di `BOZZA_TIMEOUT_SECONDI` (10). Un altro tentativo parte solo entro `BOZZA_RIPROVA_ENTRO` (14 s) e nessun controllo comincia dopo `BOZZA_ENTRO` (22 s): poi vale la proposta di riserva. Se la bozza arriva tardi il tondo resta sull'articolo e la aspetta.
- **Schermo.** `etichettaBozza()` e `racconto.bozza()` in `ragionamento.js`. Il titolo è «La tua voce modifica l'articolo 34» («gli articoli 34 e 9», «la Costituzione», o «La tua voce aggiunge un nuovo diritto»). L'effetto entra parola per parola, in Medium al corpo del titolo. La regola entra intera dopo l'ultima parola, in Regular al corpo del ragionamento (`--corpo-lettura`). Sui dischi piccoli `impagina()` compatta le bozze troppo alte e riduce il corpo solo se serve per farle entrare. Fa lo stesso con le parole chiave. Durate in `tempi.scrittura`, `tempi.lettura.bozza` e `tempi.lettura.limiteBozza`, gruppo **Bozza** del banco.
- **Limiti.** La garanzia è che una proposta ci sia, non che sia sempre buona: Qwen può inventare soglie poco realistiche («1.500 euro lordo settimanale») o restare vago. Prove del 15 dicembre, con le regole di allora, su 18 frasi di prova con Qwen 2.5: 11 proposte mostrate, 5–6 s in media. La richiesta discriminatoria è stata bloccata dal controllo, anche se il modello l'aveva scritta. Due proposte accettabili sono state scartate per eccesso di prudenza (scuole paritarie, parlamentari). I due casi con due articoli sono stati scartati perché il modello metteva due misure in fila. Qualche frase resta vaga o goffa. Qwen 2.5 non giudica in modo affidabile se una frase è fedele alla richiesta: la fedeltà la curano le regole, gli esempi e il controllo sulle cifre.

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

**7.1 La panoramica.** Tutte le opinioni del turno: è la schermata di riposo e quella da cui si prende il provvedimento. Sta in `interfaccia/panorama.js`. Le palline e il velo li disegna il tessuto (7.3), le scritte e i raggi sono SVG. Ogni segno dice una cosa sola:

| Segno | Cosa dice |
|---|---|
| Posizione | L'articolo, dentro i 5 gruppi della Costituzione, in senso orario dall'alto. |
| Altezza della fila | Quante opinioni ha l'articolo. Le palline sono tutte uguali; un cerchio sottile segna ogni 5 opinioni. Se non ci stanno il numero dice quante sono in più ("3 +4"). |
| Centro | «ART 34» in grande, titolo sotto e «Clicca per esplorare» in Thin. Numero e titolo si spostano di 3 px senza perdere opacità, anche durante lo scroll continuo. Lo spicchio selezionato a ore 12 si ingrandisce di un fattore 1,08 e il numero ha un fondo scuro. |
| Colore della pallina | L'età dell'opinione: le ultime arrivate sono blu, poi schiariscono fino al lavanda mentre ne arrivano altre. |
| Velo di seta | Quanto si parla in quella direzione: si alza verso il centro e si fa blu dove le opinioni sono di più. Con poche opinioni resta basso. |
| "la tua voce" | L'opinione di chi ha appena parlato, con un cerchio attorno. |

- Dopo una registrazione la ruota seleziona l'articolo principale. A turno nuovo riparte dall'1. I 54 raggi hanno passo uniforme, anche tra due aree. Un'opinione su due articoli ha due palline e partecipa al conteggio di entrambi i gruppi.
- La rotella, il trackpad e le frecce sinistra/destra chiamano `Materia.ruota.step(-1)` o `Materia.ruota.step(1)`. Il clic sul disco e Invio chiamano `Materia.ruota.confirm()`. Per un futuro encoder si possono usare direttamente le stesse funzioni. Un nuovo impulso può cambiare la destinazione durante la rotazione. Il clic attende la fine dell’ultimo scatto e le dissolvenze bloccano la navigazione. Durante l'attesa di Qwen si può già uscire.
- La ruota e il dettaglio sono due viste della fase `inizio` (umore `coro`). Il dettaglio bianco copre il grafico senza spostarlo. Le opinioni di **Add opinion** sono locali all'anteprima ed escluse dal provvisorio.
- **Colori.** La scala è fatta solo di token ed è ordinata: luminosità sempre decrescente, passi distinguibili, estremo chiaro a più di 2:1 sul fondo.
- **Dati.** La prima lettura usa `GET /turno?indice=1` per ottenere anche il catalogo dei 54 articoli, inclusi quelli senza opinioni. Con i vecchi server il client recupera il catalogo da `/articoli`. In seguito `GET /turno` manda `voci`: per ogni opinione gli articoli, i temi e il `momento` (secondi del turno, senza le pause), mai il testo. Il momento serve a metterle in ordine di arrivo; si salva nell'archivio.
- **Fine del turno.** L'articolo vincitore resta acceso e gli altri si spengono, poi il disco lascia il posto al provvedimento.
- **Schermi stretti.** Legenda e temi compaiono solo se c'è spazio accanto al disco.
- La ruota ha 54 posizioni per gli articoli numerati. Eventuali vecchi diritti con suffisso restano fuori dalla ruota.

**7.2 Il provvedimento.** Sta in `interfaccia/provvedimento.js` ed è il racconto dell'opinione al contrario: là una voce diventava una pallina, qui le palline dell'articolo vincitore diventano un testo.

| Passo (`data-provvedimento`) | Cosa succede |
|---|---|
| (nessuno) | La panoramica tiene acceso solo l'articolo che ha vinto. |
| `raccolta` | Le sue palline vanno al centro una dopo l'altra e si fondono. |
| `stesura` | Le opinioni si leggono una alla volta mentre Qwen scrive; a ognuna la luce cresce un poco. Dura almeno `TEMPI.minimo`. |
| `proposta` | La luce riempie il cerchio e il testo emerge. |
| `opinioni` | Tutte le voci da cui è nata. |
| `riprova`, `vuoto` | La stesura non è riuscita, oppure nel turno nessuno ha parlato. |

- **Gerarchia del testo:** l'articolo, il titolo (che cosa cambia), una riga che dice dove si interviene (`cosaCambia()`), il testo nuovo, da quante opinioni è nato. La fa la misura, non il grassetto.
- **Solo la modifica, non l'articolo intero:** l'eventuale testo tolto è piccolo e barrato. Se il testo nuovo riprende frasi già presenti, `veriCambiamenti()` lascia tenui le parole che c'erano già.
- **Rilettura:** un provvedimento già visto, o quello del turno precedente, si apre direttamente sul testo.

**7.3 Il tessuto.** È il tratto vivo dell'esperienza, **dentro il cerchio**: una seta nei colori del progetto, disegnata in WebGL dal modulo `interfaccia/tessuto/` (l'app lo avvia da `interfaccia/tessuto.js`) sulla tela `#tessuto` (stili nei blocchi "il tessuto" e "prova: la seta protagonista" di `materia.css`). Fuori dal cerchio non c'è: lì resta il fondo blu notte vuoto.

- **Dove sta.** Nel tondo, subito sopra la sua superficie (`.pano-sfondo`) e sotto testi e grafico. Durante l'accesso la stessa tela passa nel disco dell'accesso, sopra `.accesso-superficie`, e torna nel tondo quando l'accesso si chiude: è sempre la stessa seta, che non si ricrea mai.
- **Com'è fatta.** Pieghe lunghe in diagonale, mosse da un vento a tre strati e illuminate come da una finestra, con il lucido doppio del raso (uno largo e uno stretto) e una grana leggera. Il colore segue la luce lungo la rampa dei token blu → pervinca → lavanda → rosa → neutral-100: l'ombra di ogni colore è il colore prima (seta cangiante).
- **Quanto occupa il disco.** Dipende dalla fase. Nell'ascolto lo riempie tutto ed è la protagonista. Dove ci sono testi si illumina attorno alle loro righe, seguendo le pieghe, e torna intera quando il testo se ne va; nella panoramica resta un velo sul bordo, per non disturbare i dati.

| Fase | Umore | Cosa fa |
|---|---|---|
| Accesso, in attesa della tessera | quiete | Seta sul bordo, l'orlo va e viene piano; il centro resta al logo. |
| Accesso, dopo la tessera | benvenuto | Riempie quasi il disco, con toni caldi e il centro chiaro per i testi. |
| Pronto | invito | Quasi piena, il centro chiaro per il tempo e l'invito. |
| Ascolto | voce | Piena, protagonista; segue la voce (sotto). |
| Avviso | sospeso | Si ritira verso il bordo e lascia leggere la frase. |
| Analisi | lettura | Rampa fredda, centro chiaro; le increspature vanno verso il centro. |
| Assegnazione, mentre gira la ruota | giro | Velo leggero che si torce e si scioglie quando la ruota torna alla panoramica. |
| Panoramica (inizio, concetti) | coro | Solo un velo caldo sul bordo. |
| Esito, dettaglio, panoramica a organismi | altro | Velo leggero. |

- **La voce.** Durante l'ascolto il tessuto legge `--livello` e risponde in tre modi: il volume gonfia la seta dal centro come un respiro (la luce scorre sul rilievo), la colora e la muove; ogni sillaba, cioè un salto del volume sopra la sua media, è una raffica di vento che accelera e alza le pieghe e poi si calma da sola (`RAFFICA`); a voce alta le pieghe hanno un tetto (`PIEGHE_MAX`), perché oltre diventano taglienti. Le increspature non nascono nel centro, così non disegnano anelli.
- **Prova: la seta protagonista.** Con `data-prova="tessuto"` sul body (in `materia.html`) sopra la seta non nascono più cerchi: niente bolle dell'accesso (restano i testi), niente anello del tempo né ombra interna nell'ascolto, niente bolla dell'analisi (resta la scritta, la bolla tiene il suo posto invisibile perché da lì si misurano scritte e logo). Il tempo che resta nell'ascolto si legge come numero in alto (`#tondoTempo`), al doppio del corpo della trascrizione; i testi posati sulla seta hanno un alone chiaro, come la scheda sulla ruota. Togliendo l'attributo torna tutto com'era, cerchi compresi.
- **Regolazioni.** In `interfaccia/tessuto/`: la tabella `UMORI` e `TAU_UMORE` in `umori.js` (centro, pieno, chiarore, intensità, luce, tinta, pieghe, onde, giro, velocità e respiro di ogni umore), `VOCE`, `RAFFICA` e `PIEGHE_MAX` in `voce.js`; grana, pieghe, luce, riflessi, orlo, vento e moltiplicatori di movimento e voce nel materiale `seta` di `materiali.js`, con intervalli e significato di ogni parametro. Si regolano dal vivo nel banco di prova `interfaccia/materiali.html` (con la macchina avviata: `http://127.0.0.1:8080/interfaccia/materiali.html`), che esporta e importa i preset; la guida completa, con l'API e come aggiungere materiali e fasi, è `interfaccia/tessuto/README.md`. Per movimento e intensità non ci sono token: questi valori sono scelte di disegno. I colori invece sono solo token (`--color-blue-500`, `--color-pervinca`, `--color-lavanda`, `--color-rosa`, `--color-neutral-100`).
- **Meno movimento e riserve.** Con "riduci movimento" la seta sta ferma: niente raffiche, respiro, increspature né cupola; cambia solo da un umore all'altro e schiarisce con la voce. Se WebGL manca, o la scheda grafica perde il contesto, la tela resta trasparente e il disco è quello di sempre; quando il contesto torna, la seta riappare.
- **Prestazioni.** La tela ha la misura del disco; oltre 2,4 milioni di pixel si disegna più piccola (`PIXEL_MAX`). Nelle prove il flusso completo e l'ascolto con la voce vanno a 60 fotogrammi al secondo senza scatti.

**Il tondo.** HTML in `materia.html` (sezione `#tondo`), stili in `materia.css` (blocco "IL TONDO"), logica in `materia.js`:

- **Funzioni:** `passaggio()` prima di ogni cambio di schermata e `tondoFrase()` per le parole (`transizioni.js`); `avviaElaborazione()` per l'attesa; `rivelaContributo()` per la collocazione dell'opinione (`ragionamento.js`); `disegnaPanorama()` per la panoramica (`panorama.js`); `leggiTurno()`, `mostraDecisione()`, `apriPrecedente()` e `avantiVeloce()` per il turno e il provvedimento.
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
| `interfaccia/transizioni.js` | I passaggi tra una fase e l'altra: i testi vecchi si sciolgono, i nuovi emergono, quelli che restano scivolano. Contiene anche le parole del parlato. |
| `interfaccia/ragionamento.js` | Dalla fine della voce alla panoramica: l'opinione che cresce con il ragionamento, riempie il cerchio e diventa una pallina. |
| `interfaccia/panorama.js` | Geometria e disegno della ruota, perle, scritte e camera. |
| `interfaccia/ruota/` | Input in `input.js`, selezione e navigazione in `stato.js`, scatto e dettaglio in `vista.js`, lettura in `server.js`. |
| `interfaccia/provvedimento.js` | Il provvedimento: le palline che si raccolgono, le voci, il testo. |
| `interfaccia/regia.js` | Quello che hanno in comune le due sequenze: il corpo di luce, le molle e l'orologio. |
| `interfaccia/tessuto.js` | Punto d'ingresso del tessuto per l'app: avvia `interfaccia/tessuto/adattatore.js`. |
| `interfaccia/tessuto/` | Il tessuto: la seta in WebGL dentro il cerchio. `Tessuto.js` compone umore e voce a ogni fotogramma, `renderer.js` disegna, `shader/` contiene il GLSL, `token.js` legge i colori, `umori.js` e `voce.js` le tabelle, `materiali.js` il materiale e i preset, `adattatore.js` lo collega alle fasi e ai dischi. Guida: `README.md`. |
| `interfaccia/materiali.html`, `interfaccia/materiali.js` | Banco di prova del tessuto: lo stesso disco dell'app con un pannello per regolare il materiale, la voce simulata e i preset. Non avvia il flusso dell'app e non è collegato da `materia.html`. |
| `interfaccia/vendor/tweakpane/` | Tweakpane 4.0.5 e il plugin essentials 0.2.1 (MIT), usati solo dal banco di prova. |
| `contributi.jsonl` | **L'archivio delle opinioni reali.** Va protetto. |
| `turno.json` | Il turno di 15 minuti in corso: inizio, stato, vincitore. Si crea da solo. |
| `provvedimenti.json` | Le modifiche proposte già scritte. |
| `opinioni_prova.json` | 104 opinioni di prova scritte a mano, con gli articoli accettabili. |
| `tests/casi_senso.json`, `tests/casi_validazione.json` | Casi sul senso, con posizione attesa ed errori da evitare. Non entrano nei prompt né nell'indice. |
| `valuta.py` | Misura articoli, temi, astensioni e tempi senza toccare l'archivio. |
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
| `POST /analizza` | Testo trascritto (JSON `{"testo": …}`) → concetti, articolo, archiviazione. |
| `GET /avanzamento/<chiave>` | In che passo è la trascrizione o l'analisi avviata con l'intestazione `X-Avanzamento: <chiave>`, e le tappe dell'analisi già concluse (`tappe`: testo, nota, tipo). |
| `GET /dati` | Tutte le opinioni archiviate. |
| `GET /turno` | Il turno in corso: tempo che resta, tasselli per articolo, stato, vincitore, `voci` (le opinioni una per una senza il testo, 7.1) e `precedente`, l'articolo dell'ultimo provvedimento dei turni passati. Con `indice=1` include anche `indice`, con gli stessi dati di `GET /articoli`. |
| `GET /provvedimento/precedente` | Il provvedimento del turno prima, con i testi delle opinioni da cui è nato. |
| `GET /turno/<numero>/opinioni/<codice>` | Testi delle opinioni che compongono la barra indicata nel turno concluso. Con `anteprima=1` restituisce anche le frasi di prova. |
| `POST /turno/<numero>/provvedimento-prova/<codice>` | Stesura di prova per la barra selezionata, con il numero di opinioni simulate indicato in `opinioni_prova`. |
| `POST /turno/avanti` | FAST FORWARD: chiude subito il turno e sceglie l'articolo con più tasselli. |
| `POST /turno/nuovo` | Avvia un nuovo turno di 15 minuti. |
| `POST /turno/pausa` | Mette in pausa o riprende il timer del turno. |
| `GET /articoli` | Titolo, argomento e gruppo dei 54 articoli. |
| `GET /articolo/<numero>` | Restituisce `numero`, `titolo`, `turno`, `opinioni`, `basato_su`, `provvedimento` e `aggiornato`. Risponde 404 fuori catalogo e 409 se il turno cambia durante la richiesta. |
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

`valuta.py` fa passare le frasi da `analizza_testo()`, come la webapp, su una copia temporanea del codice. Conta articoli, temi, astensioni e tempi con numeratore e denominatore, e salva le risposte grezze di Qwen accanto al senso atteso. Se una tesi, un titolo o una bozza dicono davvero quello che la persona sostiene lo può giudicare solo chi legge.

```bash
python3 valuta.py                                             # le 104 opinioni di prova
python3 valuta.py --casi tests/casi_senso.json --bozza        # 32 casi sul senso: negazioni, ripensamenti, idee altrui
python3 valuta.py --casi tests/casi_validazione.json --bozza  # 43 frasi scritte prima delle modifiche
python3 valuta.py --solo 10,22 --ripeti 3                     # alcune frasi, tre volte
python3 valuta.py --progetto ../altra_copia                   # la stessa misura su un'altra versione
```

Le 43 frasi di `casi_validazione.json` sono servite a una misura indipendente il 19 dicembre. Da allora sono viste: per la prossima misura indipendente vanno scritte frasi nuove.

| Data | Situazione | Articolo giusto |
|---|---|---|
| 17 nov | Tutti i 139 articoli | 92/104 (88%) |
| 21 nov | Solo artt. 1–54, prima delle correzioni | 87/104 (84%): 72/80 sui temi rimasti, 15/24 sui temi istituzionali spostati |
| 21 nov | Dopo le correzioni (offese, parole chiave, regole di scelta) | **94/104 (90%)**: 73/80 sui temi rimasti, 21/24 sui temi istituzionali spostati |
| 24 nov | Dopo la correzione dei concetti scartati (secondo tentativo con correzione, pezzi lunghi accorciati) | 92/104 (88%); concetti trovati in **104/104** (prima 102) |
| 24 nov | Dopo la regola sull'art. 37 e le parole chiave per gravidanza e lavoro | **94/104 (90%)**; concetti trovati in **104/104** |
| 18 dic | Parole della persona a schermo, senza etichette altrui (prime 70 opinioni, analisi completa, articolo principale) | **63/70 (90%)**, come la versione precedente sulle stesse 70; passaggi che perdono la negazione da 13 a 0 |
| 19 dic | Lettura della posizione, scelta per tema (104 opinioni, articolo principale) | **99/104** (prima 92); sulle prime 70 da 63 a 67. Queste frasi sono servite a correggere la scelta |

**Revisione del 19 dicembre, prima e dopo con lo stesso Qwen.** Le 43 frasi inedite sono la misura più affidabile: scritte prima delle modifiche e mai usate per regolare il sistema.

| | 43 frasi inedite | 32 casi sul senso |
|---|---|---|
| Temi sull'articolo giusto | da 29 a **38 su 42** | da 30 a **31 su 31** |
| Frasi con tutti i temi giusti | da 26 a **33 su 37** | da 28 a **29 su 29** |
| Collegamenti emessi pertinenti | da 29/43 a **38/44** | da 30/33 a **31/32** |
| Frasi con temi persi | da 2 a **0 su 37** | 0 su 29 |
| Passaggi a schermo che tradiscono chi parla* | da 4 a **1 su 37** | da 3 a **0 su 29** |
| Bozze contro chi parla, o senza un vero appiglio* | da 6 a **1** | da 6 a **0** |
| Astensioni giuste (frasi senza nesso, senza oggetto o rumore) | da 2 a **4 su 6**, 6 con `NESSUN_NESSO` | da 1 a **2 su 3**, 3 con `NESSUN_NESSO` |
| Astensioni sbagliate | 0 su 37, 3 con `NESSUN_NESSO` | 0 su 29, 1 con `NESSUN_NESSO` |

\* Giudizio di un solo lettore, che sapeva da quale versione venivano. Dopo queste misure sono cambiati solo tre controlli su titoli e richieste, trovati leggendo gli esiti (V32, C15, C16) e coperti da test.

- **Causa degli errori.** Nei sette errori sulle prime 70 opinioni l'articolo giusto non era mai fra i 12 candidati scelti per parole. Cinque sono risolti (22, 30, 31, 32, 64), restano 3 e 49.
- **Tempi.** A parità di condizioni, sulle stesse sei frasi, l'analisi passa da 6,0 a 10,4 s di mediana. Nelle misure intere il p95 è fra 14 e 19 s, con più temi o una rilettura. La bozza arriva in altri 6 s circa. Nella prova completa le parole chiave erano pronte in 3–10 s, mentre il tondo mostra circa 14 s di frasi di lavoro che coprono anche la trascrizione.
- **Errori rimasti.** «Non credo che la leva obbligatoria vada rimessa» può essere letto come «rimessa in discussione», e allora anche la bozza parte da una tesi sbagliata. L'ironia si può perdere nel passaggio mostrato («aumentate ancora il biglietto dei treni»). Alcuni titoli sono generici o con errori di lingua.
- **Non verificato.** Voci vere, microfono dell'installazione e Arduino. Whisper è stato provato solo con sei frasi di voce sintetica: negazioni e correzioni sono arrivate tutte.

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
