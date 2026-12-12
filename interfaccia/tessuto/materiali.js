// I materiali del tessuto: i coefficienti di base, prima di umore e voce. Una sola fonte per i valori predefiniti,
// gli intervalli, il preset "seta" e la validazione dei preset (usata dall'API e dal banco di prova).
// Gli angoli partono dai vettori dello shader originale, che avevano componenti arrotondate: ai valori predefiniti
// il tessuto usa quei vettori esatti, e un angolo diverso li ruota della differenza (vedi Tessuto.js).

export const VERSIONE = 1;

// I numeri della seta come sono scritti nello shader (frammento.js, in main). Finché gli uniform valgono questi
// numeri lo shader usa proprio quelli, e il disegno è identico bit per bit a quello di prima degli uniform: con un
// coefficiente scritto nel codice il compilatore combina i calcoli in modo un po' diverso (fino a 1/255 su pochi
// pixel). Se si cambia un numero qui va cambiato anche nello shader.
//   luce: da sinistra in alto, come da una finestra; asse: la direzione delle pieghe, circa 30°;
//   esponenti: i due riflessi del raso, largo e stretto; orlo: le soglie verso il centro e verso il bordo
export const SHADER = Object.freeze({
    frequenza: 6, asse: [0.86, 0.5], vento: [0.24, 0.12, 0.05], luce: [-0.6, 0.55, 0.58], esponenti: [8, 60], orlo: [0.22, 0.22]
});
const gradi = (r) => r * 180 / Math.PI;
const { luce: L, asse: A } = SHADER;
const DIREZIONE_LUCE = gradi(Math.atan2(L[1], L[0]));                  // 137,49°
const ALTEZZA_LUCE = gradi(Math.atan2(L[2], Math.hypot(L[0], L[1])));  // 35,47°
const INCLINAZIONE = gradi(Math.atan2(A[1], A[0]));                    // 30,17°

// gruppo: il gruppo del pannello; unita: come si legge il valore; effetto: cosa si vede
export const PARAMETRI = {
    // pieghe
    drappeggio:      { gruppo: 'pieghe', etichetta: 'Drappeggio', predefinito: 0, min: 0, max: 1, passo: .01, unita: '',
        effetto: 'Raccoglie le pieghe, allunga i riflessi lungo i fili e tende il tessuto con la voce e i cambi di fase.' },
    inclinazione:    { gruppo: 'pieghe', etichetta: 'Direzione', predefinito: INCLINAZIONE, min: 0, max: 180, passo: .1, unita: '°',
        effetto: 'Direzione delle pieghe lunghe: 0° orizzontali, 90° verticali.' },
    ampiezza:        { gruppo: 'pieghe', etichetta: 'Ampiezza', predefinito: 1, min: 0, max: 2, passo: .01, unita: '×',
        effetto: "Quanto sono alte le pieghe, in ogni umore e con la voce (moltiplica il valore finale, tetto compreso)." },
    frequenza:       { gruppo: 'pieghe', etichetta: 'Frequenza', predefinito: SHADER.frequenza, min: 2, max: 12, passo: .1, unita: 'rad per raggio',
        effetto: 'Quante pieghe principali attraversano il disco: più alta, pieghe più fitte e sottili.' },
    // luce e superficie
    direzioneLuce:   { gruppo: 'luce', etichetta: 'Direzione luce', predefinito: DIREZIONE_LUCE, min: 0, max: 360, passo: .5, unita: '°',
        effetto: 'Da dove arriva la luce: 0° da destra, 90° dall’alto, 180° da sinistra.' },
    altezzaLuce:     { gruppo: 'luce', etichetta: 'Altezza luce', predefinito: ALTEZZA_LUCE, min: 5, max: 85, passo: .5, unita: '°',
        effetto: 'Quanto è alta la luce sulla seta: bassa, ombre e riflessi lunghi; alta, seta più piatta e uniforme.' },
    larghezzaRaso:   { gruppo: 'luce', etichetta: 'Riflesso largo', predefinito: 1, min: .25, max: 4, passo: .01, unita: '×',
        effetto: 'Larghezza del riflesso morbido del raso (esponente 8 diviso per il valore).' },
    larghezzaLucido: { gruppo: 'luce', etichetta: 'Riflesso stretto', predefinito: 1, min: .25, max: 4, passo: .01, unita: '×',
        effetto: 'Larghezza del filo di luce sul colmo delle pieghe (esponente 60 diviso per il valore).' },
    grana:           { gruppo: 'luce', etichetta: 'Grana', predefinito: .045, min: 0, max: .15, passo: .001, unita: 'ampiezza',
        effetto: 'La grana ferma del tessuto, legata al pixel: 0 liscia, più alta più polverosa.' },
    orloDentro:      { gruppo: 'luce', etichetta: 'Orlo verso il centro', predefinito: SHADER.orlo[0], min: .02, max: .6, passo: .01, unita: 'raggi',
        effetto: 'Quanto la seta sfuma verso il centro, dove si ritira dal bordo.' },
    orloFuori:       { gruppo: 'luce', etichetta: 'Orlo verso il bordo', predefinito: SHADER.orlo[1], min: .02, max: .6, passo: .01, unita: 'raggi',
        effetto: 'Quanto ci mette la seta a diventare piena andando verso il bordo.' },
    // movimento
    velocita:        { gruppo: 'movimento', etichetta: 'Velocità', predefinito: 1, min: 0, max: 3, passo: .01, unita: '×',
        effetto: 'Quanto scorre il tempo della seta e delle increspature; la posizione corrente si conserva.' },
    ventoLargo:      { gruppo: 'movimento', etichetta: 'Vento largo', predefinito: SHADER.vento[0], min: 0, max: .6, passo: .005, unita: 'raggi',
        effetto: 'Ampiezza dello strato di vento più ampio: curva le pieghe su tutto il disco.' },
    ventoMedio:      { gruppo: 'movimento', etichetta: 'Vento medio', predefinito: SHADER.vento[1], min: 0, max: .4, passo: .005, unita: 'raggi',
        effetto: 'Ampiezza dello strato di vento intermedio.' },
    ventoFine:       { gruppo: 'movimento', etichetta: 'Vento fine', predefinito: SHADER.vento[2], min: 0, max: .2, passo: .005, unita: 'raggi',
        effetto: 'Ampiezza dello strato di vento più fine: piccole ondulazioni.' },
    torsione:        { gruppo: 'movimento', etichetta: 'Torsione al bordo', predefinito: 1, min: 0, max: 3, passo: .01, unita: '×',
        effetto: 'Quanto la seta si torce verso il bordo nell’assegnazione sulla ruota (umore giro).' },
    // voce
    cupola:          { gruppo: 'voce', etichetta: 'Cupola', predefinito: 1, min: 0, max: 2, passo: .01, unita: '×',
        effetto: 'Quanto il volume gonfia la seta dal centro.' },
    increspature:    { gruppo: 'voce', etichetta: 'Increspature', predefinito: 1, min: 0, max: 3, passo: .01, unita: '×',
        effetto: 'Ampiezza delle increspature che partono dal centro (voce, lettura, giro).' }
};

