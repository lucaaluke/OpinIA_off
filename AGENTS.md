# OpinIA

## All'inizio di ogni chat

1. Leggi [memoria.md](memoria.md) nella radice prima di lavorare sul progetto. È il punto di partenza condiviso tra le sessioni.
2. Controlla `git status -sb` e `git log -1 --oneline`. Confronta ramo, commit e modifiche locali con la memoria. Leggi i diff e i file pertinenti alla richiesta, compresi quelli non ancora tracciati se rilevanti.
3. Segui la richiesta corrente. Per capire cosa è implementato, dai precedenza al codice presente e alle verifiche riproducibili. Se un dato manca o le fonti divergono, dichiaralo. Preserva le modifiche locali altrui.

## Quando cambia il progetto

- Prima di concludere, aggiorna `memoria.md` nello stesso intervento se cambiano comportamento, configurazione, decisioni, verifiche rilevanti o problemi aperti. Rispetta le richieste di sola lettura.
- Aggiorna le sezioni interessate e la data. Sostituisci le informazioni superate. Distingui ciò che è implementato, le preferenze e ciò che resta da verificare. Indica prove svolte e limiti reali.
- Mantieni la memoria breve, in italiano, con rimandi ai file sorgente. Evita trascrizioni della chat, copie dei preset, dati dei visitatori, segreti e percorsi personali. Controlla che il riepilogo corrisponda al diff finale.
- Se un intervento viene interrotto, alla ripresa verifica il lavoro sul disco prima di dichiararlo concluso. La manutenzione della memoria non implica commit o push.
