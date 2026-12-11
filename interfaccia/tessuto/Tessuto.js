/* OpinIA — il tessuto
 * Il tratto vivo dell'esperienza, dentro il cerchio: una seta nei colori del progetto, mossa dal vento e illuminata
 * come da una finestra, con il lucido doppio del raso. Il colore segue la luce lungo la rampa
 * blu → pervinca → lavanda → rosa → neutral-100, così l'ombra di ogni colore è il colore prima (seta cangiante).
 * Quanto la seta occupa il disco dipende dall'umore (umori.js); la voce la gonfia dal centro e ogni sillaba è una
 * raffica nelle pieghe (voce.js). Qui si compongono, a ogni fotogramma e in quest'ordine, il materiale
 * (materiali.js), l'umore, la voce e gli uniform passati al renderer.
 * Questo modulo non legge le fasi di OpinIA: lo fa adattatore.js.
 */
import { leggiColori } from './token.js';
import { PARAMETRI, SHADER, risolvi } from './materiali.js';
import { UMORI, avvicina, avvicinaUmore } from './umori.js';
import { VOCE, RAFFICA, PIEGHE_MAX, creaVoce } from './voce.js';
import { creaRenderer } from './renderer.js';

const TAU_PRESENZA = .9;                // s: la seta che compare alla prima accensione
const VELOCITA_ONDE = 2.2;              // rad/s: quanto corrono le increspature (più la voce)
const PERIODO_RESPIRO = 7;              // s

// il volume che materia.js scrive sul body durante l'ascolto
const livelloDellaPagina = () => Number.parseFloat(document.body.style.getPropertyValue('--livello')) || 0;

// Gli angoli del materiale ruotano i vettori originali della differenza dal loro valore predefinito: a 0 la rotazione
// restituisce esattamente i vettori dello shader originale (cos 0 = 1, sin 0 = 0).
const radianti = (g) => g * Math.PI / 180;
function ruota([x, y], angolo) {
    const c = Math.cos(angolo), s = Math.sin(angolo);
    return [c * x - s * y, s * x + c * y];
}
const uguali = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
// gli uniform di un materiale (quelli che non cambiano a ogni fotogramma)
function uniformiDelMateriale(m) {
    const [x0, y0, z0] = SHADER.luce, piano = Math.hypot(x0, y0);
    const [pianoNuovo, z] = ruota([piano, z0], radianti(m.altezzaLuce - PARAMETRI.altezzaLuce.predefinito));
    const [xr, yr] = ruota([x0, y0], radianti(m.direzioneLuce - PARAMETRI.direzioneLuce.predefinito));
    const k = pianoNuovo / piano, x = xr * k, y = yr * k;
    const lunga = Math.hypot(x, y, z), luce = [x / lunga, y / lunga, z / lunga];
    const lungaMezzo = Math.hypot(luce[0], luce[1], luce[2] + 1);
    const u = {
        uFrequenza: m.frequenza,
        uAsse: ruota(SHADER.asse, radianti(m.inclinazione - PARAMETRI.inclinazione.predefinito)),
        uVento: [m.ventoLargo, m.ventoMedio, m.ventoFine],
        uDirezioneLuce: luce,
        uMezzo: [luce[0] / lungaMezzo, luce[1] / lungaMezzo, (luce[2] + 1) / lungaMezzo],
        uEsponenti: [SHADER.esponenti[0] / m.larghezzaRaso, SHADER.esponenti[1] / m.larghezzaLucido],   // più largo, esponente più basso
        uOrlo: [m.orloDentro, m.orloFuori],
        uGrana: m.grana
    };
    // uSeta: gli uniform valgono i numeri scritti nello shader, che allora usa quelli (vedi SHADER in materiali.js)
    const luceOriginale = m.direzioneLuce === PARAMETRI.direzioneLuce.predefinito && m.altezzaLuce === PARAMETRI.altezzaLuce.predefinito;
    u.uSeta = luceOriginale && u.uFrequenza === SHADER.frequenza && uguali(u.uAsse, SHADER.asse) && uguali(u.uVento, SHADER.vento)
        && uguali(u.uEsponenti, SHADER.esponenti) && uguali(u.uOrlo, SHADER.orlo) ? 1 : 0;
    return u;
}

// materiale: il nome di un materiale, un oggetto di parametri o un preset esportato (materiali.js);
// fase: la chiave di UMORI da cui partire (già arrivata); ridotto: movimento ridotto (tempo fermo, niente raffiche,
// onde, torsione e cupola). Restituisce null se la tela non può disegnare (niente WebGL o shader non compilati).
export function creaTessuto(tela, { materiale = 'seta', fase = 'quiete', ridotto = false } = {}) {
    let m = risolvi(materiale);
    const riduci = ridotto;
    let ridisegna = false;   // un valore visibile è cambiato: si ridisegna anche a tempo fermo
    let tempo = 40, faseOnde = 0, presenza = 0;   // tempo 40: pieghe già ben disposte
    let bersaglio = UMORI[fase];
    const stato = { ...bersaglio };
    const voce = creaVoce();
    const renderer = creaRenderer(tela, {
        costanti: { ...leggiColori(), ...uniformiDelMateriale(m) },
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
        // i moltiplicatori del materiale scalano il valore finale di umore e voce
        valori.uPieghe = m.ampiezza * Math.min(PIEGHE_MAX, stato.pieghe + VOCE.pieghe * v + RAFFICA.pieghe * r);
        valori.uOnde = riduci ? 0 : (stato.onde + VOCE.onde * v) * m.increspature;
        valori.uGiro = riduci ? 0 : stato.giro * m.torsione;
        valori.uSoffio = riduci ? 0 : VOCE.soffio * v * m.cupola;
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
        if (riduci && !ridisegna && arrivato && voce.voce === livello && presenza === 1 && voce.raffica === 0) return;
        // il tempo si integra: cambiare velocità cambia il passo, non la posizione
        if (!riduci) {
            tempo += dt * (stato.velocita + VOCE.velocita * voce.voce + RAFFICA.velocita * voce.raffica) * m.velocita;
            faseOnde += dt * stato.verso * VELOCITA_ONDE * (1 + voce.voce) * m.velocita;
        }
        disegna(ora);
        ridisegna = false;
    }
    requestAnimationFrame(frame);

    return {
        // fase: la chiave di UMORI verso cui andare; materiale: come in creaTessuto, cambia subito e senza ricompilare.
        // Un materiale non valido lancia un errore e lascia tutto com'era.
        imposta({ fase: nuova, materiale: nuovo } = {}) {
            if (nuovo !== undefined) {
                m = risolvi(nuovo);
                renderer.aggiorna(uniformiDelMateriale(m));
                ridisegna = true;
            }
            if (nuova !== undefined) bersaglio = UMORI[nuova];
        }
    };
}
