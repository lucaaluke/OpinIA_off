# Lavorare su OpinIA: VS Code + GitHub Desktop

Il flusso di lavoro è questo:

1. **Si modifica il codice in Visual Studio Code.**
2. **Si condivide con GitHub Desktop**: le modifiche vengono salvate e caricate sul repository privato `tamafilofilotama-cpu/opinia`, e chi collabora le scarica da lì.

La cartella del progetto è la stessa per entrambi; negli esempi è `~/Desktop/opinia`, ma può avere un altro nome.

---

## 1. Prima configurazione (una volta sola per computer)

### GitHub Desktop

1. Apri **GitHub Desktop** ed entra con il tuo account GitHub: *GitHub Desktop → Settings → Accounts → Sign in*.
2. Collega la cartella:
   - **Sul Mac dove c'è già la cartella:** *File → Add Local Repository…*, scegli la cartella di OpinIA, poi **Add Repository**. La cartella è già collegata a GitHub, quindi non serve altro.
   - **Su un Mac nuovo (o per chi collabora):** *File → Clone Repository…*, scheda **GitHub.com**, scegli `tamafilofilotama-cpu/opinia` e come cartella `~/Desktop`. Puoi lasciare il nome `opinia`. Per installare Python, Ollama e il resto segui `GUIDA_NUOVO_MAC.md` dal passo 3.
3. Imposta VS Code come editor: *GitHub Desktop → Settings → Integrations → External Editor → Visual Studio Code*. Da qui in poi *Repository → Open in Visual Studio Code* (⇧⌘A) apre la cartella giusta.

### Visual Studio Code

1. Apri la cartella: da GitHub Desktop con ⇧⌘A, oppure in VS Code *File → Open Folder…* e scegli la cartella `opinia`.
2. VS Code propone di installare le estensioni consigliate (Python): accetta.
3. Facoltativo: ⌘⇧P → **Shell Command: Install 'code' command in PATH**, per aprire la cartella dal Terminale con `code .`.

Le impostazioni del progetto sono già nella cartella `.vscode/` e vengono condivise con GitHub:

- **Niente riformattazione automatica al salvataggio:** cambierebbe migliaia di righe e renderebbe illeggibili le modifiche.
- **Rientri di 4 spazi**, come nel codice esistente.
- **Ricerca senza i dati:** cercando nel progetto non si finisce nelle opinioni dei visitatori né nelle misure.
- **Comandi pronti:** vedi il punto 3.

---

## 2. Il ciclo di lavoro di ogni giorno

| # | Dove | Cosa fare |
|---|---|---|
| 1 | GitHub Desktop | **Fetch origin**, e se compare **Pull origin** cliccalo: scarica le modifiche degli altri *prima* di cominciare. |
| 2 | VS Code | Modifica i file (vedi la mappa al punto 4) e salva con ⌘S. |
| 3 | VS Code | Prova la modifica: avvia la macchina e apri l'interfaccia (punto 3). |
| 4 | GitHub Desktop | Nella colonna **Changes** controlla i file cambiati: a destra vedi le righe tolte (rosso) e aggiunte (verde). |
| 5 | GitHub Desktop | In basso a sinistra scrivi un **Summary** breve e chiaro, per esempio "Timer del turno più grande", e premi **Commit to main**. |
| 6 | GitHub Desktop | Premi **Push origin**: la modifica è su GitHub e gli altri la vedono. |

Puoi fare più commit prima di un push. L'importante è fare **Pull prima di cominciare** e **Push quando hai finito**.

**Quando la modifica ha effetto:**

- **File in `interfaccia/`** (HTML, CSS, JS): basta ricaricare la pagina nel browser.
- **`macchina.py` o `costituzione.json`:** bisogna riavviare la macchina (Ctrl+C nel terminale, poi di nuovo "avvia la macchina").

---

## 3. Comandi pronti in VS Code

Menu **Terminale → Esegui attività…** (oppure ⌘⇧P → "Tasks: Run Task"):

