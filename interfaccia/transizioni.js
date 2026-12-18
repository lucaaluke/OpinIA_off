// Il passaggio da una fase all'altra, senza tagli. Chi cambia schermata chiama prepara() prima di toccare la pagina:
// qui si fotografa quello che si vede, e quando le modifiche dello stesso istante sono finite si confronta.
//   chi non c'è più   si scioglie nella seta: resta una copia (la scia) che sfuma e si sfoca
//   chi è nuovo       emerge dopo un attimo, quando la luce della seta gli ha già fatto posto
//   chi resta         scivola dal posto vecchio a quello nuovo
// Le parole di chi parla hanno una regia loro (creaFrase), perché cambiano di continuo e a metà movimento.
import { bezier } from './regia.js';
import { MOVIMENTO } from './movimento.js';
export const PASSAGGIO = {
    get esce() { return MOVIMENTO.passaggio.esce; },
    get entra() { return MOVIMENTO.passaggio.entra; },
    attesa: 240, scalato: 70,    // ms
    disco: 900,                                         // il disco che cambia misura tra panoramica e registrazione
    sfocatura: 7, salita: 10                            // px
};
// Le stesse curve guidano anche il bagliore durante la lettura.
export const CURVE_TESTO = { esce: bezier([.4, 0, .7, 1]), entra: bezier([.16, .7, .24, 1]) };
const CURVA = { esce: CURVE_TESTO.esce.css, entra: CURVE_TESTO.entra.css, scivola: 'cubic-bezier(.37, 0, .18, 1)' };

const PEZZI = ['.accesso-indicazione', '#btnRec', '#tondoTempo', '#btnRiprova', '#tondoElabora', '#tondoFrase'].join(', ');
// Cosa si porta dietro una copia: fuori dalla sua fase le regole del foglio di stile non la riconoscono più.
const STILE = ['color', 'font-family', 'font-size', 'font-weight', 'font-style', 'font-variant-numeric', 'letter-spacing', 'line-height', 'text-align', 'text-transform', 'text-shadow', 'padding',
    'border', 'border-radius', 'background', 'background-origin', 'background-clip', 'display', 'flex-direction',
    'align-items', 'justify-content', 'align-content', 'gap'];

// La dissolvenza di chi esce di scena, la stessa delle copie qui sotto: sfuma, si sfoca e sale appena.
export function dissolvi(nodo, opacita = 1, sfocatura = PASSAGGIO.sfocatura) {
    return nodo.animate([
        { opacity: opacita, translate: '0 0', filter: 'blur(0)' },
        { opacity: 0, translate: '0 ' + -PASSAGGIO.salita / 2 + 'px', filter: 'blur(' + sfocatura + 'px)' }
    ], { duration: PASSAGGIO.esce, easing: CURVA.esce, fill: 'both' });
}

