# OpinIA su un altro Mac

Questa guida spiega come far girare OpinIA su un altro Mac partendo dalla cartella del progetto, chiamata `opinia` negli esempi. Il funzionamento è spiegato in `DOCUMENTAZIONE.md`.

La cartella pesa pochi MB e contiene tutto il codice, la Costituzione e l'archivio. Fuori dalla cartella servono tre cose, che si installano una volta sola:

1. Python con quattro pacchetti;
2. Ollama con il modello Qwen 2.5 (circa 4,7 GB);
3. il modello di trascrizione Whisper (circa 1,6 GB), che si scarica da solo al primo avvio.

Servono internet durante l'installazione e circa 7 GB di spazio libero.

---

## 0. Prima di condividere la cartella

La cartella contiene solo i file che servono. Le versioni vecchie, le copie di sicurezza e le registrazioni sono state spostate il 23 novembre in `prototipo_macchina_qwen_archivio_2026-11-23`, accanto alla cartella. Quella non va condivisa.

Due file contengono dati veri. Decidi se portarli:

- **`contributi.jsonl`**: le opinioni dei visitatori. Se lo copi, il nuovo Mac riparte con le stesse opinioni. Se vuoi partire da zero, non copiarlo: la macchina ne crea uno nuovo alla prima opinione.
- **`provvedimenti.json`**: le modifiche proposte già scritte. Va insieme all'archivio: copiali tutti e due o nessuno dei due.

Con l'uso compariranno di nuovo nella cartella copie di sicurezza (`contributi_fino_al_*.jsonl` quando si usa AZZERA, `contributi_prima_riassegnazione_*.jsonl` quando si usa `riassegna_articoli.py`). Non servono per far girare la macchina.

Per condividere la cartella basta comprimerla (tasto destro → Comprimi) e mandare lo zip, oppure copiarla su una chiavetta. Se nella cartella c'è `.venv` (creata al passo 4), non includerla: va ricreata su ogni Mac.

**Cosa contiene la cartella**

| File | A cosa serve |
|---|---|
| `macchina.py` | Il programma: server, trascrizione, analisi. |
| `costituzione.json` | Gli articoli della Costituzione con il testo vigente. |
| `interfaccia/` | La pagina che si vede nel browser, con le grafiche del tondo. |
| `requirements.txt` | L'elenco dei pacchetti Python. |
| `contributi.jsonl`, `provvedimenti.json`, `turno.json` | Le opinioni raccolte, le modifiche scritte e il turno di 15 minuti in corso (dati veri, non vanno su GitHub). |
| `opinioni_prova.json`, `valuta.py`, `valutazione_*.json` | Le opinioni di prova, lo script che misura la precisione e l'ultima misura. |
| `riassegna_articoli.py` | Lo script per spostare le opinioni su articoli fuori perimetro. |
| `DOCUMENTAZIONE.md`, `GUIDA_NUOVO_MAC.md` | Come funziona la macchina e questa guida. |

---

## 1. Il Mac giusto

- **Consigliato:** un Mac con chip Apple (M1 o successivi) e almeno **16 GB di memoria**. Whisper e Qwen insieme occupano circa 7 GB di memoria mentre lavorano.
- **Con 8 GB** funziona, ma ogni opinione è più lenta.
- **Browser:** Google Chrome. L'interfaccia è stata provata lì, e l'anteprima delle parole mentre si parla funziona solo in Chrome.

## 2. Copia la cartella

