// Preset dell'app. Qui si può incollare l'intero JSON esportato dal banco animazioni.
// Tempi in millisecondi, raggi in quote del disco, rigidità in rad/s.
export const PRESET = {
    versione: 1,
    nome: 'OpinIA',
    parametri: {
        tempi: {
            bevuta: 900, respiro: 0,
            // Permanenza a ingresso concluso. Il ritardo separa l'etichetta dal risultato.
            // La bozza, effetto e regola, è il testo più lungo: ha un limite suo.
            lettura: { capita: 1450, concetti: 3000, candidati: 2400, scelta: 3500, bozza: 2400, altro: 1600, parola: 140, massimo: 6200, limiteBozza: 9000 },
            // scrittura: da una parola all'altra della bozza; soppesa: lo sguardo su ogni articolo vicino
            ingresso: 1150, numero: 1450, ritardoTitolo: 700, scrittura: 50, soppesa: 560, congedo: 420,
            ritardoBordo: 0, colore: 1030, tensione: 1990, dissolvenzaArticolo: 1400, distanza: 3740,
            raccordo: .39, scatto: 500, divisione: .49, posa: 900
        },
        crescita: { inizio: .06, ascolto: .52, capita: .62, concetti: .78, candidati: .96, scelta: 1.62, piena: 1.42, cresce: 2.7, riempie: 1.9 },
        finale: { bordo: .85, attrazione: .23, convogliato: .14, esponente: 3.5, inizioZoom: 1.6, fineZoom: 2.5 },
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
