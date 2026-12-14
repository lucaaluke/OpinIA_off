import { PRESET } from '../movimento.js';

// Percorso nel preset, etichetta, minimo, massimo, passo.
export const GRUPPI = {
    'Tensione e risucchio': [
        ['tempi.ritardoBordo', 'Ritardo bordo · ms', 0, 2000, 10],
        ['tempi.colore', 'Colore · ms', 200, 5000, 10],
        ['tempi.tensione', 'Tensione · ms', 100, 8000, 10],
        ['tempi.dissolvenzaArticolo', 'Sfuma articolo · ms', 200, 5000, 10],
        ['finale.bordo', 'Centro chiaro', .3, 1, .01],
        ['finale.attrazione', 'Attrazione', .01, .5, .01],
        ['finale.convogliato', 'Convogliamento', .01, .65, .01],
        ['tempi.scatto', 'Scatto · ms', 50, 1500, 10],
        ['finale.esponente', 'Esponente', .1, 10, .1]
    ],
    'Spirale e gradiente': [
        ['onda.giro', 'Rotazione · rad', -12, 12, .1],
        ['onda.piega', 'Piega', 0, 1.5, .01],
        ['onda.cresta', 'Nitidezza cresta', 5, 200, 1],
        ['onda.spinta', 'Spinta radiale', 0, 1, .01],
        ['onda.rilievo', 'Rilievo', 0, 1, .01],
        ['onda.interno', 'Luce interna', 0, 1, .01]
    ],
    'Zoom e panoramica': [
        ['tempi.distanza', 'Zoom · ms', 1000, 10000, 10],
        ['tempi.raccordo', 'Quota risucchio', .15, .8, .01],
        ['tempi.divisione', 'Quota divisione', .05, .85, .01],
        ['finale.inizioZoom', 'Curva iniziale', 1, 3, .1],
        ['finale.fineZoom', 'Curva finale', 1.1, 5, .1],
        ['tempi.posa', 'Posa · ms', 0, 4000, 10]
    ],
    'Conferma e lettura · ms': [
        ['tempi.bevuta', 'Contrazione', 100, 3000, 10],
        ['tempi.respiro', 'Pausa iniziale', 0, 2000, 10],
        ['tempi.lettura.capita', 'Lettura opinione', 200, 6000, 10],
        ['tempi.lettura.concetti', 'Parole chiave', 200, 10000, 10],
        ['tempi.lettura.candidati', 'Articoli vicini', 200, 10000, 10],
        ['tempi.lettura.scelta', 'Articolo scelto', 200, 10000, 10],
        ['tempi.lettura.altro', 'Altri messaggi', 200, 6000, 10],
        ['tempi.lettura.parola', 'Per parola', 0, 500, 10],
        ['tempi.lettura.massimo', 'Limite lettura', 500, 15000, 10]
    ],
    'Transizioni dei testi · ms': [
        ['tempi.ingresso', 'Comparsa', 100, 3000, 10],
        ['tempi.numero', 'Numero articolo', 100, 4000, 10],
        ['tempi.ritardoTitolo', 'Ritardo risultato', 0, 3000, 10],
        ['tempi.congedo', 'Congedo iniziale', 50, 2000, 10],
        ['passaggio.entra', 'Ingresso generale', 100, 3000, 10],
        ['passaggio.esce', 'Uscita generale', 100, 3000, 10]
    ],
    'Espansione del bagliore': [
        ['crescita.inizio', 'Goccia iniziale', .05, .4, .01],
        ['crescita.ascolto', 'Ascolto', .25, 1, .01],
        ['crescita.capita', 'Lettura opinione', .3, 1.2, .01],
        ['crescita.concetti', 'Parole chiave', .4, 1.3, .01],
        ['crescita.candidati', 'Articoli vicini', .5, 1.5, .01],
        ['crescita.scelta', 'Articolo scelto', 1.15, 2.5, .01],
        ['crescita.piena', 'Soglia di fine', 1.12, 2, .01],
        ['crescita.cresce', 'Crescita · rad/s', .5, 8, .1],
        ['crescita.riempie', 'Riempimento · rad/s', .5, 8, .1]
    ],
    'Luce sul parlato': [
        ['luce.sposta', 'Spostamento · rad/s', 1, 16, .1],
        ['luce.accende', 'Apertura · rad/s', 1, 16, .1],
        ['luce.spegne', 'Chiusura · rad/s', 1, 16, .1],
        ['luce.alone', 'Alone', 0, .6, .01],
        ['luce.voce', 'Espansione voce', 0, .4, .01]
    ],
    'Voce e respiro': [
        ['voce.pieghe', 'Pieghe', 0, 1.2, .01],
        ['voce.guadagno', 'Forza sillabe', 0, 6, .1],
        ['voce.raffica', 'Raffica · s', .05, 2, .01],
        ['voce.respiro', 'Respiro · s', 1, 16, .1],
        ['voce.umore', 'Cambio di fase · s', .1, 5, .1]
    ],
    'Risposta al tocco': [
        ['tocco.durata', 'Durata · s', .4, 4, .01],
        ['tocco.variazione', 'Variazione · s', 0, .8, .01],
        ['tocco.presa', 'Presa · s', .01, 1, .01],
        ['tocco.orlo', 'Presa orlo · s', .01, 1.5, .01],
        ['tocco.forza', 'Trazione', 0, .4, .001]
    ]
};

