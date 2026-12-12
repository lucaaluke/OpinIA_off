// La panoramica del turno: 54 articoli in cerchio, una pallina per ogni opinione. È fatta della stessa seta del resto:
// le palline e il velo li disegna il tessuto (WebGL), qui ci sono i dati, l'impaginazione, le scritte (SVG) e la camera.
//
// Che cosa dice ogni segno
//   posizione     l'articolo, dentro i 5 gruppi della Costituzione, in senso orario dall'alto
//   altezza       quante opinioni ha l'articolo: le palline sono tutte uguali, si confrontano a occhio
//   colore        da quanto tempo è arrivata l'opinione: le ultime sono blu, poi schiariscono verso il lavanda
//   fili          la stessa opinione che tocca due articoli
//   centro        l'articolo più discusso in questo momento, segnato anche sul suo raggio
//   velo di seta  quanto si parla in quella direzione: si alza verso il centro dove le opinioni sono di più
// Tutte le misure sono in raggi del disco, con la y verso l'alto come nello shader.
import { rgb } from './tessuto/token.js';

const BASE = .405, CIMA = .815;                 // dove comincia e dove finisce lo spazio delle palline
const PASSO_MAX = .043, PASSO_MIN = .0185;      // da una pallina all'altra; sotto il minimo si scrive "+N"
const PIENO = .465;                             // raggio della pallina in quote del passo
const R_NUMERI = .855, R_ARCO = .904, R_TITOLI = .950;
const R_FILI = .388, R_FILI_FONDO = .268;       // i fili girano attorno al centro, che resta libero per leggere
const U = 1000;                                 // unità del viewBox per un raggio
// angoli, in passi da un articolo al successivo: stacco tra due gruppi, stacco largo in basso e in alto, primo articolo
const STACCO = 12.76 / 5.675, STACCO_LARGO = 21.8 / 5.675, PRIMO = 9.83 / 5.675, STACCHI_LARGHI = new Set([1, 4]);
const ARCO_OLTRE = 2.2 * Math.PI / 180;
const DENSITA = 64, LARGHEZZA_DENSITA = 10 * Math.PI / 180;
const MOLLA = 5.5, MOLLA_PRESENZA = 4;          // rad/s
const SPENTA = .15;                             // opacità di quello che non è in evidenza
const ETA_MINIMA = 12;                          // con poche opinioni la scala del colore non si apre tutta
const RIPRESA = 900;                            // ms: lasciato un articolo con il mouse, si torna all'insieme
const TUFFO = .16;                              // quanto la vista entra nel disco quando la panoramica se ne va

const SVGNS = 'http://www.w3.org/2000/svg';
const limita = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const sfuma = (t) => { t = limita(t); return t * t * (3 - 2 * t); };
const polare = (r, a) => [r * Math.sin(a), r * Math.cos(a)];
const punto = (r, a) => { const [x, y] = polare(r, a); return (x * U).toFixed(1) + ' ' + (-y * U).toFixed(1); };
const pulito = (tema) => String(tema || '').trim().toLocaleLowerCase('it');
function nodo(tag, attributi, padre, testo) {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attributi) e.setAttribute(k, attributi[k]);
    if (testo !== undefined) e.textContent = testo;
    padre?.appendChild(e);
    return e;
}
// un arco da a0 ad a1; in senso antiorario se a1 < a0
function arco(r, a0, a1) {
    return 'M' + punto(r, a0) + 'A' + r * U + ' ' + r * U + ' 0 ' + (Math.abs(a1 - a0) > Math.PI ? 1 : 0) + ' ' + (a1 > a0 ? 1 : 0) + ' ' + punto(r, a1);
}
// Un filo tra due articoli: scende verso il centro quanto sono lontani, ma gli gira attorno senza attraversarlo.
function puntiFilo(a, b) {
    let d = b - a;
    d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
    const fondo = R_FILI - (R_FILI - R_FILI_FONDO) * (.12 + .88 * Math.abs(d) / Math.PI);
    return Array.from({ length: 29 }, (_, i) => {
        const t = i / 28;
        return polare(R_FILI - (R_FILI - fondo) * Math.sin(Math.PI * t) ** .55, a + d * sfuma(t));
    });
}

