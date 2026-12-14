// Dati locali e animazioni di OpinIA. Nessuna registrazione o richiesta al server.
import { creaTessuto } from '../tessuto/Tessuto.js';
import { misuraRighe } from '../tessuto/spazioTesto.js';
import { creaPanorama } from '../panorama.js';
import { creaRagionamento, LETTURA, TEMPI } from '../ragionamento.js';
import { creaTransizioni, PASSAGGIO } from '../transizioni.js';

const $ = id => document.getElementById(id);
const tondo = $('tondo'), tela = $('tessuto'), frase = $('tondoFrase');
const transizioni = creaTransizioni(tondo, false);
const seta = creaTessuto(tela, { materiale: 'raso', fase: 'lettura', livello: 0, ridotto: false });
const tessuto = seta.attivo ? seta : null;
const gruppi = [
    ['Principi fondamentali', 1, 12], ['Rapporti civili', 13, 28], ['Rapporti etico-sociali', 29, 34],
    ['Rapporti economici', 35, 47], ['Rapporti politici', 48, 54]
].map(([nome, da, a]) => ({ nome, codici: Array.from({ length: a - da + 1 }, (_, i) => String(i + da)) }));
const titoloEsempio = 'Diritto allo studio';
const panorama = creaPanorama({ tondo, tessuto, riduci: false, gruppi, titoloDi: c => c === '34' ? titoloEsempio : '' });
const voci = gruppi.flatMap(g => g.codici.flatMap(c =>
    Array.from({ length: c ** 3 % 9 }, (_, i) => ({ id: c + '-' + i, articoli: [c], temi: [] }))));
voci.push({ id: 'mia', articoli: ['34', '9'], temi: [] });
panorama.aggiorna({ gruppiConCodici: gruppi, voci });

const esempio = 'Vorrei più spazi verdi vicino alle scuole del mio quartiere.';
const tappe = [
    { tipo: 'capita', testo: LETTURA },
    { tipo: 'concetti', testo: 'Concetti', concetti: ['Scuola', 'Spazi verdi'] },
    { tipo: 'candidati', testo: 'Articoli', articoli: ['3', '9', '34'].map(codice => ({ codice })) },
    { tipo: 'scelta', testo: 'Articolo scelto', articolo: '34', titolo: titoloEsempio, nota: 'La tua proposta riguarda gli spazi dedicati all’istruzione.' }
];

let scena, esecuzione = 0, frame;
function stato(testo, quota = 0) {
    $('stato').textContent = testo;
    $('progresso').value = quota;
}

// Il progresso del finale usa le stesse durate della scena, compresa la sovrapposizione con il congedo.
function cronometro(inizio) {
    const colore = TEMPI.ritardoBordo + TEMPI.colore;
    const zoom = colore + TEMPI.tensione;
    const raccordo = zoom + TEMPI.distanza * TEMPI.raccordo;
    const fine = zoom + TEMPI.distanza;
    function passo(ora) {
        const ms = ora - inizio;
        const fase = ms < colore ? 'Colore sul bordo' : ms < zoom ? 'Tensione' :
            ms < raccordo - TEMPI.scatto ? 'Convogliamento' : ms < raccordo ? 'Scatto' : 'Panoramica';
        stato(fase, Math.max(0, ms / (fine + TEMPI.posa)));
        frame = requestAnimationFrame(passo);
    }
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(passo);
}

const illumina = () => tessuto?.imposta({ righe: misuraRighe(tela, [frase]) });
new ResizeObserver(() => { if ($('modo').value === 'voce') illumina(); }).observe(tondo);
tondo.addEventListener('click', e => tessuto?.reagisci(e));

function parlato() {
    stato('Voce simulata · Tocca il disco');
    const inizio = performance.now();
    const parole = esempio.split(' ');
    let precedente = -1;
    function passo(ora) {
        const ms = Math.max(0, ora - inizio);
        const t = Math.min(6500, ms);
        if (t >= 4000 && tondo.dataset.parlato !== 'pausa') {
            tondo.dataset.parlato = 'pausa';
            tessuto?.imposta({ fase: 'quiete' });
            stato('Respiro · Tocca il disco');
        }
        const n = Math.min(parole.length, Math.floor(t / 350) + 1);
        if (n !== precedente) {
            precedente = n;
            frase.textContent = parole.slice(0, n).join(' ');
            illumina();
        }
        tessuto?.imposta({ livello: t < 4000 ? .15 + .7 * Math.max(0, Math.sin(t * .024)) ** 2 : 0 });
        $('progresso').value = t / 6500;
        if (ms < 6500) frame = requestAnimationFrame(passo);
        else if ($('ciclo').checked) riproduci();
    }
    frame = requestAnimationFrame(passo);
}

export async function riproduci() {
    const id = ++esecuzione;
    cancelAnimationFrame(frame);
    scena?.chiudi();
    scena = null;
    delete tondo.dataset.parlato;
    delete document.body.dataset.fase;
    $('btnConferma').hidden = true;
    panorama.mostra(false);
    tondo.classList.remove('diviso', 'grafico-grande');
    frase.replaceChildren();
    const modo = $('modo').value;
    const voce = modo === 'voce';
    const dalFinale = modo === 'finale';
    $('durata').textContent = !tessuto ? 'WebGL assente' : voce ? 'Raso' :
        'Risucchio ' + Math.round(TEMPI.distanza * TEMPI.raccordo) + ' ms';
    tessuto?.imposta({ materiale: 'raso', fase: voce ? 'voce' : 'lettura', livello: 0, righe: [], pulsanti: [] });
    if (voce) return parlato();

    if (!dalFinale) {
        stato('Conferma');
        transizioni.prepara();
        document.body.dataset.fase = 'conferma';
        $('btnConferma').hidden = false;
        for (const parola of esempio.split(' ')) {
            const span = document.createElement('span');
            span.className = 'w';
            span.textContent = parola;
            frase.append(span, ' ');
        }
        illumina();
        tessuto?.imposta({ pulsanti: [{ id: 'conferma', riga: [0, -.62, .2, .06], stile: 'pieno' }] });
        await new Promise(resolve => setTimeout(resolve, PASSAGGIO.attesa + PASSAGGIO.entra));
        if (id !== esecuzione) return;
        tessuto?.imposta({ righe: [] });
        transizioni.prepara();
        $('btnConferma').hidden = true;
        delete document.body.dataset.fase;
        stato('Contrazione e lettura');
    }
    scena = creaRagionamento({
        tondo, tessuto, riduci: false, panorama, colore: panorama.coloreEta(1),
        parole: [...frase.children], pulsante: 'conferma'
    });
    for (const tappa of tappe) scena.aggiungi(tappa);
    scena.completa();
    await scena.inizia({ dalFinale, sceltaFinale: tappe.at(-1) });
    if (id !== esecuzione) return;
    tessuto?.imposta({ fase: 'coro' });
    cronometro(performance.now());
    await scena.sfumaLettura();
    if (id !== esecuzione) return;
    const lato = tondo.getBoundingClientRect().width;
    tondo.classList.add('diviso', 'grafico-grande');
    const scala = lato / tondo.getBoundingClientRect().width;
    tondo.style.transform = 'scale(' + scala + ')';
    await scena.diventa('mia', scala);
    if (id !== esecuzione) return;
    cancelAnimationFrame(frame);
    stato('Panoramica', 1);
    if ($('ciclo').checked) riproduci();
}
