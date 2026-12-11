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
import { PARAMETRI, SHADER, valida, risolvi } from './materiali.js';
import { UMORI, avvicina, avvicinaUmore } from './umori.js';
import { VOCE, RAFFICA, PIEGHE_MAX, creaVoce } from './voce.js';
import { creaRenderer, PIXEL_MAX } from './renderer.js';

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

const preferenzaRidotta = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const tra0e1 = (x) => typeof x === 'number' && x >= 0 && x <= 1;
const istanze = new WeakMap();   // tela → il suo tessuto: un solo ciclo di disegno per tela

// Controlla le opzioni di creaTessuto e le proprietà di imposta prima di applicarle. Un valore undefined (o una chiave
// assente) lascia tutto com'è; null toglie l'override e torna alla sorgente predefinita. Restituisce i valori pronti,
// con materiale già risolto e fase/risoluzione già al predefinito se null, oppure gli errori.
function controlla(props) {
    if (props === null || typeof props !== 'object' || Array.isArray(props)) return { errori: ['serve un oggetto di proprietà'] };
    const v = {}, errori = [];
    for (const [k, x] of Object.entries(props)) {
        if (x === undefined) continue;
        switch (k) {
            case 'materiale': {
                const esito = valida(x === null ? 'seta' : x);
                if (esito.valido) v.materiale = esito.parametri; else errori.push(...esito.errori);
                break;
            }
            case 'fase':
                if (x === null || Object.hasOwn(UMORI, x)) v.fase = x ?? 'quiete';
                else errori.push(`fase sconosciuta: ${JSON.stringify(x)} (umori: ${Object.keys(UMORI).join(', ')})`);
                break;
            case 'livello': case 'tinta':
                if (x === null || tra0e1(x)) v[k] = x; else errori.push(`${k}: serve un numero tra 0 e 1 (o null), non ${JSON.stringify(x)}`);
                break;
            case 'pieno': case 'ridotto':
                if (x === null || typeof x === 'boolean') v[k] = x; else errori.push(`${k}: serve true, false o null, non ${JSON.stringify(x)}`);
                break;
            case 'risoluzioneMax':
                if (x === null || (typeof x === 'number' && Number.isFinite(x) && x >= 1)) v.risoluzioneMax = x ?? PIXEL_MAX;
                else errori.push(`risoluzioneMax: serve un numero di pixel (almeno 1) o null, non ${JSON.stringify(x)}`);
                break;
            default:
                errori.push(`proprietà sconosciuta: "${k}"`);
        }
    }
    return { v, errori };
}

