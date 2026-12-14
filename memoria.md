# Memoria di OpinIA

Aggiornata il 14 dicembre 2026. Questa è una fotografia del lavoro locale. Le istruzioni di manutenzione sono in [AGENTS.md](AGENTS.md).

## Da dove ripartire

- Alla verifica, il ramo era `codex/gestione-animazioni`, con HEAD `6a29077` e modifiche locali non committate. Il riferimento locale di `main` era `88475f9`. Verificare sempre lo stato Git corrente, soprattutto dopo cambi di ramo o aggiornamenti di colleghi.
- Ultimo intervento — In [ragionamento.js](interfaccia/ragionamento.js) il bianco dell’articolo lascia spazio al colore con un ingresso graduale e un bordo che avanza con curva quadratica. [regia.js](interfaccia/regia.js) permette di mantenere lo stesso orologio durante la preparazione del grafico. Il banco segue la stessa sequenza. Durate del preset invariate.
- Il codice attuale fa fede. Le vecchie specifiche della seta e gli screenshot precedenti ai cambiamenti di shader, colori e animazioni sono superati.

## Progetto e vincoli

OpinIA è un'installazione di raccolta di opinioni vocali. [macchina.py](macchina.py) serve [materia.html](interfaccia/materia.html) su `/`. [materia.js](interfaccia/materia.js) gestisce le fasi. La registrazione dura fino a 60 secondi. Whisper trascrive in locale. Qwen 2.5 tramite Ollama estrae concetti e associa uno o più articoli della Costituzione o propone un nuovo diritto. La panoramica raccoglie le opinioni in turni di 15 minuti.

- L'interfaccia attiva è in `interfaccia/`. HTML, CSS e moduli JavaScript diretti, senza build e senza Svelte. GSAP e Tweakpane sono già disponibili in `interfaccia/vendor/`.
- Per modifiche visive preservare Whisper, Ollama, Arduino, salvataggio dei contributi e logica dei turni. I dati locali dei visitatori restano fuori da Git. Non usarli come esempi.
- Conservare le parentesi del logo. Usare i token di `materia.css` per colori, spaziature e tipografia. Il font è Neue Haas Grotesk Display Pro. Il peso 400 è Roman e il 500 è Medium, anche se i token si chiamano rispettivamente `--font-weight-medium` e `--font-weight-bold`.

## Esperienza attuale

1. **Accesso.** «Bentornato in OpinIA», «Per i prossimi sessanta secondi la tua voce conta davvero.», poi «Accetti che le tue parole contribuiscano al cambiamento dei servizi dello stato?». «Appoggia la tessera» rimane come etichetta accessibile. Vedi [accesso](interfaccia/accesso/).
2. **Voce.** La prima lettera della trascrizione provvisoria e definitiva è maiuscola a schermo. Il testo inviato all'analisi resta invariato. Il bagliore bianco si adatta al testo. Preferire un unico movimento naturale, senza pulsazioni ripetitive.
3. **Conferma e lettura.** La frase si raccoglie nel centro. `creaCoda` ordina le tappe di `/avanzamento`, evita i duplicati e può saltare le attese generiche. «Leggo la tua opinione...» precede «La tua parola chiave» o «Le tue parole chiave». L'etichetta grigia sale e lascia apparire sotto i concetti in Medium, circa il doppio del corpo del messaggio. Il gruppo sfuma prima della ricerca.
4. **Ricerca.** «Cerco il tuo articolo» sale sopra i candidati, tutti con lo stesso grigio, corpo e peso Regular. Se il numero scelto è in elenco, lo stesso elemento si sposta e cresce a opacità piena mentre gli altri sfumano. Senza candidato corrispondente si usa l'ingresso normale.
5. **Scelta.** Scompaiono messaggio di ricerca e candidati. Restano numero grande, titolo più piccolo in Medium e motivazione in Regular quando fornita. Esempio dal [catalogo](costituzione.json) — Art. 34, Diritto allo studio. Spazio titolo–descrizione di 24 px, ridotto a 16 px nella variante compatta. Più articoli si leggono uno per volta. Il tempo di lettura parte a ingresso concluso e cresce con le parole, entro un limite. Con Arduino può comparire «Premi il tasto azione».
6. **Implosione e panoramica.** Dopo la lettura, il colore torna senza attesa in 1.030 ms (`tempi.ritardoBordo` e `tempi.colore`). Numero, titolo e motivazione restano fermi e nitidi a piena opacità per 1.620 ms, poi sfumano insieme in 1.400 ms (`tempi.dissolvenzaArticolo`, in precedenza `assorbimentoArticolo`). All’inizio del convogliamento resta solo il gradiente che si raccoglie nel pallino. [panorama.js](interfaccia/panorama.js) gestisce la visualizzazione finale senza effetti hover sugli articoli. Resta l'evidenziazione del vincitore.

## Dove intervenire

| Ambito | Riferimenti |
|---|---|
| Materiale e shader | [Guida del tessuto](interfaccia/tessuto/README.md), [materiali.js](interfaccia/tessuto/materiali.js), [shader](interfaccia/tessuto/shader/). WebGL 1. Il preset predefinito è `raso`. `?materiale=seta` seleziona l'alternativa. [token.js](interfaccia/tessuto/token.js) legge sei colori CSS. |
| Voce e interazioni | [adattatore.js](interfaccia/tessuto/adattatore.js), `Tessuto.js`, `umori.js`, `voce.js`, `spazioTesto.js`. Preservare `data-fase`, `data-accesso`, `--livello` e gli stati del tondo. Preferire drappeggi variati e curve quadratiche o esponenziali. |
| Animazioni | [movimento.js](interfaccia/movimento.js) contiene il preset OpinIA. `tempi` e `passaggio` usano millisecondi per le durate, il tessuto usa secondi. `raccordo` e `divisione` sono frazioni. [regia.js](interfaccia/regia.js), [transizioni.js](interfaccia/transizioni.js) e `ragionamento.js` applicano le curve. |

## Avvio e controlli

Con ambiente Python configurato e Ollama attivo, eseguire `python macchina.py` dalla radice. Vedi [README](README.md) per i prerequisiti.

- [App](http://127.0.0.1:8080/) · [Banco gradiente](http://127.0.0.1:8080/interfaccia/materiali.html) · [Banco animazioni](http://127.0.0.1:8080/interfaccia/animazioni.html).
- Nel banco animazioni scegliere **Dalla conferma** per leggere tutta la sequenza, **Solo implosione** per il finale o **Voce e tocco** per le reazioni. I due banchi usano preset JSON distinti. Le prove restano nella scheda. Per rendere permanente una modifica aggiornare il relativo preset sorgente.
- Ultimi controlli — `node --test tests/animazioni.test.mjs` ha superato 12 test. `git diff --check` senza errori. In Chrome con dati di esempio verificati andamento del colore, continuità del bordo durante il cambio di scena e dissolvenza a dimensioni costanti su desktop e mobile. Provati anche più articoli, movimento ridotto e assenza di WebGL. Nessuna prova con microfono, Ollama e Arduino reali.
