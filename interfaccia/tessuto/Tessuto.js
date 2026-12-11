/* OpinIA — il tessuto
 * Il tratto vivo dell'esperienza, dentro il cerchio: una seta nei colori del progetto, mossa dal vento e illuminata
 * come da una finestra, con il lucido doppio del raso. Il colore segue la luce lungo la rampa
 * blu → pervinca → lavanda → rosa → neutral-100, così l'ombra di ogni colore è il colore prima (seta cangiante).
 * Quanto la seta occupa il disco dipende dall'umore (umori.js); la voce la gonfia dal centro e ogni sillaba è una
 * raffica nelle pieghe (voce.js). Qui si compongono, a ogni fotogramma, gli uniform passati al renderer.
 * Questo modulo non legge le fasi di OpinIA: lo fa adattatore.js.
 */
import { leggiColori } from './token.js';
import { UMORI, avvicina, avvicinaUmore } from './umori.js';
import { VOCE, RAFFICA, PIEGHE_MAX, creaVoce } from './voce.js';
import { creaRenderer } from './renderer.js';

const TAU_PRESENZA = .9;                // s: la seta che compare alla prima accensione
const VELOCITA_ONDE = 2.2;              // rad/s: quanto corrono le increspature (più la voce)
const PERIODO_RESPIRO = 7;              // s
const GRANA = .045;                     // la grana del tessuto: si sente, ma non sporca il gradiente

// il volume che materia.js scrive sul body durante l'ascolto
const livelloDellaPagina = () => Number.parseFloat(document.body.style.getPropertyValue('--livello')) || 0;

// fase: la chiave di UMORI da cui partire (già arrivata); ridotto: movimento ridotto (tempo fermo, niente raffiche,
// onde, torsione e cupola). Restituisce null se la tela non può disegnare (niente WebGL o shader non compilati).
export function creaTessuto(tela, { fase = 'quiete', ridotto = false } = {}) {
    const riduci = ridotto;
    let tempo = 40, faseOnde = 0, presenza = 0;   // tempo 40: pieghe già ben disposte
    let bersaglio = UMORI[fase];
    const stato = { ...bersaglio };
    const voce = creaVoce();
    const renderer = creaRenderer(tela, {
        costanti: { ...leggiColori(), uGrana: GRANA },
        alRidimensiona: () => disegna(performance.now()),
        alRipristino: () => { presenza = 0; }
    });
    if (!renderer) return null;
    let tPrec = performance.now();

    const valori = {};
    function disegna(ora) {
        const respiro = riduci ? 0 : stato.respiro * Math.sin(ora / 1000 * 2 * Math.PI / PERIODO_RESPIRO);
        const limita = (x) => Math.min(1, Math.max(0, x));
        const v = voce.voce, r = voce.raffica;
        valori.uTempo = tempo;
        valori.uFaseOnde = faseOnde;
        valori.uPresenza = presenza;
        valori.uCentro = limita(stato.centro + respiro);
        valori.uPieno = stato.pieno;
        valori.uChiarore = limita(stato.chiarore + VOCE.chiarore * v);
        valori.uIntensita = stato.intensita;
        valori.uLuce = limita(stato.luce + VOCE.luce * v);
        valori.uTinta = stato.tinta;
        valori.uPieghe = Math.min(PIEGHE_MAX, stato.pieghe + VOCE.pieghe * v + RAFFICA.pieghe * r);
        valori.uOnde = riduci ? 0 : stato.onde + VOCE.onde * v;
        valori.uGiro = riduci ? 0 : stato.giro;
        valori.uSoffio = riduci ? 0 : VOCE.soffio * v;
        renderer.disegna(valori);
    }

    function frame(ora) {
        requestAnimationFrame(frame);
        const dt = Math.min(.05, Math.max(0, (ora - tPrec) / 1000));
        tPrec = ora;
        if (!renderer.pronto || tela.width < 2) return;
        const livello = livelloDellaPagina();
        voce.passo(livello, ora, dt, riduci);
        presenza = avvicina(presenza, 1, TAU_PRESENZA, dt);
        const arrivato = avvicinaUmore(stato, bersaglio, dt);
        // con meno movimento il tessuto sta fermo: si ridisegna solo quando cambia l'umore o la voce
        if (riduci && arrivato && voce.voce === livello && presenza === 1 && voce.raffica === 0) return;
        if (!riduci) {
            tempo += dt * (stato.velocita + VOCE.velocita * voce.voce + RAFFICA.velocita * voce.raffica);
            faseOnde += dt * stato.verso * VELOCITA_ONDE * (1 + voce.voce);
        }
        disegna(ora);
    }
    requestAnimationFrame(frame);

    return {
        // fase: la chiave di UMORI verso cui andare
        imposta({ fase: nuova }) { if (nuova !== undefined) bersaglio = UMORI[nuova]; }
    };
}
