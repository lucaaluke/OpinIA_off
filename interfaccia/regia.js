// Quello che hanno in comune le due sequenze guidate, l'opinione che diventa pallina (ragionamento.js) e le palline che
// diventano provvedimento (provvedimento.js): un corpo di luce sul tessuto e un orologio solo per tutto quello che si muove.
import { leggiColori } from './tessuto/token.js';
import { OTTIMIZZAZIONE } from './tessuto/ottimizzazione.js';

export const limita = t => Math.min(1, Math.max(0, t));
export const tra = (a, b, t) => a + (b - a) * t;
export const sfuma = t => { t = limita(t); return t * t * (3 - 2 * t); };

// Come si presenta un corpo. materia: una goccia di seta, con bordo e volume. luce: un gradiente che si allarga, senza
// spigoli né pieghe. Le quattro misure sono morbidezza del bordo, ondulazione, volume e luce all'interno.
export const ASPETTO = {
    materia: { forma: [.006, .060, .46, 0], velo: 0, luce: 0, tinta: .96 },
    perla: { forma: [.006, .030, .30, 0], velo: .68, luce: 0, tinta: .92 },      // la pallina vista da vicino
    luce: { forma: [.30, .115, 0, .96], velo: 1, luce: 1, tinta: .34 }
};
export const mescola = (a, b, t) => ({
    forma: a.forma.map((x, i) => tra(x, b.forma[i], t)), velo: tra(a.velo, b.velo, t), luce: tra(a.luce, b.luce, t), tinta: tra(a.tinta, b.tinta, t)
});

// Una molla senza rimbalzo: se la meta cambia a metà strada riparte dalla velocità che ha già.
export function creaMolla(valore) {
    let velocita = 0;
    return {
        valore,
        passo(meta, rigidezza, dt) {
            const d = this.valore - meta, k = velocita + rigidezza * d, e = Math.exp(-rigidezza * dt);
            this.valore = meta + (d + k * dt) * e;
            velocita = (velocita - rigidezza * k * dt) * e;
            return this.valore;
        }
    };
}

// La scena: il corpo sul tessuto e l'orologio che lo muove, lo stesso con cui si disegna.
export function creaScena(tessuto) {
    const chiara = leggiColori().uLavanda;      // da luce un corpo vira verso il lavanda, qualunque fosse il suo colore
    const corpo = { gocce: [], tinte: [], forma: ASPETTO.materia.forma, velo: 0, copertura: 1 };
    const luce = { apertura: 0, stoffa: 0, moto: 1, corpo, fuori: [1, 0], passo: null };
    const sblocchi = new Set();      // le attese in corso: l'uscita anticipata le risolve tutte
    let annullata = false, richiesta = 0, prec = performance.now();
    return {
        corpo, luce,
        get annullata() { return annullata; },
        // gocce: [x, y, raggio, legame]; tinta: [r, g, b] oppure una per goccia; aspetto: vedi ASPETTO
        disegna(gocce, tinta, aspetto) {
            const una = typeof tinta[0] === 'number';
            corpo.gocce = gocce;
            corpo.tinte = gocce.map((_, i) => [...(una ? tinta : tinta[i]).map((c, k) => tra(c, chiara[k], .85 * aspetto.luce)), aspetto.tinta]);
            corpo.forma = aspetto.forma;
            corpo.velo = aspetto.velo;
        },
        // chiama passo(ms, dt) a ogni fotogramma finché non restituisce vero; l'uscita anticipata risolve con false
        // Due tratti con la stessa origine restano a tempo anche durante il cambio di scena.
        scorri(passo, origine) {
            if (annullata) return Promise.resolve(false);
            return new Promise((resolve, reject) => {
                sblocchi.add(resolve);
                const inizio = performance.now();
                const zero = origine ?? inizio;
                const frame = ora => {
                    try {
                        const dt = Math.min(OTTIMIZZAZIONE.dtMax, Math.max(0, ora - prec)) / 1000;
                        prec = ora;
                        if (passo(Math.max(0, ora - zero), dt)) { if (luce.passo === frame) luce.passo = null; sblocchi.delete(resolve); resolve(true); }
                        else if (!tessuto) richiesta = requestAnimationFrame(frame);
                    } catch (errore) { luce.passo = null; reject(errore); }
                };
                luce.passo = frame;
                if (!tessuto) frame(inizio);
            });
        },
        // un'attesa senza disegno
        aspetta(ms) {
            if (annullata) return Promise.resolve(false);
            return new Promise(resolve => {
                const fine = v => { clearTimeout(timer); sblocchi.delete(fine); resolve(v); };
                const timer = setTimeout(() => fine(true), ms);
                sblocchi.add(fine);
            });
        },
        annulla() {
            annullata = true;
            cancelAnimationFrame(richiesta);
            luce.passo = null;
            for (const sblocca of [...sblocchi]) sblocca(false);
        }
    };
}