// I materiali con un nome. Per aggiungerne uno: copia qui l'oggetto "parametri" di un preset esportato dal banco di
// prova (interfaccia/materiali.html); i parametri che mancano prendono il valore della seta.
export const MATERIALI = {
    seta: Object.freeze(Object.fromEntries(Object.entries(PARAMETRI).map(([nome, p]) => [nome, p.predefinito]))),
    raso: Object.freeze({
        drappeggio: .36, inclinazione: 135.2, ampiezza: 1.59, frequenza: 3.5,
        direzioneLuce: 195.5, altezzaLuce: 28.5, larghezzaRaso: 1.43, larghezzaLucido: 1.07,
        grana: .023, orloDentro: .32, orloFuori: .33, velocita: 1.27,
        ventoLargo: .34, ventoMedio: .15, ventoFine: .145,
        torsione: .85, cupola: .98, increspature: .85
    })
};

const oggetto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// Accetta il nome di un materiale, un oggetto di parametri o un preset esportato ({ versione, nome, parametri }).
// I parametri non indicati prendono il valore della seta. Restituisce { valido, nome, parametri } oppure
// { valido: false, errori: [spiegazioni] }, senza cambiare niente.
export function valida(dati) {
    if (typeof dati === 'string') {
        if (!Object.hasOwn(MATERIALI, dati)) return { valido: false, errori: [`materiale sconosciuto: "${dati}" (disponibili: ${Object.keys(MATERIALI).join(', ')})`] };
        const esito = valida({ ...MATERIALI[dati] });
        return esito.valido ? { ...esito, nome: dati } : { valido: false, errori: esito.errori.map((e) => `materiale "${dati}": ${e}`) };
    }
    if (!oggetto(dati)) return { valido: false, errori: ['serve il nome di un materiale o un oggetto di parametri'] };
    const errori = [];
    let nome = null, parametri = dati;
    if ('versione' in dati || 'parametri' in dati) {   // un preset esportato
        if (dati.versione !== VERSIONE) errori.push(`versione ${JSON.stringify(dati.versione)} non supportata: questo tessuto legge la versione ${VERSIONE}`);
        if (dati.nome !== undefined && typeof dati.nome !== 'string') errori.push('"nome" deve essere un testo');
        else nome = dati.nome ?? null;
        for (const chiave of Object.keys(dati)) if (!['versione', 'nome', 'parametri'].includes(chiave)) errori.push(`campo sconosciuto nel preset: "${chiave}"`);
        parametri = dati.parametri;
        if (!oggetto(parametri)) return { valido: false, errori: [...errori, 'manca l’oggetto "parametri"'] };
    }
    const valori = { ...MATERIALI.seta };
    for (const [chiave, valore] of Object.entries(parametri)) {
        const p = PARAMETRI[chiave];
        if (!p) { errori.push(`parametro sconosciuto: "${chiave}"`); continue; }
        if (typeof valore !== 'number' || !Number.isFinite(valore)) { errori.push(`${chiave}: serve un numero finito, non ${JSON.stringify(valore)}`); continue; }
        if (valore < p.min || valore > p.max) { errori.push(`${chiave}: ${valore} è fuori dall’intervallo ${p.min}–${p.max}`); continue; }
        valori[chiave] = valore;
    }
    return errori.length ? { valido: false, errori } : { valido: true, nome, parametri: valori };
}

// come valida, ma lancia un errore con tutte le spiegazioni
export function risolvi(dati) {
    const esito = valida(dati);
    if (!esito.valido) throw new TypeError('Tessuto: materiale non valido. ' + esito.errori.join('; '));
    return esito.parametri;
}

// il preset da salvare: versione, nome e tutti i parametri del materiale
export function esporta(parametri, nome = 'seta') {
    return { versione: VERSIONE, nome, parametri: { ...risolvi(parametri) } };
}
