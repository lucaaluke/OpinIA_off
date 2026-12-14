// Dalla conferma alla panoramica c'è un oggetto solo: l'opinione. All'inizio è il pulsante "Conferma", una goccia di seta.
// Va al centro, beve la frase e si apre in luce: un gradiente che si allarga a ogni passo del ragionamento, finché
// l'associazione è completa e riempie tutto il cerchio. Poi la luce prende colore, e il cerchio è la pallina: la scena si
// allontana e si scopre che è una fra tante.
// Tutti i tempi sono in millisecondi, le misure in raggi del disco.
import { componi } from './transizioni.js';
import { ASPETTO, creaMolla, creaScena, limita, mescola, sfuma, tra } from './regia.js';
import { MOVIMENTO } from './movimento.js';

export const LETTURA = 'Leggo la tua opinione...';
export const RICERCA = 'Cerco il tuo articolo';
export const NUOVO_DIRITTO = 'Sto scrivendo un nuovo diritto…';
export const TEMPI = MOVIMENTO.tempi;
const { crescita: CRESCITA, finale: FINALE } = MOVIMENTO;
const EASING = {
    numero: 'cubic-bezier(.3, 0, .1, 1)',
    // La seta guadagna contrasto mentre la fascia si stringe. Anticipiamo
    // appena il colore, con velocità nulla ai due estremi della dissolvenza.
    accumulo: t => sfuma(t) + (2 - t) * (t * (1 - t)) ** 2,
    bordo: t => t * t,
    anticipoTrazione: .65,     // quota della comparsa del colore in cui si comincia a tirare la seta
    scatto: t => sfuma(Math.expm1(FINALE.esponente * t) / Math.expm1(FINALE.esponente)),
    rilascio: t => sfuma((t - .52) / .28)
};

// Il tempo passa gradualmente dal bordo alla trazione. L'integrale di sfuma
// raccorda velocità e accelerazione senza spostare la fine della tensione.
function tempoTrazione(ms, margine) {
    if (ms <= -margine) return 0;
    if (ms >= margine) return ms;
    const u = (ms + margine) / (2 * margine);
    return margine * u ** 3 * (2 - u);
}

