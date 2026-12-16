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
import { UMORI, SPAZIO_TESTO, avvicina, avvicinaUmore } from './umori.js';
import { VOCE, RAFFICA, PIEGHE_MAX, creaVoce } from './voce.js';
import { creaRenderer, PIXEL_MAX } from './renderer.js';
import { creaCadenza, OTTIMIZZAZIONE } from './ottimizzazione.js';
import { RIGHE_MAX, GOCCE_MAX } from './shader/frammento.js';
import { MOVIMENTO } from '../movimento.js';

const { luce: LUCE, tocco: TOCCO, onda: ONDA } = MOVIMENTO;
const TAU_PRESENZA = .9;                // s: la seta che compare alla prima accensione
const VELOCITA_ONDE = 2.2;              // rad/s: quanto corrono le increspature (più la voce)
// La luce che fa posto al testo: si apre con decisione quando arriva una parola e si richiude con più calma.
// Sono molle senza rimbalzo: se la riga cambia a metà movimento ripartono dalla velocità che hanno già.
const LUCE_VICINA = .32;                // entro questa distanza una luce passa da una riga all'altra
// I pulsanti sono gocce di seta appoggiate sulla luce: nascono dal loro centro, si gonfiano sotto il dito o il mouse e
// si schiacciano quando si premono. Il colore è un miscuglio di due token.
const GOCCIA_NASCE = 8, GOCCIA_SVANISCE = 9, GOCCIA_REAGISCE = 14;   // rad/s
const GOCCIA_GONFIA = .09, GOCCIA_SCHIACCIA = -.07;                  // in quote del suo raggio
const STILI = {
    // la tinta oltre 1 vuol dire opaco: la luce del testo non lo schiarisce (vedi corpo in frammento.js)
    pieno: { da: 'uBlu', a: 'uNotte', quanto: .30, tinta: 2 },
    lieve: { da: 'uLavanda', a: 'uChiaro', quanto: .22, tinta: 2 }
};
const ANGOLO_AUREO = Math.PI * (3 - Math.sqrt(5));
const FINE_RILASCIO = Math.exp(-5);

// Presa quadratica, poi rilascio esponenziale. La velocità è nulla al culmine
// e la forza torna esattamente a zero alla fine del gesto.
function richiamo(t, presa) {
    if (t >= 1) return 0;
    if (t < presa) return 1 - (1 - t / presa) ** 2;
    const r = (t - presa) / (1 - presa);
    return (Math.exp(-5 * r * r) - FINE_RILASCIO) / (1 - FINE_RILASCIO);
}

// L'angolo cambia solo alla nascita del gesto. Direzione e durata restano
// solidali alla singola piega anche quando arriva un altro tocco.
function creaTocco(x, y, angolo) {
    const deviazione = .85 * Math.sin(angolo);
    return {
        onda: [x, y, 0, 0],   // posizione, tempo normalizzato, forza
        direzione: [Math.cos(deviazione), Math.sin(deviazione)],
        durata: TOCCO.durata + TOCCO.variazione * Math.cos(angolo)
    };
}
function avanzaTocco({ onda, durata }, dt) {
    if (onda[2] >= 1) return;
    onda[2] = Math.min(1, onda[2] + dt / durata);
    onda[3] = richiamo(onda[2], TOCCO.presa / TOCCO.durata);
}

