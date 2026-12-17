// Dalla fine della voce alla panoramica c'è un oggetto solo: l'opinione. Le parole dette si dissolvono, senza conferma, e
// al centro compare la luce dell'opinione: un gradiente che si allarga a ogni passo del ragionamento, finché
// l'associazione è completa e riempie tutto il cerchio. Con l'articolo nasce l'aura di colore che lo circonda. Poi una
// prima bozza propone a chi ha parlato una misura: che cosa cambierebbe e con quale regola. Quando il testo sfuma l'aura
// si chiude, e il cerchio è la pallina: la scena si allontana e si scopre che è una fra tante.
// Tutti i tempi sono in millisecondi, le misure in raggi del disco.
import { componi, dissolvi, PASSAGGIO } from './transizioni.js';
import { ASPETTO, bezier, creaMolla, creaScena, limita, mescola, sfuma, tra } from './regia.js';
import { MOVIMENTO } from './movimento.js';
import { OTTIMIZZAZIONE } from './tessuto/ottimizzazione.js';

export const LETTURA = 'Leggo la tua opinione...';
export const RICERCA = 'Cerco l’articolo corrispondente…';
export const NUOVO_DIRITTO = 'Sto scrivendo un nuovo diritto…';
// Ogni lavoro della macchina si racconta in più frasi: quelle di qui, poi il suo messaggio, che resta l'ultimo e
// introduce il risultato. Si leggono sempre tutte, anche quando il risultato è già pronto: è il tempo per capire che
// cosa sta succedendo. A ogni cambio il bagliore si raccoglie mentre la frase esce e si apre mentre la nuova entra
// (cambiaFrase, respiro in creaCoda). L'associazione ne ha cinque e segue quello che fa macchina.py: confronta
// le radici dell'opinione con tutti gli articoli, tiene i più vicini e fra questi il modello sceglie.
export const PENSIERI = {
    [LETTURA]: ['Raccolgo le tue parole…', 'Metto in ordine le idee…'],
    [RICERCA]: ['Cerco nella Costituzione…', 'Scorro gli articoli uno per uno…', 'Confronto i tuoi temi con ognuno…', 'Tengo solo i più vicini…'],
    [NUOVO_DIRITTO]: ['Nessun articolo ti rappresenta del tutto…', 'Do forma alla tua richiesta…']
};

// Un messaggio che finisce con i puntini è un lavoro in corso della macchina. I puntini restano scritti, ma pendono a
// destra senza larghezza (.rag-sospensione): la frase resta centrata. Il lavoro in corso lo dice il respiro del bagliore.
const PUNTINI = /\s*(?:\.\.\.|…)$/;
export function inCorso(testo) {
    return { testo: testo.replace(PUNTINI, ''), lavoro: PUNTINI.test(testo) };
}

// Il titolo della proposta personale, con gli articoli appena letti (testo dell'utente, 17 dicembre: «La tua voce modifica
// l'articolo …»). codici: quelli esistenti; nuovo: c'è un nuovo diritto.
export function etichettaBozza({ codici = [], nuovo = false } = {}) {
    if (nuovo && !codici.length) return 'La tua voce aggiunge un nuovo diritto';
    if (nuovo || !codici.length) return 'La tua voce modifica la Costituzione';
    if (codici.length === 1) return 'La tua voce modifica l’articolo ' + codici[0];
    return 'La tua voce modifica gli articoli ' + codici.slice(0, -1).join(', ') + ' e ' + codici.at(-1);
}
export const TEMPI = MOVIMENTO.tempi;
export const MOVIMENTO_FINALE = MOVIMENTO.finale;
const { crescita: CRESCITA, finale: FINALE } = MOVIMENTO;
const EASING = {
    numero: 'cubic-bezier(.3, 0, .1, 1)',
    // La seta guadagna contrasto mentre la fascia si stringe. Anticipiamo
    // appena il colore, con velocità nulla ai due estremi della dissolvenza.
    accumulo: t => sfuma(t) + (2 - t) * (t * (1 - t)) ** 2,
    rilascio: t => sfuma((t - .52) / .28)
};

// Le misure del bagliore prima della scelta, in raggi del disco. La parte chiara è quella del testo: il disco non
// diventa tutto bianco. Una frase di lavoro respira fra la misura raccolta, quando è appena uscita e la nuova non c'è
// ancora, e quella aperta, quando la nuova è entrata. La misura aperta contiene la frase con il suo margine (estensione:
// fin dove arriva il testo); se una frase non ci sta la allarga e la raccolta la segue, così il respiro ha sempre la
// stessa ampiezza. I risultati non respirano: restano alla misura raccolta, che il loro testo allarga allo stesso modo.
// Tutto resta sotto la soglia di fine: il disco si riempie solo con l'articolo (crescita.scelta).
const SOTTO_SOGLIA = .14;
const ampiezzaRespiro = () => CRESCITA.aperta - CRESCITA.raccolta;
// lavoro: in scena c'è una frase di lavoro, che respira
export function minimoLuce(estensione, lavoro = false) {
    const contiene = estensione + CRESCITA.margine - (lavoro ? ampiezzaRespiro() : 0);
    return Math.min(CRESCITA.piena - SOTTO_SOGLIA, Math.max(CRESCITA.raccolta, contiene));
}
export function aperturaLuce(minimo) {
    return Math.min(CRESCITA.piena, minimo + ampiezzaRespiro());
}
// Il cambio di una frase di lavoro è un respiro: la vecchia esce mentre la luce si raccoglie, la nuova entra mentre la
// luce si apre. Testo e luce hanno le stesse durate (tempi.frase) e la stessa curva, lenta all'inizio e alla fine come
// un respiro: la luce si apre man mano che la frase si legge, senza scatti.
const RESPIRO = bezier([.37, 0, .63, 1]);
export const CURVE_FRASE = { esce: RESPIRO, entra: RESPIRO };

