import { PRESET, MOVIMENTO } from '../movimento.js';
import { avvicina } from './umori.js';

// la voce si somma all'umore: il volume gonfia la seta dal centro, la colora e la muove;
// ogni sillaba (un salto del volume) è una raffica che accelera e alza le pieghe, poi si calma
export const VOCE = { soffio: .9, chiarore: -.10, luce: -.04, get pieghe() { return MOVIMENTO.voce.pieghe; }, onde: .50, velocita: 1.1 };
export const RAFFICA = { pieghe: .35, velocita: 1.6, massimo: 1.5, get guadagno() { return MOVIMENTO.voce.guadagno; }, soglia: .08, distanzaMs: 130 };
export const PIEGHE_MAX = 1.6;                // oltre, le pieghe diventano taglienti e la seta sembra un liquido
export const TAU_VOCE_SU = .06, TAU_VOCE_GIU = .35;   // s: la seta risponde subito e si posa con calma
export const TAU_VOCE_LENTA = .45;             // s: il volume medio, per riconoscere le sillabe
export const TAU_RAFFICA = PRESET.parametri.voce.raffica;                // s: quanto dura una raffica

// gli inseguitori del volume: voce (sale subito, scende con calma), voce lenta (la media) e raffica
export function creaVoce() {
    let voce = 0, voceLenta = 0, raffica = 0, ultimaSillaba = 0;
    return {
        get voce() { return voce; },
        get raffica() { return raffica; },
        // livello: il volume di questo fotogramma (0-1); ora: il tempo del fotogramma in ms; dt in s
        passo(livello, ora, dt, riduci, tau = TAU_RAFFICA) {
            voce = avvicina(voce, livello, livello > voce ? TAU_VOCE_SU : TAU_VOCE_GIU, dt);
            voceLenta = avvicina(voceLenta, livello, TAU_VOCE_LENTA, dt);
            // una sillaba: il volume salta sopra la sua media; la raffica cresce e poi si spegne da sola
            if (!riduci && livello - voceLenta > RAFFICA.soglia && ora - ultimaSillaba > RAFFICA.distanzaMs) {
                raffica = Math.min(RAFFICA.massimo, raffica + (livello - voceLenta) * RAFFICA.guadagno);
                ultimaSillaba = ora;
            }
            raffica = avvicina(raffica, 0, tau, dt);
        }
    };
}