// Un passo di molla critica, esatto per ogni dt: x va verso la meta senza superarla. Restituisce la nuova velocità.
function molla(x, v, meta, rigidezza, dt, scrivi) {
    const d = x - meta, k = v + rigidezza * d, e = Math.exp(-rigidezza * dt);
    scrivi(meta + (d + k * dt) * e);
    return (v - rigidezza * k * dt) * e;
}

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
        uSpirale: [ONDA.giro, ONDA.piega, ONDA.cresta],
        uCresta: [ONDA.spinta, ONDA.rilievo, ONDA.interno],
        uForzaTocco: TOCCO.forza,
        uFrequenza: m.frequenza,
        uDrappeggio: m.drappeggio,
        uAsse: ruota(SHADER.asse, radianti(m.inclinazione - PARAMETRI.inclinazione.predefinito)),
        uVento: [m.ventoLargo, m.ventoMedio, m.ventoFine],
        uDirezioneLuce: luce,
        uMezzo: [luce[0] / lungaMezzo, luce[1] / lungaMezzo, (luce[2] + 1) / lungaMezzo],
        uEsponenti: [SHADER.esponenti[0] / m.larghezzaRaso, SHADER.esponenti[1] / m.larghezzaLucido],   // più largo, esponente più basso
        uOrlo: [m.orloDentro, m.orloFuori]
    };
    // uSeta: gli uniform valgono i numeri scritti nello shader, che allora usa quelli (vedi SHADER in materiali.js)
    const luceOriginale = m.direzioneLuce === PARAMETRI.direzioneLuce.predefinito && m.altezzaLuce === PARAMETRI.altezzaLuce.predefinito;
    u.uSeta = luceOriginale && u.uFrequenza === SHADER.frequenza && uguali(u.uAsse, SHADER.asse) && uguali(u.uVento, SHADER.vento)
        && uguali(u.uEsponenti, SHADER.esponenti) && uguali(u.uOrlo, SHADER.orlo) ? 1 : 0;
    return u;
}

