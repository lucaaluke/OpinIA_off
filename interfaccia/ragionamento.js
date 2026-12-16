// Dalla conferma alla panoramica c'è un oggetto solo: l'opinione. La conferma si dissolve come ogni schermata e al
// centro compare la luce dell'opinione: un gradiente che si allarga a ogni passo del ragionamento, finché
// l'associazione è completa e riempie tutto il cerchio. Con l'articolo nasce l'aura di colore che lo circonda. Poi una
// prima bozza propone a chi ha parlato una misura: che cosa cambierebbe e con quale regola. Quando il testo sfuma l'aura
// si chiude, e il cerchio è la pallina: la scena si allontana e si scopre che è una fra tante.
// Tutti i tempi sono in millisecondi, le misure in raggi del disco.
import { componi, dissolvi, PASSAGGIO } from './transizioni.js';
import { ASPETTO, creaMolla, creaScena, limita, mescola, sfuma, tra } from './regia.js';
import { MOVIMENTO } from './movimento.js';
import { OTTIMIZZAZIONE } from './tessuto/ottimizzazione.js';

export const LETTURA = 'Leggo la tua opinione...';
export const RICERCA = 'Cerco l’articolo corrispondente…';
export const NUOVO_DIRITTO = 'Sto scrivendo un nuovo diritto…';

// Un messaggio che finisce con i puntini è un lavoro in corso della macchina. A schermo i puntini scritti diventano
// tre punti che respirano (.rag-pensa in materia.css) e restano finché il messaggio è in scena.
const PUNTINI = /\s*(?:\.\.\.|…)$/;
export function inCorso(testo) {
    return { testo: testo.replace(PUNTINI, ''), lavoro: PUNTINI.test(testo) };
}

// La domanda a cui risponde la bozza, con gli articoli appena letti. codici: quelli esistenti; nuovo: c'è un nuovo diritto.
export function etichettaBozza({ codici = [], nuovo = false } = {}) {
    if (nuovo && !codici.length) return 'Se la tua voce diventasse un nuovo diritto';
    if (nuovo || !codici.length) return 'Se la tua voce entrasse nella Costituzione';
    if (codici.length === 1) return 'Se la tua voce entrasse nell’articolo ' + codici[0];
    return 'Se la tua voce entrasse negli articoli ' + codici.slice(0, -1).join(', ') + ' e ' + codici.at(-1);
}
export const TEMPI = MOVIMENTO.tempi;
const { crescita: CRESCITA, finale: FINALE } = MOVIMENTO;
const PRESA = 610;             // metà del tempo in cui la trazione passa da ferma alla velocità piena
const EASING = {
    numero: 'cubic-bezier(.3, 0, .1, 1)',
    // La seta guadagna contrasto mentre la fascia si stringe. Anticipiamo
    // appena il colore, con velocità nulla ai due estremi della dissolvenza.
    accumulo: t => sfuma(t) + (2 - t) * (t * (1 - t)) ** 2,
    scatto: t => sfuma(Math.expm1(FINALE.esponente * t) / Math.expm1(FINALE.esponente)),
    rilascio: t => sfuma((t - .52) / .28)
};

// La trazione parte da ferma. L'integrale di sfuma raccorda velocità e
// accelerazione senza spostare la fine della tensione.
function tempoTrazione(ms, margine) {
    if (ms <= -margine) return 0;
    if (ms >= margine) return ms;
    const u = (ms + margine) / (2 * margine);
    return margine * u ** 3 * (2 - u);
}

// Quando comincia la tensione, in ms dal congedo. Durante il congedo la posizione sul grafico non è ancora
// nota, quindi la trazione può avviarsi soltanto dopo.
const margineTrazione = () => Math.min(PRESA, TEMPI.tensione);
export const inizioTensione = () => TEMPI.congedo + margineTrazione();

// aura: ms dalla comparsa dell'articolo. Il colore si forma sul bordo e si posa lì, attorno al testo.
// chiusura: ms dall'inizio del congedo. La trazione porta la stessa aura dal bordo al centro.
export function profiloOnda(aura, chiusura = 0, implosione) {
    const comparsa = limita((aura - TEMPI.ritardoBordo) / TEMPI.colore);
    const trazione = implosione ? tempoTrazione(chiusura - inizioTensione(), margineTrazione()) : 0;
    const corsa = trazione > 0 ? implosione(trazione) : 0;
    const fronte = tra(tra(1.02, FINALE.bordo, sfuma(comparsa)), -.38, corsa);
    return { carica: EASING.accumulo(comparsa), fronte, corsa };
}

