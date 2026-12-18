// La panoramica del turno: 54 articoli in cerchio, una pallina per ogni opinione. È fatta della stessa seta del resto:
// le palline e il velo li disegna il tessuto (WebGL), qui ci sono i dati, l'impaginazione, le scritte (SVG) e la camera.
//
// Che cosa dice ogni segno
//   posizione     l'articolo, dentro i 5 gruppi della Costituzione, in senso orario dall'alto
//   altezza       quante opinioni ha l'articolo: le palline sono tutte uguali, si confrontano a occhio
//   colore        da quanto tempo è arrivata l'opinione: le ultime sono blu, poi schiariscono verso il lavanda
//   più articoli  un'opinione che ne tocca più d'uno ha una pallina su ciascuno
//   centro        l'articolo selezionato, sempre a ore 12
//   velo di seta  quanto si parla in quella direzione: si alza verso il centro dove le opinioni sono di più
// Tutte le misure sono in raggi del disco, con la y verso l'alto come nello shader.
import { spaziDiLettura } from './tipografia.js';
import { rgb } from './tessuto/token.js';
import { ARTICOLI, numeroDi, PASSO } from './ruota/stato.js';
import { MOVIMENTO } from './movimento.js';

const BASE = .405, CIMA = .774;                 // dove comincia e dove finisce lo spazio delle palline
const PASSO_MAX = .043, PASSO_MIN = .0185;      // da una pallina all'altra; sotto il minimo si scrive "+N"
const PIENO = .465;                             // raggio della pallina in quote del passo
const R_NUMERI = .814, R_ARCO = .916, R_TITOLI = .950;
const U = 1000;                                 // unità del viewBox per un raggio
const INGRANDIMENTO = .08;
const ARCO_OLTRE = 2.2 * Math.PI / 180;
const DENSITA = 64, LARGHEZZA_DENSITA = 10 * Math.PI / 180;
const MOLLA = 5.5, MOLLA_PRESENZA = 4;          // rad/s
const SPENTA = .15;                             // opacità di quello che non è in evidenza
const ETA_MINIMA = 12;                          // con poche opinioni la scala del colore non si apre tutta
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
export function creaPanorama({ tessuto, riduci, titoloDi }) {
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

    let dati = { voci: [] }, articoli = new Map(), gruppi = [], passo = PASSO_MAX;
    const perle = new Map();             // chiave "id:articolo" → pallina
    let presenza = 0, vPresenza = 0, visibile = false, guidata = null, eroe = null, vince = '';
    // Mentre l'opinione arriva: la pallina che porta la scena resta nascosta, le altre compaiono con questa opacità.
    let principale = null, affiorata = 0;
    let densita = new Float32Array(DENSITA), densitaMeta = new Float32Array(DENSITA), vivo = true, riserva = null;
    let mia = null, scritto = '', filaNascosta = null;
    let posizione = 0, copertura = 0;
    const attivo = () => String(numeroDi(posizione));

    // ------------------------------------------------------------ dai dati alle posizioni
    // I 54 raggi hanno la stessa distanza anche ai confini tra le cinque aree.
    function aggiorna({ gruppiConCodici, voci, vincitore = '' }) {
        dati = { voci };
        vince = vincitore;
        articoli = new Map();
        gruppi = gruppiConCodici.map((g, i) => {
            for (const codice of g.codici) {
                articoli.set(codice, { codice, gruppo: i, indice: Number(codice) - 1, voci: [] });
            }
            return { nome: g.nome, a0: (g.codici[0] - 1) * PASSO, a1: (g.codici.at(-1) - 1) * PASSO, voci: 0 };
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
                const distanza = BASE + (k + .5) * passo;
                let p = perle.get(chiave);
                if (!p) {
                    let seme = 0;
                    for (const c of chiave) seme = (seme * 31 + c.charCodeAt(0)) % 997;
                    perle.set(chiave, p = { chiave, id: voce.id, codice: a.codice, ora: [distanza, 0, 0], vel: [0, 0, 0], seme: seme / 997 });
                }
                p.via = false;
                p.articolo = a;
                p.meta = [distanza, passo * PIENO, 1];
                p.colore = coloreEta(voce.quota);
                p.gruppo = a.gruppo;
            });
        }
        for (const [chiave, p] of perle) if (!presenti.has(chiave)) { p.meta = [p.ora[0], 0, 0]; p.via = true; }
        disegnaScritte();
        orienta(posizione);
        segnaMie(false);
        evidenziaVincitore();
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
        // Le tacche della scala restano a metà strada fra due raggi.
        const misure = nodo('g', { class: 'pano-misure' }, scena);
        for (let n = 5; BASE + n * passo <= CIMA + .004; n += 5) {
            const r = BASE + n * passo;
            nodo('circle', { class: 'pano-misura', r: r * U }, misure);
            const [x, y] = polare(r, PASSO / 2);
            nodo('text', { class: 'pano-misura-numero', x: x * U, y: -y * U, 'text-anchor': 'middle', 'dominant-baseline': 'central' }, misure, n);
        }
        riserva = tessuto ? null : nodo('g', {}, scena);
        for (const a of articoli.values()) {
            a.nodo = nodo('g', { class: 'pano-articolo' + (a.voci.length ? '' : ' senza-voci') }, scena);
            a.nodo.dataset.articolo = a.codice;
            a.raggio = nodo('g', {}, a.nodo);
            a.spicchio = nodo('path', { class: 'pano-spicchio', d: 'M' + punto(BASE, -PASSO * .44) + 'L' + punto(R_NUMERI + .031, -PASSO * .44)
                + 'L' + punto(R_NUMERI + .031, PASSO * .44) + 'L' + punto(BASE, PASSO * .44) + 'Z' }, a.raggio);
            if (!a.voci.length) nodo('path', { class: 'pano-base', d: 'M0 -409V-425' }, a.raggio);
            a.etichetta = nodo('g', {}, a.nodo);
            const etichetta = a.codice + (a.oltre ? ' +' + a.oltre : '');
            const largo = 16 + 8 * etichetta.length;
            nodo('rect', { class: 'pano-segno', x: -largo, y: -24, width: 2 * largo, height: 48, rx: 24 }, a.etichetta);
            nodo('text', { class: 'pano-numero', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, a.etichetta, etichetta);
        }
        gruppi.forEach((g, i) => {
            g.nodo = nodo('g', { class: 'pano-settore' }, scena);
            nodo('path', { class: 'pano-arco', d: arco(R_ARCO, g.a0 - ARCO_OLTRE, g.a1 + ARCO_OLTRE) }, g.nodo);
            g.percorso = nodo('path', { id: 'pano-titolo-' + i }, defs);
            const testo = nodo('textPath', { href: '#pano-titolo-' + i, startOffset: '50%' }, nodo('text', { class: 'pano-gruppo' }, g.nodo), g.nome);
            nodo('tspan', { class: 'pano-gruppo-conteggio' }, testo, '  ' + g.voci);
        });
        nodo('g', { class: 'pano-mie' }, scena);
        svg.replaceChildren(scena);
    }

    // Un'unica posizione frazionaria per le scritte, le perle WebGL o SVG e il velo di densità.
    // La molla delle perle lavora solo su distanza, raggio e opacità, senza ritardo angolare sullo scatto.
    function orienta(passi) {
        posizione = passi;
        for (const a of articoli.values()) {
            const distanza = a.indice - passi;
            a.angolo = distanza * PASSO;
            const quota = Math.max(0, 1 - Math.abs(distanza - ARTICOLI * Math.round(distanza / ARTICOLI)));
            a.scala = 1 + INGRANDIMENTO * quota;
            a.spicchio.style.opacity = vince ? 0 : .14 * quota;
            a.nodo.setAttribute('transform', 'scale(' + a.scala + ')');
            a.raggio.setAttribute('transform', 'rotate(' + a.angolo * 180 / Math.PI + ')');
            a.etichetta.setAttribute('transform', 'translate(' + punto(R_NUMERI, a.angolo) + ')');
            a.nodo.classList.toggle('attivo', a.codice === attivo());
        }
        for (const g of gruppi) {
            g.nodo.setAttribute('transform', 'rotate(' + -passi * PASSO * 180 / Math.PI + ')');
            const mezzo = (g.a0 + g.a1) / 2, sotto = Math.cos(mezzo - passi * PASSO) < 0;
            if (sotto === g.sotto) continue;
            g.sotto = sotto;
            const ampio = sotto ? -1.1 : 1.1;
            g.percorso.setAttribute('d', arco(R_TITOLI, mezzo - ampio, mezzo + ampio));
        }
        posizionaMie();
        misuraDensita();
        racconta();
        vivo = true;
    }

    function coordinate(p, valori = p.ora) {
        const { angolo, scala } = p.articolo;
        return [...polare(valori[0] * scala, angolo), valori[1] * scala];
    }
    // un cerchio e due parole accanto alla pallina di chi ha appena parlato: restano finché qualcun altro non comincia
    function segnaMie(anima) {
        const gruppo = svg.querySelector('.pano-mie');
        if (!gruppo) return;
        gruppo.replaceChildren();
        if (mia === null) return;
        for (const p of perle.values()) {
            if (p.id !== mia || p.via) continue;
            const anello = nodo('circle', { class: 'pano-mia' }, gruppo);
            const scritta = nodo('text', { class: 'pano-mia-scritta' }, gruppo, 'la tua voce');
            p.segno = { anello, scritta };
            if (anima && !riduci) {
                anello.animate([{ opacity: 0, transform: 'scale(2.6)' }, { opacity: 1, transform: 'none' }], { duration: 900, easing: 'cubic-bezier(.16, .7, .24, 1)' });
                scritta.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 500, fill: 'backwards' });
            }
        }
        posizionaMie();
    }
    function posizionaMie() {
        if (mia === null) return;
        for (const p of perle.values()) {
            if (p.id !== mia || p.via || !p.segno) continue;
            const { anello, scritta } = p.segno;
            const [x, y, r] = coordinate(p, p.meta);
            anello.setAttribute('cx', x * U);
            anello.setAttribute('cy', -y * U);
            anello.setAttribute('r', r * U + 9);
            const laterale = Math.sin(p.articolo.angolo);
            const spazio = Math.hypot(x, y) + r + .055;
            const [tx, ty] = polare(spazio, p.articolo.angolo);
            scritta.setAttribute('x', tx * U);
            scritta.setAttribute('y', -ty * U);
            scritta.setAttribute('dominant-baseline', 'central');
            scritta.setAttribute('text-anchor', Math.abs(laterale) < .7 ? 'middle' : laterale > 0 ? 'start' : 'end');
            scritta.style.display = spazio > (Math.abs(laterale) < .7 ? .75 : .65) ? 'none' : '';
        }
    }

    // ------------------------------------------------------------ quello che è in evidenza
    function dentro(a) {
        return !vince || a.codice === vince;
    }
    function evidenziaVincitore() {
        for (const a of articoli.values()) {
            a.nodo.classList.toggle('spento', !dentro(a));
            a.nodo.classList.toggle('primo', a.codice === vince);
        }
        gruppi.forEach((g, i) => g.nodo.classList.toggle('spento', !!vince && articoli.get(vince)?.gruppo !== i));
        svg.classList.toggle('con-vincitore', !!vince);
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
        const a = articoli.get(vince);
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
    const opinioni = (n) => n === 1 ? 'opinione' : 'opinioni';
    const art = (codice) => 'Art.\u00a0' + codice;
    function racconta() {
        const codice = vince || attivo(), titolo = titoloDi(codice);
        const chiave = vince + '|' + codice + '|' + titolo;
        const primaVolta = !centro.firstElementChild;
        if (!primaVolta && chiave === scritto) return;
        if (primaVolta) {
            centro.innerHTML = `<div class="pano-racconto">
                <div class="pano-scelta"><p class="pano-codice"></p><p class="pano-titolo"></p></div>
                <p class="pano-invito"></p>
            </div>`;
        }
        const scelta = centro.querySelector('.pano-scelta');
        scelta.querySelector('.pano-codice').textContent = 'ART ' + codice;
        scelta.querySelector('.pano-titolo').textContent = spaziDiLettura(titolo || '');
        centro.querySelector('.pano-invito').textContent = vince ? 'Il più discusso del turno' : 'Clicca per esplorare';
        scritto = chiave;
        if (!primaVolta && !riduci) {
            // Scatti ravvicinati interrompono la transizione precedente. Numero e titolo
            // restano leggibili anche se la prossima animazione parte al primo fotogramma.
            scelta.getAnimations().forEach(a => a.cancel());
            scelta.animate([{ transform: 'translateY(3px)' }, { transform: 'none' }],
                { duration: MOVIMENTO.tempi.scattoRuota * .7, easing: 'ease-out' });
        }
    }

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
            // Al termine dello zoom il centro entra appena la camera libera la zona interna.
            const o = e === centro && guidata ? leggibile * sfuma((1.22 - z) / .20)
                : leggibile * (e === legenda || e === elencoTemi ? 1 - copertura : 1);
            e.style.opacity = o.toFixed(3);
            e.style.visibility = o < .004 ? 'hidden' : 'visible';
        }
        // da molto vicino le scritte non ci sono: non si chiede al browser di ingrandirle
        if (leggibile > .004) vista.style.transform = z === 1 && !c[0] && !c[1] ? '' : 'translate(' + -c[0] * z * 50 + '%, ' + c[1] * z * 50 + '%) scale(' + z + ')';
        if (!vivo && !guidata) return { camera: [0, 0, 1], perle: [c[0], c[1], 1 / z], sollevata: sfuma(presenza), viva: false };
        let fermo = presenza === metaPresenza && !guidata;
        const elenco = [];
        for (const [chiave, p] of perle) {
            const acceso = dentro(p);
            const meta = p.via ? p.meta : [p.meta[0], p.meta[1] * (vince && acceso ? 1.12 : 1), acceso ? 1 : SPENTA];
            for (let k = 0; k < 3; k++) {
                if (riduci) { p.ora[k] = meta[k]; continue; }
                [p.ora[k], p.vel[k]] = mollaVerso(p.ora[k], p.vel[k], meta[k], MOLLA, dt);
                if (Math.abs(p.ora[k] - meta[k]) < 2e-4 && Math.abs(p.vel[k]) < 2e-3) { p.ora[k] = meta[k]; p.vel[k] = 0; } else fermo = false;
            }
            if (p.via && p.ora[2] < .01) { perle.delete(chiave); continue; }
            const sua = eroe === p.id, opacita = sua ? affiorata : 1;
            if (p.ora[1] < 1e-4 || (sua && (p.codice === principale || !opacita)) || filaNascosta === p.codice) continue;
            elenco.push([...coordinate(p), ...p.colore, limita(p.ora[2]) * sfuma(presenza) * opacita, p.seme]);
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
        aggiorna, coloreEta, orienta, aggiornaCentro: racconta,
        copri(quota) { copertura = quota; },
        mostra(si) {
            if (visibile === si) return;
            visibile = si;
            vivo = true;
            if (si) { scriviTemi(); racconta(); } else if (mia !== null && !guidata) { mia = null; segnaMie(false); }
        },
        // chi guida la camera (ragionamento.js): { z, centro, scritte }, oppure null per tornare a riposo
        guida(camera) {
            guidata = camera;
            vivo = true;
        },
        // la pallina di un'opinione che in questo momento è disegnata da chi guida la sequenza
        nascondi(id) { eroe = id; principale = null; affiorata = 0; vivo = true; },
        // le altre palline dell'opinione nascosta compaiono al loro posto; codice è quella che porta la scena
        affiora(id, codice, opacita) { eroe = id; principale = codice; affiorata = opacita; vivo = true; },
        segnaMia(id, anima) { mia = id; segnaMie(anima); },
        // Le palline di un articolo, dalla prima all'ultima arrivata. Chi le prende (provvedimento.js) le disegna da sé.
        fila(codice) {
            return Array.from(perle.values()).filter((p) => p.codice === codice && !p.via)
                .sort((a, b) => a.meta[0] - b.meta[0])
                .map((p) => {
                    const [x, y, raggio] = coordinate(p);
                    return { x, y, raggio, colore: p.colore };
                });
        },
        nascondiFila(codice) { filaNascosta = codice; vivo = true; },
        // dove vanno le palline di un'opinione e il loro colore: il posto principale è il primo
        posti(id) {
            const voce = dati.voci.find((v) => v.id === id);
            if (!voce) return [];
            return voce.articoli.map((codice) => perle.get(id + ':' + codice)).filter(Boolean).map((p) => {
                p.ora = [...p.meta];      // è già al suo posto: ci arriva la scena, non la pallina
                const [x, y, raggio] = coordinate(p);
                return { codice: p.codice, x, y, raggio, colore: p.colore, angolo: p.articolo.angolo };
            });
        },
        get vincitore() { return vince; },
        get quante() { return dati.voci.length; }
    };
}