const preferenzaRidotta = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const tra0e1 = (x) => typeof x === 'number' && x >= 0 && x <= 1;
const riga = (x) => Array.isArray(x) && (x.length === 4 || x.length === 5) && x.every(Number.isFinite);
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
            case 'livello': case 'tinta': case 'spazioTesto':
                if (x === null || tra0e1(x)) v[k] = x; else errori.push(`${k}: serve un numero tra 0 e 1 (o null), non ${JSON.stringify(x)}`);
                break;
            case 'righe':
                if (x === null || (Array.isArray(x) && x.length <= RIGHE_MAX && x.every(riga))) v.righe = x ?? [];
                else errori.push(`righe: serve un elenco di al più ${RIGHE_MAX} righe [x, y, metà larghezza, metà altezza, luce] (o null)`);
                break;
            case 'pulsanti':
                if (x === null || (Array.isArray(x) && x.every((p) => p && riga(p.riga) && Object.hasOwn(STILI, p.stile)))) v.pulsanti = x ?? [];
                else errori.push('pulsanti: serve un elenco di { id, riga: [x, y, metà larghezza, metà altezza], stile: "pieno" o "lieve", tocco } (o null)');
                break;
            case 'pieno': case 'ridotto': case 'ragionamento':
                if (x === null || typeof x === 'boolean') v[k] = x; else errori.push(`${k}: serve true, false o null, non ${JSON.stringify(x)}`);
                break;
            case 'risoluzioneMax':
                if (x === null || (typeof x === 'number' && Number.isFinite(x) && x >= 1)) v.risoluzioneMax = x;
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
//   righe           le righe di testo a cui la luce fa posto, da misuraRighe (spazioTesto.js). Con null nessuna.
//   pulsanti        le gocce dei pulsanti: { id, riga, stile, tocco }, con tocco 1 sotto il mouse e -1 premuto
//   spazioTesto     apertura animata di una luce tonda al centro, 0-1. Con null segue l'umore.
//   ridotto         movimento ridotto (tempo fermo, niente raffiche, onde, torsione e cupola); senza, si legge
//                   prefers-reduced-motion quando il tessuto nasce (come faceva l'app) e quando si passa null
//   ragionamento    riduce solo il disegno durante la lettura guidata
//   risoluzioneMax  tetto fisso in pixel; null ripristina quello automatico
// Restituisce { imposta, reagisci, guidaLuce, prendi, collega, perle, densita, posa, apertura, distruggi, attivo }. attivo è false senza WebGL o con shader non
// compilati. La tela resta trasparente e imposta non ha effetti visibili. Opzioni non valide lanciano un TypeError.
export function creaTessuto(tela, opzioni = {}) {
    if (!(tela instanceof HTMLCanvasElement)) throw new TypeError('Tessuto: serve un elemento <canvas>');
    if (istanze.has(tela)) throw new Error('Tessuto: su questa tela c’è già un tessuto: usa imposta(), oppure distruggi() prima di crearne un altro');
    const { v: iniziali, errori } = controlla(opzioni);
    if (errori.length) throw new TypeError('Tessuto: opzioni non valide. ' + errori.join('; '));

    let m = iniziali.materiale ?? risolvi('seta');
    let fase = iniziali.fase ?? 'quiete';
    let spazioFisso = iniziali.spazioTesto ?? null;
    let spazio = spazioFisso ?? SPAZIO_TESTO[fase], velocitaSpazio = 0;
    // le sorgenti di luce, una per riga: centro x e y, metà larghezza, metà altezza, quanto è accesa
    const luci = Array.from({ length: RIGHE_MAX }, () => ({ ora: [0, 0, 0, 0, 0], vel: [0, 0, 0, 0, 0], meta: [0, 0, 0, 0, 0] }));
    // Ogni riga prende la luce accesa più vicina, che scivola al posto nuovo. Se non ce n'è una libera ne nasce un'altra
    // dentro la riga accanto: così la forma si allunga con il testo, invece di accendersi a pezzi.
    function illumina(righe) {
        const libere = new Set(luci);
        const lontano = (l, [x, y]) => Math.hypot(l.ora[0] - x, l.ora[1] - y);
        const vicina = (elenco, nuova) => {
            let scelta = null, minimo = LUCE_VICINA;
            for (const l of elenco) {
                if (l.ora[4] < .02) continue;
                const d = lontano(l, nuova);
                if (d < minimo) { minimo = d; scelta = l; }
            }
            return scelta;
        };
        for (const nuova of righe) {
            let l = vicina(libere, nuova);
            if (!l) {
                l = Array.from(libere).sort((a, b) => a.ora[4] - b.ora[4])[0];
                if (!l) break;
                const accanto = vicina(luci, nuova);
                const [x, y, w, h] = accanto?.ora ?? [nuova[0], nuova[1], nuova[2] * .3, nuova[3]];
                l.ora = [x, y, w, h, 0];
                l.vel.fill(0);
            }
            libere.delete(l);
            l.meta = [nuova[0], nuova[1], nuova[2], nuova[3], nuova[4] ?? 1];
        }
        for (const l of libere) l.meta[4] = 0;
        ridisegna = true;
    }
    function muoviLuci(dt) {
        for (const l of luci) {
            if (riduci) { l.ora = [...l.meta]; l.vel.fill(0); continue; }
            for (let k = 0; k < 5; k++) {
                const rigidezza = k < 4 ? LUCE.sposta : l.meta[4] > l.ora[4] ? LUCE.accende : LUCE.spegne;
                l.vel[k] = molla(l.ora[k], l.vel[k], l.meta[k], rigidezza, dt, (x) => { l.ora[k] = x; });
            }
            if (!l.meta[4] && l.ora[4] < .004) l.ora[4] = l.vel[4] = 0;
        }
    }
    // Durante una sequenza sincronizzata il chiamante pilota la luce con il
    // proprio orologio. Gli umori continuano a evolvere sotto la sequenza.
    let luceGuidata = null;
    function guidaLuce(luce) {
        luceGuidata = luce;
        ridisegna = true;
    }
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
    // I pulsanti: ogni goccia ha il suo posto, quanto è nata e quanto è gonfia.
    const pulsanti = new Map();
    const colori = leggiColori();
    function disponi(elenco) {
        const presenti = new Set();
        for (const { id, riga: [x, y, w, h], stile, tocco = 0 } of elenco) {
            presenti.add(id);
            let p = pulsanti.get(id);
            if (!p) pulsanti.set(id, p = { x, y, w, h, nata: 0, vNata: 0, gonfia: 0, vGonfia: 0 });
            const { da, a, quanto, tinta } = STILI[stile];
            Object.assign(p, { x, y, w, h, stile, meta: 1, tocco, tinta: [...colori[da].map((c, i) => c + (colori[a][i] - c) * quanto), tinta] });
        }
        for (const [id, p] of pulsanti) if (!presenti.has(id)) p.meta = p.tocco = 0;
        ridisegna = true;
    }
    function muoviPulsanti(dt) {
        for (const [id, p] of pulsanti) {
            if (riduci) { p.nata = p.meta; p.gonfia = 0; } else {
                p.vNata = molla(p.nata, p.vNata, p.meta, p.meta ? GOCCIA_NASCE : GOCCIA_SVANISCE, dt, (x) => { p.nata = x; });
                const verso = p.tocco > 0 ? GOCCIA_GONFIA : p.tocco < 0 ? GOCCIA_SCHIACCIA : 0;
                p.vGonfia = molla(p.gonfia, p.vGonfia, verso, GOCCIA_REAGISCE, dt, (x) => { p.gonfia = x; });
            }
            if (!p.meta && p.nata < .02) pulsanti.delete(id);
        }
    }
    // una pillola è fatta di due gocce unite da un collo dello stesso raggio
    function formaPulsante(p) {
        const raggio = p.h * p.nata * (1 + p.gonfia), mezzo = Math.max(0, p.w - p.h) * p.nata * (1 + p.gonfia * .4);
        return [[p.x - mezzo, p.y, raggio, 0], [p.x + mezzo, p.y, raggio, 1]];
    }
    // Chi comincia una sequenza da un pulsante prende la sua goccia com'è in quel momento.
    function prendi(id) {
        const p = pulsanti.get(id);
        if (!p) return null;
        pulsanti.delete(id);
        return { gocce: formaPulsante(p), tinta: p.tinta };
    }
    // Chi disegna la panoramica: chiamato a ogni fotogramma prima del disegno, dà la camera e quanto alzare il velo.
    let panorama = null;
    let ridisegna = false;   // un valore visibile è cambiato: si ridisegna anche a tempo fermo
    let tempo = 40, faseOnde = 0, presenza = 0;   // tempo 40: pieghe già ben disposte
    const voce = creaVoce();
    // La tensione segue il parlato con inerzia. Ogni cambio di umore dà un colpo breve.
    let impulso = 0, tensione = 0;
    let angoloGesto = 0;
    const riposo = creaTocco(0, 0, 0);
    riposo.onda[2] = 1;
    let tocco = riposo, precedente = riposo;
    const cadenza = creaCadenza();
    let ragionamento = iniziali.ragionamento ?? false;
    let tettoFisso = iniziali.risoluzioneMax;
    const renderer = creaRenderer(tela, {
        costanti: { ...leggiColori(), ...uniformiDelMateriale(m) },
        pixelMax: tettoFisso ?? PIXEL_MAX,
        alRidimensiona: () => disegna(performance.now()),
        alRipristino: () => { presenza = 0; }
    });
    let distrutto = false;

    // Con un clic si tende la stoffa sotto il dito. I comandi senza posizione partono dal centro.
    function reagisci(evento) {
        if (distrutto || riduci || !renderer?.pronto) return;
        let x = 0, y = 0;
        if (evento?.detail > 0) {
            const rect = tela.getBoundingClientRect();
            const raggio = Math.min(rect.width, rect.height) / 2;
            const dx = evento.clientX - rect.left - rect.width / 2;
            const dy = rect.top + rect.height / 2 - evento.clientY;
            // I pulsanti esterni tirano il bordo del disco dalla loro parte.
            const scala = Math.max(1, raggio, Math.hypot(dx, dy));
            x = dx / scala;
            y = dy / scala;
        }
        precedente = tocco;
        angoloGesto = (angoloGesto + ANGOLO_AUREO) % (2 * Math.PI);
        tocco = creaTocco(x, y, angoloGesto);
        impulso = 1;
    }

    function imposta(props = {}) {
        if (distrutto) throw new Error('Tessuto: questo tessuto è stato distrutto');
        const { v, errori: sbagli } = controlla(props);
        if (sbagli.length) throw new TypeError('Tessuto: proprietà non valide. ' + sbagli.join('; '));
        if ('materiale' in v) {
            m = v.materiale;
            renderer?.aggiorna(uniformiDelMateriale(m));
            ridisegna = true;
        }
        if ('fase' in v && v.fase !== fase) {
            fase = v.fase;
            impulso = 1;
        }
        if ('livello' in v) livelloFisso = v.livello;
        if ('spazioTesto' in v) spazioFisso = v.spazioTesto;
        if ('righe' in v) illumina(v.righe);
        if ('pulsanti' in v) disponi(v.pulsanti);
        if ('tinta' in v) tintaFissa = v.tinta;
        if ('pieno' in v) pienoFisso = v.pieno;
        if ('ridotto' in v) {
            ridottoFisso = v.ridotto;
            riduci = ridottoFisso ?? preferenzaRidotta();
            if (riduci) {
                tocco = precedente = riposo;
                impulso = tensione = 0;
            }
            ridisegna = true;
        }
        if ('ragionamento' in v) ragionamento = v.ragionamento;
        if ('risoluzioneMax' in v) {
            tettoFisso = v.risoluzioneMax;
            renderer?.cambiaTetto(tettoFisso ?? cadenza.tetto);
        }
        bersaglio = meta();
    }
    if (!renderer) return { imposta, reagisci, guidaLuce, prendi, collega() {}, perle() {}, densita() {}, posa() {}, get apertura() { return spazio; }, distruggi() { distrutto = true; }, get attivo() { return false; } };
    istanze.set(tela, true);
    let tPrec = performance.now();

    const valori = {
        uRighe: new Float32Array(RIGHE_MAX * 4), uPesi: new Float32Array(RIGHE_MAX),
        uGocce: new Float32Array(GOCCE_MAX * 4), uTinte: new Float32Array(GOCCE_MAX * 4)
    };
    const FORMA = [.004, .030, .42, 0], FUORI = [1, 0], CAMERA = [0, 0, 1];
    const ONDA_FERMA = [0, 0, 0];
    let vista = null;
    function disegna(ora) {
        const respiro = riduci ? 0 : stato.respiro * Math.sin(ora / 1000 * 2 * Math.PI / MOVIMENTO.voce.respiro);
        const limita = (x) => Math.min(1, Math.max(0, x));
        const v = voce.voce, r = voce.raffica;
        // Il bordo risponde subito anche quando il centro è trasparente (accesso e grafico).
        const gesto = Math.min(1, richiamo(tocco.onda[2], TOCCO.orlo / TOCCO.durata) + richiamo(precedente.onda[2], TOCCO.orlo / TOCCO.durata));
        valori.uTocco = tocco.onda;
        valori.uPrecedente = precedente.onda;
        valori.uDirezioneTocco = tocco.direzione;
        valori.uDirezionePrecedente = precedente.direzione;
        valori.uSpazioTesto = luceGuidata?.apertura ?? spazio;
        let accese = 0;
        luci.forEach(({ ora: l }, i) => {
            valori.uRighe.set(l.slice(0, 4), i * 4);
            valori.uPesi[i] = limita(l[4]);
            accese += l[4];
        });
        valori.uAlone = accese ? LUCE.alone + (riduci ? 0 : LUCE.voce * v) : 0;
        // I corpi fluidi: quello di chi guida la sequenza (ragionamento.js) e i pulsanti.
        const corpo = luceGuidata?.corpo;
        let n = 0;
        const aggiungi = (goccia, tinta) => {
            if (n >= GOCCE_MAX) return;
            valori.uGocce.set(goccia, n * 4);
            valori.uTinte.set(tinta, n++ * 4);
        };
        corpo?.gocce.forEach((goccia, i) => aggiungi(goccia, corpo.tinte[i]));
        for (const p of pulsanti.values()) if (p.nata > .01) for (const goccia of formaPulsante(p)) aggiungi(goccia, p.tinta);
        if (n < GOCCE_MAX) valori.uGocce[n * 4 + 3] = -1;
        valori.uCorpi = n ? 1 : 0;
        valori.uForma = corpo?.forma ?? FORMA;
        valori.uVelo = corpo?.velo ?? 0;
        valori.uCopertura = corpo?.copertura ?? 1;
        valori.uOnda = luceGuidata?.onda ?? ONDA_FERMA;
        valori.uFuori = luceGuidata?.fuori ?? FUORI;
        valori.uCamera = vista?.camera ?? CAMERA;
        valori.uVista = vista?.perle ?? CAMERA;
        valori.uSollevata = vista?.sollevata ?? 0;
        valori.uTempo = tempo;
        valori.uGrana = m.grana * renderer.scalaGrana;
        valori.uTensione = riduci ? 0 : tensione;
        valori.uFaseOnde = faseOnde;
        valori.uPresenza = presenza;
        valori.uCentro = limita(stato.centro + respiro - .13 * gesto);
        valori.uPieno = stato.pieno;
        valori.uChiarore = limita(stato.chiarore + VOCE.chiarore * v);
        valori.uIntensita = limita(stato.intensita + .18 * gesto);
        if (luceGuidata) {
            const peso = luceGuidata.stoffa;
            valori.uPieno += (1 - valori.uPieno) * peso;
            valori.uIntensita += (1 - valori.uIntensita) * peso;
            valori.uChiarore *= 1 - .85 * peso;
        }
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
        const dt = Math.min(OTTIMIZZAZIONE.dtMax, Math.max(0, ora - tPrec)) / 1000;
        tPrec = ora;
        // chi guida la sequenza e la panoramica si aggiornano qui, così tutto quello che si vede è dello stesso istante
        luceGuidata?.passo?.(ora);
        vista = panorama?.(ora, dt) ?? null;
        if (!renderer.pronto || tela.width < 2) return;
        avanzaTocco(tocco, dt);
        avanzaTocco(precedente, dt);
        // Le luci e l'apertura seguono il testo, anche se cambia a metà movimento.
        muoviLuci(dt);
        muoviPulsanti(dt);
        const apertura = spazioFisso ?? SPAZIO_TESTO[fase];
        if (riduci && spazio !== apertura) ridisegna = true;
        if (riduci) spazio = apertura;
        else velocitaSpazio = molla(spazio, velocitaSpazio, apertura, apertura > spazio ? LUCE.accende : LUCE.spegne, dt, (x) => { spazio = Math.max(0, x); });
        const livello = livelloFisso ?? livelloDellaPagina();
        voce.passo(livello, ora, dt, riduci, MOVIMENTO.voce.raffica);
        if (riduci || !m.drappeggio) {
            impulso = tensione = 0;
        } else {
            const spinta = Math.min(1, impulso + .65 * voce.voce + .35 * voce.raffica);
            // Il drappeggio segue la sillaba in fretta e si distende più lentamente, senza rimbalzo.
            const tau = spinta > tensione ? .10 : .24;
            tensione += (spinta - tensione) * (1 - Math.exp(-dt / tau));
            impulso *= Math.exp(-dt / .32);
        }
        presenza = avvicina(presenza, 1, TAU_PRESENZA, dt);
        const arrivato = avvicinaUmore(stato, bersaglio, dt, MOVIMENTO.voce.umore);
        // con meno movimento il tessuto sta fermo: si ridisegna solo quando cambia l'umore, la voce o il materiale
        if (riduci && !ridisegna && !vista?.viva && arrivato && voce.voce === livello && presenza === 1 && voce.raffica === 0) return;
        // il tempo si integra: cambiare velocità cambia il passo, non la posizione
        if (!riduci) {
            const passo = dt * (luceGuidata?.moto ?? 1);
            tempo += passo * (stato.velocita + VOCE.velocita * voce.voce + RAFFICA.velocita * voce.raffica) * m.velocita;
            faseOnde += passo * stato.verso * VELOCITA_ONDE * (1 + voce.voce) * m.velocita;
        }
        // Anche nei frame saltati la simulazione è già avanzata. Il resize ridisegna subito,
        // quindi in quel caso non serve un secondo passaggio sullo stesso buffer.
        const mostra = cadenza.passo(ora, ragionamento && !riduci);
        const ridimensionato = renderer.cambiaTetto(tettoFisso ?? cadenza.tetto);
        if (mostra && !ridimensionato) disegna(ora);
        ridisegna = false;
    }
    richiesta = requestAnimationFrame(frame);

    return {
        imposta, reagisci, guidaLuce, prendi, get apertura() { return spazio; },
        collega(fn) { panorama = fn; },
        // le palline e la densità della panoramica (vedi renderer.js)
        perle(elenco) { renderer.aggiornaPerle(elenco); ridisegna = true; },
        densita(valoriDensita) { renderer.aggiornaDensita(valoriDensita); ridisegna = true; },
        // l'umore arriva subito: serve quando un corpo copre tutto il disco e il cambio non si vede
        posa() { Object.assign(stato, bersaglio); },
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
