// Dati locali e animazioni di OpinIA. Nessuna registrazione o richiesta al server.
import { creaTessuto } from '../tessuto/Tessuto.js';
import { misuraRighe } from '../tessuto/spazioTesto.js';
import { creaPanorama } from '../panorama.js';
import { creaCollasso, creaRagionamento, LETTURA, MOVIMENTO_FINALE, TEMPI } from '../ragionamento.js';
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
const codiceEsempio = '34', titoloEsempio = 'Diritto allo studio';
const panorama = creaPanorama({ tessuto, riduci: false, titoloDi: c => c === codiceEsempio ? titoloEsempio : '' });
const voci = gruppi.flatMap(g => g.codici.flatMap(c =>
    Array.from({ length: c ** 3 % 9 }, (_, i) => ({ id: c + '-' + i, articoli: [c], temi: [] }))));
voci.push({ id: 'mia', articoli: [codiceEsempio, '9'], temi: [] });
panorama.orienta(Number(codiceEsempio) - 1);
panorama.aggiorna({ gruppiConCodici: gruppi, voci });

const esempio = 'Vorrei più spazi verdi vicino alle scuole del mio quartiere.';
const tappe = [
    { tipo: 'capita', testo: LETTURA },
    { tipo: 'concetti', testo: 'Concetti', concetti: ['Scuola', 'Spazi verdi'] },
    { tipo: 'candidati', testo: 'Articoli', articoli: ['3', '9', '34'].map(codice => ({ codice })) },
    { tipo: 'scelta', testo: 'Articolo scelto', articolo: codiceEsempio, titolo: titoloEsempio, nota: 'La tua proposta riguarda gli spazi dedicati all’istruzione.' },
    { tipo: 'scelta', testo: 'Secondo articolo', articolo: '9', titolo: 'Cultura, ricerca, paesaggio e ambiente', nota: 'Chiedi più verde vicino alle scuole.' },
    // Con due articoli la bozza è una sola misura e tiene insieme i due temi: l'effetto, poi la regola che lo giustifica.
    { tipo: 'bozza', testo: 'Ogni scuola del tuo quartiere avrebbe un cortile verde, con alberi e ombra.', codici: ['34', '9'],
        regola: 'Una legge darebbe ai Comuni un fondo per trasformare in giardini i cortili asfaltati delle scuole entro tre anni, con controlli pubblici sui lavori.',
        nota: 'Scritta dall’IA a partire dalla tua richiesta.' }
];
// L'opinione di esempio tocca due articoli, come la sua pallina nella panoramica. Si legge da qui in poi.
const scelte = tappe.filter(t => t.tipo === 'scelta');
const bozza = tappe.find(t => t.tipo === 'bozza');

const SCRITTE = { capita: 'Lettura dell’opinione', concetti: 'Parole chiave', candidati: 'Abbinamento dell’articolo', bozza: 'Prima bozza del cambiamento' };

let scena, esecuzione = 0, frame, attesa;
function stato(testo, quota = 0) {
    $('stato').textContent = testo;
    $('progresso').value = quota;
}

// La scritta sotto il disco nomina la tappa in corso. L'aura nasce con l'articolo.
function racconta(tipo) {
    clearTimeout(attesa);
    if (tipo !== 'scelta') return stato(SCRITTE[tipo] ?? 'Lettura dell’opinione');
    stato('Articolo e comparsa dell’aura');
    attesa = setTimeout(stato, TEMPI.ritardoBordo + TEMPI.colore, 'Lettura dell’articolo');
}

// Il progresso del finale usa la stessa curva della scena, dal congedo alla posa: un movimento solo, di cui la scritta
// nomina il tratto in corso.
function cronometro(inizio) {
    const collasso = creaCollasso();
    const pieno = collasso.istante(MOVIMENTO_FINALE.riempimento);
    function passo(ora) {
        const ms = ora - inizio;
        const fase = ms < pieno ? 'Chiusura dell’aura' : ms < TEMPI.collasso ? 'Zoom indietro' : 'Panoramica';
        stato(fase, Math.max(0, ms / (TEMPI.collasso + TEMPI.posa)));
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
    clearTimeout(attesa);
    scena?.chiudi();
    scena = null;
    delete tondo.dataset.parlato;
    delete document.body.dataset.fase;
    panorama.mostra(false);
    tondo.classList.remove('diviso', 'grafico-grande');
    frase.replaceChildren();
    const modo = $('modo').value;
    const voce = modo === 'voce';
    $('durata').textContent = !tessuto ? 'WebGL assente' : voce ? 'Raso' :
        'Collasso ' + Math.round(TEMPI.collasso) + ' ms';
    tessuto?.imposta({ materiale: 'raso', fase: voce ? 'voce' : 'lettura', livello: 0, righe: [], pulsanti: [] });
    if (voce) return parlato();

    // Dalla voce: le parole dette restano un attimo, poi si sciolgono nella luce. Non c'è conferma.
    if (modo === 'tutto') {
        stato('Fine della voce');
        transizioni.prepara();
        document.body.dataset.fase = 'ascolto';
        for (const parola of esempio.split(' ')) {
            const span = document.createElement('span');
            span.className = 'w';
            span.textContent = parola;
            frase.append(span, ' ');
        }
        illumina();
        await new Promise(resolve => setTimeout(resolve, PASSAGGIO.attesa + PASSAGGIO.entra));
        if (id !== esecuzione) return;
        tessuto?.imposta({ righe: [] });
        transizioni.prepara();
        delete document.body.dataset.fase;
        stato('Comparsa della luce');
    }
    scena = creaRagionamento({
        tondo, tessuto, riduci: false, panorama, colore: panorama.coloreEta(1),
        parole: [...frase.children], alPasso: racconta
    });
    // Articolo e aura parte subito dal risultato, senza la ricerca che lo annuncia, e prosegue con la bozza.
    if (modo === 'articolo') {
        for (const scelta of scelte) scena.aggiungi(scelta, true);
        scena.aggiungi(bozza);
    } else for (const tappa of tappe) scena.aggiungi(tappa);
    scena.completa();
    if (modo !== 'tutto') stato(modo === 'finale' ? 'Comparsa dell’aura' : 'Articolo e comparsa dell’aura');
    await scena.inizia({ da: modo === 'tutto' ? 'voce' : modo, sceltaFinale: scelte, bozzaFinale: bozza });
    if (id !== esecuzione) return;
    clearTimeout(attesa);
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
