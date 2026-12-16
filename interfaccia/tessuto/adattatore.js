// Il tessuto dentro OpinIA. È una sola tela che non si ricrea mai: durante l'accesso sta nel disco dell'accesso, poi
// nel tondo. Cambia umore con le fasi (attributi del body e classi del tondo, solo letti) e reagisce alla voce
// (--livello, che materia.js scrive sul body durante l'ascolto e che il tessuto legge da sé).
import { creaTessuto } from './Tessuto.js';
import { umorePer } from './umori.js';
import { misuraRighe, misuraSpazioTesto } from './spazioTesto.js';

const parametri = new URLSearchParams(location.search);
const MATERIALE = parametri.get('materiale') ?? 'raso';
const pixelMax = Number(parametri.get('pixelMax'));

// I testi da leggere nel disco, fase per fase: la seta si illumina attorno alle loro righe.
// Il numero è quanta luce ricevono (1 se manca): il cronometro dell'ascolto ne ha solo un velo.
const TESTI = {
    saluto: [['#btnProseguiAccesso > span']],
    cerchi: [['.accesso-indicazione']],
    pronto: [['#recTempoResiduo'], ['#btnRec']],
    ascolto: [['#tondoTempo', .5], ['#tondoFrase']],
    trascrizione: [['#tondoFrase'], ['#tondoElabora']],
    conferma: [['.rec-grazie'], ['#tondoFrase']],
    avviso: [['#tondoFrase']],
    ragionamento: [['#tondoElabora [data-pezzo]:not([data-via])']],
    provvedimento: [['#decFoglio [data-pezzo]:not([data-via])']],
};
// Le viste piene di testo: una luce sola, tonda, che le contiene tutte.
const VISTE_PIENE = {
    esito: '#tondoArticoli'
};

