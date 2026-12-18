// Lega le parole brevi al loro complemento. Il browser bilancia le righe alla larghezza disponibile.
// Si interviene solo sulla spaziatura a schermo, mai sul testo archiviato.
const LEGAME = /^(?:e|o|a|è|i|il|lo|la|le|gli|un|una|uno|di|da|in|su|al|ai|alla|alle|agli|del|dei|della|delle|degli|nel|nella|nelle|dal|dalla|con|per|tra|fra|che|tuo|tua|tuoi|tue|due|tre|art\.|articol[oi]|\d+)$/iu;

export function spaziDiLettura(testo) {
    // Si parte da destra per mantenere insieme ad esempio «i 30 giorni».
    // Il limite evita gruppi troppo larghi sui dischi più piccoli.
    const parole = testo.trim().split(/\s+/);
    const gruppi = [];
    for (let i = parole.length - 1; i >= 0; i--) {
        const parola = parole[i], ultimo = gruppi.length - 1;
        if (ultimo >= 0 && LEGAME.test(parola) && parola.length + gruppi[ultimo].length < 18) {
            gruppi[ultimo] = parola + '\u00a0' + gruppi[ultimo];
        } else gruppi.push(parola);
    }
    return gruppi.reverse().join(' ');
}

// Gli elementi inline-block possono spezzare la riga anche accanto a uno spazio non separabile.
// Racchiudi ogni gruppo senza perdere l'animazione individuale delle parole.
export function paroleAnimate(paragrafo, testo) {
    const parole = [];
    for (const gruppo of spaziDiLettura(testo).split(' ')) {
        const unita = document.createElement('span');
        unita.className = 'unita-testo';
        for (const parola of gruppo.split('\u00a0')) {
            if (unita.firstChild) unita.append(' ');
            const nodo = document.createElement('span');
            nodo.textContent = parola;
            unita.append(nodo);
            parole.push(nodo);
        }
        if (paragrafo.firstChild) paragrafo.append(' ');
        paragrafo.append(unita);
    }
    return parole;
}