// ms dall'inizio del congedo. Prima di conoscere la posizione sul grafico
// può avanzare solo il bordo. Poi il tempo si ripartisce tra bordo e trazione.
export function profiloOnda(ms, implosione) {
    const trascorso = ms - TEMPI.ritardoBordo;
    const disponibile = TEMPI.ritardoBordo + TEMPI.colore - TEMPI.congedo;
    const margine = Math.min(EASING.anticipoTrazione * TEMPI.colore, disponibile, TEMPI.tensione);
    const trazione = implosione ? tempoTrazione(trascorso - TEMPI.colore, margine) : 0;
    const corsa = trazione > 0 ? implosione(trazione) : 0;
    const carica = EASING.accumulo(limita(trascorso / TEMPI.colore));
    const bordo = EASING.bordo(limita((trascorso - trazione) / TEMPI.colore));
    const fronte = tra(tra(1.02, FINALE.bordo, bordo), -.38, corsa);
    return { carica, fronte, corsa };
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
    function cambia(scrivi, { conservaPasso = false, ...opzioni } = {}) {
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
        }, { ...opzioni, inSequenza: true });
    }
    return {
        durataIngresso() {
            if (riduci) return 0;
            // Comprende anche lo scorrimento delle righe e il volo del numero scelto.
            const durate = contenitore.getAnimations({ subtree: true }).map(a => a.effect.getComputedTiming().endTime);
            return Math.max(0, ...durate.filter(Number.isFinite));
        },
        attesa(testo) { cambia(() => crea('rag-passo', testo)); },
        risposta(testo) { cambia(() => crea('rag-risposta', testo), ingresso); },
        concetti(elenco) {
            cambia(() => {
                const riga = crea('rag-concetti');
                elenco.forEach(c => { const s = document.createElement('span'); s.textContent = c; riga.append(s); });
            }, ingresso);
        },
        candidati(elenco) {
            cambia(() => {
                const riga = crea('rag-candidati');
                for (const { codice } of elenco) {
                    const s = document.createElement('strong');
                    s.dataset.codice = codice;
                    s.textContent = 'Art. ' + codice;
                    riga.append(s);
                }
            }, ingresso);
        },
        scelta({ codice, titolo, nota }) {
            const scelto = Array.from(contenitore.querySelectorAll('.rag-candidati [data-codice]'))
                .find(n => n.dataset.codice === String(codice));
            const partenza = scelto?.getBoundingClientRect();
            const { fontSize, fontWeight, color } = scelto ? getComputedStyle(scelto) : {};
            if (scelto && !riduci) {
                // Lo stesso numero passa al centro. Il suo posto resta occupato mentre gli altri sfumano.
                const spazio = document.createElement('span');
                spazio.style.width = partenza.width + 'px';
                spazio.style.height = partenza.height + 'px';
                scelto.replaceWith(spazio);
            }
            cambia(() => {
                const blocco = document.createElement('div');
                blocco.className = 'rag-scelta';
                const riga = (tag, contenuto, n = document.createElement(tag)) => {
                    n.dataset.pezzo = '';
                    if (n !== scelto) n.textContent = contenuto;
                    blocco.append(n);
                };
                riga('strong', codice ? 'Art. ' + codice : 'Un nuovo diritto', scelto);
                if (titolo) riga('span', titolo);
                if (nota) riga('small', nota);
                contenitore.append(blocco);
            }, { ...ingresso, conservaPasso: !codice });
            if (riduci || !scelto) return;
            scelto.getAnimations().forEach(a => a.cancel());
            const r = scelto.getBoundingClientRect();
            const dx = partenza.left + partenza.width / 2 - r.left - r.width / 2;
            const dy = partenza.top + partenza.height / 2 - r.top - r.height / 2;
            const scala = parseFloat(fontSize) / parseFloat(getComputedStyle(scelto).fontSize);
            scelto.animate([
                { color, fontWeight, transform: `translate(${dx}px, ${dy}px) scale(${scala})` },
                { transform: 'none' }
            ], { duration: TEMPI.numero, easing: EASING.numero });
        }
    };
}

// Le tappe arrivano dal server in più letture dello stesso elenco. Ognuna resta il tempo di leggerla, poi tocca alla
// prossima; i messaggi generici si saltano se dopo c'è già qualcosa di concreto.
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
    function aggiungi(tappa) {
        // Il primo messaggio e la conferma del server sono la stessa fase di lettura.
        if (tappa?.tipo === 'capita') tappa = { ...tappa, testo: LETTURA };
        if (!tappa?.testo || visti.has(tappa.testo)) return;
        visti.add(tappa.testo);
        if (tappa.tipo === 'concetti' && tappa.concetti?.length) {
            annuncia('concetti', tappa.concetti.length > 1 ? 'Le tue parole chiave' : 'La tua parola chiave');
        }
        if (tappa.tipo === 'candidati') annuncia('candidati', RICERCA);
        if (tappa.tipo === 'scelta') {
            const prima = elenco.at(-1);
            if (!tappa.articolo) annuncia('candidati', NUOVO_DIRITTO);
            else if (prima?.tipo !== 'candidati' && !prima?.articolo) annuncia('candidati', RICERCA);
        }
        elenco.push(tappa);
    }
    function mostra(t) {
        const { tipo, testo, nota } = t;
        if (t.annuncio) racconto.attesa(testo);
        else if (tipo === 'concetti' && t.concetti?.length) racconto.concetti(t.concetti);
        else if (tipo === 'candidati' && t.articoli?.length) racconto.candidati(t.articoli);
        else if (tipo === 'candidati') racconto.risposta(testo);
        else if (tipo === 'scelta') racconto.scelta({ codice: t.articolo, titolo: t.titolo, nota });
        else racconto.attesa(testo);
        alPasso(CRESCITA[tipo] ? tipo : 'ascolto');
        const { lettura } = TEMPI;
        const ingresso = racconto.durataIngresso();
        if (t.annuncio) return Math.max(lettura.altro, ingresso + TEMPI.ritardoTitolo);
        let risultato = '';
        if (tipo === 'concetti') risultato = t.concetti?.join(' ');
        if (tipo === 'scelta') risultato = [t.titolo, nota].filter(Boolean).join(' ');
        const parole = risultato?.match(/\S+/g)?.length ?? 0;
        const sosta = Math.min(lettura.massimo, (lettura[tipo] ?? lettura.altro) + parole * lettura.parola);
        return ingresso + sosta;
    }
    return {
        aggiungi,
        // vero quando tutto è stato letto
        passo(t, completo) {
            if (t < finoA) return false;
            if (indice >= elenco.length) return completo;
            while (elenco[indice].passa && indice < elenco.length - 1) indice++;
            finoA = t + mostra(elenco[indice++]);
            return false;
        }
    };
}