// Il collasso finale è un movimento solo, dalla fine della lettura alla pallina posata nella panoramica, senza soste
// fra un passaggio e l'altro (richiesta dell'utente del 17 dicembre). Una quota sola va da 0 a 1 in tempi.collasso:
// la velocità parte da ferma e cresce in modo esponenziale (finale.esponente), poi nell'ultima parte
// (finale.atterraggio) rallenta fino a posarsi. Con la stessa quota l'aura si chiude, la pallina si rimpicciolisce come
// in uno zoom, va al suo posto e affiorano le altre: lo zoom indietro ha la velocità del collasso, perché è lo stesso.
// Restituisce quota(ms), con ms dall'inizio del congedo, e istante(quota), il suo inverso.
export function creaCollasso() {
    const k = Math.max(.01, FINALE.esponente), atterraggio = limita(FINALE.atterraggio) || .01, N = 600;
    const velocita = u => Math.expm1(k * u) * (1 - sfuma((u - (1 - atterraggio)) / atterraggio));
    const tabella = new Float64Array(N + 1);
    for (let i = 1; i <= N; i++) tabella[i] = tabella[i - 1] + velocita((i - .5) / N);
    for (let i = 1; i <= N; i++) tabella[i] /= tabella[N];
    const quota = ms => {
        const u = limita(ms / TEMPI.collasso) * N, i = Math.min(N - 1, Math.floor(u));
        return tra(tabella[i], tabella[i + 1], u - i);
    };
    // quando la quota arriva a q, in ms: la tabella cresce sempre, basta cercare
    quota.istante = q => {
        if (q <= 0) return 0;
        if (q >= 1) return TEMPI.collasso;
        let i = 1;
        while (tabella[i] < q) i++;
        return (i - 1 + (q - tabella[i - 1]) / (tabella[i] - tabella[i - 1])) / N * TEMPI.collasso;
    };
    return quota;
}

// aura: ms dalla comparsa dell'articolo. Il colore si forma sul bordo e si posa lì, attorno al testo.
// chiusura: ms dall'inizio del congedo; collasso: la quota del movimento finale (creaCollasso). L'aura si chiude verso il
// centro finché il colore riempie la pallina, alla quota finale.riempimento: corsa va da 0 a 1.
export function profiloOnda(aura, chiusura = 0, collasso) {
    const comparsa = limita((aura - TEMPI.ritardoBordo) / TEMPI.colore);
    const quota = collasso ? collasso(chiusura) : 0;
    const corsa = limita(quota / FINALE.riempimento);
    const fronte = tra(tra(1.02, FINALE.bordo, sfuma(comparsa)), -.38, corsa);
    return { carica: EASING.accumulo(comparsa), fronte, corsa, quota };
}

// Il testo in scena sparisce quando l'aura si è chiusa per finale.attrazione: in ms dall'inizio del congedo.
export const testoVia = collasso => collasso.istante(FINALE.attrazione * FINALE.riempimento);
// ms dall'inizio del congedo. Il testo resta fermo e nitido, poi sfuma sul posto in tempi.dissolvenzaArticolo (o
// prima, se il collasso è più breve) e se ne va quando l'aura si è chiusa per finale.attrazione.
export function opacitaArticolo(ms, collasso) {
    const via = testoVia(collasso);
    const durata = Math.min(TEMPI.dissolvenzaArticolo, via);
    return durata ? sfuma((via - ms) / durata) : +(ms < via);
}

