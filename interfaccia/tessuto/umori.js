import { PRESET } from '../movimento.js';

// Gli umori del tessuto: per ogni momento di OpinIA quanto la seta occupa il disco, quanto è chiara e come si muove.
// Per movimento, intensità e grana non ci sono token: i valori del tessuto stanno tutti qui.
//   centro     fin dove la seta entra dal bordo: 0 arriva al centro, 1 resta sul bordo
//   pieno      1: la seta copre tutto il disco, senza più un orlo
//   chiarore   quanto il centro si schiarisce per i testi
//   intensita  quanto è coprente la seta (0 trasparente, 1 piena)
//   luce       quanto è chiara: alta, va verso rosa e neutral-100; bassa, verso blu e pervinca
//   tinta      quale rampa: 0 fredda (blu, pervinca, lavanda), 1 calda (pervinca, lavanda, rosa)
//   pieghe     ampiezza delle pieghe
//   onde       increspature dal centro; verso 1 escono (la voce), -1 entrano (la lettura)
//   giro       torsione, in radianti sul bordo (la ruota dell'assegnazione)
//   velocita   quanto scorre il tempo del tessuto; respiro: quanto l'orlo va e viene da solo
export const UMORI = {
    quiete:    { centro: .58, pieno: 0,   chiarore: .60, intensita: .90, luce: .45, tinta: .50, pieghe: 1,   onde: 0,   verso: 1,  giro: 0,   velocita: .35, respiro: .05 },
    benvenuto: { centro: .45, pieno: .55, chiarore: .85, intensita: .95, luce: .52, tinta: .65, pieghe: 1,   onde: .20, verso: 1,  giro: 0,   velocita: .50, respiro: .03 },
    invito:    { centro: .40, pieno: .70, chiarore: .80, intensita: .95, luce: .50, tinta: .45, pieghe: 1.05, onde: .15, verso: 1, giro: 0,   velocita: .50, respiro: .04 },
    voce:      { centro: .20, pieno: 1,   chiarore: .55, intensita: 1,   luce: .48, tinta: .50, pieghe: 1.1, onde: .30, verso: 1,  giro: 0,   velocita: .60, respiro: 0 },
    sospeso:   { centro: .62, pieno: .35, chiarore: .90, intensita: .80, luce: .52, tinta: .40, pieghe: .90, onde: 0,   verso: 1,  giro: 0,   velocita: .35, respiro: .03 },
    lettura:   { centro: .55, pieno: .45, chiarore: .85, intensita: .90, luce: .46, tinta: .15, pieghe: .90, onde: .55, verso: -1, giro: 0,   velocita: .55, respiro: 0 },
    giro:      { centro: .80, pieno: 0,   chiarore: .30, intensita: .55, luce: .55, tinta: .45, pieghe: .90, onde: .20, verso: -1, giro: .80, velocita: .45, respiro: 0 },
    coro:      { centro: .86, pieno: 0,   chiarore: 0,   intensita: .40, luce: .60, tinta: .75, pieghe: .85, onde: 0,   verso: 1,  giro: 0,   velocita: .28, respiro: .02 },
    altro:     { centro: .80, pieno: 0,   chiarore: 0,   intensita: .40, luce: .65, tinta: .70, pieghe: .70, onde: 0,   verso: 1,  giro: 0,   velocita: .25, respiro: 0 }
};
// La luce tonda al centro quando nessuno misura il testo. Nelle fasi della voce è spenta: lì la luce nasce dalle righe
// (spazioTesto.js) e senza parole la seta resta intera.
export const SPAZIO_TESTO = {
    quiete: 0, benvenuto: 0, invito: 0, voce: 0, sospeso: 0,
    lettura: .6, giro: 0, coro: 0, altro: 0
};
export const TAU_UMORE = PRESET.parametri.voce.umore;                  // s: il passaggio da un umore all'altro
export const AGGANCIO = .005;                  // sotto questa differenza un valore è arrivato
const CHIAVI = Object.keys(UMORI.quiete);

// un valore va verso il suo bersaglio e ci si aggancia quando la differenza non si vede più
export function avvicina(da, a, tau, dt) {
    return Math.abs(a - da) < AGGANCIO ? a : da + (a - da) * (1 - Math.exp(-dt / tau));
}

// tutto l'umore verso il bersaglio; vero quando ogni valore è arrivato
export function avvicinaUmore(stato, bersaglio, dt, tau = TAU_UMORE) {
    let arrivato = true;
    for (const c of CHIAVI) {
        stato[c] = avvicina(stato[c], bersaglio[c], tau, dt);
        if (stato[c] !== bersaglio[c]) arrivato = false;
    }
    return arrivato;
}

// le fasi che vanno di proposito sull'umore "altro": le viste di consultazione
const FASI_ALTRO = ['panoramica', 'dettaglio', 'esito'];

// l'umore di un momento di OpinIA: accesso e fase sono data-accesso e data-fase del body,
// provvedimento è vero mentre il tondo lo prepara o lo mostra
export function umorePer({ accesso, fase, provvedimento }) {
    if (accesso) return accesso === 'attesa' ? 'quiete' : 'benvenuto';
    if (provvedimento) return 'benvenuto';
    switch (fase) {
        case 'pronto': return 'invito';
        case 'ascolto': return 'voce';
        case 'trascrizione': case 'conferma': case 'avviso': return 'sospeso';
        case 'analisi': return 'lettura';
        case 'concetti': case 'inizio': return 'coro';
        default:
            if (!FASI_ALTRO.includes(fase)) segnala(fase);
            return 'altro';
    }
}

// Una fase che il tessuto non conosce va su "altro", come sempre; in locale (localhost, 127.0.0.1) lo dice una volta
// sola per ogni valore, così una fase nuova di materia.js non resta senza umore senza che nessuno se ne accorga.
const inLocale = typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname);
const segnalate = new Set();
function segnala(fase) {
    if (!inLocale || segnalate.has(fase)) return;
    segnalate.add(fase);
    console.warn(`Tessuto: fase sconosciuta ${fase === undefined ? '(data-fase assente)' : JSON.stringify(fase)}, uso l'umore "altro". `
        + 'Se è una fase nuova, aggiungila in umorePer (interfaccia/tessuto/umori.js).');
}
