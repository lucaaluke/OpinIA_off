// Dove sta il testo dentro il disco. Due misure: le righe, a cui la luce della seta fa posto una per una
// (misuraRighe), e l'apertura tonda che le contiene tutte, per le viste con molto testo (misuraSpazioTesto).
import { RIGHE_MAX } from './shader/frammento.js';

const RAGGIO_BIANCO = .60;   // nel frammento GLSL la luce tonda arriva al 60% del raggio a spazioTesto = 1
const MARGINE = .065;        // frazione del raggio del disco
const STESSA_RIGA = .5;      // due pezzi sono sulla stessa riga se si sovrappongono in verticale almeno per metà
const VICINI = .16;          // ...e se tra loro c'è meno di questo (in raggi): due colonne restano due luci

const visibile = (elemento) => {
    if (!elemento.textContent.trim() || elemento.closest('[hidden], [inert]')) return false;
    const area = elemento.getBoundingClientRect();
    return !!area.width && !!area.height && getComputedStyle(elemento).visibility !== 'hidden';
};

// I rettangoli delle parole al loro posto definitivo. Le parole del parlato (.w) stanno ancora scivolando quando si
// misura: per loro valgono le posizioni dell'impaginazione, che le trasformazioni non toccano.
function pezzi(elemento) {
    const area = elemento.getBoundingClientRect();
    const parole = elemento.getElementsByClassName('w');
    if (parole.length) {
        const casa = parole[0].offsetParent, origine = casa.getBoundingClientRect();
        const scala = origine.width / casa.offsetWidth || 1;
        const scorre = casa === elemento || casa.contains(elemento) ? elemento.scrollTop : 0;
        return Array.from(parole, (w) => {
            const left = origine.left + w.offsetLeft * scala, top = origine.top + (w.offsetTop - scorre) * scala;
            return { left, top, right: left + w.offsetWidth * scala, bottom: top + w.offsetHeight * scala };
        }).filter((r) => r.bottom > area.top + 2 && r.top < area.bottom - 2);
    }
    const stile = getComputedStyle(elemento);
    if (Number.parseFloat(stile.borderTopWidth) > 0) return [area];   // un pulsante con il bordo: conta la sua forma
    const testo = document.createRange();
    testo.selectNodeContents(elemento);
    return Array.from(testo.getClientRects()).filter((r) => r.width && r.height);
}

// Le righe di testo in raggi del disco, con la y verso l'alto come nello shader: [x, y, metà larghezza, metà altezza,
// luce]. elementi: gli elementi da leggere, oppure coppie [elemento, luce]. Più righe di quante lo shader ne accetti si
// uniscono a gruppi di righe vicine.
export function misuraRighe(tela, elementi) {
    const disco = tela.getBoundingClientRect();
    const raggio = Math.min(disco.width, disco.height) / 2;
    if (!raggio) return [];
    const cx = disco.left + disco.width / 2, cy = disco.top + disco.height / 2;
    const righe = [];
    for (const voce of elementi) {
        const [elemento, luce] = Array.isArray(voce) ? voce : [voce, 1];
        if (!visibile(elemento)) continue;
        let corrente = null;
        for (const r of pezzi(elemento)) {
            const alto = r.bottom - r.top;
            const stessa = corrente && Math.min(r.bottom, corrente.bottom) - Math.max(r.top, corrente.top) > alto * STESSA_RIGA
                && r.left - corrente.right < VICINI * raggio;
            if (stessa) {
                corrente.left = Math.min(corrente.left, r.left); corrente.right = Math.max(corrente.right, r.right);
                corrente.top = Math.min(corrente.top, r.top); corrente.bottom = Math.max(corrente.bottom, r.bottom);
            } else righe.push(corrente = { left: r.left, right: r.right, top: r.top, bottom: r.bottom, luce });
        }
    }
    while (righe.length > RIGHE_MAX) {
        // si uniscono le due righe consecutive più vicine: la forma d'insieme non cambia
        let scelta = 0, minimo = Infinity;
        for (let i = 0; i + 1 < righe.length; i++) {
            const alto = Math.max(righe[i].bottom, righe[i + 1].bottom) - Math.min(righe[i].top, righe[i + 1].top);
            if (alto < minimo) { minimo = alto; scelta = i; }
        }
        const [a, b] = righe.splice(scelta, 2);
        righe.splice(scelta, 0, { left: Math.min(a.left, b.left), right: Math.max(a.right, b.right),
            top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom), luce: Math.max(a.luce, b.luce) });
    }
    return righe.map((r) => [
        ((r.left + r.right) / 2 - cx) / raggio, (cy - (r.top + r.bottom) / 2) / raggio,
        (r.right - r.left) / 2 / raggio, (r.bottom - r.top) / 2 / raggio, r.luce
    ]);
}

// Quanto deve aprirsi la luce tonda perché il testo ci stia?
// Il Range misura le righe, anche quando il contenitore ha una larghezza fissa.
export function misuraSpazioTesto(tela, elementi) {
    const disco = tela.getBoundingClientRect();
    const raggio = Math.min(disco.width, disco.height) / 2;
    if (!raggio) return null;
    const x = disco.left + disco.width / 2, y = disco.top + disco.height / 2;
    const testo = document.createRange();
    let distanza = 0;
    for (const elemento of elementi) {
        if (!visibile(elemento)) continue;
        testo.selectNodeContents(elemento);
        // Quando si scorre una trascrizione l'area da proteggere resta la stessa.
        const righe = elemento.scrollHeight > elemento.clientHeight + 1 ? [elemento.getBoundingClientRect()] : testo.getClientRects();
        for (const r of righe) {
            if (!r.width || !r.height) continue;
            const dx = Math.max(x - r.left, r.right - x);
            const dy = Math.max(y - r.top, r.bottom - y);
            distanza = Math.max(distanza, Math.hypot(dx, dy));
        }
    }
    return distanza ? Math.min(1, (distanza / raggio + MARGINE) / RAGGIO_BIANCO) : null;
}
