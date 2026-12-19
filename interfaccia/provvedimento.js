// Il provvedimento: il racconto dell'opinione, al contrario. Là una voce diventava una pallina; qui le palline
// dell'articolo che ha vinto tornano al centro, si fondono in una luce sola e diventano un testo.
//   vince      la panoramica tiene acceso solo l'articolo più discusso
//   raccolta   le sue palline vanno al centro e si uniscono
//   stesura    le voci si leggono una alla volta, e a ognuna la luce cresce un poco
//   proposta   la luce riempie il cerchio e il testo emerge parola per parola, come quando si parlava
// Tutti i tempi sono in millisecondi, le misure in raggi del disco.
import { paroleAnimate, spaziDiLettura } from './tipografia.js';
import { componi } from './transizioni.js';
import { ASPETTO, creaMolla, creaScena, mescola, sfuma, tra } from './regia.js';

export const TEMPI = {
    vince: 2300, volo: 1250, scalato: 70, apre: 900,
    voce: 2900, minimo: 5200,          // ogni voce resta il tempo di leggerla, e la stesura non dura mai meno di così
    parola: 26, parole: 1500,          // da una parola all'altra del testo finale, e in tutto
    uscita: 700
};
const RAGGIO = { massa: .24, stesura: .62, perVoce: .05, stesuraMassima: .86, proposta: 1.24 };
const MOLLA = { raccoglie: 5, cresce: 2.2, riempie: 1.9, chiude: 5 };      // rad/s

// ---------------------------------------------------------------- il testo della modifica
// Solo la modifica, non l'articolo intero: il testo tolto (barrato, piccolo) e il testo nuovo. Quando cambiano poche parole dentro un comma, attorno restano poche parole tenui per capire dove.
const DEC_PAROLE_CONTESTO = 5;      // parole di contesto prima e dopo, solo per le parole aggiunte o sostituite
const DEC_MAX_TOLTO = 160;          // oltre, il testo tolto si accorcia con "…"
function tronca(testo, massimo) {
    testo = testo.trim();
    if (testo.length <= massimo) return testo;
    const taglio = testo.slice(0, massimo);
    return taglio.slice(0, Math.max(taglio.lastIndexOf(' '), massimo * .6)).replace(/[\s,;:.]+$/, '') + '…';
}
// Qwen spesso riscrive frasi che l'articolo ha già e aggiunge poche parole. Si confronta il testo nuovo, frase per
// frase e parola per parola, con quello vigente: le frasi ricopiate tali e quali spariscono, le parole già presenti
// diventano poco contesto tenue (accorciato con "…"), e resta evidenziato solo quello che cambia davvero.
// Restituisce una lista di pezzi { testo, nuovo }, oppure null se non c'è niente di già presente da togliere.
function veriCambiamenti(testoNuovo, testoVigente) {
    const frasi = (t) => t.split(/\n+|(?<=[.!?;])\s+/).map((f) => f.trim()).filter(Boolean);
    const chiave = (parola) => parola.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const vigenti = frasi(testoVigente).map((f) => f.split(/\s+/).map(chiave).filter(Boolean));
    function comuni(a, b) {   // per ogni parola di a: fa parte della sottosequenza comune più lunga con b?
        const t = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
        for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
            t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
        }
        const tenute = new Array(a.length).fill(false);
        for (let i = 0, j = 0; i < a.length && j < b.length;) {
            if (a[i] === b[j]) { tenute[i] = true; i++; j++; } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
        }
        return { tenute, n: t[0][0] };
    }
    const pezzi = [];
    let toltoQualcosa = false;
    for (const frase of frasi(testoNuovo)) {
        const parole = frase.split(/\s+/), chiavi = parole.map(chiave);
        const conta = chiavi.filter(Boolean).length;
        let migliore = { tenute: chiavi.map(() => false), n: 0 };
        for (const v of vigenti) { const c = comuni(chiavi, v); if (c.n > migliore.n) migliore = c; }
        // la punteggiatura da sola segue la parola che la precede
        migliore.tenute = migliore.tenute.map((t, i) => chiavi[i] ? t : (i > 0 ? migliore.tenute[i - 1] : true));
        if (migliore.n >= conta) { toltoQualcosa = true; continue; }                 // frase già nell'articolo
        // contano solo i tratti di almeno 4 parole di fila già presenti: "la", "di", "in ragione" sparsi no
        for (let i = 0; i < chiavi.length;) {
            let j = i;
            while (j < chiavi.length && migliore.tenute[j] === migliore.tenute[i]) j++;
            if (migliore.tenute[i] && chiavi.slice(i, j).filter(Boolean).length < 4) migliore.tenute.fill(false, i, j);
            i = j;
        }
        const presenti = chiavi.filter((c, i) => c && migliore.tenute[i]).length;
        if (presenti < 8 || presenti < conta * .3) { pezzi.push({ testo: frase, nuovo: true }); continue; }   // frase nuova
        toltoQualcosa = true;
        let i = 0;
        while (i < parole.length) {   // tratti consecutivi di parole nuove o già presenti
            let j = i;
            while (j < parole.length && migliore.tenute[j] === migliore.tenute[i]) j++;
            const tratto = parole.slice(i, j);
            if (!migliore.tenute[i]) pezzi.push({ testo: tratto.join(' '), nuovo: true });
            else {
                const k = DEC_PAROLE_CONTESTO, inizio = i === 0, fine = j === parole.length;
                let testo = tratto.join(' ');
                if (inizio && tratto.length > k) testo = '…' + tratto.slice(-k).join(' ');
                else if (fine && tratto.length > k) testo = tratto.slice(0, k).join(' ') + '…';
                else if (!inizio && !fine && tratto.length > 2 * k) testo = tratto.slice(0, k).join(' ') + ' … ' + tratto.slice(-k).join(' ');
                pezzi.push({ testo, nuovo: false });
            }
            i = j;
        }
    }
    return toltoQualcosa && pezzi.some((p) => p.nuovo) ? pezzi : null;
}

