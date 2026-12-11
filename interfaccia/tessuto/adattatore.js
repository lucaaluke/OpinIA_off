// Il tessuto dentro OpinIA. È una sola tela che non si ricrea mai: durante l'accesso sta nel disco dell'accesso, poi
// nel tondo. Cambia umore con le fasi (attributi del body e classi del tondo, solo letti) e reagisce alla voce
// (--livello, che materia.js scrive sul body durante l'ascolto e che il tessuto legge da sé).
import { creaTessuto } from './Tessuto.js';
import { umorePer } from './umori.js';

const MATERIALE = 'seta';   // il materiale dell'app: il nome di un materiale di materiali.js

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

    // l'umore segue le fasi, e la tela il disco visibile: si leggono solo attributi e classi, senza ricalcolare gli stili
    const nelTondo = tela.previousElementSibling;
    const nellAccesso = accesso.querySelector('.accesso-superficie');
    function aggiorna() {
        tessuto.imposta({ fase: umore() });
        const casa = corpo.dataset.accesso ? nellAccesso : nelTondo;
        if (casa && tela.previousElementSibling !== casa) casa.after(tela);
    }
    aggiorna();
    const osserva = new MutationObserver(aggiorna);
    osserva.observe(corpo, { attributes: true, attributeFilter: ['data-fase', 'data-accesso'] });
    osserva.observe(tondo, { attributes: true, attributeFilter: ['class'] });
}