// ---------------------------------------------------------------- la scena
// pulsante: l'id del pulsante da cui nasce l'opinione; colore: quello del momento in cui arriva, lo stesso che avrà
// la sua pallina nella panoramica
export function creaRagionamento({ tondo, tessuto, riduci, parole = [], panorama, pulsante, colore }) {
    const tela = document.getElementById('tessuto');      // appena chiuso l'accesso può essere ancora nel suo disco
    const frase = tondo.querySelector('#tondoFrase');
    const testo = tondo.querySelector('#tondoElabora');
    const disco = tondo.getBoundingClientRect();
    const prima = frase.getBoundingClientRect();
    const scroll = frase.scrollTop;
    const nata = tessuto?.prendi(pulsante) ?? null;
    const partenza = nata?.gocce.map(([x, y, r]) => [x, y, r]) ?? [[0, 0, .01], [0, 0, .01]];
    const coloreNata = nata?.tinta ?? colore;
    const scena = creaScena(tessuto), { luce, scorri } = scena;
    // Peso del gradiente, raggio del fronte e avanzamento del risucchio.
    const onda = [0, 0, 0];
    luce.onda = onda;
    const raggio = creaMolla(partenza[0][2]);
    let inizioColore;
    const bevute = [];
    let meta = CRESCITA.inizio, rigidezza = CRESCITA.cresce, pronto = false;
    const racconto = creaRacconto(testo, riduci);
    const coda = creaCoda(racconto, tipo => {
        meta = CRESCITA[tipo];
        rigidezza = tipo === 'scelta' ? CRESCITA.riempie : CRESCITA.cresce;
    });

    function fase(nome) {
        if (tondo.dataset.ragionamento !== nome) tondo.dataset.ragionamento = nome;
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

    // La goccia del pulsante va al centro e la frase ci entra: tutte le parole si avvicinano nella stessa proporzione,
    // rimpicciolendo, così non si scontrano.
    function beviFrase() {
        const cx = disco.left + disco.width / 2, cy = disco.top + disco.height / 2;
        for (const nodo of parole) {
            const r = nodo.getBoundingClientRect();
            const dx = cx - r.left - r.width / 2, dy = cy - r.top - r.height / 2;
            bevute.push(nodo.animate([
                { opacity: 1, transform: 'none' },
                { opacity: 1, offset: .35 },
                { opacity: 0, transform: 'translate(' + dx * .72 + 'px, ' + dy * .72 + 'px) scale(.3)' }
            ], { duration: TEMPI.bevuta * .82, easing: 'cubic-bezier(.55, 0, .7, .4)', fill: 'both' }));
        }
    }

    async function inizia({ dalFinale = false, sceltaFinale } = {}) {
        testo.replaceChildren();
        fase('bevuta');
        if (!tessuto) tondo.classList.add('senza-seta');
        if (prima.height && disco.height) {
            frase.style.top = (prima.top - disco.top) / disco.height * 100 + '%';
            frase.style.height = prima.height / disco.height * 100 + '%';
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
        // Il banco riparte dalla scelta già leggibile, senza animarne l'ingresso.
        if (dalFinale) {
            raggio.valore = CRESCITA.scelta;
            fase('lettura');
            if (sceltaFinale) {
                const { articolo, titolo, nota } = sceltaFinale;
                creaRacconto(testo, true).scelta({ codice: articolo, titolo, nota });
            }
            disegna([[0, 0, raggio.valore, 0]], colore, aspettoOnda(profiloOnda(0)));
            return true;
        }
        beviFrase();
        await scorri(ms => {
            const t = sfuma(ms / TEMPI.bevuta);
            raggio.valore = tra(partenza[0][2], CRESCITA.inizio, sfuma((t - .35) / .65));
            // la pillola si raccoglie in una goccia mentre va al centro; resta opaca (tinta 2) finché non si apre
            disegna(partenza.map(([x, y], i) => [tra(x, 0, t), tra(y, 0, t) + .05 * Math.sin(Math.PI * t) * (y < 0 ? 1 : -1), raggio.valore, i ? 1 : 0]),
                colore.map((c, i) => tra(coloreNata[i], c, t)), { ...ASPETTO.materia, tinta: 2 });
            luce.stoffa = .6 * t;
            return ms >= TEMPI.bevuta;
        });
        if (scena.annullata) return false;
        fase('lettura');
        meta = CRESCITA.ascolto;
        rigidezza = CRESCITA.cresce;
        return scorri((ms, dt) => {
            raggio.passo(meta, rigidezza, dt);
            // la goccia si apre: il bordo si scioglie, le pieghe si distendono, il colore diventa luce
            const aperta = sfuma((raggio.valore - CRESCITA.inizio) / .24);
            const aspetto = mescola(ASPETTO.materia, ASPETTO.luce, aperta);
            aspetto.tinta = tra(2, ASPETTO.luce.tinta, sfuma(aperta * 2.2));
            disegna([[0, 0, raggio.valore, 0]], colore, aspetto);
            return coda.passo(ms - TEMPI.respiro, pronto) && raggio.valore > CRESCITA.piena;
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
    // dell'ultima scelta fino al risucchio, anche quando il titolo va a capo.
    async function sfumaLettura() {
        if (riduci) return;
        fase('accumulo');
        const articolo = testo.querySelector('.rag-scelta');
        if (articolo) {
            const { width, fontSize } = getComputedStyle(testo);
            testo.style.width = width;
            testo.style.setProperty('--corpo-lettura', fontSize);
        }
        const continua = tondo.querySelector('#btnContinua');
        // Arriviamo alla misura di partenza dello zoom senza fermare di colpo la molla.
        const raggioLettura = raggio.valore;
        const raggioZoom = raggio.passo(1.28, 2.6, TEMPI.congedo / 1000);
        inizioColore = performance.now();
        await scorri(ms => {
            const t = limita(ms / TEMPI.congedo);
            const r = tra(raggioLettura, raggioZoom, sfuma(t));
            if (!articolo) {
                testo.style.opacity = 1 - sfuma(t);
                testo.style.filter = 'blur(' + 6 * t + 'px)';
                if (t === 1) testo.replaceChildren();
            }
            if (!continua.hidden) continua.style.opacity = 1 - sfuma(t);
            const profilo = profiloOnda(ms);
            disegna([[0, 0, r, 0]], colore, aspettoOnda(profilo));
            return t === 1;
        }, inizioColore);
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
        const inizioTensione = TEMPI.ritardoBordo + TEMPI.colore;
        // Compensazione fissa del ridimensionamento del disco. Il testo non segue lo zoom.
        if (testo.firstChild) testo.style.transform = 'translate(-50%, -50%) scale(' + 1 / scalaDisco + ')';
        const [mia, ...altri] = posti.slice(0, 3);
        const vicino = Math.log(Math.max(1.12, raggio.valore) / mia.raggio), dopo = [];
        const { inizioZoom: inizio, fineZoom: fine } = FINALE;
        const zoom = t => Math.exp(vicino * (1 - t ** inizio) ** fine);
        const zInizio = zoom(0), zRaccordo = zoom(TEMPI.raccordo);
        // Velocità dello zoom al raccordo (-dz/du), in frazioni della corsa del raggio.
        const p = TEMPI.raccordo ** inizio;
        const velocita = zRaccordo * vicino * inizio * fine * p * (1 - p) ** (fine - 1);
        const implosione = creaImplosione(velocita / (zInizio - zRaccordo));
        for (const altro of altri) dopo.push({ ...altro, filo: panorama.filo(mia.angolo, altro.angolo) });
        const finita = await scorri(ms => {
            const trascorso = ms - inizioTensione;
            if (testo.firstChild) {
                const opacita = opacitaArticolo(trascorso);
                testo.style.opacity = opacita;
                if (opacita === 0) testo.replaceChildren();
            }
            const profilo = profiloOnda(ms, implosione);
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
            const gocce = [[sx, sy, r, 0]];
            // Se l'opinione tocca altri articoli la goccia si divide, come una cellula: ogni parte va al suo posto e il
            // collo tra loro si assottiglia fino a diventare il filo che nel disegno unisce i due articoli.
            // Con più articoli i colli nascono sovrapposti, dello stesso raggio:
            // un collo già stretto altererebbe di colpo il raggio medio nello shader.
            const divide = sfuma((t - TEMPI.raccordo) / TEMPI.divisione);
            const collo = Math.max(.001, r * tra(1, .86, sfuma(corsa)) * (1 - divide) ** 2.6);
            for (const { x, y, raggio: suo, filo } of dopo) {
                const vista = ([a, b]) => [(a - centro[0]) * z, (b - centro[1]) * z];
                const verso = ([a, b]) => [tra(sx, a, divide), tra(sy, b, divide)];
                const fine = verso(vista([x, y]));
                gocce.push([...fine, tra(r, suo * z, divide), 0], [sx, sy, collo, 0]);
                for (let k = 2; k <= 26; k += 3) gocce.push([...verso(vista(filo[k])), collo, 1]);
                gocce.push([...fine, collo, 1]);
            }
            // liquida mentre si stacca, rotonda quando arriva
            const fluida = Math.sin(Math.PI * limita((t - .04) / .62)) ** .8;
            aspetto.forma[1] = aspetto.forma[1] * (1 - sfuma(t / .2)) + .095 * fluida * (1 - sfuma((t - .55) / .3));
            const tinta = corsa < 1 ? colore.map((c, i) => tra(c, mia.colore[i], sfuma(corsa))) : mia.colore;
            disegna(tessuto ? gocce : [gocce[0]], tinta, aspetto);
            luce.apertura = 0;
            panorama.guida({ z, centro, scritte: sfuma((2.1 - z) / 1.0) });
            tondo.style.transform = 'scale(' + tra(scalaDisco, 1, sfuma((t - .5) / .5)) + ')';
            return t === 1;
        }, inizioColore);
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
        panorama.tendi(id);
        panorama.mostra(true);
        await scena.aspetta(TEMPI.posa);
    }

    function chiudi() {
        scena.annulla();
        panorama.nascondi(null);
        panorama.guida(null);
        tessuto?.guidaLuce(null);
        for (const animazione of bevute) animazione.cancel();
        frase.style.top = frase.style.height = frase.style.opacity = '';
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