// Che cosa cambia nell'articolo, detto in una riga.
function cosaCambia(proposta) {
    const c = proposta.confronto;
    if (proposta.nuovo_diritto) return 'Diventa un articolo nuovo';
    if (!c || c.prefisso === undefined) return c ? 'Si aggiunge in fondo all’articolo' : 'Testo proposto';
    const n = c.prefisso.split('\n\n').length + '° comma';
    const intero = (c.prefisso === '' || /\n\n$/.test(c.prefisso)) && (!c.suffisso || /^\n\n/.test(c.suffisso));
    if (c.rimosso) return intero ? 'Sostituisce il ' + n : 'Cambia alcune parole del ' + n;
    return intero ? 'Si aggiunge come ' + n : 'Aggiunge alcune parole al ' + n;
}
// Il testo finale in pezzi { testo, nuovo }: quello che cambia, con poche parole attorno per capire dove.
function pezziDelTesto(proposta) {
    const c = proposta.confronto, testo = proposta.testo.trim();
    const prima = c?.prefisso ?? (c?.prima ? c.prima + '\n\n' : ''), dopo = c?.suffisso || '';
    const dentroComma = !!c && ((prima && !/\n\n$/.test(prima)) || (dopo && !/^\n\n/.test(dopo)));
    if (dentroComma) {
        const ultime = prima.split('\n\n').pop().trim().split(/\s+/).filter(Boolean);
        const prime = dopo.split('\n\n')[0].trim().split(/\s+/).filter(Boolean), k = DEC_PAROLE_CONTESTO;
        return [
            ultime.length && { testo: (ultime.length > k ? '…' : '') + ultime.slice(-k).join(' '), nuovo: false },
            { testo, nuovo: true },
            prime.length && { testo: prime.slice(0, k).join(' ') + (prime.length > k ? '…' : ''), nuovo: false }
        ].filter(Boolean);
    }
    const vigente = c ? (c.rimosso || prima + '\n\n' + dopo) : '';
    return (vigente.trim() && !proposta.nuovo_diritto && veriCambiamenti(testo, vigente)) || [{ testo, nuovo: true }];
}