| Attività | Cosa fa |
|---|---|
| **OpinIA: accendi Ollama** | Apre l'app Ollama, che fa girare Qwen. |
| **OpinIA: avvia la macchina** | Avvia `macchina.py` sulla porta 8080 in un terminale dentro VS Code. È anche l'attività predefinita: ⇧⌘B. |
| **OpinIA: apri l'interfaccia in Chrome** | Apre http://localhost:8080. |
| **OpinIA: controlla che il codice sia valido** | Controlla la sintassi di Python e JavaScript. Va lanciato prima di ogni commit. |
| **OpinIA: misura la precisione (valuta.py)** | Fa analizzare a Qwen le 104 opinioni di prova (alcuni minuti); non tocca l'archivio vero. |

Con **F5** si avvia `macchina.py` sotto il debugger di VS Code, utile per fermarsi su una riga e guardare i valori.

---

## 4. Dove si trova cosa

| Per cambiare… | Apri… |
|---|---|
| Aspetto dell'interfaccia: colori, misure, posizioni, animazioni CSS | `interfaccia/materia.css`, in particolare il blocco "IL TONDO" e "il grafico come schermata finale" |
| Testi fissi e struttura della pagina | `interfaccia/materia.html` |
| Comportamento: fasi, tempi, cerchio delle voci, timer, FAST FORWARD | `interfaccia/materia.js`, con le costanti in cima (`DURATA_MAX_SECONDI`, `SECONDI_AVVISO`…) |
| Il movimento della seta, i tempi di lettura e l’implosione | [Banco animazioni](http://127.0.0.1:8080/interfaccia/animazioni.html) e `PRESET` in `interfaccia/movimento.js`. La sequenza è in `interfaccia/ragionamento.js`, i passaggi tra le fasi e le parole in `interfaccia/transizioni.js`. |
| La panoramica: misure, scala dei colori, testo al centro | `interfaccia/panorama.js`, con le costanti in cima |
| Il provvedimento: tempi, testi, pulsanti | `interfaccia/provvedimento.js` (`TEMPI`, `RAGGIO`) |
| Quanto la luce è morbida o materica | `interfaccia/regia.js` (`ASPETTO`) |
| Il tessuto, la seta dentro il cerchio: umori delle fasi, risposta alla voce, grana | `interfaccia/tessuto/`: la tabella `UMORI` in `umori.js`, la voce in `voce.js`, il materiale in `materiali.js`. Si regola dal vivo nel banco di prova `http://127.0.0.1:8080/interfaccia/materiali.html`; guida in `interfaccia/tessuto/README.md` |
| Durata del turno, scelta del vincitore, prompt di Qwen, Whisper | `macchina.py`: `DURATA_TURNO_SECONDI`, `concludi_turno()`, `ISTRUZIONI_…`, `WHISPER_MODELLO` |
| Articoli, titoli, parole chiave, testo vigente | `costituzione.json` |
| Come funziona tutto | `DOCUMENTAZIONE.md` |

---

## 5. Regole per non pestarsi i piedi

- **Cosa non va mai su GitHub:** opinioni dei visitatori (`contributi.jsonl`), modifiche proposte (`provvedimenti.json`), stato del turno (`turno.json`), registrazioni audio e certificati. Li esclude già il file `.gitignore`, quindi non compaiono in GitHub Desktop. Se mai comparissero, **non spuntarli**.
- **Un file, una persona alla volta.** Se in due modificate lo stesso file nello stesso momento, GitHub Desktop segnala un **conflitto**. In quel caso apri il file in VS Code, che mostra le due versioni una sopra l'altra, scegli *Accept Current*, *Accept Incoming* o *Accept Both*, salva e fai commit. Se non è chiaro, chiedi prima di procedere.
- **Commit piccoli e con un nome chiaro:** è più facile capire cosa è cambiato e, se serve, tornare indietro (in GitHub Desktop: scheda *History* → tasto destro su un commit → *Revert Changes in Commit*).
- **Prima di fare Push**, lancia "controlla che il codice sia valido" e prova la modifica nel browser.
- **Le copie di sicurezza non si fanno più a mano** (niente `macchina11.py`): la cronologia di GitHub tiene tutte le versioni.

---

## 6. Lavorare anche con Claude

Claude lavora sulla stessa cartella. Le sue modifiche compaiono in GitHub Desktop come quelle fatte a mano, e prima di fare commit puoi controllarle riga per riga. Puoi anche chiedergli di fare commit e push per te.

Prima di chiedergli una modifica, conviene fare **Pull** in GitHub Desktop, così lavora sulla versione più aggiornata.
