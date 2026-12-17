// Preset dell'app. Qui si può incollare l'intero JSON esportato dal banco animazioni.
// Tempi in millisecondi, raggi in quote del disco, rigidità in rad/s.
export const PRESET = {
    versione: 1,
    nome: 'OpinIA',
    parametri: {
        tempi: {
            bevuta: 900, respiro: 0,
            // Permanenza a ingresso concluso. Il ritardo separa l'etichetta dal risultato.
            // La bozza, effetto e regola, è il testo più lungo: ha un limite suo. pensiero: ogni frase di lavoro, a ingresso
            // concluso, compreso il messaggio che chiude il lavoro (PENSIERI in ragionamento.js), con la luce aperta.
            lettura: { pensiero: 3200, concetti: 3000, candidati: 2400, scelta: 3500, bozza: 2400, altro: 1600, parola: 140, massimo: 6200, limiteBozza: 9000 },
            // scrittura: da una parola all'altra della bozza; soppesa: lo sguardo su ogni articolo vicino;
            // frase: il cambio di una frase di lavoro, che è un respiro. esce: la frase esce e la luce si raccoglie;
            // entra: la nuova entra e la luce si apre. Le curve sono CURVE_FRASE in ragionamento.js.
            frase: { esce: 1400, entra: 1800 },
            ingresso: 1150, numero: 1450, ritardoTitolo: 700, scrittura: 50, soppesa: 560, congedo: 420,
            ritardoBordo: 0, colore: 1030, dissolvenzaArticolo: 1400,
            // collasso: dalla fine della lettura alla pallina posata nella panoramica, un movimento solo (creaCollasso in
            // ragionamento.js); divisione: la quota del collasso in cui affiorano gli altri articoli
            collasso: 5200, divisione: .49, posa: 900
        },
        // Prima della scelta il bagliore ha due misure standard, raccolta e aperta, per il respiro delle frasi di lavoro: la
        // parte chiara è solo quella del testo. Il testo più il margine allarga l'aperta, e la raccolta la segue, solo se
        // non ci starebbe (minimoLuce in ragionamento.js).
        crescita: { inizio: .06, ascolto: .52, raccolta: .48, aperta: .78, margine: .30, scelta: 1.62, piena: 1.42,
            cresce: 2.7, riempie: 1.9 },
        // esponente: quanto il collasso accelera, in modo esponenziale; atterraggio: la quota finale in cui rallenta fino
        // a posarsi; riempimento: la quota in cui il colore ha riempito la pallina; attrazione: quanto si è chiusa l'aura
        // quando il testo è sparito
        finale: { bordo: .85, attrazione: .23, esponente: 4, atterraggio: .35, riempimento: .35 },
        onda: { giro: 0, piega: 0, cresta: 33, spinta: .80, rilievo: .91, interno: .49 },
        luce: { sposta: 7.5, accende: 6, spegne: 3.2, alone: .21, voce: .07 },
        // I tempi del tessuto sono in secondi.
        tocco: { durata: 1.5, variazione: .22, presa: .16, orlo: .32, forza: .115 },
        voce: { pieghe: .30, guadagno: 2.6, raffica: .55, respiro: 7, umore: 1.6 },
        passaggio: { esce: 400, entra: 760 }
    }
};

// Il banco modifica soltanto la propria copia in memoria, nella scheda dell'anteprima.
export const MOVIMENTO = structuredClone(PRESET.parametri);