// ---------------------------------------------------------------- la scena
// alPanorama: chiamata quando si chiede di tornare al disegno
export function creaProvvedimento({ tondo, tessuto, panorama, riduci, alPanorama }) {
    const $ = (id) => document.getElementById(id);
    const foglio = $('decFoglio'), azioni = { opinioni: $('btnDecOpinioni'), panorama: $('btnDecPanorama'), riprova: $('btnDecRiprova') };
    let corrente = null;

    const pezzo = (tag, classe, testo) => {
        const n = document.createElement(tag);
        n.className = classe;
        n.dataset.pezzo = '';
        if (testo) n.textContent = spaziDiLettura(testo);
        return n;
    };
    // cambia tutto il foglio: quello che c'era si scioglie, il nuovo emerge quando la luce gli ha fatto posto
    function scrivi(nodi, opzioni) {
        componi(foglio, riduci, (togli) => {
            foglio.querySelectorAll('[data-pezzo]:not([data-via])').forEach(togli);
            foglio.append(...nodi);
        }, opzioni);
        foglio.scrollTop = 0;
        requestAnimationFrame(() => foglio.classList.toggle('scorre', foglio.scrollHeight > foglio.clientHeight + 2));
    }
    function mostraAzioni(quali) {
        for (const [nome, b] of Object.entries(azioni)) b.hidden = !quali.includes(nome);
        azioni.panorama.dataset.goccia = quali.includes('riprova') ? 'lieve' : 'pieno';      // una sola goccia piena alla volta
    }
    const quante = (n) => n === 1 ? 'Dall’unica opinione' : 'Dalle ' + n + ' opinioni';

    // c: { chiave, codice, titolo, quante, opinioni(), proposta(), prova, precedente, diretto }
    // diretto: senza rifare la raccolta e le voci, per chi vuole solo rileggere
    async function apri(c) {
        if (corrente?.c.chiave === c.chiave) return;
        chiudi(true);
        const io = corrente = { c, scena: creaScena(tessuto), raggio: creaMolla(.02), meta: RAGGIO.massa, rigidezza: MOLLA.cresce, aspetto: ASPETTO.luce, colore: panorama.coloreEta(1), copre: false };
        const vivo = () => corrente === io;
        if (!c.codice) {
            copri(io, 'vuoto');
            io.meta = RAGGIO.stesura;
            illumina(io);
            scrivi([pezzo('p', 'dec-voce', 'In questo turno nessuno ha parlato.')]);
            return;
        }
        const voci = Promise.resolve().then(c.opinioni).catch(() => []);
        const proposta = Promise.resolve().then(c.proposta).then((p) => ({ p }), (errore) => ({ errore }));
        if (!c.diretto) {
            if (!riduci) await io.scena.aspetta(TEMPI.vince);
            if (!vivo()) return;
            await raccogli(io);
            if (!vivo()) return;
            await leggiVoci(io, voci, proposta);
        } else {
            copri(io, 'stesura');
            illumina(io);
        }
        const { p, errore } = await proposta;
        io.voci = await voci;
        if (!vivo()) return;
        if (p) mostraProposta(io, p); else nonRiuscita(io, errore);
    }
    // la scena prende il posto della panoramica
    function copri(io, passo) {
        io.copre = true;
        tondo.dataset.provvedimento = passo;
        panorama.mostra(false);
        if (tessuto && !riduci) tessuto.guidaLuce(io.scena.luce);
        else tessuto?.guidaLuce({ apertura: 1.3, stoffa: 0, moto: 0 });
    }

    // Le palline dell'articolo si staccano dal raggio e vanno al centro una dopo l'altra: ognuna aggiunge la sua massa.
    async function raccogli(io) {
        const fila = riduci ? [] : panorama.fila(io.c.codice);
        panorama.nascondiFila(io.c.codice);
        copri(io, 'raccolta');
        if (!fila.length) { illumina(io); return; }
        const fine = TEMPI.volo + TEMPI.scalato * (fila.length - 1);
        io.raggio.valore = .001;
        await io.scena.scorri((ms, dt) => {
            let arrivate = 0;
            const gocce = [], tinte = [];
            fila.forEach(({ x, y, raggio, colore }, i) => {
                const t = Math.min(1, Math.max(0, (ms - i * TEMPI.scalato) / TEMPI.volo)), s = t * t * (2.2 - 1.2 * t);
                arrivate += sfuma((t - .8) / .2);
                const piega = .10 * Math.sin(Math.PI * s) * (i % 2 ? -1 : 1);
                gocce.push([tra(x, 0, s) - y * piega, tra(y, 0, s) + x * piega, raggio * (1 + .7 * s), 0]);
                tinte.push(colore);
            });
            const massa = RAGGIO.massa * Math.sqrt(arrivate / fila.length);
            gocce.push([0, 0, io.raggio.passo(massa, MOLLA.raccoglie, dt), 0]);
            tinte.push(io.colore);
            io.scena.disegna(gocce, tinte, ASPETTO.perla);
            return ms >= fine + 250;
        });
        if (corrente !== io) return;
        io.nascente = performance.now();
        illumina(io);
    }
    // Da qui in poi la luce vive da sola: respira, e va verso la misura che le si dà.
    function illumina(io) {
        if (riduci) return;
        const nata = io.nascente ?? performance.now() - TEMPI.apre;
        io.scena.scorri((ms, dt) => {
            io.raggio.passo(io.meta, io.rigidezza, dt);
            const aperta = sfuma((performance.now() - nata) / TEMPI.apre);
            const respiro = .012 * Math.sin(ms / 1400);
            io.scena.disegna([[0, 0, Math.max(.001, io.raggio.valore + respiro), 0]], io.colore, mescola(ASPETTO.perla, ASPETTO.luce, aperta));
            return false;
        });
    }

    // Mentre si scrive si leggono le voci, una alla volta. La luce cresce con ognuna.
    async function leggiVoci(io, voci, proposta) {
        tondo.dataset.provvedimento = 'stesura';
        const inizio = performance.now();
        let pronta = false;
        proposta.then(() => { pronta = true; });
        const elenco = (await voci).map((v) => v.testo);
        io.meta = RAGGIO.stesura;
        for (let i = 0; corrente === io; i++) {
            if (pronta && performance.now() - inizio >= TEMPI.minimo) return;
            const testo = elenco.length ? elenco[i % elenco.length] : '';
            if (i < Math.max(1, elenco.length)) {
                const passo = foglio.querySelector('.dec-passo:not([data-via])');
                componi(foglio, riduci, (togli) => {
                    foglio.querySelectorAll('.dec-voce:not([data-via])').forEach(togli);
                    if (!passo) foglio.append(pezzo('p', 'dec-passo', quante(io.c.quante) + ' sull’Art. ' + io.c.codice + ' nasce una proposta'));
                    if (testo) foglio.append(pezzo('p', 'dec-voce' + (testo.length > 150 ? ' lunga' : ''), '“' + tronca(testo, 240) + '”'));
                });
                io.meta = Math.min(RAGGIO.stesuraMassima, RAGGIO.stesura + RAGGIO.perVoce * i);
            }
            await io.scena.aspetta(TEMPI.voce);
        }
    }

    function mostraProposta(io, p) {
        io.proposta = p;
        tondo.dataset.provvedimento = 'proposta';
        io.meta = RAGGIO.proposta;
        io.rigidezza = MOLLA.riempie;
        const nodi = [
            pezzo('p', 'dec-articolo', 'Art. ' + io.c.codice + (io.c.titolo ? ' · ' + io.c.titolo : '')),
            pezzo('h2', 'dec-titolo', p.titolo || p.sintesi || ''),
            pezzo('p', 'dec-cosa', cosaCambia(p))
        ];
        if (p.confronto?.rimosso) nodi.push(pezzo('del', 'dec-tolto', tronca(p.confronto.rimosso, DEC_MAX_TOLTO)));
        const testo = pezzo('p', 'dec-nuovo'), parole = [];
        pezziDelTesto(p).forEach(({ testo: brano, nuovo }, i) => {
            if (i && !/^[.,;:!?]/.test(brano)) testo.append(' ');
            const n = document.createElement(nuovo ? 'ins' : 'span');
            parole.push(...paroleAnimate(n, brano));
            testo.append(n);
        });
        testo.classList.toggle('lungo', testo.textContent.length > 240);
        const n = io.c.quante, nata = 'nata da ' + (n === 1 ? 'una sola opinione' : n + ' opinioni');
        const origine = io.c.prova ? 'Anteprima con opinioni di prova' : io.c.precedente ? 'Dal turno precedente, ' + nata : nata[0].toUpperCase() + nata.slice(1);
        nodi.push(testo, pezzo('p', 'dec-nota', origine + '. L’ha scritta un modello linguistico: non è un testo ufficiale.'));
        scrivi(nodi, { ritardo: 350 });
        if (!riduci) {
            const passo = Math.min(TEMPI.parola, TEMPI.parole / parole.length);
            parole.forEach((w, i) => w.animate([{ opacity: 0, transform: 'translateY(.3em)' }, { opacity: 1, transform: 'none' }],
                { duration: 620, delay: 900 + i * passo, easing: 'cubic-bezier(.16, .7, .24, 1)', fill: 'backwards' }));
        }
        azioni.opinioni.textContent = io.voci?.length === 1 ? 'L’opinione' : 'Le opinioni';
        mostraAzioni(io.voci?.length ? ['opinioni', 'panorama'] : ['panorama']);
    }
    function mostraOpinioni(io) {
        tondo.dataset.provvedimento = 'opinioni';
        scrivi([pezzo('p', 'dec-passo', (io.voci.length === 1 ? 'L’opinione' : 'Le ' + io.voci.length + ' opinioni') + ' sull’Art. ' + io.c.codice),
            ...io.voci.map(({ testo, prova }) => {
                const n = pezzo('blockquote', 'dec-opinione', '“' + testo + '”');
                if (prova) n.append(Object.assign(document.createElement('small'), { textContent: 'opinione di prova' }));
                return n;
            })]);
        azioni.opinioni.textContent = 'La proposta';
    }
    // 409: le opinioni chiedono cose opposte. Riprovare darebbe lo stesso esito, quindi si dice e basta.
    function nonRiuscita(io, errore) {
        const opposte = errore?.stato === 409;
        if (!opposte) console.error('Provvedimento non scritto', errore);
        tondo.dataset.provvedimento = 'riprova';
        io.meta = RAGGIO.stesura;
        scrivi([pezzo('p', 'dec-voce', opposte ? errore.message : 'Non sono riuscito a scrivere una proposta.')]);
        mostraAzioni(opposte ? ['panorama'] : ['panorama', 'riprova']);
    }

    azioni.opinioni.addEventListener('click', () => {
        if (!corrente?.proposta) return;
        if (tondo.dataset.provvedimento === 'opinioni') mostraProposta(corrente, corrente.proposta); else mostraOpinioni(corrente);
    });
    azioni.panorama.addEventListener('click', () => alPanorama());
    azioni.riprova.addEventListener('click', async () => {
        const io = corrente;
        if (!io) return;
        mostraAzioni([]);
        scrivi([pezzo('p', 'dec-passo', 'Ci riprovo')]);
        const { p, errore } = await Promise.resolve().then(io.c.proposta).then((p) => ({ p }), (errore) => ({ errore }));
        if (corrente !== io) return;
        if (p) mostraProposta(io, p); else nonRiuscita(io, errore);
    });

    // subito: senza accompagnare l'uscita, quando al suo posto arriva già un'altra scena
    function chiudi(subito = false) {
        const io = corrente;
        if (!io) return;
        corrente = null;
        io.scena.annulla();
        mostraAzioni([]);
        panorama.nascondiFila(null);
        delete tondo.dataset.provvedimento;
        foglio.classList.remove('scorre');
        if (subito || riduci || !io.copre) {
            foglio.replaceChildren();
            tessuto?.guidaLuce(null);
            return;
        }
        // la luce si richiude mentre la panoramica torna
        componi(foglio, riduci, (togli) => foglio.querySelectorAll('[data-pezzo]:not([data-via])').forEach(togli));
        const uscita = creaScena(tessuto), raggio = io.raggio;
        tessuto?.guidaLuce(uscita.luce);
        uscita.scorri((ms, dt) => {
            raggio.passo(0, MOLLA.chiude, dt);
            uscita.disegna([[0, 0, Math.max(.001, raggio.valore), 0]], io.colore, ASPETTO.luce);
            return ms >= TEMPI.uscita || !!corrente;
        }).then(() => { if (!corrente) tessuto?.guidaLuce(null); });
    }
    return {
        apri, chiudi,
        get aperto() { return !!corrente; },
        get precedente() { return !!corrente?.c.precedente; },
        // vero da quando la scena ha preso il posto della panoramica
        get copre() { return !!corrente?.copre; }
    };
}