// ms dall'inizio della tensione. Il testo sfuma sul posto prima del convogliamento.
export function opacitaArticolo(ms) {
    const durata = Math.min(TEMPI.dissolvenzaArticolo, TEMPI.tensione);
    return sfuma((TEMPI.tensione - ms) / durata);
}

// Un'unica parabola per tensione e convogliamento. Quando il disco è ancora
// più grande dello schermo, la sua contrazione si legge solo nelle pieghe.
// Lo scatto eredita la velocità della parabola e arriva a quella dello zoom.
export function creaImplosione(velocitaFinale) {
    const durata = TEMPI.raccordo * TEMPI.distanza;
    const avvio = TEMPI.tensione + durata - TEMPI.scatto;
    const quota = tra(FINALE.attrazione, 1, FINALE.convogliato);
    // corsa(ms) = v * ms + k * ms², passa per FINALE.attrazione e per quota.
    const media = TEMPI.tensione ? FINALE.attrazione / TEMPI.tensione : 0;
    const k = (quota / avvio - media) / (avvio - TEMPI.tensione);
    const v = media - k * TEMPI.tensione;
    // Con tempi molto diversi dalla configurazione iniziale la parabola può invertire
    // il moto. In quel caso raccordiamo due tratti monotoni con la stessa velocità.
    const tratto = avvio - TEMPI.tensione;
    const passo = (quota - FINALE.attrazione) / tratto;
    const cambio = Math.min(media, passo);
    const parabola = v >= 0 && v + 2 * k * avvio >= 0;
    const velocita = parabola ? v + 2 * k * avvio : 2 * passo - cambio;
    const entrata = velocita * TEMPI.scatto;
    const uscita = velocitaFinale * TEMPI.scatto / durata;
    // Se lo scatto occupa quasi tutto il raccordo, concentrare le velocità
    // agli estremi lascia spazio all'esponenziale senza andare oltre il centro.
    const grado = Math.max(2, Math.ceil((entrata + uscita) / (1 - quota)));
    const restante = 1 - quota - (entrata + uscita) / grado;
    return ms => {
        if (ms <= avvio) {
            if (parabola) return ms * (v + k * ms);
            if (ms <= TEMPI.tensione) return ms * tra(2 * media - cambio, media, ms / TEMPI.tensione);
            const t = ms - TEMPI.tensione;
            return FINALE.attrazione + t * tra(cambio, passo, t / tratto);
        }
        if (ms >= avvio + TEMPI.scatto) return 1;
        const x = (ms - avvio) / TEMPI.scatto;
        const inerzia = (entrata * (1 - (1 - x) ** grado) + uscita * x ** grado) / grado;
        return quota + inerzia + restante * EASING.scatto(x);
    };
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
    function cambia(scrivi, { conservaPasso = false, ...opzioni } = {}) {
        fermaSguardo();
        return componi(contenitore, riduci, togli => {
            for (const n of contenitore.querySelectorAll(':scope > :not([data-via])')) {
                if (conservaPasso && n.classList.contains('rag-passo')) continue;
                togli(n);
            }
            scrivi();
            // Il quadrato centrale resta dentro il disco anche agli angoli. Misura prima dello scorrimento.
            if (contenitore.offsetHeight > contenitore.offsetWidth) {
                contenitore.lastElementChild.classList.add('rag-compatto');
            }
        }, { ...opzioni, inSequenza: true, sfocatura: OTTIMIZZAZIONE.sfocatura });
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
            cambia(() => {
                const n = crea('rag-passo', testo);
                if (!lavoro) return;
                // Senza larghezza nella riga: il testo resta centrato come senza puntini.
                const punti = document.createElement('span');
                punti.className = 'rag-pensa';
                punti.setAttribute('aria-hidden', 'true');
                punti.append(...Array.from({ length: 3 }, () => document.createElement('i')));
                n.append(punti);
            });
        },
        risposta(testo) { cambia(() => crea('rag-risposta', testo), ingresso); },
        concetti(elenco) {
            cambia(() => {
                const riga = crea('rag-concetti');
                elenco.forEach(c => { const s = document.createElement('span'); s.textContent = c; riga.append(s); });
            }, ingresso);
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
            }, ingresso);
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
export function creaCoda(racconto, alPasso) {
    const elenco = [], visti = new Set();
    let indice = 0, finoA = 0;
    // Il messaggio può essere già visibile oppure ancora in coda come attesa facoltativa.
    function annuncia(tipo, testo) {
        const ultimo = elenco.length - 1;
        const annuncio = { tipo, testo, annuncio: true };
        if (elenco[ultimo]?.testo !== testo) elenco.push(annuncio);
        else if (ultimo >= indice) elenco[ultimo] = annuncio;
    }
    // diretta: senza l'annuncio che di solito precede il risultato
    function aggiungi(tappa, diretta = false) {
        // Il primo messaggio e la conferma del server sono la stessa fase di lettura.
        if (tappa?.tipo === 'capita') tappa = { ...tappa, testo: LETTURA };
        if (!tappa?.testo || visti.has(tappa.testo)) return;
        visti.add(tappa.testo);
        if (tappa.tipo === 'concetti' && tappa.concetti?.length) {
            annuncia('concetti', tappa.concetti.length > 1 ? 'Le tue parole chiave' : 'La tua parola chiave');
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
        if (t.annuncio) racconto.attesa(testo);
        else if (tipo === 'concetti' && t.concetti?.length) racconto.concetti(t.concetti);
        else if (tipo === 'candidati' && t.articoli?.length) racconto.candidati(t.articoli);
        else if (tipo === 'candidati') racconto.risposta(testo);
        else if (tipo === 'scelta') racconto.scelta(gruppo.map(s => ({ codice: s.articolo, titolo: s.titolo, nota: s.nota })));
        else if (tipo === 'bozza') racconto.bozza({ effetto: testo, regola: t.regola });
        else racconto.attesa(testo);
        alPasso(CRESCITA[tipo] || tipo === 'bozza' ? tipo : 'ascolto');
        const { lettura } = TEMPI;
        const ingresso = racconto.durataIngresso();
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
            finoA = t + mostra(tappa, gruppo);
            return false;
        }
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
    let aura = null;            // ms dalla comparsa del primo articolo, null finché non c'è
    let inizioChiusura;
    const bevute = [];
    let meta = CRESCITA.inizio, rigidezza = CRESCITA.cresce, pronto = false;
    const racconto = creaRacconto(testo, riduci);
    const coda = creaCoda(racconto, tipo => {
        alPasso?.(tipo);
        // Con più articoli, e poi con la bozza, l'aura resta: il corpo non si ritira durante gli annunci successivi.
        if (aura !== null || !CRESCITA[tipo]) return;
        if (tipo === 'scelta') aura = 0;
        meta = CRESCITA[tipo];
        rigidezza = tipo === 'scelta' ? CRESCITA.riempie : CRESCITA.cresce;
    });

    function fase(nome) {
        if (tondo.dataset.ragionamento !== nome) tondo.dataset.ragionamento = nome;
    }
    const auraCompleta = () => aura >= TEMPI.ritardoBordo + TEMPI.colore;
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

    // La frase confermata esce come ogni testo dell'esperienza. Il pulsante si ritira sul posto (Tessuto.js).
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
    async function inizia({ da = 'conferma', sceltaFinale, bozzaFinale } = {}) {
        testo.replaceChildren();
        fase('bevuta');
        if (!tessuto) tondo.classList.add('senza-seta');
        if (prima.height && disco.height) {
            frase.style.top = (prima.top - disco.top) / disco.height * 100 + '%';
            frase.style.height = prima.height / disco.height * 100 + '%';
            // Stesso corpo e stessa misura della conferma: le righe non devono ricomporsi mentre si raccolgono.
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
            // Il bagliore ha già la misura degli articoli vicini, la tappa che precede la scelta.
            raggio.valore = meta = CRESCITA.candidati;
            luce.stoffa = .6;
            return leggi();
        }
        sciogliFrase();
        // La luce della lettura compare già alla sua misura, per dissolvenza, come ogni elemento nuovo
        // dell'esperienza: dopo l'attesa di transizioni.js, mentre la conferma è già uscita.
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

    // Le tappe si leggono una alla volta mentre il bagliore si allarga.
    function leggi() {
        fase('lettura');
        rigidezza = CRESCITA.cresce;
        return scorri((ms, dt) => {
            raggio.passo(meta, rigidezza, dt);
            avanzaAura(dt);
            const letta = coda.passo(ms - TEMPI.respiro, pronto) && raggio.valore > CRESCITA.piena;
            if (aura !== null) {
                disegna([[0, 0, raggio.valore, 0]], colore, aspettoOnda(profiloOnda(aura)));
                // Se si aspetta il tasto azione l'aura deve essere già intera.
                return letta && auraCompleta();
            }
            disegna([[0, 0, raggio.valore, 0]], colore, aspettoGoccia());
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
        const raggioLettura = raggio.valore;
        const raggioZoom = raggio.passo(1.28, 2.6, TEMPI.congedo / 1000);
        inizioChiusura = performance.now();
        aura ??= 0;             // senza un articolo da leggere il colore entra adesso
        await scorri((ms, dt) => {
            avanzaAura(dt);
            const t = limita(ms / TEMPI.congedo);
            const r = tra(raggioLettura, raggioZoom, sfuma(t));
            if (!articolo) {
                testo.style.opacity = 1 - sfuma(t);
                testo.style.filter = 'blur(' + OTTIMIZZAZIONE.sfocatura * t + 'px)';
                if (t === 1) testo.replaceChildren();
            }
            if (!continua.hidden) continua.style.opacity = 1 - sfuma(t);
            disegna([[0, 0, r, 0]], colore, aspettoOnda(profiloOnda(aura)));
            return t === 1;
        }, inizioChiusura);
    }

    // Il cerchio è la pallina vista da vicinissimo. La camera si allontana: la pallina si stacca dal bordo, entrano le
    // vicine, poi gli articoli, e quando il disegno è intero compaiono le scritte.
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
        const vicino = Math.log(Math.max(1.12, raggio.valore) / mia.raggio);
        const { inizioZoom: inizio, fineZoom: fine } = FINALE;
        const zoom = t => Math.exp(vicino * (1 - t ** inizio) ** fine);
        const zInizio = zoom(0), zRaccordo = zoom(TEMPI.raccordo);
        // Velocità dello zoom al raccordo (-dz/du), in frazioni della corsa del raggio.
        const p = TEMPI.raccordo ** inizio;
        const velocita = zRaccordo * vicino * inizio * fine * p * (1 - p) ** (fine - 1);
        const implosione = creaImplosione(velocita / (zInizio - zRaccordo));
        const finita = await scorri((ms, dt) => {
            avanzaAura(dt);
            const trascorso = ms - inizioTensione();
            if (testo.firstChild) {
                const opacita = opacitaArticolo(trascorso);
                testo.style.opacity = opacita;
                if (opacita === 0) testo.replaceChildren();
            }
            const profilo = profiloOnda(aura, ms, implosione);
            const aspetto = aspettoOnda(profilo);
            const { corsa } = profilo;
            if (!corsa) {
                disegna([[0, 0, raggio.valore, 0]], colore, aspetto);
                return false;
            }
            if (trascorso >= TEMPI.tensione) fase('distanza');
            const t = limita((trascorso - TEMPI.tensione) / TEMPI.distanza);
            const z = t < TEMPI.raccordo ? tra(zInizio, zRaccordo, corsa) : zoom(t);
            const posa = sfuma((t - .22) / .70);                    // quanto la pallina è già al suo posto nel disco
            const sx = mia.x * posa, sy = mia.y * posa;
            const centro = [mia.x - sx / z, mia.y - sy / z];
            const r = mia.raggio * z;
            // Se l'opinione tocca altri articoli, le loro palline compaiono al loro posto per dissolvenza,
            // senza fili, mentre questa raggiunge il suo.
            if (altri.length) panorama.affiora(id, mia.codice, sfuma((t - TEMPI.raccordo) / TEMPI.divisione));
            // liquida mentre si stacca, rotonda quando arriva
            const fluida = Math.sin(Math.PI * limita((t - .04) / .62)) ** .8;
            aspetto.forma[1] = aspetto.forma[1] * (1 - sfuma(t / .2)) + .095 * fluida * (1 - sfuma((t - .55) / .3));
            const tinta = corsa < 1 ? colore.map((c, i) => tra(c, mia.colore[i], sfuma(corsa))) : mia.colore;
            disegna([[sx, sy, r, 0]], tinta, aspetto);
            luce.apertura = 0;
            panorama.guida({ z, centro, scritte: sfuma((2.1 - z) / 1.0) });
            tondo.style.transform = 'scale(' + tra(scalaDisco, 1, sfuma((t - .5) / .5)) + ')';
            return t === 1;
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