// tela: il canvas, nel tondo subito sopra la sua superficie (.pano-sfondo); accesso: la sezione dell'accesso, nel
// cui disco la tela passa finché l'accesso è aperto (subito sopra .accesso-superficie)
export function avviaTessuto(tela, tondo, accesso, riduci) {
    if (!tela) return;
    const corpo = document.body;
    const umore = () => umorePer({ accesso: corpo.dataset.accesso, fase: corpo.dataset.fase, provvedimento: 'provvedimento' in tondo.dataset });
    let tessuto;
    try {
        tessuto = creaTessuto(tela, { materiale: MATERIALE, fase: umore(), ridotto: riduci });
    } catch (e) {
        // un materiale sbagliato non deve fermare l'avvio dell'app: si usa la seta e si dice cosa correggere
        console.error(`Tessuto: il materiale "${MATERIALE}" non si può usare, uso la seta.`, e);
        tessuto = creaTessuto(tela, { fase: umore(), ridotto: riduci });
    }
    if (!tessuto.attivo) return;   // senza WebGL la tela resta trasparente e il disco è quello di sempre
    if (Number.isFinite(pixelMax) && pixelMax >= 1) tessuto.imposta({ risoluzioneMax: pixelMax });

    tondo.dataset.seta = '';        // i pulsanti sono gocce disegnate qui: il foglio di stile toglie il loro fondo

    // I pulsanti con data-goccia sono gocce di seta appoggiate sulla luce: qui se ne misura la forma e si ascolta il tocco.
    const pulsanti = Array.from(tondo.querySelectorAll('[data-goccia]'));
    const tocchi = new Map();
    function misuraPulsanti() {
        const disco = tela.getBoundingClientRect(), raggio = Math.min(disco.width, disco.height) / 2;
        if (!raggio || corpo.dataset.accesso) return [];
        return pulsanti.filter((b) => b.offsetWidth && !b.closest('[hidden], [inert]')).map((b) => {
            // la misura dell'impaginazione: le animazioni d'ingresso del pulsante non spostano la goccia
            let x = b.offsetWidth / 2, y = b.offsetHeight / 2;
            for (let n = b; n && n !== tela.parentElement; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
            const meta = tela.offsetWidth / 2;
            return { id: b.id, stile: b.dataset.goccia, tocco: tocchi.get(b) ?? 0,
                riga: [(x - meta) / meta, (meta - y) / meta, b.offsetWidth / 2 / meta, b.offsetHeight / 2 / meta] };
        });
    }
    for (const b of pulsanti) {
        const tocca = (quanto) => () => { tocchi.set(b, quanto); aggiorna(); };
        b.addEventListener('pointerenter', tocca(1));
        b.addEventListener('pointerleave', tocca(0));
        b.addEventListener('pointerdown', tocca(-1));
        b.addEventListener('pointerup', tocca(1));
        b.addEventListener('focus', () => { if (b.matches(':focus-visible')) tocca(1)(); });
        b.addEventListener('blur', tocca(0));
    }

    // Un solo clic per mouse, tocco e attivazione da tastiera dei pulsanti.
    // In cattura la tela è ancora nel disco in cui è avvenuto il gesto.
    corpo.addEventListener('click', tessuto.reagisci, true);

    // La tela segue subito il disco visibile. Leggiamo le misure una sola volta
    // per fotogramma, dopo che anche i testi della nuova vista sono al loro posto.
    const nelTondo = tela.previousElementSibling;
    const nellAccesso = accesso.querySelector('.accesso-superficie');
    let richiesta = 0, ragionamento = false;
    function misura() {
        richiesta = 0;
        const { accesso: ingresso, fase, spazioTesto } = corpo.dataset;
        let vista = ingresso ?? fase;
        if (!ingresso && tondo.hasAttribute('data-provvedimento')) vista = 'provvedimento';
        if (tondo.hasAttribute('data-ragionamento')) vista = 'ragionamento';
        const contenitore = ingresso ? accesso : tondo;
        const righe = misuraRighe(tela, (TESTI[vista] ?? [])
            .flatMap(([selettore, luce = 1]) => Array.from(contenitore.querySelectorAll(selettore), (e) => [e, luce])));
        let apertura = 0;
        if (VISTE_PIENE[vista]) apertura = misuraSpazioTesto(tela, contenitore.querySelectorAll(VISTE_PIENE[vista])) ?? 1;
        const manuale = Number(spazioTesto);
        if (spazioTesto?.trim() && manuale >= 0 && manuale <= 1) apertura = manuale;
        tessuto.imposta({ fase: umore(), righe, spazioTesto: apertura, pulsanti: misuraPulsanti() });
    }
    function aggiorna() {
        // Al congedo ('accumulo') la fase del body è ancora 'concetti', ma inizia già il grafico.
        const scena = tondo.dataset.ragionamento;
        const lettura = scena === 'bevuta' || scena === 'lettura';
        if (ragionamento !== lettura) {
            ragionamento = lettura;
            tessuto.imposta({ ragionamento });
        }
        const casa = corpo.dataset.accesso ? nellAccesso : nelTondo;
        if (casa && tela.previousElementSibling !== casa) casa.after(tela);
        if (!richiesta) richiesta = requestAnimationFrame(misura);
    }
    aggiorna();
    const osserva = new MutationObserver(aggiorna);
    osserva.observe(corpo, { attributes: true, attributeFilter: ['data-fase', 'data-accesso', 'data-spazio-testo'] });
    osserva.observe(tondo, { attributes: true, attributeFilter: ['class', 'data-ragionamento', 'data-provvedimento'] });
    const dimensioni = new ResizeObserver(aggiorna);
    dimensioni.observe(tela);
    const letti = [...Object.values(TESTI).flat().map(([selettore]) => selettore), ...Object.values(VISTE_PIENE)].join(', ');
    for (const elemento of corpo.querySelectorAll(letti + ', #tondoElabora, #decFoglio, [data-goccia]')) {
        dimensioni.observe(elemento);
        osserva.observe(elemento, { childList: true, characterData: true, subtree: true,
            attributes: true, attributeFilter: ['hidden', 'class'] });
    }
    document.fonts?.ready.then(aggiorna);
    return tessuto;
}
