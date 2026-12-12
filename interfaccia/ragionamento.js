// Dalla conferma alla panoramica c'è un oggetto solo: l'opinione. All'inizio è il pulsante "Conferma", una goccia di seta.
// Va al centro, beve la frase e si apre in luce: un gradiente che si allarga a ogni passo del ragionamento, finché
// l'associazione è completa e riempie tutto il cerchio. Poi la luce prende colore, e il cerchio è la pallina: la scena si
// allontana e si scopre che è una fra tante.
// Tutti i tempi sono in millisecondi, le misure in raggi del disco.
import { componi } from './transizioni.js';
import { ASPETTO, creaMolla, creaScena, limita, mescola, sfuma, tra } from './regia.js';

export const TEMPI = {
    bevuta: 900,             // la goccia va al centro e la frase ci entra
    respiro: 200,            // tra la frase bevuta e il primo messaggio
    lettura: { capita: 1150, concetti: 1500, candidati: 1500, scelta: 2400, altro: 1400, parola: 90, massimo: 3400 },
    congedo: 420,            // i testi si sciolgono quando l'associazione è stata letta
    colore: 1350,            // la luce prende il colore dell'opinione
    distanza: 3900,          // l'allontanamento
    posa: 900
};
// Fin dove arriva la luce a ogni passo. Il bordo è sfumato: per coprire tutto il disco deve andare ben oltre 1.
const CRESCITA = { inizio: .17, ascolto: .52, capita: .62, concetti: .78, candidati: .96, scelta: 1.62 };
const PIENA = 1.42;
const MOLLA = { cresce: 2.7, riempie: 1.9 };        // rad/s: sempre distesa, la luce si allarga e non scatta
// parte piano, corre presto e rallenta molto prima di arrivare: è la curva di chi si allontana guardando
const allontana = t => 1 - (1 - limita(t) ** 1.6) ** 2.6;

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
    return {
        attesa(testo) { cambia(togli => passo(togli, testo)); },
        concetti(elenco) {
            cambia(togli => {
                passo(togli, elenco.length > 1 ? 'Le tue parole chiave' : 'La tua parola chiave');
                const riga = crea('rag-concetti');
                elenco.forEach(c => { const s = document.createElement('span'); s.textContent = c; riga.append(s); });
            });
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
            });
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
            }, { ritardo: partenza ? 420 : 0 });
            if (riduci || !partenza) return;
            numero.getAnimations().forEach(a => a.cancel());
            const r = numero.getBoundingClientRect();
            const scala = partenza.height / r.height;
            numero.animate([{
                transform: 'translate(' + (partenza.left + partenza.width / 2 - r.left - r.width / 2) + 'px, ' + (partenza.top + partenza.height / 2 - r.top - r.height / 2) + 'px) scale(' + scala + ')'
            }, { transform: 'none' }], { duration: 1050, easing: 'cubic-bezier(.3, 0, .1, 1)' });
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
        const parole = tipo === 'scelta' ? (nota || '').split(/\s+/).length : 0;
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
    const raggio = creaMolla(partenza[0][2]);
    const bevute = [];
    let meta = CRESCITA.inizio, rigidezza = MOLLA.cresce, pronto = false;
    const racconto = creaRacconto(testo, riduci);
    const coda = creaCoda(racconto, tipo => {
        meta = CRESCITA[tipo];
        rigidezza = tipo === 'scelta' ? MOLLA.riempie : MOLLA.cresce;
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
        tela.style.setProperty('--bagliore', 76 * aspetto.forma[3] + '%');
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

    async function inizia() {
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
        rigidezza = MOLLA.cresce;
        return scorri((ms, dt) => {
            raggio.passo(meta, rigidezza, dt);
            // la goccia si apre: il bordo si scioglie, le pieghe si distendono, il colore diventa luce
            const aperta = sfuma((raggio.valore - CRESCITA.inizio) / .24);
            const aspetto = mescola(ASPETTO.materia, ASPETTO.luce, aperta);
            aspetto.tinta = tra(2, ASPETTO.luce.tinta, sfuma(aperta * 2.2));
            disegna([[0, 0, raggio.valore, 0]], colore, aspetto);
            return coda.passo(ms - TEMPI.respiro, pronto) && raggio.valore > PIENA;
        });
    }

    // L'associazione è stata letta: i testi si sciolgono e la luce prende il colore dell'opinione.
    async function sfumaLettura() {
        if (riduci) return;
        const continua = tondo.querySelector('#btnContinua');
        await scorri((ms, dt) => {
            raggio.passo(1.28, 2.6, dt);      // la misura da cui partirà l'allontanamento
            const t = limita(ms / TEMPI.congedo);
            testo.style.opacity = 1 - sfuma(t);
            testo.style.filter = 'blur(' + 6 * t + 'px)';
            if (!continua.hidden) continua.style.opacity = 1 - sfuma(t);
            disegna([[0, 0, raggio.valore, 0]], colore, mescola(ASPETTO.luce, ASPETTO.perla, sfuma((ms - TEMPI.congedo * .4) / TEMPI.colore)));
            // sparite le righe si spengono anche le loro luci, e il centro prende colore insieme al resto
            if (t === 1 && testo.firstChild) testo.replaceChildren();
            return ms >= TEMPI.congedo * .4 + TEMPI.colore;
        });
    }

    // Il cerchio è la pallina vista da vicinissimo. La camera si allontana: la pallina si stacca dal bordo, entrano le
    // vicine, poi gli articoli, e quando il disegno è intero compaiono le scritte.
    // id: l'opinione nella panoramica; scalaDisco: il disco della panoramica è un po' più piccolo di questo
    async function diventa(id, scalaDisco) {
        if (riduci || scena.annullata) return;
        const posti = panorama.posti(id);
        if (!posti.length) return;
        fase('distanza');
        panorama.nascondi(id);
        tessuto?.posa();        // il fondo è coperto: il velo della panoramica può essere già al suo posto
        const [mia, ...altri] = posti.slice(0, 3);
        const vicino = Math.log(Math.max(1.12, raggio.valore) / mia.raggio), dopo = [];
        for (const altro of altri) dopo.push({ ...altro, filo: panorama.filo(mia.angolo, altro.angolo) });
        const finita = await scorri(ms => {
            const t = limita(ms / TEMPI.distanza);
            const z = Math.exp(vicino * (1 - allontana(t)));
            const posa = sfuma((t - .22) / .70);                    // quanto la pallina è già al suo posto nel disco
            const sx = mia.x * posa, sy = mia.y * posa;
            const centro = [mia.x - sx / z, mia.y - sy / z];
            const r = mia.raggio * z;
            const gocce = [[sx, sy, r, 0]];
            // Se l'opinione tocca altri articoli la goccia si divide, come una cellula: ogni parte va al suo posto e il
            // collo tra loro si assottiglia fino a diventare il filo che nel disegno unisce i due articoli.
            const divide = sfuma((t - .36) / .50), collo = Math.max(.001, r * .86 * (1 - divide) ** 2.6);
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
            disegna(tessuto ? gocce : [gocce[0]], mia.colore, aspetto);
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
