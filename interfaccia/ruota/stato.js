// La ruota vive nella panoramica (umore coro). Numero e dettaglio sono locali a questa vista.
export const ARTICOLI = 54;
export const PASSO = 2 * Math.PI / ARTICOLI;
export const numeroDi = posizione => ((Math.round(posizione) % ARTICOLI) + ARTICOLI) % ARTICOLI + 1;

export function creaRuota({ vista, leggi }) {
    let attiva = false, posizione = 0, dettaglio = false, bloccata = false;
    let richiesta = null, scatto = null;

    // Un cambio di turno o di scena annulla anche la risposta che potrebbe arrivare dopo.
    function azzera(selezione = numeroDi(posizione)) {
        richiesta?.abort();
        richiesta = scatto = null;
        dettaglio = bloccata = false;
        posizione = selezione - 1;
        vista.azzera(selezione);
    }

    async function step(verso) {
        if (!attiva || bloccata || dettaglio || (verso !== 1 && verso !== -1)) return;
        // La destinazione continua oltre 54 in entrambe le direzioni. Solo l'ultimo
        // scatto può riabilitare il clic quando il disco si è fermato.
        posizione += verso;
        const corrente = scatto = Promise.resolve(vista.scatto(posizione));
        await corrente;
        if (scatto === corrente) scatto = null;
    }

    async function confirm() {
        if (!attiva || bloccata || scatto) return;
        bloccata = true;
        if (dettaglio) {
            richiesta?.abort();
            richiesta = null;
            await vista.chiudi();
            dettaglio = bloccata = false;
            return;
        }
        dettaglio = true;
        const numero = numeroDi(posizione);
        const controller = richiesta = new AbortController();
        const apertura = vista.apri();
        const dati = leggi(numero, controller.signal).catch(() => null);
        await apertura;
        if (controller.signal.aborted) return;
        bloccata = false;  // si può tornare alla ruota anche se il modello impiega molto tempo
        const risposta = await dati;
        if (controller.signal.aborted) return;
        bloccata = true;
        await vista.mostra(numero, risposta);
        if (!controller.signal.aborted) bloccata = false;
    }

    return {
        step, confirm, azzera,
        abilita(si) {
            if (attiva === si) return;
            attiva = si;
            if (!si) azzera();
        },
        get attiva() { return attiva; },
        get numero() { return numeroDi(posizione); },
        get dettaglio() { return dettaglio; },
        get bloccata() { return bloccata || !!scatto; }
    };
}