export function campo(parametri, percorso) {
    const parti = percorso.split('.');
    const chiave = parti.pop();
    return [parti.reduce((p, k) => p?.[k], parametri), chiave];
}

// Nei preset v1 precedenti la durata aveva un altro nome o non era regolabile.
function leggi(parametri, percorso) {
    const [gruppo, chiave] = campo(parametri, percorso);
    if (percorso === 'tempi.dissolvenzaArticolo' && gruppo?.[chiave] === undefined) {
        return gruppo?.assorbimentoArticolo === undefined
            ? PRESET.parametri.tempi.dissolvenzaArticolo : gruppo.assorbimentoArticolo;
    }
    return gruppo?.[chiave];
}

export function valida(preset) {
    if (preset?.versione !== PRESET.versione || typeof preset.nome !== 'string' || !preset.nome.trim()) {
        return 'Usa un preset animazioni con versione 1 e un nome.';
    }
    const p = preset.parametri;
    for (const [percorso, nome, min, max] of Object.values(GRUPPI).flat()) {
        const valore = leggi(p, percorso);
        if (!Number.isFinite(valore) || valore < min || valore > max) return nome + ' richiede un valore tra ' + min + ' e ' + max + '.';
    }
    const { tempi: t, crescita, tocco } = p;
    if (t.congedo > t.ritardoBordo + t.colore) return 'Il congedo deve finire entro la comparsa del colore.';
    if (t.scatto >= t.raccordo * t.distanza) return 'Lo scatto deve durare meno del risucchio (zoom × quota risucchio).';
    if (t.raccordo + t.divisione > 1) return 'Le quote di risucchio e divisione sommate non possono superare 1.';
    if (crescita.piena >= crescita.scelta) return 'La soglia di fine deve essere inferiore al raggio dell’articolo scelto.';
    if (Math.max(tocco.variazione, tocco.presa, tocco.orlo) >= tocco.durata) return 'Presa, orlo e variazione devono essere più brevi del tocco.';
    return '';
}

// Solo le chiavi del banco, senza sostituire gli oggetti già collegati ai controlli e alla scena.
export function trasferisci(da, a) {
    for (const [percorso] of Object.values(GRUPPI).flat()) {
        const [destinazione, chiave] = campo(a, percorso);
        destinazione[chiave] = leggi(da, percorso);
    }
}
