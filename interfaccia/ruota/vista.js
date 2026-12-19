import { spaziDiLettura } from '../tipografia.js';
import { gsap } from '../lib/gsap.js';
import { MOVIMENTO } from '../movimento.js';

const opinioni = n => n === 1 ? '1 opinione' : n + ' opinioni';

export function creaVistaRuota({ panorama, foglio, titoloDi, riduci, opinioniProva }) {
    const tempi = MOVIMENTO.tempi;
    const testo = foglio.querySelector('.ruota-testo');
    const giro = { posizione: 0 };
    let animazione;
    function anima(oggetto, valori, ms, ease = 'sine.inOut') {
        if (riduci) {
            gsap.set(oggetto, valori);
            return;
        }
        return animazione = gsap.to(oggetto, { ...valori, duration: ms / 1000, ease });
    }
    function copri(opacity) {
        return anima(foglio, { opacity, onUpdate: () => panorama.copri(Number(foglio.style.opacity)) }, tempi.dettaglioRuota);
    }
    function riga(tag, classe, contenuto) {
        const nodo = document.createElement(tag);
        nodo.className = classe;
        nodo.textContent = spaziDiLettura(contenuto);
        testo.append(nodo);
    }
    function pulisci() {
        foglio.hidden = true;
        foglio.style.opacity = '0';
        testo.replaceChildren();
        panorama.copri(0);
    }
    return {
        azzera(numero) {
            animazione?.kill();
            pulisci();
            giro.posizione = numero - 1;
            panorama.orienta(giro.posizione);
        },
        scatto(posizione) {
            // Riparti dall'angolo effettivo, anche se il gesto si inverte prima dello snap.
            animazione?.kill();
            return new Promise(fine => {
                anima(giro, { posizione, onUpdate: () => panorama.orienta(giro.posizione),
                    onInterrupt: fine, onComplete: fine }, tempi.scattoRuota, 'power2.out');
            });
        },
        apri() {
            foglio.hidden = false;
            testo.style.opacity = '1';
            riga('p', 'ruota-attesa', 'Leggo le opinioni…');
            return copri(1);
        },
        mostra(numero, dati) {
            testo.replaceChildren();
            const titolo = dati?.titolo || titoloDi(numero);
            riga('h2', 'ruota-titolo', 'Articolo ' + numero + (titolo ? ' · ' + titolo : ''));
            if (dati?.provvedimento) {
                riga('p', 'ruota-proposta', dati.provvedimento);
                // quante voci non significa quante d'accordo
                const contrarie = dati.contrarie ? ', ' + dati.contrarie + ' in disaccordo' : '';
                riga('p', 'ruota-conteggio', 'Elaborato dall’IA sulla base di ' + opinioni(dati.basato_su) + contrarie + '.');
                if (!dati.aggiornato) riga('p', 'ruota-nota', 'Ultima versione disponibile. Totale del turno · ' + opinioni(dati.opinioni));
            } else if (dati?.opposte) {
                riga('p', 'ruota-proposta', 'Le opinioni raccolte su questo articolo chiedono cose opposte. Per ora non nasce nessuna proposta.');
                riga('p', 'ruota-conteggio', opinioni(dati.opinioni) + ' nel turno');
            } else if (dati?.opinioni === 0) {
                riga('p', 'ruota-proposta', 'In questo turno non sono ancora state raccolte opinioni su questo articolo.');
            } else {
                riga('p', 'ruota-proposta', 'La proposta non è disponibile. Riprova tra poco.');
                if (dati) riga('p', 'ruota-conteggio', opinioni(dati.opinioni) + ' nel turno');
            }
            if (opinioniProva.has(String(numero))) riga('p', 'ruota-nota', 'Le opinioni di prova sono escluse dal conteggio.');
            testo.scrollTop = 0;
            testo.style.opacity = '0';
            return anima(testo, { opacity: 1 }, tempi.dettaglioRuota / 2);
        },
        async chiudi() {
            await copri(0);
            pulisci();
        }
    };
}
