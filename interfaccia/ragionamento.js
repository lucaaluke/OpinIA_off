// Dalla conferma alla panoramica c'è un oggetto solo: l'opinione. All'inizio è il pulsante "Conferma", una goccia di seta.
// Va al centro, beve la frase e si apre in luce: un gradiente che si allarga a ogni passo del ragionamento, finché
// l'associazione è completa e riempie tutto il cerchio. Poi la luce prende colore, e il cerchio è la pallina: la scena si
// allontana e si scopre che è una fra tante.
// Tutti i tempi sono in millisecondi, le misure in raggi del disco.
import { componi } from './transizioni.js';
import { ASPETTO, creaMolla, creaScena, limita, mescola, sfuma, tra } from './regia.js';
import { MOVIMENTO } from './movimento.js';

export const TEMPI = MOVIMENTO.tempi;
const { crescita: CRESCITA, finale: FINALE } = MOVIMENTO;
const EASING = {
    numero: 'cubic-bezier(.3, 0, .1, 1)',
    accumulo: t => 1 - (1 - sfuma(t)) ** 2,
    bordo: t => tra(sfuma(t), t ** 2, .09),
    scatto: t => sfuma(Math.expm1(FINALE.esponente * t) / Math.expm1(FINALE.esponente)),
    rilascio: t => sfuma((t - .52) / .28)
};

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
    const parabola = v >= 0 && k >= 0;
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
// Le righe del ragionamento si sommano: le parole chiave restano in vista mentre si cercano gli articoli, e l'articolo
// scelto nasce dal suo numero tra i candidati. Alla fine si legge l'associazione intera.
function creaRacconto(contenitore, riduci) {
    const crea = (classe, testo, padre) => {
        const n = document.createElement('p');
        n.className = classe;
        n.dataset.pezzo = '';
        if (testo) n.textContent = testo;
        (padre ?? contenitore).append(n);
        return n;
    };
    const trova = (classe) => contenitore.querySelector('.' + classe + ':not([data-via])');
    const passo = (togli, testo, prima) => {
        const vecchio = trova('rag-passo');
        if (vecchio?.textContent === testo) return;
        if (vecchio) togli(vecchio);
        const nuovo = crea('rag-passo', testo);
        if (prima) contenitore.insertBefore(nuovo, prima);
    };
    const cambia = (muta, opzioni) => componi(contenitore, riduci, muta, opzioni);
    const ingresso = { entra: TEMPI.ingresso };
    return {
        attesa(testo) { cambia(togli => passo(togli, testo)); },
        concetti(elenco) {
            cambia(togli => {
                passo(togli, elenco.length > 1 ? 'Le tue parole chiave' : 'La tua parola chiave');
                const riga = crea('rag-concetti');
                elenco.forEach(c => { const s = document.createElement('span'); s.textContent = c; riga.append(s); });
            }, ingresso);
        },
        candidati(elenco) {
            cambia(togli => {
                const concetti = trova('rag-concetti');
                passo(togli, 'Dove sta nella Costituzione?');
                if (concetti) contenitore.insertBefore(concetti, trova('rag-passo'));
                const riga = crea('rag-candidati');
                for (const { codice } of elenco) {
                    const s = document.createElement('span');
                    s.dataset.codice = codice;
                    s.textContent = 'art. ' + codice;
                    riga.append(s);
                }
            }, ingresso);
        },
        scelta({ codice, titolo, nota }) {
            const partenza = trova('rag-candidati')?.querySelector('[data-codice="' + codice + '"]')?.getBoundingClientRect();
            let numero;
            cambia(togli => {
                const altre = contenitore.querySelectorAll('.rag-scelta');
                for (const classe of ['rag-passo', 'rag-candidati']) { const n = trova(classe); if (n) togli(n); }
                contenitore.classList.toggle('piu-scelte', altre.length > 0);
                const blocco = document.createElement('div');
                blocco.className = 'rag-scelta';
                const riga = (tag, contenuto) => {
                    const n = document.createElement(tag);
                    n.dataset.pezzo = '';
                    n.textContent = contenuto;
                    blocco.append(n);
                    return n;
                };
                numero = riga('strong', codice ? 'Art. ' + codice : 'Un nuovo diritto');
                riga('span', titolo || '');
                if (nota) riga('small', nota);
                contenitore.append(blocco);
            }, { ...ingresso, ritardo: partenza ? TEMPI.ritardoTitolo : 0 });
            if (riduci || !partenza) return;
            numero.getAnimations().forEach(a => a.cancel());
            const r = numero.getBoundingClientRect();
            const scala = partenza.height / r.height;
            numero.animate([{
                transform: 'translate(' + (partenza.left + partenza.width / 2 - r.left - r.width / 2) + 'px, ' + (partenza.top + partenza.height / 2 - r.top - r.height / 2) + 'px) scale(' + scala + ')'
            }, { transform: 'none' }], { duration: TEMPI.numero, easing: EASING.numero });
        }
    };
}