export function creaPanorama({ tondo, tessuto, riduci, gruppi: GRUPPI, titoloDi }) {
    const $ = (id) => document.getElementById(id);
    const contenitore = $('tondoGrafico'), vista = $('tondoVista'), svg = $('tondoSpicchi');
    const centro = $('panoCentro'), legenda = $('panoLegenda'), elencoTemi = $('panoTemi');
    const stileRadice = getComputedStyle(document.documentElement);
    const token = (nome) => rgb(stileRadice.getPropertyValue(nome));
    const mescola = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
    // L'età è una scala ordinata, dal chiaro allo scuro, tutta con i token. Controllata con il validatore della
    // palette: luminosità sempre decrescente, passi distinguibili, estremo chiaro a più di 2:1 sul fondo.
    const SCALA = [mescola(token('--color-lavanda'), token('--color-pervinca'), .55), token('--color-pervinca'), token('--color-blue-500')];
    const coloreEta = (quota) => { const t = limita(quota) * 2, i = Math.min(1, Math.floor(t)); return mescola(SCALA[i], SCALA[i + 1], t - i); };
    const css = (c) => 'rgb(' + c.map((x) => Math.round(x * 255)).join(' ') + ')';

    let dati = { voci: [] }, articoli = new Map(), gruppi = [], fili = [], passo = PASSO_MAX;
    const perle = new Map();             // chiave "id:articolo" → pallina
    let presenza = 0, vPresenza = 0, visibile = false, guidata = null, eroe = null, evidenza = null, vince = '';
    let densita = new Float32Array(DENSITA), densitaMeta = new Float32Array(DENSITA), vivo = true, riserva = null;
    let mia = null, timer = 0, sopra = false, scritto = '', filaNascosta = null;

    // ------------------------------------------------------------ dai dati alle posizioni
    // gruppiConCodici: i gruppi con i codici dei loro articoli, compresi i nuovi diritti dopo il loro articolo affine
    function aggiorna({ gruppiConCodici, voci, vincitore = '' }) {
        dati = { voci };
        vince = vincitore;
        articoli = new Map();
        const posti = gruppiConCodici.reduce((n, g) => n + g.codici.length, 0);
        const stacchi = gruppiConCodici.reduce((n, g, i) => n + (STACCHI_LARGHI.has(i) ? STACCO_LARGO : STACCO), 0);
        const unita = 2 * Math.PI / (posti - gruppiConCodici.length + stacchi);
        let cursore = unita * PRIMO;
        gruppi = gruppiConCodici.map((g, i) => {
            const a0 = cursore;
            for (const codice of g.codici) {
                articoli.set(codice, { codice, gruppo: i, angolo: cursore, voci: [] });
                cursore += unita;
            }
            const a1 = cursore - unita;
            cursore = a1 + unita * (STACCHI_LARGHI.has(i) ? STACCO_LARGO : STACCO);
            return { nome: g.nome, a0, a1, voci: 0 };
        });
        const ordinate = [...voci].sort((a, b) => (a.momento ?? 1e9) - (b.momento ?? 1e9) || String(a.id).localeCompare(String(b.id), 'it', { numeric: true }));
        ordinate.forEach((voce, k) => {
            // 1 l'ultima arrivata, 0 la prima: ogni opinione nuova fa invecchiare le altre
            voce.quota = 1 - (ordinate.length - 1 - k) / Math.max(ordinate.length - 1, ETA_MINIMA);
            const toccati = new Set();
            for (const codice of voce.articoli) {
                const articolo = articoli.get(codice);
                if (!articolo) continue;
                articolo.voci.push(voce);
                toccati.add(articolo.gruppo);
            }
            for (const g of toccati) gruppi[g].voci++;
        });
        const massimo = Math.max(0, ...Array.from(articoli.values(), (a) => a.voci.length));
        passo = Math.max(PASSO_MIN, Math.min(PASSO_MAX, (CIMA - BASE) / Math.max(1, massimo)));
        const capienza = Math.floor((CIMA - BASE) / passo + 1e-6);
        const presenti = new Set();
        for (const a of articoli.values()) {
            a.oltre = Math.max(0, a.voci.length - capienza);
            a.voci.slice(-capienza).forEach((voce, k) => {
                const chiave = voce.id + ':' + a.codice;
                presenti.add(chiave);
                const [x, y] = polare(BASE + (k + .5) * passo, a.angolo);
                let p = perle.get(chiave);
                if (!p) {
                    let seme = 0;
                    for (const c of chiave) seme = (seme * 31 + c.charCodeAt(0)) % 997;
                    perle.set(chiave, p = { chiave, id: voce.id, codice: a.codice, ora: [x, y, 0, 0], vel: [0, 0, 0, 0], seme: seme / 997 });
                }
                p.meta = [x, y, passo * PIENO, 1];
                p.colore = coloreEta(voce.quota);
                p.gruppo = a.gruppo;
            });
        }
        for (const [chiave, p] of perle) if (!presenti.has(chiave)) { p.meta = [p.ora[0], p.ora[1], 0, 0]; p.via = true; }
        // i fili, uniti per coppia di articoli
        const coppie = new Map();
        for (const voce of voci) {
            const codici = voce.articoli.filter((c) => articoli.has(c));
            for (let i = 1; i < codici.length; i++) {
                const [a, b] = [codici[0], codici[i]].sort((x, y) => articoli.get(x).angolo - articoli.get(y).angolo);
                const chiave = a + '|' + b;
                if (!coppie.has(chiave)) coppie.set(chiave, { a, b, voci: [] });
                coppie.get(chiave).voci.push(voce);
            }
        }
        fili = Array.from(coppie.values());
        disegnaScritte();
        misuraDensita();
        segnaPrimo();
        evidenzia(vince ? { articolo: vince } : evidenza, true);
        racconta();
        scriviTemi();
        vivo = true;
    }

    // quanto si parla in ogni direzione, con una campana larga un paio di articoli
    function misuraDensita() {
        const somma = Array.from({ length: DENSITA }, (_, i) => {
            const angolo = (i + .5) / DENSITA * 2 * Math.PI;
            let s = 0;
            for (const a of articoli.values()) {
                if (!a.voci.length) continue;
                let d = Math.abs(angolo - a.angolo) % (2 * Math.PI);
                d = Math.min(d, 2 * Math.PI - d) / LARGHEZZA_DENSITA;
                s += a.voci.length * Math.exp(-d * d) * (dentro(a) ? 1 : .25);
            }
            return s;
        });
        // con poche opinioni il velo resta basso: non deve sembrare che se ne parli tanto
        const massimo = Math.max(...somma, 12);
        densitaMeta = Float32Array.from(somma, (s) => s / massimo);
    }

    // ------------------------------------------------------------ le scritte e le linee, in SVG
    function disegnaScritte() {
        const scena = document.createDocumentFragment();
        const defs = nodo('defs', {}, scena);
        // la misura: un cerchio sottile ogni 5 opinioni, con il numero nello stacco in alto
        const misure = nodo('g', { class: 'pano-misure' }, scena);
        for (let n = 5; BASE + n * passo <= CIMA + .004; n += 5) {
            const r = BASE + n * passo;
            nodo('circle', { class: 'pano-misura', r: r * U }, misure);
            nodo('text', { class: 'pano-misura-numero', x: 0, y: (-r * U).toFixed(1), 'text-anchor': 'middle', 'dominant-baseline': 'central' }, misure, n);
        }
        const intreccio = nodo('g', { class: 'pano-fili' }, scena);
        for (const f of fili) {
            const punti = puntiFilo(articoli.get(f.a).angolo, articoli.get(f.b).angolo);
            f.nodo = nodo('path', { class: 'pano-filo', pathLength: 1, 'stroke-width': (2.2 + 1.5 * (f.voci.length - 1)).toFixed(1),
                d: 'M' + punti.map(([x, y]) => (x * U).toFixed(1) + ' ' + (-y * U).toFixed(1)).join('L') }, intreccio);
            f.nodo.style.stroke = css(coloreEta(f.voci.at(-1).quota));
        }
        riserva = tessuto ? null : nodo('g', {}, scena);
        for (const a of articoli.values()) {
            a.nodo = nodo('g', { class: 'pano-articolo' + (a.voci.length ? '' : ' senza-voci') }, scena);
            if (!a.voci.length) nodo('path', { class: 'pano-base', d: 'M' + punto(BASE + .004, a.angolo) + 'L' + punto(BASE + .02, a.angolo) }, a.nodo);
            const [x, y] = polare(R_NUMERI, a.angolo);
            nodo('text', { class: 'pano-numero', x: (x * U).toFixed(1), y: (-y * U).toFixed(1), 'text-anchor': 'middle', 'dominant-baseline': 'central' },
                a.nodo, a.codice + (a.oltre ? ' +' + a.oltre : ''));
        }
        gruppi.forEach((g, i) => {
            g.nodo = nodo('g', { class: 'pano-settore' }, scena);
            nodo('path', { class: 'pano-arco', d: arco(R_ARCO, g.a0 - ARCO_OLTRE, g.a1 + ARCO_OLTRE) }, g.nodo);
            // il nome segue il cerchio; in basso il percorso va al contrario, per restare dritto
            const mezzo = (g.a0 + g.a1) / 2, ampio = 1.1, sotto = mezzo > Math.PI / 2 && mezzo < 3 * Math.PI / 2;
            nodo('path', { id: 'pano-titolo-' + i, d: sotto ? arco(R_TITOLI, mezzo + ampio, mezzo - ampio) : arco(R_TITOLI, mezzo - ampio, mezzo + ampio) }, defs);
            const testo = nodo('textPath', { href: '#pano-titolo-' + i, startOffset: '50%' }, nodo('text', { class: 'pano-gruppo' }, g.nodo), g.nome);
            nodo('tspan', { class: 'pano-gruppo-conteggio' }, testo, '  ' + g.voci);
        });
        nodo('g', { class: 'pano-mie' }, scena);
        svg.replaceChildren(scena);
        segnaMie(false);
    }
    // un cerchio e due parole accanto alla pallina di chi ha appena parlato: restano finché qualcun altro non comincia
    function segnaMie(anima) {
        const gruppo = svg.querySelector('.pano-mie');
        if (!gruppo) return;
        gruppo.replaceChildren();
        if (mia === null) return;
        for (const p of perle.values()) {
            if (p.id !== mia || p.via) continue;
            const [x, y, r] = p.meta;
            const anello = nodo('circle', { class: 'pano-mia', cx: (x * U).toFixed(1), cy: (-y * U).toFixed(1), r: (r * U + 9).toFixed(1) }, gruppo);
            if (anima && !riduci) {
                anello.animate([{ opacity: 0, transform: 'scale(2.6)' }, { opacity: 1, transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.16, .7, .24, 1)' });
            }
            // la scritta sta fuori dalla fila, dalla parte in cui c'è posto per leggerla
            const angolo = articoli.get(p.codice).angolo, [tx, ty] = polare(Math.hypot(x, y) + r + .030, angolo), destra = Math.sin(angolo) >= 0;
            const scritta = nodo('text', { class: 'pano-mia-scritta', x: (tx * U + (destra ? 12 : -12)).toFixed(1), y: (-ty * U).toFixed(1),
                'text-anchor': destra ? 'start' : 'end', 'dominant-baseline': 'central' }, gruppo, 'la tua voce');
            if (anima && !riduci) scritta.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 500, fill: 'backwards' });
        }
    }

    // ------------------------------------------------------------ quello che è in evidenza
    function dentro(a) {
        if (!evidenza) return true;
        return a.codice === evidenza.articolo;
    }
    function evidenzia(nuova, forza = false) {
        if (!forza && JSON.stringify(nuova) === JSON.stringify(evidenza)) return;
        evidenza = nuova;
        for (const a of articoli.values()) a.nodo.classList.toggle('spento', !dentro(a));
        gruppi.forEach((g, i) => g.nodo.classList.toggle('spento', !!evidenza && articoli.get(evidenza.articolo)?.gruppo !== i));
        for (const f of fili) {
            const acceso = !evidenza || dentro(articoli.get(f.a)) || dentro(articoli.get(f.b));
            f.nodo.classList.toggle('spento', !acceso);
            f.nodo.classList.toggle('acceso', !!evidenza && acceso);
        }
        svg.classList.toggle('con-vincitore', !!vince);
        misuraDensita();
        vivo = true;
    }
    // i temi più presenti in quello che è in evidenza: [tema, quante opinioni]
    function temi(quanti) {
        const conti = new Map();
        for (const voce of dati.voci) {
            const visti = new Set();
            for (const { tema, articolo } of voce.temi || []) {
                const a = articoli.get(String(articolo)), chiave = pulito(tema);
                if (!a || !chiave || visti.has(chiave) || !dentro(a)) continue;
                visti.add(chiave);
                conti.set(chiave, (conti.get(chiave) || 0) + 1);
            }
        }
        return Array.from(conti).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'it')).slice(0, quanti);
    }
    function scriviTemi() {
        if (!elencoTemi) return;
        // con pochi dati una barra non deve riempirsi per un'opinione sola
        const righe = temi(7), massimo = Math.max(4, righe[0]?.[1] || 0);
        const a = evidenza && articoli.get(evidenza.articolo);
        elencoTemi.querySelector('.pano-temi-dove').textContent = !a ? 'In tutto il turno'
            : art(a.codice) + (titoloDi(a.codice) ? ', ' + titoloDi(a.codice) : '') + ' · ' + (a.voci.length ? a.voci.length + ' ' + opinioni(a.voci.length) : 'nessuna opinione');
        const lista = elencoTemi.querySelector('ol');
        const vecchie = new Map(Array.from(lista.children, (li) => [li.dataset.tema, li]));
        const prima = new Map(Array.from(vecchie, ([k, li]) => [k, li.getBoundingClientRect().top]));
        const nuove = righe.map(([tema, n]) => {
            let li = vecchie.get(tema);
            if (!li) {
                li = document.createElement('li');
                li.dataset.tema = tema;
                li.innerHTML = '<span class="pano-tema"></span><span class="pano-tema-n"></span><i aria-hidden="true"></i>';
                li.firstElementChild.textContent = tema;
                if (!riduci) li.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 160, fill: 'backwards' });
            }
            li.children[1].textContent = n;
            li.lastElementChild.style.setProperty('--quota', n / massimo);
            return li;
        });
        lista.replaceChildren(...nuove);
        if (riduci) return;
        for (const li of nuove) {
            const dy = (prima.get(li.dataset.tema) ?? null) === null ? 0 : prima.get(li.dataset.tema) - li.getBoundingClientRect().top;
            if (Math.abs(dy) > 1) li.animate([{ translate: '0 ' + dy + 'px' }, { translate: '0 0' }], { duration: 620, easing: 'cubic-bezier(.37, 0, .18, 1)' });
        }
    }
    // la scritta al centro: una riga piccola, una grande, una o due sotto
    function scriviCentro({ su = '', grande = '', giu = '', nota = '' }) {
        const chiave = [su, grande, giu, nota].join('|');
        if (chiave === scritto) return;
        scritto = chiave;
        const prima = centro.lastElementChild;
        const blocco = document.createElement('div');
        blocco.className = 'pano-racconto';
        for (const [classe, testo] of [['pano-su', su], ['pano-grande', grande], ['pano-giu', giu], ['pano-nota', nota]]) {
            if (!testo) continue;
            const p = document.createElement('p');
            p.className = classe;
            p.textContent = testo;
            blocco.append(p);
        }
        centro.append(blocco);
        if (riduci) { prima?.remove(); return; }
        prima?.animate([{}, { opacity: 0, transform: 'translateY(-8px)', filter: 'blur(5px)' }], { duration: 320, easing: 'ease-in', fill: 'forwards' })
            .finished.then(() => prima.remove(), () => prima.remove());
        blocco.animate([{ opacity: 0, transform: 'translateY(10px)', filter: 'blur(6px)' }, { opacity: 1, transform: 'none', filter: 'blur(0)' }],
            { duration: 720, delay: prima ? 180 : 0, easing: 'cubic-bezier(.16, .7, .24, 1)', fill: 'backwards' });
    }
    const opinioni = (n) => n === 1 ? 'opinione' : 'opinioni';
    const art = (codice) => 'Art.\u00a0' + codice;
    const piuDiscusso = () => Array.from(articoli.values()).reduce((s, a) => a.voci.length > (s?.voci.length || 0)
        || (a.voci.length && a.voci.length === s?.voci.length && (a.voci.at(-1).quota > s.voci.at(-1).quota)) ? a : s, null);
    // Il raggio del più discusso ha il numero in evidenza: lo stesso che si legge al centro.
    function segnaPrimo() {
        const primo = vince || piuDiscusso()?.codice;
        for (const a of articoli.values()) {
            const si = a.codice === primo;
            a.nodo.classList.toggle('primo', si);
            if (!si) continue;
            const testo = a.nodo.querySelector('.pano-numero'), largo = 17 + 9 * testo.textContent.length;
            const [x, y] = polare(R_NUMERI, a.angolo);
            a.nodo.insertBefore(nodo('rect', { class: 'pano-segno', x: (x * U - largo).toFixed(1), y: (-y * U - 25).toFixed(1), width: 2 * largo, height: 50, rx: 25 }), testo);
        }
    }
    // Al centro c'è sempre l'articolo più discusso in questo momento (a turno chiuso, quello che ha vinto).
    function racconta() {
        const primo = vince ? articoli.get(vince) : piuDiscusso(), n = dati.voci.length;
        if (!primo) { scriviCentro({ grande: '0', giu: 'opinioni in questo turno', nota: 'La prima voce darà forma al disegno' }); return; }
        const sue = primo.voci.length;
        scriviCentro({ su: vince ? 'Il più discusso del turno' : 'Il più discusso adesso', grande: art(primo.codice), giu: titoloDi(primo.codice) || '',
            nota: sue === n ? (n === 1 ? 'una sola opinione, per ora' : 'tutte le ' + n + ' opinioni') : sue + ' ' + opinioni(sue) + ' su ' + n });
    }
    // Con il mouse sopra un articolo si accende il suo raggio e a destra compaiono i suoi dati; il centro non cambia.
    function guarda(evento) {
        if (!visibile || guidata || vince || evento.pointerType === 'touch') return;
        const d = svg.getBoundingClientRect(), raggio = d.width / 2;
        const x = (evento.clientX - d.left) / raggio - 1, y = 1 - (evento.clientY - d.top) / raggio, r = Math.hypot(x, y);
        let scelto = null;
        if (r > R_FILI - .04 && r < .97) {
            const angolo = (Math.atan2(x, y) + 2 * Math.PI) % (2 * Math.PI);
            let minimo = .07;
            for (const a of articoli.values()) {
                const d = Math.abs(a.angolo - angolo);
                if (Math.min(d, 2 * Math.PI - d) < minimo) { minimo = Math.min(d, 2 * Math.PI - d); scelto = a.codice; }
            }
        }
        if (scelto) {
            sopra = true;
            clearTimeout(timer);
            if (evidenza?.articolo === scelto) return;
            evidenzia({ articolo: scelto });
            scriviTemi();
        } else lascia();
    }
    function torna() {
        evidenzia(vince ? { articolo: vince } : null);
        scriviTemi();
    }
    function lascia() {
        if (!sopra) return;
        sopra = false;
        clearTimeout(timer);
        timer = setTimeout(torna, RIPRESA);
    }
    const disco = tondo.querySelector('#tondoDisco');
    disco.addEventListener('pointermove', guarda, { passive: true });
    disco.addEventListener('pointerleave', lascia);

    // ------------------------------------------------------------ ogni fotogramma
    function mollaVerso(x, v, meta, k, dt) {
        const d = x - meta, c = v + k * d, e = Math.exp(-k * dt);
        return [meta + (d + c * dt) * e, (v - k * c * dt) * e];
    }
    const testi = () => [contenitore, centro, legenda, elencoTemi];
    function passoFotogramma(ora, dt) {
        const metaPresenza = guidata ? 1 : visibile ? 1 : 0;
        if (guidata || riduci) { presenza = metaPresenza; vPresenza = 0; }
        else if (presenza !== metaPresenza) {
            [presenza, vPresenza] = mollaVerso(presenza, vPresenza, metaPresenza, MOLLA_PRESENZA, dt);
            if (Math.abs(presenza - metaPresenza) < .002) { presenza = metaPresenza; vPresenza = 0; }
            vivo = true;
        }
        // la camera: guidata durante l'allontanamento, altrimenti un tuffo leggero quando la panoramica entra o esce
        const z = guidata?.z ?? 1 + TUFFO * (1 - sfuma(presenza)), c = guidata?.centro ?? [0, 0];
        const leggibile = (guidata ? guidata.scritte : 1) * sfuma(presenza);
        for (const e of testi()) {
            if (!e) continue;
            const o = e === centro && guidata ? 0 : leggibile;
            e.style.opacity = o.toFixed(3);
            e.style.visibility = o < .004 ? 'hidden' : 'visible';
        }
        // da molto vicino le scritte non ci sono: non si chiede al browser di ingrandirle
        if (leggibile > .004) vista.style.transform = z === 1 && !c[0] && !c[1] ? '' : 'translate(' + -c[0] * z * 50 + '%, ' + c[1] * z * 50 + '%) scale(' + z + ')';
        if (!vivo && !guidata) return { camera: [0, 0, 1], perle: [c[0], c[1], 1 / z], sollevata: sfuma(presenza), viva: false };
        let fermo = presenza === metaPresenza && !guidata;
        const elenco = [];
        for (const [chiave, p] of perle) {
            const acceso = !evidenza || p.codice === evidenza.articolo;
            const meta = p.via ? p.meta : [p.meta[0], p.meta[1], p.meta[2] * (vince && acceso ? 1.12 : 1), acceso ? 1 : SPENTA];
            for (let k = 0; k < 4; k++) {
                if (riduci) { p.ora[k] = meta[k]; continue; }
                [p.ora[k], p.vel[k]] = mollaVerso(p.ora[k], p.vel[k], meta[k], MOLLA, dt);
                if (Math.abs(p.ora[k] - meta[k]) < 2e-4 && Math.abs(p.vel[k]) < 2e-3) { p.ora[k] = meta[k]; p.vel[k] = 0; } else fermo = false;
            }
            if (p.via && p.ora[3] < .01) { perle.delete(chiave); continue; }
            if (p.ora[2] < 1e-4 || eroe === p.id || filaNascosta === p.codice) continue;
            elenco.push([p.ora[0], p.ora[1], p.ora[2], ...p.colore, limita(p.ora[3]) * sfuma(presenza), p.seme]);
        }
        let mossa = false;
        for (let i = 0; i < DENSITA; i++) {
            const d = densitaMeta[i] - densita[i];
            if (Math.abs(d) > .002) { densita[i] += d * (riduci ? 1 : 1 - Math.exp(-dt / .45)); mossa = true; }
        }
        if (tessuto) {
            tessuto.perle(presenza > .004 ? elenco : []);
            if (mossa) tessuto.densita(densita);
        } else if (riserva) disegnaRiserva(elenco);
        vivo = !fermo || mossa;
        return { camera: guidata ? [c[0], c[1], 1 / z] : [0, 0, 1], perle: [c[0], c[1], 1 / z], sollevata: sfuma(presenza), viva: true };
    }
    // senza WebGL le palline sono cerchi SVG dello stesso colore
    function disegnaRiserva(elenco) {
        while (riserva.childElementCount < elenco.length) nodo('circle', {}, riserva);
        while (riserva.childElementCount > elenco.length) riserva.lastChild.remove();
        elenco.forEach(([x, y, r, rosso, verde, blu, o], i) => {
            const e = riserva.children[i];
            e.setAttribute('cx', (x * U).toFixed(1)); e.setAttribute('cy', (-y * U).toFixed(1)); e.setAttribute('r', (r * U).toFixed(1));
            e.style.fill = css([rosso, verde, blu]);
            e.style.opacity = o;
        });
    }
    if (tessuto) tessuto.collega(passoFotogramma);
    else {
        let prec = performance.now();
        requestAnimationFrame(function giro(ora) {
            requestAnimationFrame(giro);
            passoFotogramma(ora, Math.min(.05, (ora - prec) / 1000));
            prec = ora;
        });
    }

    return {
        aggiorna, coloreEta,
        mostra(si) {
            if (visibile === si) return;
            visibile = si;
            vivo = true;
            clearTimeout(timer);
            sopra = false;
            if (si) { torna(); racconta(); } else if (mia !== null && !guidata) { mia = null; segnaMie(false); }
        },
        // chi guida la camera (ragionamento.js): { z, centro, scritte }, oppure null per tornare a riposo
        guida(camera) {
            guidata = camera;
            vivo = true;
        },
        // la pallina di un'opinione che in questo momento è disegnata da chi guida la sequenza
        nascondi(id) { eroe = id; vivo = true; },
        segnaMia(id, anima) { mia = id; segnaMie(anima); },
        // Le palline di un articolo, dalla prima all'ultima arrivata. Chi le prende (provvedimento.js) le disegna da sé.
        fila(codice) {
            return Array.from(perle.values()).filter((p) => p.codice === codice && !p.via)
                .sort((a, b) => Math.hypot(a.meta[0], a.meta[1]) - Math.hypot(b.meta[0], b.meta[1]))
                .map((p) => ({ x: p.ora[0], y: p.ora[1], raggio: p.ora[2], colore: p.colore }));
        },
        nascondiFila(codice) { filaNascosta = codice; vivo = true; },
        // dove vanno le palline di un'opinione e il loro colore: il posto principale è il primo
        posti(id) {
            const voce = dati.voci.find((v) => v.id === id);
            if (!voce) return [];
            return voce.articoli.map((codice) => perle.get(id + ':' + codice)).filter(Boolean).map((p) => {
                p.ora = [...p.meta];      // è già al suo posto: ci arriva la scena, non la pallina
                return { codice: p.codice, x: p.meta[0], y: p.meta[1], raggio: p.meta[2], colore: p.colore, angolo: articoli.get(p.codice).angolo };
            });
        },
        filo: (a, b) => puntiFilo(a, b),
        // i fili di un'opinione si tendono dopo che è arrivata
        tendi(id) {
            if (riduci) return;
            for (const f of fili) if (f.voci.some((v) => v.id === id)) {
                f.nodo.animate([{ strokeDasharray: '0 1' }, { strokeDasharray: '1 0' }], { duration: 1100, easing: 'cubic-bezier(.37, 0, .18, 1)' });
            }
        },
        get vincitore() { return vince; },
        get quante() { return dati.voci.length; }
    };
}