// ---------------------------------------------------------------- il racconto
// Il messaggio sale per fare posto al suo risultato. Il passo successivo li sostituisce entrambi.
function creaRacconto(contenitore, riduci) {
    const crea = (classe, testo) => {
        const n = document.createElement('p');
        n.className = classe;
        n.dataset.pezzo = '';
        if (testo) n.textContent = testo;
        contenitore.append(n);
        return n;
    };
    const ingresso = { conservaPasso: true, entra: TEMPI.ingresso, scalato: TEMPI.ritardoTitolo };
    // Una frase di lavoro, con i suoi puntini appesi a destra.
    function creaFrase(testo) {
        const frase = Object.assign(document.createElement('span'), { className: 'rag-frase', textContent: testo });
        frase.append(Object.assign(document.createElement('span'), { className: 'rag-sospensione', textContent: '…' }));
        return frase;
    }
    let attesaUltima = 0;       // ms dal cambio all'ingresso dell'ultimo testo: da qui la luce comincia ad aprirsi
    // Un'altra frase dello stesso lavoro: cambia solo la frase. La vecchia esce e la nuova entra con il passo del respiro.
    function cambiaFrase(passo, testo) {
        const vecchia = passo.querySelector(':scope > .rag-frase');
        const nuova = creaFrase(testo);
        attesaUltima = TEMPI.frase.esce;
        if (riduci) { vecchia.replaceWith(nuova); return; }
        const r = vecchia.getBoundingClientRect();
        vecchia.before(nuova);
        vecchia.setAttribute('aria-hidden', 'true');
        Object.assign(vecchia.style, { position: 'absolute', margin: 0, width: r.width + 'px' });
        // ...e resta dov'era sullo schermo, anche se il messaggio si è ricentrato
        const casa = passo.getBoundingClientRect();
        Object.assign(vecchia.style, { left: r.left - casa.left + 'px', top: r.top - casa.top + 'px' });
        const sfocato = 'blur(' + OTTIMIZZAZIONE.sfocatura + 'px)';
        // gli stessi movimenti di componi, con il passo e le curve del respiro
        vecchia.animate([{}, { opacity: 0, transform: 'translateY(-.5em)', filter: sfocato }],
            { duration: TEMPI.frase.esce, easing: CURVE_FRASE.esce.css, fill: 'forwards' }).finished.then(() => vecchia.remove(), () => vecchia.remove());
        nuova.animate([{ opacity: 0, transform: 'translateY(.6em) scale(.96)', filter: sfocato }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
            { duration: TEMPI.frase.entra, delay: TEMPI.frase.esce, easing: CURVE_FRASE.entra.css, fill: 'backwards' });
    }
    // Lo sguardo sugli articoli vicini, finché arriva la scelta.
    let sguardo = [];
    // Chi esce sfuma con il colore che ha in quel momento. Un numero già staccato per il volo
    // riparte dal colore misurato in scelta(), quindi qui si annulla e basta.
    function fermaSguardo() {
        for (const a of sguardo) {
            try { if (a.effect.target.isConnected) a.commitStyles(); } catch { /* non disegnato: esce comunque */ }
            a.cancel();
        }
        sguardo = [];
    }
    // Gli articoli vicini mentre il modello sceglie: lo sguardo passa dall'uno all'altro a passo costante, in ordine di
    // lettura. Ognuno si accende in un passo e si spegne nel successivo, mentre si accende il vicino. Nessuna sosta:
    // prima della scelta nessun articolo deve sembrare preferito. Parte a ingresso concluso.
    function soppesa(riga) {
        const nodi = Array.from(riga.children);
        if (riduci || nodi.length < 2) return;
        const passo = TEMPI.soppesa, giro = passo * nodi.length;
        const pronto = Math.max(0, ...riga.getAnimations().map(a => a.effect.getComputedTiming().endTime).filter(Number.isFinite));
        const spento = getComputedStyle(riga).color;
        const acceso = getComputedStyle(contenitore).color;     // lo stesso del numero scelto
        const curva = 'cubic-bezier(.45, 0, .55, 1)';
        const quote = [0, passo / giro, Math.min(1, 2 * passo / giro), 1];
        const fotogrammi = quote.map((offset, i) => ({ offset, color: i === 1 ? acceso : spento, easing: curva }));
        nodi.forEach((nodo, i) => {
            sguardo.push(nodo.animate(fotogrammi, { duration: giro, delay: pronto + i * passo, iterations: Infinity }));
        });
    }
    // frase: entra una frase di lavoro. Quando una frase entra o esce il cambio ha il passo e le curve del respiro.
    // espira: un risultato che entra sotto la frase di lavoro che resta e sale (gli articoli vicini sotto «Cerco
    // l'articolo corrispondente…») aspetta che la luce abbia espirato, come le parole chiave dopo «Leggo la tua opinione…».
    function cambia(scrivi, { conservaPasso = false, frase = false, espira = false, ...opzioni } = {}) {
        fermaSguardo();
        const esce = !conservaPasso && contenitore.querySelector(':scope > .rag-passo:not([data-via]) > .rag-frase');
        const passoFrase = {};
        if (esce || frase || espira) Object.assign(passoFrase, { uscita: TEMPI.frase.esce, curvaEsce: CURVE_FRASE.esce.css });
        if (frase) Object.assign(passoFrase, { entra: TEMPI.frase.entra, curvaEntra: CURVE_FRASE.entra.css });
        return attesaUltima = componi(contenitore, riduci, togli => {
            for (const n of contenitore.querySelectorAll(':scope > :not([data-via])')) {
                if (conservaPasso && n.classList.contains('rag-passo')) continue;
                togli(n);
            }
            scrivi();
            // Il quadrato centrale resta dentro il disco anche agli angoli. Misura prima dello scorrimento.
            if (contenitore.offsetHeight > contenitore.offsetWidth) {
                contenitore.lastElementChild.classList.add('rag-compatto');
            }
        }, { ...passoFrase, ...opzioni, inSequenza: true, sfocatura: OTTIMIZZAZIONE.sfocatura }) ?? 0;
    }
    return {
        ferma: fermaSguardo,
        durataIngresso() {
            if (riduci) return 0;
            // Comprende anche lo scorrimento delle righe e il volo del numero scelto.
            const durate = contenitore.getAnimations({ subtree: true }).map(a => a.effect.getComputedTiming().endTime);
            return Math.max(0, ...durate.filter(Number.isFinite));
        },
        attesa(messaggio) {
            const { testo, lavoro } = inCorso(messaggio);
            const scena = contenitore.querySelectorAll(':scope > :not([data-via])');
            if (lavoro && scena.length === 1 && scena[0].querySelector(':scope > .rag-frase')) return cambiaFrase(scena[0], testo);
            cambia(() => {
                const passo = crea('rag-passo', lavoro ? '' : testo);
                if (lavoro) passo.append(creaFrase(testo));
            }, { frase: lavoro });
        },
        // Il passo dell'ultimo cambio: dopo quanti ms comincia a entrare il testo nuovo.
        ritmo() { return { attesa: attesaUltima }; },
        risposta(testo) { cambia(() => crea('rag-risposta', testo), ingresso); },
        // Il titolo («Le tue parole chiave») entra con le parole chiave, quando la frase di lavoro è uscita e la luce ha
        // espirato: la luce cresce una volta sola, come con gli articoli vicini dell'associazione.
        concetti(elenco, etichetta) {
            cambia(() => {
                if (etichetta) crea('rag-passo', etichetta);
                const riga = crea('rag-concetti');
                elenco.forEach(c => { const s = document.createElement('span'); s.textContent = c; riga.append(s); });
            }, etichetta ? { entra: TEMPI.ingresso, scalato: TEMPI.ritardoTitolo } : ingresso);
        },
        candidati(elenco) {
            let riga;
            cambia(() => {
                riga = crea('rag-candidati');
                for (const { codice } of elenco) {
                    const s = document.createElement('strong');
                    s.dataset.codice = codice;
                    s.textContent = 'Art. ' + codice;
                    riga.append(s);
                }
            }, { ...ingresso, espira: true });
            soppesa(riga);
        },
        // Uno o più articoli insieme: [{ codice, titolo, nota }]. Ogni numero già tra i candidati passa al suo posto.
        scelta(elenco) {
            const candidati = Array.from(contenitore.querySelectorAll('.rag-candidati [data-codice]'));
            const voli = elenco.map(({ codice }) => {
                const nodo = codice && candidati.find(n => n.dataset.codice === String(codice));
                if (!nodo) return null;
                const { fontSize, fontWeight, color } = getComputedStyle(nodo);
                return { nodo, partenza: nodo.getBoundingClientRect(), fontSize, fontWeight, color };
            });
            if (!riduci) {
                // Il loro posto resta occupato mentre gli altri sfumano.
                for (const v of voli) {
                    if (!v) continue;
                    const spazio = document.createElement('span');
                    spazio.style.width = v.partenza.width + 'px';
                    spazio.style.height = v.partenza.height + 'px';
                    v.nodo.replaceWith(spazio);
                }
            }
            cambia(() => {
                const gruppo = document.createElement('div');
                gruppo.className = 'rag-scelte';
                elenco.forEach(({ codice, titolo, nota }, i) => {
                    const blocco = document.createElement('div');
                    blocco.className = 'rag-scelta';
                    // Gli articoli entrano insieme: prima i numeri, poi i titoli, poi le motivazioni.
                    const riga = (tag, contenuto, n = document.createElement(tag)) => {
                        n.dataset.pezzo = '';
                        n.dataset.posto = blocco.childElementCount;
                        if (n !== voli[i]?.nodo) n.textContent = contenuto;
                        blocco.append(n);
                    };
                    riga('strong', codice ? 'Art. ' + codice : 'Un nuovo diritto', voli[i]?.nodo);
                    if (titolo) riga('span', titolo);
                    if (nota) riga('small', nota);
                    gruppo.append(blocco);
                });
                contenitore.append(gruppo);
            }, { ...ingresso, conservaPasso: elenco.every(s => !s.codice) });
            if (riduci) return;
            for (const v of voli) {
                if (!v) continue;
                const { nodo, partenza } = v;
                nodo.getAnimations().forEach(a => a.cancel());
                const r = nodo.getBoundingClientRect();
                const dx = partenza.left + partenza.width / 2 - r.left - r.width / 2;
                const dy = partenza.top + partenza.height / 2 - r.top - r.height / 2;
                const scala = parseFloat(v.fontSize) / parseFloat(getComputedStyle(nodo).fontSize);
                nodo.animate([
                    { color: v.color, fontWeight: v.fontWeight, transform: `translate(${dx}px, ${dy}px) scale(${scala})` },
                    { transform: 'none' }
                ], { duration: TEMPI.numero, easing: EASING.numero });
            }
        },
        // La bozza sotto l'etichetta che sale. L'effetto entra una parola dopo l'altra, come le parole di chi parlava;
        // la regola che lo giustifica entra intera, dopo, perché una norma si legge tutta insieme.
        bozza({ effetto, regola }) {
            cambia(() => {
                const blocco = document.createElement('div');
                blocco.className = 'rag-bozza';
                const titolo = document.createElement('p');
                titolo.className = 'rag-effetto';
                const parole = effetto.split(/\s+/).filter(Boolean);
                parole.forEach((parola, i) => {
                    const s = document.createElement('span');
                    s.dataset.pezzo = '';
                    s.textContent = parola;
                    titolo.append(...(i ? [' ', s] : [s]));
                });
                blocco.append(titolo);
                if (regola) {
                    const norma = document.createElement('p');
                    norma.className = 'rag-regola';
                    norma.dataset.pezzo = '';
                    norma.dataset.posto = parole.length;
                    norma.dataset.ritardo = TEMPI.ritardoTitolo;
                    norma.textContent = regola;
                    blocco.append(norma);
                }
                contenitore.append(blocco);
            }, { ...ingresso, scalato: TEMPI.scrittura });
        }
    };
}

// Le tappe arrivano dal server in più letture dello stesso elenco. Ognuna resta il tempo di leggerla, poi tocca alla
// prossima; i messaggi generici si saltano se dopo c'è già qualcosa di concreto. Gli articoli scelti, che il server
// scrive tutti insieme, si leggono insieme. La bozza, quando arriva, li segue con la sua domanda.
const TAPPE = new Set(['capita', 'concetti', 'candidati', 'scelta', 'bozza']);
export function creaCoda(racconto, alPasso) {
    const elenco = [], visti = new Set(), pensati = new Set();
    let indice = 0, finoA = 0;
    // la tappa in scena: { inizio, durata, lavoro, da, attesa }; lavoro: se l'ultima mostrata è una frase di lavoro
    let corrente = null, lavoro = false;
    // Il respiro all'istante t, da 0 (luce raccolta) a 1 (aperta). Al cambio la luce si raccoglie mentre esce chi c'era,
    // con la curva e il tempo dell'uscita delle frasi; una frase di lavoro la riapre mentre entra, con quelli dell'entrata,
    // e la tiene aperta finché resta in scena, anche mentre aspetta il server. I risultati la lasciano raccolta.
    function respiro(t) {
        if (!corrente) return 0;
        const { inizio, lavoro: apre, da, attesa } = corrente, trascorso = t - inizio;
        const chiude = da * (1 - CURVE_FRASE.esce.valore(trascorso / TEMPI.frase.esce));
        if (!apre || trascorso < attesa) return chiude;
        return Math.max(chiude, CURVE_FRASE.entra.valore((trascorso - attesa) / TEMPI.frase.entra));
    }
    // I due pensieri che precedono un messaggio di lavoro, una volta sola. Vero se ci sono.
    function premetti(tipo, testo) {
        if (!PENSIERI[testo] || pensati.has(testo)) return false;
        pensati.add(testo);
        for (const pensiero of PENSIERI[testo]) elenco.push({ tipo, testo: pensiero, annuncio: true, pensiero: true });
        return true;
    }
    // Il messaggio può essere già visibile oppure ancora in coda come attesa facoltativa.
    function annuncia(tipo, testo) {
        const ultimo = elenco.length - 1;
        const annuncio = { tipo, testo, annuncio: true };
        if (elenco[ultimo]?.testo !== testo) {
            premetti(tipo, testo);
            elenco.push(annuncio);
        } else if (ultimo >= indice) elenco[ultimo] = annuncio;
    }
    // diretta: senza l'annuncio che di solito precede il risultato
    function aggiungi(tappa, diretta = false) {
        // Il primo messaggio e la conferma del server che l'opinione è comprensibile sono la stessa fase di lettura.
        if (tappa?.tipo === 'capita') tappa = { ...tappa, testo: LETTURA };
        if (!tappa?.testo || visti.has(tappa.testo)) return;
        visti.add(tappa.testo);
        // Un messaggio di lavoro generico arriva con i suoi pensieri e non si salta più: è l'ultimo dei tre.
        if (premetti(tappa.tipo ?? 'candidati', tappa.testo)) tappa = { ...tappa, passa: false };
        if (tappa.tipo === 'concetti' && tappa.concetti?.length) {
            tappa = { ...tappa, etichetta: tappa.concetti.length > 1 ? 'Le tue parole chiave' : 'La tua parola chiave' };
        }
        if (tappa.tipo === 'candidati') annuncia('candidati', RICERCA);
        if (tappa.tipo === 'bozza' && !diretta) annuncia('bozza', etichettaBozza(tappa));
        const prima = elenco.at(-1);
        if (tappa.tipo === 'scelta' && !diretta && !(prima?.tipo === 'scelta' && !prima.annuncio)) {
            if (!tappa.articolo) annuncia('candidati', NUOVO_DIRITTO);
            else if (prima?.tipo !== 'candidati' && !prima?.articolo) annuncia('candidati', RICERCA);
        }
        elenco.push(tappa);
    }
    // gruppo: per la scelta, tutti gli articoli che si leggono insieme
    function mostra(t, gruppo = [t]) {
        const { tipo, testo } = t;
        let attende = !!t.annuncio;
        if (t.annuncio) racconto.attesa(testo);
        else if (tipo === 'concetti' && t.concetti?.length) racconto.concetti(t.concetti, t.etichetta);
        else if (tipo === 'candidati' && t.articoli?.length) racconto.candidati(t.articoli);
        else if (tipo === 'candidati') racconto.risposta(testo);
        else if (tipo === 'scelta') racconto.scelta(gruppo.map(s => ({ codice: s.articolo, titolo: s.titolo, nota: s.nota })));
        else if (tipo === 'bozza') racconto.bozza({ effetto: testo, regola: t.regola });
        else { attende = true; racconto.attesa(testo); }
        alPasso(TAPPE.has(tipo) ? tipo : 'ascolto');
        const { lettura } = TEMPI;
        const ingresso = racconto.durataIngresso();
        // Le frasi di lavoro hanno tutte lo stesso tempo, ultima compresa: un respiro ciascuna, con lo stesso passo.
        // Restano ferme tempi.lettura.pensiero a ingresso concluso.
        lavoro = attende && inCorso(testo).lavoro;
        if (lavoro) return ingresso + lettura.pensiero;
        if (t.annuncio) return Math.max(lettura.altro, ingresso + TEMPI.ritardoTitolo);
        let risultato = '';
        if (tipo === 'concetti') risultato = t.concetti?.join(' ');
        if (tipo === 'scelta') risultato = gruppo.flatMap(s => [s.titolo, s.nota]).filter(Boolean).join(' ');
        if (tipo === 'bozza') risultato = [testo, t.regola].filter(Boolean).join(' ');
        const parole = risultato?.match(/\S+/g)?.length ?? 0;
        // la bozza è il testo più lungo della sequenza: ha un limite suo
        const limite = tipo === 'bozza' ? lettura.limiteBozza : lettura.massimo;
        let sosta = Math.min(limite, (lettura[tipo] ?? lettura.altro) + parole * lettura.parola);
        // Lo sguardo passa almeno una volta su tutti gli articoli vicini: l'ultimo si spegne un passo dopo essersi acceso.
        const vicini = tipo === 'candidati' ? t.articoli?.length ?? 0 : 0;
        if (vicini > 1) sosta = Math.max(sosta, (vicini + 1) * TEMPI.soppesa);
        return ingresso + sosta;
    }
    return {
        aggiungi,
        // vero quando tutto è stato letto
        passo(t, completo) {
            if (t < finoA) return false;
            if (indice >= elenco.length) return completo;
            while (elenco[indice].passa && indice < elenco.length - 1) indice++;
            const tappa = elenco[indice++], gruppo = [tappa];
            if (tappa.tipo === 'scelta' && !tappa.annuncio) {
                while (elenco[indice]?.tipo === 'scelta' && !elenco[indice].annuncio) gruppo.push(elenco[indice++]);
            }
            const da = respiro(t);
            const durata = mostra(tappa, gruppo);
            corrente = { inizio: t, durata, lavoro, da, attesa: racconto.ritmo?.().attesa ?? 0 };
            finoA = t + durata;
            return false;
        },
        respiro,
        // se in scena c'è una frase di lavoro, che respira
        get lavoro() { return lavoro; },
        // la tappa in scena: { inizio, durata, lavoro, da, attesa }; null prima della prima
        get corrente() { return corrente; },
        // Da dove comincia l'espirazione di questo cambio, in quote del respiro sopra la misura raccolta. Lo sa chi
        // disegna la luce, quando la misura cambia: per esempio da un risultato più ampio alla prima frase di un lavoro.
        espira(da) { if (corrente) corrente.da = da; }
    };
}

// ---------------------------------------------------------------- la scena
// colore: quello del momento in cui arriva l'opinione, lo stesso che avrà la sua pallina nella panoramica; alPasso: avvisa a ogni tappa letta
export function creaRagionamento({ tondo, tessuto, riduci, parole = [], panorama, colore, alPasso }) {
    const tela = document.getElementById('tessuto');      // appena chiuso l'accesso può essere ancora nel suo disco
    const frase = tondo.querySelector('#tondoFrase');
    const testo = tondo.querySelector('#tondoElabora');
    const disco = tondo.getBoundingClientRect();
    const prima = frase.getBoundingClientRect();
    const scorre = frase.classList.contains('scorre');
    const scroll = frase.scrollTop, { fontSize: corpoFrase, lineHeight: interlinea } = getComputedStyle(frase);
    const scena = creaScena(tessuto), { luce, scorri } = scena;
    // Peso del gradiente, raggio del fronte e avanzamento del risucchio.
    const onda = [0, 0, 0];
    luce.onda = onda;
    const raggio = creaMolla(CRESCITA.ascolto);
    let raggioDisegnato = null;
    let aura = null;            // ms dalla comparsa del primo articolo, null finché non c'è
    let inizioChiusura, collasso = null;      // ms dell'inizio del congedo; la quota del movimento finale (creaCollasso)
    const bevute = [];
    let meta = CRESCITA.inizio, rigidezza = CRESCITA.cresce, pronto = false;
    const racconto = creaRacconto(testo, riduci);
    const coda = creaCoda(racconto, tipo => {
        alPasso?.(tipo);
        // Prima della scelta la misura la decide il testo (leggi). Con più articoli, e poi con la bozza, l'aura resta:
        // il corpo non si ritira durante gli annunci successivi.
        if (aura !== null || tipo !== 'scelta') return;
        aura = 0;
        meta = CRESCITA.scelta;
        rigidezza = CRESCITA.riempie;
    });

    function fase(nome) {
        if (tondo.dataset.ragionamento !== nome) tondo.dataset.ragionamento = nome;
    }
    const auraCompleta = () => aura >= TEMPI.ritardoBordo + TEMPI.colore;
    // Fin dove arriva il testo in scena, in raggi del disco: l'angolo più lontano dal centro.
    // Sono misure dell'impaginazione, che ingressi e scorrimenti non toccano: il bagliore va subito verso la misura del
    // testo nuovo. Chi esce (data-via) non conta più.
    function estensioneTesto() {
        const raggioDisco = tondo.offsetWidth / 2;
        if (!raggioDisco) return 0;
        const cx = testo.offsetWidth / 2, cy = testo.offsetHeight / 2;
        let massimo = 0;
        for (const pezzo of testo.children) {
            if ('via' in pezzo.dataset || !pezzo.offsetWidth) continue;
            const { offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: h } = pezzo;
            const dx = Math.max(Math.abs(x - cx), Math.abs(x + w - cx));
            const dy = Math.max(Math.abs(y - cy), Math.abs(y + h - cy));
            massimo = Math.max(massimo, Math.hypot(dx, dy));
        }
        return massimo / raggioDisco;
    }
    function avanzaAura(dt) {
        if (aura !== null) aura += dt * 1000;
    }
    function disegna(gocce, tinta, aspetto) {
        scena.disegna(gocce, tinta, aspetto);
        if (tessuto) return;
        // senza WebGL l'opinione è un cerchio sfumato che cresce e si allontana allo stesso modo
        const [x, y, r] = gocce[0];
        tela.style.transform = 'translate(' + x * 50 + '%, ' + -y * 50 + '%) scale(' + Math.max(.001, Math.min(1.02, r)) + ')';
        const bagliore = Math.min(1, .76 * aspetto.forma[3] * Math.max(1, r));
        const bianco = tra(bagliore, Math.max(0, onda[1] - .12), onda[0]);
        tela.style.setProperty('--bagliore', bianco * 100 + '%');
    }

    // Le parole dette escono come ogni testo dell'esperienza, appena finito l'ascolto.
    function sciogliFrase() {
        // Di una frase lunga resta nascosto quello che era fuori dal riquadro, e l'ultimo quinto resta
        // sfumato come nella maschera di #tondoFrase.scorre (materia.css).
        if (scorre) {
            for (const nodo of parole) {
                const r = nodo.getBoundingClientRect();
                const mezzo = (r.top + r.height / 2 - prima.top) / prima.height;
                const opacity = mezzo < 0 ? 0 : limita((1 - mezzo) / .2);
                if (opacity < 1) bevute.push(nodo.animate([{ opacity }, { opacity }], { duration: TEMPI.bevuta, fill: 'both' }));
            }
        }
        bevute.push(dissolvi(frase, 1, OTTIMIZZAZIONE.sfocatura));
    }

    // da: il banco può partire dall'ingresso dell'articolo ('articolo') o dall'ultima schermata già leggibile ('finale'):
    // la bozza (bozzaFinale) se c'è, altrimenti gli articoli (sceltaFinale)
    async function inizia({ da = 'voce', sceltaFinale, bozzaFinale } = {}) {
        testo.replaceChildren();
        fase('bevuta');
        if (!tessuto) tondo.classList.add('senza-seta');
        if (prima.height && disco.height) {
            frase.style.top = (prima.top - disco.top) / disco.height * 100 + '%';
            frase.style.height = prima.height / disco.height * 100 + '%';
            // Stesso corpo e stessa misura dell'ascolto: le righe non devono ricomporsi mentre si raccolgono.
            frase.style.width = prima.width / disco.width * 100 + '%';
            frase.style.fontSize = corpoFrase;
            frase.style.lineHeight = interlinea;
            frase.scrollTop = scroll;
        }
        if (riduci) {
            // meno movimento: niente corpo che cresce, la luce riempie il cerchio e i passi si leggono uno alla volta
            frase.style.opacity = 0;
            tessuto?.guidaLuce({ apertura: 1.4, stoffa: 0, moto: 0, get passo() { return luce.passo; } });
            fase('lettura');
            return scorri(ms => coda.passo(ms, pronto));
        }
        tessuto?.guidaLuce(luce);
        // Dalla scelta già leggibile si mostra solo l'ingresso dell'aura.
        if (da === 'finale') {
            raggio.valore = CRESCITA.scelta;
            fase('lettura');
            const fermo = creaRacconto(testo, true);
            if (bozzaFinale) {
                fermo.attesa(etichettaBozza(bozzaFinale));
                fermo.bozza({ effetto: bozzaFinale.testo, regola: bozzaFinale.regola });
            } else if (sceltaFinale?.length) {
                fermo.scelta(sceltaFinale.map(({ articolo, titolo, nota }) => ({ codice: articolo, titolo, nota })));
            }
            aura = 0;
            return scorri((ms, dt) => {
                avanzaAura(dt);
                disegna([[0, 0, raggio.valore, 0]], colore, aspettoOnda(profiloOnda(aura)));
                return auraCompleta();
            });
        }
        if (da === 'articolo') {
            // Il bagliore ha già circa la misura che ha sugli articoli vicini, la tappa che precede la scelta: il loro
            // testo arriva a circa .4 raggi dal centro.
            raggio.valore = meta = minimoLuce(.4);
            luce.stoffa = .6;
            return leggi();
        }
        sciogliFrase();
        // La luce della lettura compare già alla sua misura, per dissolvenza, come ogni elemento nuovo
        // dell'esperienza: dopo l'attesa di transizioni.js, mentre le parole dette sono già uscite.
        meta = CRESCITA.ascolto;
        await scorri(ms => {
            const t = sfuma((ms - PASSAGGIO.attesa) / TEMPI.bevuta);
            scena.corpo.copertura = t;
            if (!tessuto) tela.style.opacity = t;
            luce.stoffa = .6 * t;
            disegna([[0, 0, raggio.valore, 0]], colore, aspettoGoccia());
            return t === 1;
        });
        if (scena.annullata) return false;
        return leggi();
    }

    // Sopra la misura iniziale la goccia è luce: il bordo è sciolto, le pieghe distese, il colore chiaro.
    function aspettoGoccia() {
        const aperta = sfuma((raggio.valore - CRESCITA.inizio) / .24);
        const aspetto = mescola(ASPETTO.materia, ASPETTO.luce, aperta);
        aspetto.velo = sfuma(aperta * 2);
        aspetto.tinta = aperta ? tra(1.5, ASPETTO.luce.tinta, aperta) : 2;
        return aspetto;
    }

    // Le tappe si leggono una alla volta. Finché l'articolo non è scelto il bagliore è largo quanto il testo in scena,
    // che resta nella parte chiara, e mai meno della misura raccolta. Con le frasi di lavoro il gradiente respira fino
    // alla misura aperta: si apre mentre una frase entra e si raccoglie mentre esce. Con la scelta la luce riempie il disco.
    // La lettura e l'associazione respirano allo stesso modo anche dove cominciano e finiscono: la prima frase di un lavoro
    // parte dalla misura raccolta, e un risultato prende la sua misura solo quando comincia a entrare.
    function leggi() {
        fase('lettura');
        rigidezza = CRESCITA.cresce;
        let vista = null;       // l'ultima tappa di cui il bagliore ha già preso il cambio
        return scorri((ms, dt) => {
            const t = ms - TEMPI.respiro;
            const tutte = coda.passo(t, pronto);
            const tappa = coda.corrente;
            if (aura === null && tappa) {
                if (tappa !== vista) {
                    vista = tappa;
                    // Una frase di lavoro parte dalla misura raccolta e la luce ci arriva espirando, con la curva e il
                    // tempo dell'uscita, anche da un risultato più ampio (dalle parole chiave a «Cerco nella Costituzione…»).
                    const ora = raggioDisegnato ?? raggio.valore, base = minimoLuce(estensioneTesto(), true);
                    if (tappa.lavoro && ora >= base) {
                        raggio.ferma(meta = base);
                        coda.espira((ora - base) / (aperturaLuce(base) - base));
                    }
                }
                // Il bagliore prende la misura di un testo quando il testo comincia a entrare: prima finisce di espirare.
                if (t >= tappa.inizio + tappa.attesa) meta = minimoLuce(estensioneTesto(), tappa.lavoro);
            }
            raggio.passo(meta, rigidezza, dt);
            // Fra la misura raccolta e quella aperta, con il respiro delle frasi di lavoro.
            const aperta = aperturaLuce(raggio.valore);
            raggioDisegnato = tra(raggio.valore, aperta, coda.respiro(t));
            avanzaAura(dt);
            const letta = tutte && raggio.valore > CRESCITA.piena;
            if (aura !== null) {
                disegna([[0, 0, raggioDisegnato, 0]], colore, aspettoOnda(profiloOnda(aura)));
                // Se si aspetta il tasto azione l'aura deve essere già intera.
                return letta && auraCompleta();
            }
            disegna([[0, 0, raggioDisegnato, 0]], colore, aspettoGoccia());
            return letta;
        });
    }

    // La trazione muove il fronte, la trama e il raggio. Il vento e i riflessi
    // continuano a scorrere alla velocità del tessuto anche in piena tensione.
    function aspettoOnda({ carica, fronte, corsa }) {
        const impulso = limita((corsa - FINALE.attrazione) / (1 - FINALE.attrazione));
        onda[0] = carica * (1 - EASING.rilascio(impulso));
        onda[1] = fronte;
        onda[2] = corsa;
        luce.stoffa = .6 * (1 - carica);
        const aspetto = mescola(ASPETTO.luce, ASPETTO.perla, carica);
        aspetto.forma[3] = ASPETTO.luce.forma[3] * (1 - sfuma(corsa / FINALE.attrazione));
        return aspetto;
    }

    // Il grafico cambia il diametro del disco. Conserviamo l'impaginazione
    // dell'ultima scelta, o della bozza, fino al risucchio, anche quando il titolo va a capo.
    async function sfumaLettura() {
        if (riduci) return;
        fase('accumulo');
        const articolo = testo.querySelector('.rag-scelta, .rag-bozza');
        if (articolo) {
            const { width, fontSize } = getComputedStyle(testo);
            testo.style.width = width;
            testo.style.setProperty('--corpo-lettura', fontSize);
        }
        const continua = tondo.querySelector('#btnContinua');
        // Arriviamo alla misura di partenza dello zoom senza fermare di colpo la molla.
        const raggioLettura = raggioDisegnato ?? raggio.valore;    // senza articolo può essere ancora a metà respiro
        const raggioZoom = raggio.passo(1.28, 2.6, TEMPI.congedo / 1000);
        inizioChiusura = performance.now();
        collasso = creaCollasso();
        aura ??= 0;             // senza un articolo da leggere il colore entra adesso
        await scorri((ms, dt) => {
            avanzaAura(dt);
            const t = limita(ms / TEMPI.congedo);
            const r = tra(raggioLettura, raggioZoom, sfuma(t));
            if (!articolo) {
                testo.style.opacity = 1 - sfuma(t);
                testo.style.filter = 'blur(' + OTTIMIZZAZIONE.sfocatura * t + 'px)';
                if (t === 1) testo.replaceChildren();
            } else testo.style.opacity = opacitaArticolo(ms, collasso);
            if (!continua.hidden) continua.style.opacity = 1 - sfuma(t);
            // Il collasso comincia adesso, senza aspettare la fine del congedo: l'aura si stringe già, piano.
            disegna([[0, 0, r, 0]], colore, aspettoOnda(profiloOnda(aura, ms, collasso)));
            return t === 1;
        }, inizioChiusura);
    }

    // Il cerchio è la pallina vista da vicinissimo. La camera si allontana: la pallina si stacca dal bordo, entrano le
    // vicine, poi gli articoli, e quando il disegno è intero compaiono le scritte. Tutto con la quota del collasso, che
    // continua da dove l'ha lasciata il congedo: un movimento solo, senza raccordi fra un passaggio e l'altro.
    // id: l'opinione nella panoramica; scalaDisco: il disco della panoramica è un po' più piccolo di questo
    async function diventa(id, scalaDisco) {
        if (riduci || scena.annullata) return;
        const posti = panorama.posti(id);
        if (!posti.length) {
            testo.replaceChildren();
            return;
        }
        panorama.nascondi(id);
        // Compensazione fissa del ridimensionamento del disco. Il testo non segue lo zoom.
        if (testo.firstChild) testo.style.transform = 'translate(-50%, -50%) scale(' + 1 / scalaDisco + ')';
        const [mia, ...altri] = posti;
        collasso ??= creaCollasso();
        const via = testoVia(collasso);
        // La pallina vista da vicino: dalla misura che ha adesso alla sua nella panoramica, in scala logaritmica come
        // uno zoom, mentre la quota va da dove si trova (partenza) a 1.
        const lontano = Math.log(Math.max(1.12, raggio.valore)), vicino = Math.log(mia.raggio);
        let partenza = null;
        const finita = await scorri((ms, dt) => {
            avanzaAura(dt);
            if (testo.firstChild) {
                const opacita = opacitaArticolo(ms, collasso);
                testo.style.opacity = opacita;
                if (opacita === 0) testo.replaceChildren();
            }
            const profilo = profiloOnda(aura, ms, collasso);
            const aspetto = aspettoOnda(profilo);
            const { corsa, quota } = profilo;
            partenza ??= Math.min(quota, .999);
            if (ms >= via) fase('distanza');
            const avanzato = limita((quota - partenza) / (1 - partenza));
            const r = Math.exp(tra(lontano, vicino, avanzato));
            const z = r / mia.raggio;
            const posa = sfuma((quota - .22) / .70);                // quanto la pallina è già al suo posto nel disco
            const sx = mia.x * posa, sy = mia.y * posa;
            const centro = [mia.x - sx / z, mia.y - sy / z];
            // Se l'opinione tocca altri articoli, le loro palline compaiono al loro posto per dissolvenza,
            // senza fili, mentre questa raggiunge il suo: da quando il colore l'ha riempita.
            if (altri.length) panorama.affiora(id, mia.codice, sfuma((quota - FINALE.riempimento) / TEMPI.divisione));
            // liquida mentre si stacca, rotonda quando arriva
            const fluida = Math.sin(Math.PI * limita((quota - .04) / .62)) ** .8;
            aspetto.forma[1] = aspetto.forma[1] * (1 - sfuma(quota / .2)) + .095 * fluida * (1 - sfuma((quota - .55) / .3));
            const tinta = corsa < 1 ? colore.map((c, i) => tra(c, mia.colore[i], sfuma(corsa))) : mia.colore;
            disegna([[sx, sy, r, 0]], tinta, aspetto);
            luce.apertura = 0;
            panorama.guida({ z, centro, scritte: sfuma((2.1 - z) / 1.0) });
            tondo.style.transform = 'scale(' + tra(scalaDisco, 1, sfuma((quota - .5) / .5)) + ')';
            return ms >= TEMPI.collasso;
        }, inizioChiusura);
        if (!finita) return;
        // Adesso è una pallina come le altre: la disegna la panoramica.
        panorama.nascondi(null);
        panorama.guida(null);
        scena.corpo.gocce = [];
        tessuto?.guidaLuce(null);
        tondo.classList.remove('senza-seta');
        tela.style.transform = '';
        tela.style.removeProperty('--bagliore');
        tondo.style.transform = '';
        fase('posa');
        panorama.segnaMia(id, true);
        panorama.mostra(true);
        await scena.aspetta(TEMPI.posa);
    }

    function chiudi() {
        racconto.ferma();
        scena.annulla();
        panorama.nascondi(null);
        panorama.guida(null);
        tessuto?.guidaLuce(null);
        for (const animazione of bevute) animazione.cancel();
        frase.style.top = frase.style.height = frase.style.width = frase.style.fontSize = frase.style.lineHeight = frase.style.opacity = '';
        tondo.querySelector('#btnContinua').style.opacity = '';
        testo.style.width = testo.style.transform = '';
        testo.style.removeProperty('--corpo-lettura');
        testo.style.opacity = testo.style.filter = tela.style.transform = tela.style.opacity = tondo.style.transform = '';
        tela.style.removeProperty('--bagliore');
        tondo.classList.remove('senza-seta');
        delete tondo.dataset.ragionamento;
        testo.replaceChildren();
    }
    return { inizia, aggiungi: coda.aggiungi, completa() { pronto = true; }, sfumaLettura, diventa, chiudi };
}