// Le tappe arrivano dal server in più letture dello stesso elenco. Ognuna resta il tempo di leggerla, poi tocca alla
// prossima; i messaggi generici si saltano se dopo c'è già qualcosa di concreto.
function creaCoda(racconto, alPasso) {
    const elenco = [], visti = new Set();
    let indice = 0, finoA = 0;
    function aggiungi(tappa) {
        if (!tappa?.testo || visti.has(tappa.testo)) return;
        visti.add(tappa.testo);
        elenco.push(tappa);
    }
    function mostra(t) {
        const { tipo, testo, nota } = t;
        if (tipo === 'concetti' && t.concetti?.length) racconto.concetti(t.concetti);
        else if (tipo === 'candidati' && t.articoli?.length) racconto.candidati(t.articoli);
        else if (tipo === 'scelta') racconto.scelta({ codice: t.articolo, titolo: t.titolo ?? testo, nota });
        else racconto.attesa(tipo === 'capita' ? 'La tua opinione è chiara' : testo);
        alPasso(CRESCITA[tipo] ? tipo : 'ascolto');
        const { lettura } = TEMPI;
        const parole = tipo === 'scelta' && nota ? nota.trim().split(/\s+/).length : 0;
        return Math.min(lettura.massimo, (lettura[tipo] ?? lettura.altro) + parole * lettura.parola);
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
        const bianco = tra(.76 * aspetto.forma[3], Math.max(0, onda[1] - .12), onda[0]);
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

    async function inizia({ dalFinale = false } = {}) {
        testo.replaceChildren();
        testo.classList.remove('piu-scelte');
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
        // Il banco può ripartire dalla luce già aperta, senza riprodurre le tappe.
        if (dalFinale) {
            raggio.valore = CRESCITA.scelta;
            fase('lettura');
            colora(0);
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

    // Il fronte chiaro e la torsione della seta avanzano insieme, anche
    // durante la tensione che precede il movimento del disco.
    function attira(bordo, corsa) {
        onda[1] = tra(bordo, -.38, corsa);
        onda[2] = corsa;
    }

    function colora(ms) {
        const tempo = limita((ms - TEMPI.ritardoBordo) / TEMPI.colore);
        const carica = EASING.accumulo(tempo);
        onda[0] = carica;
        attira(tra(1.06, FINALE.bordo, EASING.bordo(tempo)), 0);
        luce.stoffa = .6 * (1 - carica);
        luce.moto = tra(1, .07, carica);
        const aspetto = mescola(ASPETTO.luce, ASPETTO.perla, carica);
        aspetto.forma[3] = ASPETTO.luce.forma[3];
        disegna([[0, 0, raggio.valore, 0]], colore, aspetto);
    }

    // Appena il testo è sparito, la pagina può preparare il grafico e
    // ridimensionare la tela sotto il bianco, prima che la seta si tenda.
    async function sfumaLettura() {
        if (riduci) return;
        fase('accumulo');
        const continua = tondo.querySelector('#btnContinua');
        await scorri((ms, dt) => {
            raggio.passo(1.28, 2.6, dt);
            const t = limita(ms / TEMPI.congedo);
            testo.style.opacity = 1 - sfuma(t);
            testo.style.filter = 'blur(' + 6 * t + 'px)';
            if (!continua.hidden) continua.style.opacity = 1 - sfuma(t);
            colora(Math.min(ms, TEMPI.congedo));
            if (t === 1 && testo.firstChild) testo.replaceChildren();
            return t === 1;
        });
    }

    // Il cerchio è la pallina vista da vicinissimo. La camera si allontana: la pallina si stacca dal bordo, entrano le
    // vicine, poi gli articoli, e quando il disegno è intero compaiono le scritte.
    // id: l'opinione nella panoramica; scalaDisco: il disco della panoramica è un po' più piccolo di questo
    async function diventa(id, scalaDisco) {
        if (riduci || scena.annullata) return;
        const posti = panorama.posti(id);
        if (!posti.length) return;
        panorama.nascondi(id);
        const inizioTensione = TEMPI.ritardoBordo + TEMPI.colore - TEMPI.congedo;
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
            if (ms < inizioTensione) {
                colora(ms + TEMPI.congedo);
                return false;
            }
            const trascorso = ms - inizioTensione;
            if (trascorso >= TEMPI.tensione) fase('distanza');
            const t = limita((trascorso - TEMPI.tensione) / TEMPI.distanza);
            // Stesso orologio e stessa corsa per il fronte, la torsione e il raggio.
            const corsa = implosione(trascorso);
            const z = t < TEMPI.raccordo ? tra(zInizio, zRaccordo, corsa) : zoom(t);
            const impulso = limita((corsa - FINALE.attrazione) / (1 - FINALE.attrazione));
            onda[0] = 1 - EASING.rilascio(impulso);
            attira(FINALE.bordo, corsa);
            luce.moto = tra(.07, 1, sfuma(corsa));
            const posa = sfuma((t - .22) / .70);                    // quanto la pallina è già al suo posto nel disco
            const sx = mia.x * posa, sy = mia.y * posa;
            const centro = [mia.x - sx / z, mia.y - sy / z];
            const r = mia.raggio * z;
            const gocce = [[sx, sy, r, 0]];
            // Se l'opinione tocca altri articoli la goccia si divide, come una cellula: ogni parte va al suo posto e il
            // collo tra loro si assottiglia fino a diventare il filo che nel disegno unisce i due articoli.
            const divide = sfuma((t - TEMPI.raccordo) / TEMPI.divisione), collo = Math.max(.001, r * .86 * (1 - divide) ** 2.6);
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
            const aspetto = mescola(ASPETTO.perla, ASPETTO.perla, 0);
            aspetto.forma[1] = ASPETTO.perla.forma[1] * (1 - sfuma(t / .2)) + .095 * fluida * (1 - sfuma((t - .55) / .3));
            const tinta = corsa < 1 ? colore.map((c, i) => tra(c, mia.colore[i], sfuma(corsa))) : mia.colore;
            disegna(tessuto ? gocce : [gocce[0]], tinta, aspetto);
            luce.apertura = 0;
            luce.stoffa = 0;
            panorama.guida({ z, centro, scritte: sfuma((2.1 - z) / 1.0) });
            tondo.style.transform = 'scale(' + tra(scalaDisco, 1, sfuma((t - .5) / .5)) + ')';
            return t === 1;
        });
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
        testo.style.opacity = testo.style.filter = tela.style.transform = tela.style.opacity = tondo.style.transform = '';
        tela.style.removeProperty('--bagliore');
        tondo.classList.remove('senza-seta');
        delete tondo.dataset.ragionamento;
        testo.replaceChildren();
        testo.classList.remove('piu-scelte');
    }
    return { inizia, aggiungi: coda.aggiungi, completa() { pronto = true; }, sfumaLettura, diventa, chiudi };
}