// Il tessuto su una tela. Opzioni (tutte facoltative, le stesse di imposta):
//   materiale       nome di un materiale, oggetto di parametri o preset esportato (materiali.js); predefinito 'seta'
//   fase            la chiave di UMORI da cui partire, già arrivata; predefinita 'quiete', come all'avvio dell'app
//   livello         il volume, 0-1; senza, si legge --livello dallo stile inline del body a ogni fotogramma
//   tinta           0-1, al posto della tinta dell'umore; pieno: true/false, al posto del "pieno" dell'umore
//   ridotto         movimento ridotto (tempo fermo, niente raffiche, onde, torsione e cupola); senza, si legge
//                   prefers-reduced-motion quando il tessuto nasce (come faceva l'app) e quando si passa null
//   risoluzioneMax  il tetto di pixel della tela; predefinito 2,4 milioni
// Restituisce { imposta, distruggi, attivo }. attivo è false se la tela non può disegnare (niente WebGL o shader non
// compilati): la tela resta trasparente e imposta non ha effetti visibili. Opzioni non valide lanciano un TypeError.
export function creaTessuto(tela, opzioni = {}) {
    if (!(tela instanceof HTMLCanvasElement)) throw new TypeError('Tessuto: serve un elemento <canvas>');
    if (istanze.has(tela)) throw new Error('Tessuto: su questa tela c’è già un tessuto: usa imposta(), oppure distruggi() prima di crearne un altro');
    const { v: iniziali, errori } = controlla(opzioni);
    if (errori.length) throw new TypeError('Tessuto: opzioni non valide. ' + errori.join('; '));

    let m = iniziali.materiale ?? risolvi('seta');
    let fase = iniziali.fase ?? 'quiete';
    let livelloFisso = iniziali.livello ?? null, tintaFissa = iniziali.tinta ?? null, pienoFisso = iniziali.pieno ?? null;
    let ridottoFisso = iniziali.ridotto ?? null;
    let riduci = ridottoFisso ?? preferenzaRidotta();
    // l'umore verso cui andare, con gli override di tinta e pieno
    function meta() {
        const b = { ...UMORI[fase] };
        if (tintaFissa !== null) b.tinta = tintaFissa;
        if (pienoFisso !== null) b.pieno = pienoFisso ? 1 : 0;
        return b;
    }
    let bersaglio = meta();
    const stato = { ...bersaglio };
    let ridisegna = false;   // un valore visibile è cambiato: si ridisegna anche a tempo fermo
    let tempo = 40, faseOnde = 0, presenza = 0;   // tempo 40: pieghe già ben disposte
    const voce = creaVoce();
    const renderer = creaRenderer(tela, {
        costanti: { ...leggiColori(), ...uniformiDelMateriale(m) },
        pixelMax: iniziali.risoluzioneMax ?? PIXEL_MAX,
        alRidimensiona: () => disegna(performance.now()),
        alRipristino: () => { presenza = 0; }
    });
    let distrutto = false;

    function imposta(props = {}) {
        if (distrutto) throw new Error('Tessuto: questo tessuto è stato distrutto');
        const { v, errori: sbagli } = controlla(props);
        if (sbagli.length) throw new TypeError('Tessuto: proprietà non valide. ' + sbagli.join('; '));
        if ('materiale' in v) {
            m = v.materiale;
            renderer?.aggiorna(uniformiDelMateriale(m));
            ridisegna = true;
        }
        if ('fase' in v) fase = v.fase;
        if ('livello' in v) livelloFisso = v.livello;
        if ('tinta' in v) tintaFissa = v.tinta;
        if ('pieno' in v) pienoFisso = v.pieno;
        if ('ridotto' in v) {
            ridottoFisso = v.ridotto;
            riduci = ridottoFisso ?? preferenzaRidotta();
            ridisegna = true;
        }
        if ('risoluzioneMax' in v) renderer?.cambiaTetto(v.risoluzioneMax);
        bersaglio = meta();
    }
    if (!renderer) return { imposta, distruggi() { distrutto = true; }, get attivo() { return false; } };
    istanze.set(tela, true);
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

    let richiesta = 0;
    function frame(ora) {
        if (distrutto) return;
        richiesta = requestAnimationFrame(frame);
        const dt = Math.min(.05, Math.max(0, (ora - tPrec) / 1000));
        tPrec = ora;
        if (!renderer.pronto || tela.width < 2) return;
        const livello = livelloFisso ?? livelloDellaPagina();
        voce.passo(livello, ora, dt, riduci);
        presenza = avvicina(presenza, 1, TAU_PRESENZA, dt);
        const arrivato = avvicinaUmore(stato, bersaglio, dt);
        // con meno movimento il tessuto sta fermo: si ridisegna solo quando cambia l'umore, la voce o il materiale
        if (riduci && !ridisegna && arrivato && voce.voce === livello && presenza === 1 && voce.raffica === 0) return;
        // il tempo si integra: cambiare velocità cambia il passo, non la posizione
        if (!riduci) {
            tempo += dt * (stato.velocita + VOCE.velocita * voce.voce + RAFFICA.velocita * voce.raffica) * m.velocita;
            faseOnde += dt * stato.verso * VELOCITA_ONDE * (1 + voce.voce) * m.velocita;
        }
        disegna(ora);
        ridisegna = false;
    }
    richiesta = requestAnimationFrame(frame);

    return {
        imposta,
        // ferma il ciclo, scollega observer e ascoltatori, libera programma e buffer e lascia la tela trasparente
        distruggi() {
            if (distrutto) return;
            distrutto = true;
            cancelAnimationFrame(richiesta);
            renderer.distruggi();
            istanze.delete(tela);
        },
        get attivo() { return !distrutto; }
    };
}
