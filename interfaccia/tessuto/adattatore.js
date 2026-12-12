// Il tessuto dentro OpinIA. È una sola tela che non si ricrea mai: durante l'accesso sta nel disco dell'accesso, poi
// nel tondo. Cambia umore con le fasi (attributi del body e classi del tondo, solo letti) e reagisce alla voce
// (--livello, che materia.js scrive sul body durante l'ascolto e che il tessuto legge da sé).
import { creaTessuto } from './Tessuto.js';
import { umorePer } from './umori.js';
import { misuraSpazioTesto } from './spazioTesto.js';

const MATERIALE = new URLSearchParams(location.search).get('materiale') ?? 'raso';

// Solo i contenuti da leggere nel disco. Il cronometro e il livello della
// voce non devono spostare il bordo del bianco.
const TESTI = {
    saluto: '#btnProseguiAccesso > span',
    cerchi: '.accesso-indicazione',
    pronto: '#recTempoResiduo, #btnRec',
    ascolto: '#tondoFrase',
    trascrizione: '#tondoFrase, #tondoElabora',
    conferma: '.rec-grazie, #tondoFrase, .azioni button',
    avviso: '#tondoFrase, #btnRiprova',
    analisi: '#tondoFrase, #tondoElabora',
    concetti: '#tondoFrase, #tondoStato, #btnContinua',
    esito: '#tondoArticoli',
    decisione: '#decStato, #decVoci, #decPresentazione, #decRisultatoTesto'
};

function spazioPer(tela, contenitore, vista) {
    if (!TESTI[vista]) return null;
    const misura = misuraSpazioTesto(tela, contenitore.querySelectorAll(TESTI[vista]));
    // Durante il parlato c'è già posto per la prima riga, anche nelle pause.
    if (vista === 'ascolto') return Math.max(.70, misura ?? 0);
    if (vista === 'decisione' || vista === 'esito') return misura ?? 1;
    return misura;
}

// tela: il canvas, nel tondo subito sopra la sua superficie (.pano-sfondo); accesso: la sezione dell'accesso, nel
// cui disco la tela passa finché l'accesso è aperto (subito sopra .accesso-superficie)
export function avviaTessuto(tela, tondo, accesso, riduci) {
    if (!tela) return;
    const corpo = document.body;
    const umore = () => umorePer({ accesso: corpo.dataset.accesso, fase: corpo.dataset.fase, ruota: tondo.classList.contains('ruota-visibile') });
    let tessuto;
    try {
        tessuto = creaTessuto(tela, { materiale: MATERIALE, fase: umore(), ridotto: riduci });
    } catch (e) {
        // un materiale sbagliato non deve fermare l'avvio dell'app: si usa la seta e si dice cosa correggere
        console.error(`Tessuto: il materiale "${MATERIALE}" non si può usare, uso la seta.`, e);
        tessuto = creaTessuto(tela, { fase: umore(), ridotto: riduci });
    }
    if (!tessuto.attivo) return;   // senza WebGL la tela resta trasparente e il disco è quello di sempre

    // Un solo clic per mouse, tocco e attivazione da tastiera dei pulsanti.
    // In cattura la tela è ancora nel disco in cui è avvenuto il gesto.
    corpo.addEventListener('click', tessuto.reagisci, true);

    // La tela segue subito il disco visibile. Leggiamo le misure una sola volta
    // per fotogramma, dopo che anche i testi della nuova vista sono al loro posto.
    const nelTondo = tela.previousElementSibling;
    const nellAccesso = accesso.querySelector('.accesso-superficie');
    let richiesta = 0, spazioVoce = 0;
    function misura() {
        richiesta = 0;
        const { accesso: ingresso, fase, spazioTesto } = corpo.dataset;
        let vista = ingresso ?? fase;
        if (!ingresso && tondo.classList.contains('esito-visibile')) vista = 'decisione';
        if (vista === 'concetti' && tondo.matches('.diviso, .ruota-assegnazione')) vista = 'grafico';
        if (vista === 'analisi' && tondo.classList.contains('ruota-visibile')) vista = 'grafico';
        // Durante il ragionamento il bagliore ha un orologio proprio.
        let apertura = tondo.hasAttribute('data-ragionamento') ? 0 : spazioPer(tela, ingresso ? accesso : tondo, vista);
        // Le parole provvisorie possono scomparire mentre arriva la trascrizione.
        // Teniamo il loro spazio fino al testo definitivo, senza un movimento a vuoto.
        if (vista === 'ascolto') spazioVoce = apertura;
        else if (vista === 'trascrizione') apertura = Math.max(spazioVoce, apertura ?? 0);
        else spazioVoce = 0;
        const manuale = Number(spazioTesto);
        if (spazioTesto?.trim() && manuale >= 0 && manuale <= 1) apertura = manuale;
        tessuto.imposta({ fase: umore(), spazioTesto: apertura });
    }
    function aggiorna() {
        const casa = corpo.dataset.accesso ? nellAccesso : nelTondo;
        if (casa && tela.previousElementSibling !== casa) casa.after(tela);
        if (!richiesta) richiesta = requestAnimationFrame(misura);
    }
    aggiorna();
    const osserva = new MutationObserver(aggiorna);
    osserva.observe(corpo, { attributes: true, attributeFilter: ['data-fase', 'data-accesso', 'data-spazio-testo'] });
    osserva.observe(tondo, { attributes: true, attributeFilter: ['class', 'data-ragionamento'] });
    const dimensioni = new ResizeObserver(aggiorna);
    dimensioni.observe(tela);
    for (const elemento of corpo.querySelectorAll(Object.values(TESTI).join(', '))) {
        dimensioni.observe(elemento);
        osserva.observe(elemento, { childList: true, characterData: true, subtree: true,
            attributes: true, attributeFilter: ['hidden', 'class'] });
    }
    document.fonts?.ready.then(aggiorna);
    return tessuto;
}
