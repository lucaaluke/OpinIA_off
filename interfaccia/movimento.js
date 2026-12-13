// Preset dell'app. Qui si può incollare l'intero JSON esportato dal banco animazioni.
// Tempi in millisecondi, raggi in quote del disco, rigidità in rad/s.
export const PRESET = {
    versione: 1,
    nome: 'OpinIA',
    parametri: {
        tempi: {
            bevuta: 900, respiro: 200,
            lettura: { capita: 1150, concetti: 2500, candidati: 2300, scelta: 3500, altro: 1400, parola: 140, massimo: 5200 },
            ingresso: 1150, numero: 1450, ritardoTitolo: 560, congedo: 420,
            ritardoBordo: 430, colore: 4840, tensione: 1130, distanza: 3900,
            raccordo: .40, scatto: 450, divisione: .50, posa: 900
        },
        crescita: { inizio: .17, ascolto: .52, capita: .62, concetti: .78, candidati: .96, scelta: 1.62, piena: 1.42, cresce: 2.7, riempie: 1.9 },
        finale: { bordo: 1, attrazione: .20, convogliato: .09, esponente: 3, inizioZoom: 1.6, fineZoom: 2.5 },
        onda: { giro: 0, piega: .10, cresta: 200, spinta: .80, rilievo: .37, interno: .78 },
        luce: { sposta: 7.5, accende: 6, spegne: 3.2, alone: .21, voce: .07 },
        // I tempi del tessuto sono in secondi.
        tocco: { durata: 1.5, variazione: .22, presa: .16, orlo: .32, forza: .115 },
        voce: { pieghe: .30, guadagno: 2.6, raffica: .55, respiro: 7, umore: 1.6 },
        passaggio: { esce: 400, entra: 760 }
    }
};

// Il banco modifica soltanto la propria copia in memoria, nella scheda dell'anteprima.
export const MOVIMENTO = structuredClone(PRESET.parametri);