**Da GitHub (consigliato).** Il progetto è nel repository privato `tamafilofilotama-cpu/opinia`. Sul nuovo Mac installa Homebrew (https://brew.sh) e lo strumento di GitHub:

```bash
brew install gh
```

Accedi a GitHub (si apre Chrome: conferma il codice che compare):

```bash
gh auth login --hostname github.com --git-protocol https --web
```

Scarica il progetto sulla Scrivania:

```bash
cd ~/Desktop && gh repo clone tamafilofilotama-cpu/opinia
```

Da GitHub non arrivano le opinioni dei visitatori (`contributi.jsonl`, `provvedimenti.json`): se servono, copiale a mano nella cartella.

**Senza GitHub.** Copia la cartella `opinia` sulla Scrivania, per esempio con uno zip o una chiavetta.

## 3. Installa Python

1. Scarica Python **3.13** da https://www.python.org/downloads/macos/ (il pacchetto "macOS 64-bit universal2 installer") e installalo. Non usare Python 3.14 o 3.15: alcune dipendenze audio possono non avere ancora un pacchetto compatibile.
2. Al termine si apre una finestra del Finder: fai doppio clic su **Install Certificates.command**. Serve per scaricare i modelli senza errori.
3. Apri il Terminale (Applicazioni → Utility → Terminale) e controlla la versione:

```bash
python3.13 --version
```

Deve rispondere `Python 3.13.x`. È normale che `python3 --version` mostri un'altra versione: per questo progetto viene usato esplicitamente `python3.13`.

## 4. Installa i pacchetti Python

Nel Terminale, entra nella cartella:

```bash
cd ~/Desktop/opinia
```

Crea un ambiente Python riservato alla macchina, così non si mescola con altri programmi:

```bash
python3.13 -m venv .venv
```

Attivalo:

```bash
source .venv/bin/activate
```

Installa i pacchetti:

```bash
python -m pip install --upgrade pip setuptools wheel
python -m pip install -r requirements.txt
```

Ci vuole qualche minuto. I pacchetti sono quattro: Flask (il server), faster-whisper (la trascrizione), ollama (il collegamento a Qwen) e av (la lettura dell'audio).

## 5. Installa Ollama e il modello Qwen

1. Scarica Ollama da https://ollama.com/download, installalo e aprilo una volta. Nella barra in alto compare l'icona del lama.
2. Nel Terminale scarica il modello (circa 4,7 GB):

```bash
ollama pull qwen2.5
```

3. Controlla che ci sia:

```bash
ollama list
```

Deve comparire `qwen2.5:latest`.

Ollama deve essere aperto ogni volta che si usa la macchina. Se l'icona del lama non c'è, apri l'app Ollama.
Se il Terminale risponde `command not found: ollama`, chiudilo e riaprilo dopo l'installazione; in alternativa installa la CLI con il comando indicato sul sito ufficiale di Ollama.

## 6. Primo avvio

Nel Terminale, dalla cartella e con l'ambiente attivo:

```bash
cd ~/Desktop/opinia
```

```bash
source .venv/bin/activate
```

```bash
python macchina.py
```

**La prima volta** Whisper scarica il modello `large-v3-turbo` (circa 1,6 GB) e ci mette qualche minuto. Le volte successive parte in pochi secondi.

Quando è pronto, il Terminale scrive righe come queste:

- `Costituzione: 54 articoli in 5 aree; testo vigente presente per 54 articoli`
- `Archivio ripristinato: N opinioni da contributi.jsonl` (solo se hai copiato l'archivio)
- `Running on http://127.0.0.1:8080`

Lascia il Terminale aperto: chiudendolo si ferma la macchina. Per fermarla di proposito premi `Ctrl + C`.

## 7. Apri l'interfaccia

1. In Chrome vai su **http://localhost:8080**. Compare il cerchio bianco con "INIZIA A PARLARE".
2. Clicca dentro il cerchio. Chrome chiede il permesso di usare il microfono: rispondi **Consenti**.
3. Se macOS chiede a sua volta il permesso per Chrome, concedilo. Se il microfono resta muto, controlla in Impostazioni di Sistema → Privacy e sicurezza → Microfono che Chrome sia attivo.

## 8. Controlla che tutto funzioni

1. **Voce:** clicca nel cerchio, di' una frase su un problema concreto (per esempio i treni in ritardo), poi clicca di nuovo nel cerchio.
2. **Trascrizione:** dopo qualche secondo compare "HO CAPITO COSÌ" con il testo. Clicca **CONFERMA E INVIA**.
3. **Analisi:** compaiono i tratti rosa sotto i concetti; le parole si fondono in un tassello che entra nello spicchio del loro articolo e resta il grafico con il countdown del turno.
4. **Turno:** con **FAST FORWARD** in basso a destra il countdown va a zero e compare il provvedimento sull'articolo con più tasselli; **NUOVO TURNO** fa ripartire i 15 minuti.

La prima analisi dopo l'avvio è più lenta, perché Ollama deve caricare il modello in memoria. Poi ci vogliono circa 5 secondi per opinione, più la trascrizione.

## 9. Le volte successive

Apri Ollama, poi nel Terminale:

```bash
cd ~/Desktop/opinia
```

```bash
source .venv/bin/activate && python macchina.py
```

e in Chrome apri http://localhost:8080.

---

## Problemi frequenti

| Cosa succede | Causa probabile e soluzione |
|---|---|
| `ModuleNotFoundError: No module named 'flask'` (o `faster_whisper`) | L'ambiente non è attivo: esegui `source .venv/bin/activate` e riprova. |
| "L'analisi costituzionale non è disponibile in questo momento" | Ollama non è aperto, oppure il modello non è scaricato: apri Ollama ed esegui `ollama list`. |
| Errore di certificato mentre scarica Whisper | Non è stato eseguito Install Certificates.command (passo 3). |
| `CAS Client Error` o `403 Forbidden` durante il download di Whisper | Riavvia `python macchina.py`: OpinIA disattiva automaticamente il backend Xet e usa il download HTTP normale. |
| "Microfono non disponibile" | Permesso negato in Chrome (icona a sinistra dell'indirizzo → Microfono → Consenti) o in Impostazioni di Sistema. |
| Le parole non compaiono mentre si parla, ma la trascrizione arriva | L'anteprima dal vivo passa da Google e richiede internet. Senza internet si vede solo il testo finale di Whisper, ed è normale. |
| `Address already in use` sulla porta 8080 | La macchina è già aperta in un altro Terminale: chiudi quello o premi `Ctrl + C` lì. |
| Tutto molto lento | Mac con poca memoria o con altre app pesanti aperte: chiudile. Con 8 GB è normale che sia più lento. |

## Cosa non viaggia con la cartella

- **Modelli:** quello di Qwen (in Ollama) e quello di Whisper (in `~/.cache/huggingface`) si riscaricano sul nuovo Mac, come descritto sopra.
- **Pacchetti Python:** la cartella `.venv` va creata sul Mac dove si usa. Se la copi da un altro Mac non funziona.
- **Permessi:** quelli del microfono vanno concessi di nuovo.
- **HTTPS:** se avevi `cert.pem` e `key.pem` per usare il microfono da telefono, vanno rigenerati per il nuovo Mac (per esempio con mkcert). Per l'uso sullo stesso Mac non servono.

Per sicurezza il server ascolta solo su questo Mac. Per renderlo raggiungibile dalla rete locale avvialo esplicitamente con `OPINIA_HOST=0.0.0.0 python macchina.py`; i comandi AZZERA, SIMULA, FAST FORWARD e NUOVO TURNO continueranno a funzionare soltanto dal computer dell'installazione.

---

## Salvare le modifiche su GitHub

Il modo consigliato è GitHub Desktop insieme a VS Code: è spiegato passo per passo in `LAVORARE_SUL_PROGETTO.md`. Dal Terminale si fa così:

Dopo aver cambiato qualcosa, dalla cartella del progetto:

```bash
cd ~/Desktop/opinia
```

```bash
git add -A && git commit -m "breve descrizione della modifica" && git push
```

Per scaricare su un Mac le modifiche fatte da un altro:

```bash
git pull
```

Le opinioni dei visitatori non vengono mai caricate: il file `.gitignore` le esclude.
