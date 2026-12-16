// Pixel dell'intera tela, tempi in millisecondi. I gradini sono in ordine decrescente.
export const OTTIMIZZAZIONE = {
    pixelMax: 2.4e6,
    pixelRagionamento: [700000, 500000],
    finestra: 500,
    soglia: 22,
    fps: 30,
    tolleranza: 1,      // arrotondamento dei timestamp del browser
    dtMax: 50,
    sfocatura: 4,       // px, solo per i messaggi del ragionamento
};

// L'orologio è quello di ogni rAF, anche quando si conserva l'immagine precedente.
// La finestra misura il tempo reale, prima del limite di dt delle molle.
export function creaCadenza() {
    const { pixelMax, pixelRagionamento, finestra, soglia, fps, tolleranza } = OTTIMIZZAZIONE;
    const periodo = 1000 / fps;
    let inizio = null, intervalli = 0, gradino = 0, prossimo = 0;
    return {
        get tetto() { return inizio === null ? pixelMax : pixelRagionamento[gradino]; },
        passo(ora, ragionamento) {
            if (!ragionamento) {
                inizio = null;
                return true;
            }
            if (inizio === null) {
                inizio = prossimo = ora;
                intervalli = gradino = 0;
            } else {
                intervalli++;
                if (ora - inizio >= finestra) {
                    if ((ora - inizio) / intervalli > soglia && gradino + 1 < pixelRagionamento.length) gradino++;
                    inizio = ora;
                    intervalli = 0;
                }
            }
            const ritardo = ora - prossimo;
            if (ritardo < -tolleranza) return false;
            // Riaggancia i multipli quasi esatti (es. 59,94 Hz) e scarta gli arretrati dopo uno stallo.
            // Alle altre frequenze conserva la frazione di periodo per il prossimo rAF.
            if (ritardo <= tolleranza || ritardo >= periodo - tolleranza) prossimo = ora;
            prossimo += periodo;
            return true;
        }
    };
}
