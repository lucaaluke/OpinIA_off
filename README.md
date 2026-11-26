# OpinIA

Un'installazione in cui i visitatori dicono a voce un'opinione su un problema del Paese.

- **Trascrizione:** Whisper, in locale.
- **Analisi:** Qwen 2.5, tramite Ollama, ne estrae i concetti chiave e la collega a un articolo della Costituzione italiana (artt. 1–54, Principi fondamentali e Parte I).
- **Visualizzazione:** le opinioni alimentano un grafico a barre circolare, con gli articoli divisi nei 5 gruppi della Costituzione, organizzato in turni di 15 minuti.
- **Modifiche proposte:** allo scadere del turno Qwen scrive una modifica per l'articolo più votato. È scritta da un modello linguistico, non è un testo ufficiale.

## Avvio rapido

Con Ollama acceso e il modello `qwen2.5` scaricato:

```bash
python3.13 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
```

```bash
python macchina.py
```

Poi apri http://localhost:8080 in Chrome.

## Documenti

- [LAVORARE_SUL_PROGETTO.md](LAVORARE_SUL_PROGETTO.md): come si lavora sul progetto, modificando con VS Code e condividendo con GitHub Desktop.
- [GUIDA_NUOVO_MAC.md](GUIDA_NUOVO_MAC.md): installazione passo per passo su un Mac nuovo.
- [DOCUMENTAZIONE.md](DOCUMENTAZIONE.md): come funziona tutto, i file, le impostazioni e la cronologia del lavoro.

## Dati

Le opinioni dei visitatori (`contributi.jsonl`) e le modifiche proposte (`provvedimenti.json`) **non sono nel repository**: restano solo sul computer dell'installazione. Al primo avvio la macchina crea un archivio vuoto.

Il server ascolta solo su `localhost`. I comandi amministrativi restano accessibili esclusivamente dal computer dell'installazione anche quando si abilita esplicitamente l'accesso in rete.

## Crediti

- L’interfaccia usa Neue Haas Grotesk Display Pro dal sistema. In locale può usare la versione Display Trial installata sul Mac, oppure Helvetica Neue sui dispositivi senza Neue Haas.
- Il testo della Costituzione viene da [Normattiva](https://www.normattiva.it).