export function creaTransizioni(tondo, riduci) {
    const corpo = document.body;
    const scia = document.createElement('div');
    scia.className = 'scia';
    scia.setAttribute('aria-hidden', 'true');
    corpo.append(scia);
    let prima = null;

    // durante il ragionamento messaggi, frase e disco sono di ragionamento.js
    const guidato = () => tondo.hasAttribute('data-ragionamento');
    function opacita(nodo) {
        let o = 1;
        for (let n = nodo; n && n !== corpo; n = n.parentElement) {
            const stile = getComputedStyle(n);
            if (stile.visibility === 'hidden') return 0;
            o *= Number(stile.opacity);
        }
        return o;
    }
    function guarda() {
        const visti = new Map();
        for (const nodo of corpo.querySelectorAll(PEZZI)) {
            if (guidato() && nodo.matches('#tondoElabora, #tondoFrase')) continue;
            if (!nodo.textContent.trim()) continue;
            const r = nodo.getBoundingClientRect();
            if (!r.width || !r.height) continue;
            visti.set(nodo, { r, testo: nodo.textContent.trim() });
        }
        return visti;
    }
    function copia(nodo, r) {
        const c = nodo.cloneNode(true);
        c.removeAttribute('id');
        c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
        c.disabled = false;
        const stile = getComputedStyle(nodo);
        for (const p of STILE) c.style.setProperty(p, stile.getPropertyValue(p));
        Object.assign(c.style, { position: 'absolute', margin: 0, boxSizing: 'border-box', transform: 'none', overflow: 'hidden',
            left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        return c;
    }
    function sciogli(c, o, durata, inizio, fine, easing = CURVA.esce) {
        scia.append(c);
        c.animate([{ opacity: o, transform: 'none', ...inizio }, { opacity: 0, ...fine }],
            { duration: durata, easing, fill: 'forwards' }).finished.then(() => c.remove(), () => c.remove());
    }

    function prepara() {
        if (riduci || prima) return;
        const visti = guarda();
        for (const [nodo, v] of visti) { v.opacita = opacita(nodo); v.copia = v.opacita > .03 ? copia(nodo, v.r) : null; }
        // durante l'accesso il disco che si vede è il suo, grande come quello della registrazione
        const disco = corpo.dataset.accesso ? corpo.querySelector('.accesso-disco') : tondo;
        prima = { visti, guidato: guidato(), lato: disco.offsetWidth };
        // un microtask: dopo tutte le modifiche di questo istante, prima che il browser disegni
        queueMicrotask(confronta);
    }

    function confronta() {
        const { visti, lato, guidato: eraGuidato } = prima;
        prima = null;
        const dopo = guarda();
        for (const [nodo, v] of visti) {
            const ora = dopo.get(nodo);
            if (!v.copia || (ora && (ora.testo === v.testo || nodo.id === 'tondoFrase'))) continue;
            // la frase che passa al ragionamento la scioglie lui, parola per parola
            if (nodo.id === 'tondoFrase' && guidato()) continue;
            sciogli(v.copia, v.opacita, PASSAGGIO.esce, { filter: 'blur(0)' }, { transform: 'translateY(' + -PASSAGGIO.salita / 2 + 'px)', filter: 'blur(' + PASSAGGIO.sfocatura + 'px)' });
        }
        let posto = 0;
        for (const [nodo, ora] of dopo) {
            if (nodo.id === 'tondoFrase') continue;         // creaFrase
            const v = visti.get(nodo);
            if (v && v.testo === ora.testo) {
                const dx = v.r.left + v.r.width / 2 - ora.r.left - ora.r.width / 2, dy = v.r.top + v.r.height / 2 - ora.r.top - ora.r.height / 2;
                if (Math.hypot(dx, dy) > .5) nodo.animate([{ translate: dx + 'px ' + dy + 'px' }, { translate: '0 0' }], { duration: PASSAGGIO.entra, easing: CURVA.scivola });
                continue;
            }
            if (nodo.matches('.accesso-indicazione')) continue;   // accesso/animazione.js
            nodo.animate([
                { opacity: 0, translate: '0 ' + PASSAGGIO.salita + 'px', filter: 'blur(' + PASSAGGIO.sfocatura + 'px)' },
                { opacity: getComputedStyle(nodo).opacity, translate: '0 0', filter: 'blur(0)' }
            ], { duration: PASSAGGIO.entra, delay: PASSAGGIO.attesa + PASSAGGIO.scalato * posto++, easing: CURVA.entra, fill: 'backwards' });
        }
        if (guidato() || eraGuidato) return;
        // il disco del grafico lascia un margine, quello della registrazione no: la misura passa da una all'altra
        const nuovo = tondo.offsetWidth;
        if (lato && nuovo && Math.abs(lato / nuovo - 1) > .002) {
            tondo.animate([{ transform: 'scale(' + lato / nuovo + ')' }, { transform: 'none' }], { duration: PASSAGGIO.disco, easing: CURVA.scivola });
        }
    }
    // una parola (o la frase intera) che non serve più, mentre il resto è ancora in scena
    function sciogliParola(nodo) {
        if (riduci) return;
        const r = nodo.getBoundingClientRect(), o = opacita(nodo);
        if (r.width && o > .05) sciogli(copia(nodo, r), o, PASSAGGIO.esce, { filter: 'blur(0)' }, { filter: 'blur(' + PASSAGGIO.sfocatura + 'px)' });
    }
    return { prepara, sciogliParola };
}

// ---------------------------------------------------------------- una composizione che cresce
// Cambia il contenuto di un riquadro senza scatti: quello che resta scivola, quello nuovo emerge, quello tolto si scioglie.
// muta riceve togli(nodo), da usare al posto di remove(). uscita, curvaEsce e curvaEntra: per un cambio con un passo suo.
export const USCITA = 380;     // ms: quanto impiega a uscire un pezzo di una composizione
export function componi(contenitore, riduci, muta, { ritardo = 0, entra = PASSAGGIO.entra, scalato = 90, inSequenza = false, sfocatura,
    uscita = USCITA, curvaEsce = CURVA.esce, curvaEntra = CURVA.entra } = {}) {
    if (riduci) { muta((n) => n.remove()); return; }
    const pezzi = () => Array.from(contenitore.querySelectorAll('[data-pezzo]')).filter(n => !n.closest('[data-via]'));
    const prima = new Map(pezzi().map((n) => [n, n.getBoundingClientRect()]));
    const usciti = [];
    muta((n) => {
        const r = prima.get(n) ?? n.getBoundingClientRect();
        n.dataset.via = 1;
        n.setAttribute('aria-hidden', 'true');
        // esce dall'impaginazione: gli altri si ricompongono subito
        Object.assign(n.style, { position: 'absolute', margin: 0, width: r.width + 'px' });
        contenitore.append(n);
        usciti.push([n, r]);
        n.animate([{}, { opacity: 0, transform: 'translateY(-.5em)', filter: 'blur(' + (sfocatura ?? 6) + 'px)' }], { duration: uscita, easing: curvaEsce, fill: 'forwards' })
            .finished.then(() => n.remove(), () => n.remove());
    });
    // ...e resta dov'era sullo schermo, anche se il riquadro si è ricentrato
    const cornice = contenitore.getBoundingClientRect();
    for (const [n, r] of usciti) { n.style.left = r.left - cornice.left + 'px'; n.style.top = r.top - cornice.top + 'px'; }
    // Anche quando il messaggio resta, lascialo salire prima che appaia la risposta.
    const attesa = (inSequenza && prima.size ? uscita : 160) + ritardo;
    let posto = 0;
    for (const n of pezzi()) {
        const v = prima.get(n), r = n.getBoundingClientRect();
        if (v) {
            const dx = v.left + v.width / 2 - r.left - r.width / 2, dy = v.top + v.height / 2 - r.top - r.height / 2;
            if (Math.hypot(dx, dy) > .5) n.animate([{ translate: dx + 'px ' + dy + 'px' }, { translate: '0 0' }], { duration: 820, easing: CURVA.scivola });
        } else {
            // data-posto: chi entra insieme ad altri pezzi con lo stesso posto (per esempio due articoli affiancati)
            // data-ritardo: ms in più per chi entra dopo una sequenza (la regola, dopo l'ultima parola dell'effetto)
            const turno = n.dataset.posto === undefined ? posto++ : Number(n.dataset.posto);
            n.animate([{ opacity: 0, transform: 'translateY(.6em) scale(.96)', filter: 'blur(' + (sfocatura ?? 7) + 'px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
                { duration: entra, delay: attesa + scalato * turno + (Number(n.dataset.ritardo) || 0), easing: curvaEntra, fill: 'backwards' });
        }
    }
    return attesa;
}

// ---------------------------------------------------------------- le parole di chi parla
// Il riconoscimento corregge e allunga la frase più volte al secondo. Le parole già dette non si riscrivono: si
// riconoscono, e se la riga si ricompone scivolano al nuovo posto con una molla, anche a metà di un altro movimento.
const MOLLA_PAROLE = 9;                                     // rad/s
const PAROLA = { entra: 620, attesa: 90, scalato: 42, scalatoMax: 520, corretta: 420, fa_posto: 260 };
const nuda = (parola) => parola.toLocaleLowerCase('it').replace(/[^\p{L}\p{N}]/gu, '');

// le coppie [posto vecchio, posto nuovo] delle parole che ci sono in entrambe le versioni (sottosequenza comune)
function comuni(vecchie, nuove) {
    const a = vecchie.map(nuda), b = nuove.map(nuda);
    let inizio = 0;
    while (inizio < a.length && inizio < b.length && a[inizio] === b[inizio]) inizio++;
    const coppie = Array.from({ length: inizio }, (_, i) => [i, i]);
    const n = a.length - inizio, m = b.length - inizio;
    if (!n || !m) return coppie;
    const t = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) {
        t[i][j] = a[inizio + i] === b[inizio + j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
    }
    for (let i = 0, j = 0; i < n && j < m;) {
        if (a[inizio + i] === b[inizio + j]) coppie.push([inizio + i++, inizio + j++]);
        else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
    }
    return coppie;
}

// inCoda: vero mentre si parla, quando contano le ultime parole
// sciogli: cosa fare di un nodo che esce di scena
export function creaFrase(p, riduci, inCoda = () => false, sciogli = () => {}) {
    let parole = [];            // { nodo, testo, x, y, vx, vy, posto }
    let richiesta = 0, prec = 0, segnate = false;

    // il posto nell'impaginazione, sullo schermo: le trasformazioni in corso non contano
    function misura() {
        if (!parole.length) return;
        const casa = parole[0].nodo.offsetParent;
        if (!casa) { for (const w of parole) w.posto = null; return; }
        const o = casa.getBoundingClientRect(), scala = o.width / casa.offsetWidth || 1;
        for (const w of parole) w.posto = { x: o.left / scala + w.nodo.offsetLeft, y: o.top / scala + w.nodo.offsetTop - p.scrollTop };
    }
    // prima di cambiare qualcosa: dove si vede adesso ogni parola
    function segna() {
        if (segnate) return;
        segnate = true;
        queueMicrotask(assesta);
        if (riduci) return;
        misura();
        for (const w of parole) w.vista = w.posto && { x: w.posto.x + w.x, y: w.posto.y + w.y };
    }
    // dopo: ogni parola parte da dov'era e torna al suo posto
    function assesta() {
        segnate = false;
        // La frase scorre solo quando non ci sta: altrimenti le parole sono libere di muoversi fuori dal riquadro.
        // L'altezza viene dall'impaginazione, perché scrollHeight conta anche le parole in movimento.
        const prima = parole[0]?.nodo, ultima = parole.at(-1)?.nodo;
        const eccede = prima ? ultima.offsetTop + ultima.offsetHeight - prima.offsetTop - p.clientHeight : 0;
        p.classList.toggle('scorre', eccede > 2);
        if (eccede > 2 && inCoda()) p.scrollTop = eccede;
        misura();
        if (riduci) return;
        const riga = prima?.offsetHeight || 1;
        const salti = parole.filter((w) => w.vista && w.posto).map((w) => w.vista.y - w.posto.y).sort((a, b) => a - b);
        const salto = salti[salti.length >> 1] ?? 0;      // di quanto si è spostata la frase nel suo insieme
        // Un testo lungo che torna all'inizio per farsi rileggere non scorre davanti agli occhi: riemerge tutto insieme.
        if (Math.abs(salto) > riga * 3) {
            for (const w of parole) { w.x = w.y = w.vx = w.vy = 0; w.vista = null; w.nodo.getAnimations().forEach((a) => a.cancel()); }
            scrivi();
            p.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PASSAGGIO.entra, delay: 80, easing: CURVA.entra, fill: 'backwards' });
            return;
        }
        let mossa = false, accanto = null;
        for (const w of parole) {
            const dy = w.vista && w.posto ? w.vista.y - w.posto.y : null;
            if (!w.posto) w.x = w.y = w.vx = w.vy = 0;
            else if (dy !== null && Math.abs(dy - salto) < riga * .7) {
                w.x = w.vista.x - w.posto.x;
                w.y = dy;
            } else {
                // Una parola nuova si aggancia a quella prima e scivola con lei, così la riga si muove tutta insieme.
                // Lo stesso vale per una parola andata a capo: riemerge nella riga nuova invece di attraversare il testo.
                const stessaRiga = accanto && Math.abs(accanto.posto.y - w.posto.y) < riga * .5;
                w.x = stessaRiga ? accanto.x : 0;
                w.vx = stessaRiga ? accanto.vx : 0;
                w.y = accanto ? accanto.y : 0;
                w.vy = accanto ? accanto.vy : 0;
                if (dy !== null) w.nodo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PAROLA.corretta, easing: 'ease-out' });
            }
            w.vista = null;
            accanto = w.posto ? w : null;
            if (Math.abs(w.x) + Math.abs(w.y) > .2) mossa = true;
        }
        scrivi();
        if (mossa && !richiesta) { prec = performance.now(); richiesta = requestAnimationFrame(passo); }
    }
    function scrivi() { for (const w of parole) w.nodo.style.translate = w.x || w.y ? w.x.toFixed(2) + 'px ' + w.y.toFixed(2) + 'px' : ''; }
    function passo(ora) {
        const dt = Math.min(.05, Math.max(0, (ora - prec) / 1000)), e = Math.exp(-MOLLA_PAROLE * dt);
        prec = ora;
        let vivo = false;
        for (const w of parole) {
            for (const [a, v] of [['x', 'vx'], ['y', 'vy']]) {
                const k = w[v] + MOLLA_PAROLE * w[a];
                w[a] = (w[a] + k * dt) * e;
                w[v] = (w[v] - MOLLA_PAROLE * k * dt) * e;
                if (Math.abs(w[a]) < .1 && Math.abs(w[v]) < 2) w[a] = w[v] = 0; else vivo = true;
            }
        }
        scrivi();
        richiesta = vivo ? requestAnimationFrame(passo) : 0;
    }

    function scriviParole(testo) {
        const nuove = testo ? testo.split(' ') : [];
        if (nuove.length === parole.length && nuove.every((t, i) => t === parole[i].testo)) return;
        segna();
        let coppie = comuni(parole.map((w) => w.testo), nuove);
        // Se della frase vecchia resta poco è un'altra frase: si scioglie tutta, invece di far volare due parole superstiti.
        const altra = parole.length > 3 && coppie.length < .35 * Math.min(parole.length, nuove.length);
        if (altra) coppie = [];
        const restano = new Map(coppie.map(([vecchia, nuova]) => [nuova, parole[vecchia]]));
        const tenute = new Set(restano.values());
        const libere = parole.filter((w) => !tenute.has(w));
        const entrano = [];
        const prima = parole.length;
        parole = nuove.map((t, i) => {
            let w = restano.get(i);
            if (!w) {
                // una parola a metà ("gra") che si completa ("gratuita") resta la stessa parola
                const k = libere.findIndex((l) => l.testo.length > 1 && nuda(t).startsWith(nuda(l.testo)));
                if (k >= 0) {
                    w = libere.splice(k, 1)[0];
                    if (!riduci) w.nodo.animate([{ opacity: .45 }, { opacity: 1 }], { duration: PAROLA.corretta, easing: 'ease-out' });
                }
            }
            if (!w) {
                const nodo = document.createElement('span');
                nodo.className = 'w';
                w = { nodo, testo: '', x: 0, y: 0, vx: 0, vy: 0 };
                w.tra = i < nuove.length - 1 && restano.has(i + 1);      // entra in mezzo a parole già dette
                entrano.push(w);
            }
            if (w.testo !== t) w.nodo.textContent = w.testo = t;
            return w;
        });
        const contenuto = [];
        parole.forEach((w, i) => { if (i) contenuto.push(' '); contenuto.push(w.nodo); });
        // i nodi che restano non si staccano: togliere e rimettere un nodo ne interromperebbe l'animazione
        const tieni = new Set(parole.map((w) => w.nodo));
        const via = Array.from(p.children).filter((n) => !tieni.has(n));
        if (altra || via.length > 24) sciogli(p);
        else via.forEach(sciogli);
        for (const n of Array.from(p.childNodes)) if (!tieni.has(n)) n.remove();
        let cursore = p.firstChild;
        for (const n of contenuto) {
            if (n === cursore) { cursore = cursore.nextSibling; continue; }
            p.insertBefore(typeof n === 'string' ? document.createTextNode(n) : n, cursore);
        }
        if (riduci) return;
        const passoIngresso = Math.min(PAROLA.scalato, PAROLA.scalatoMax / Math.max(1, entrano.length));
        // Una frase lunga che arriva tutta insieme entra senza sfocatura, che costerebbe un livello per parola.
        const sfoca = entrano.length <= 14;
        entrano.forEach((w, i) => {
            w.nodo.animate([
                { opacity: 0, transform: 'translateY(.32em)', ...sfoca && { filter: 'blur(5px)' } },
                { opacity: 1, transform: 'none', ...sfoca && { filter: 'blur(0)' } }
            ], { duration: PAROLA.entra, delay: (w.tra ? PAROLA.fa_posto : prima ? 0 : PAROLA.attesa) + i * passoIngresso, easing: CURVA.entra, fill: 'backwards' });
        });
    }
    return {
        scrivi: scriviParole, segna,
        get nodi() { return parole.map((w) => w.nodo); },
        get testo() { return parole.map((w) => w.testo).join(' '); },
        svuota() {
            cancelAnimationFrame(richiesta);
            richiesta = 0;
            parole = [];
            p.replaceChildren();
        }
    };
}
