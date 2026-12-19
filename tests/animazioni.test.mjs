import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESET, MOVIMENTO } from '../interfaccia/movimento.js';
import { GRUPPI, trasferisci, valida } from '../interfaccia/animazioni/parametri.js';
import { creaCoda, creaCollasso, etichettaBozza, inCorso, minimoLuce, opacitaArticolo, profiloOnda, testoVia,
    aperturaLuce, LETTURA, RICERCA, NUOVO_DIRITTO, PENSIERI } from '../interfaccia/ragionamento.js';
import { CURVE_TESTO, USCITA } from '../interfaccia/transizioni.js';
import { bezier } from '../interfaccia/regia.js';
import { spaziDiLettura } from '../interfaccia/tipografia.js';

test('la composizione protegge i gruppi brevi senza alterare parole o punteggiatura', () => {
    const testo = 'La tua voce modifica gli articoli 34 e 9. I Comuni avrebbero un fondo per i lavori entro 30 giorni.';
    const composto = spaziDiLettura(testo);
    assert.ok(composto.includes('articoli\u00a034\u00a0e\u00a09.'));
    assert.ok(composto.includes('un\u00a0fondo'));
    assert.ok(composto.includes('30\u00a0giorni.'));
    assert.equal(composto.replaceAll('\u00a0', ' '), testo);
    assert.equal(spaziDiLettura(composto), composto);
});

test('anche con i risultati già pronti ogni tappa si legge dopo la fine del suo ingresso', () => {
    const { lettura } = MOVIMENTO.tempi;
    for (const ingresso of [0, 2010]) {
        const viste = [];
        const coda = creaCoda({
            durataIngresso: () => ingresso,
            attesa: testo => viste.push(testo),
            concetti: () => viste.push('concetti'),
            candidati: () => viste.push('candidati'),
            scelta: () => viste.push('scelta')
        }, () => {});
        coda.aggiungi({ tipo: 'concetti', testo: 'Temi', concetti: ['Scuola', 'Spazi verdi'] });
        coda.aggiungi({ tipo: 'candidati', testo: 'Articoli', articoli: [{ codice: '34' }] });
        coda.aggiungi({ tipo: 'scelta', testo: 'Scuola', articolo: '34', nota: 'Una parola '.repeat(100) });
        const pensiero = ingresso + lettura.pensiero;
        // il titolo «Le tue parole chiave» entra con le parole chiave, nella stessa tappa
        const ricerca = ingresso + lettura.concetti + 3 * lettura.parola;
        const cerca = ricerca + PENSIERI[RICERCA].length * pensiero;
        const scelta = cerca + pensiero + ingresso + lettura.candidati;
        const fine = scelta + ingresso + lettura.massimo;
        for (const [t, previsto] of [
            [0, 'concetti'],
            ...PENSIERI[RICERCA].map((frase, i) => [ricerca + i * pensiero, frase]),
            [cerca, 'Cerco l’articolo corrispondente…'], [cerca + pensiero, 'candidati'], [scelta, 'scelta']
        ]) {
            const prima = viste.length;
            coda.passo(t - 1, true);
            assert.equal(viste.length, prima);
            coda.passo(t, true);
            assert.equal(viste.at(-1), previsto);
        }
        assert.equal(coda.passo(fine - 1, true), false);
        assert.equal(coda.passo(fine, true), true);
    }
});

test('la ricerca già annunciata non si ripete e gli articoli scelti si leggono insieme', () => {
    for (const inAttesa of [true, false]) {
        const viste = [];
        const coda = creaCoda({
            durataIngresso: () => 0,
            attesa: testo => viste.push(testo),
            candidati: () => viste.push('candidati'),
            scelta: elenco => viste.push(elenco.map(s => s.codice).join('+'))
        }, () => {});
        coda.aggiungi({ testo: 'Cerco l’articolo corrispondente…', passa: true });
        if (inAttesa) coda.passo(0, false);
        coda.aggiungi({ tipo: 'candidati', testo: 'Articoli', articoli: [{ codice: '34' }, { codice: '5' }] });
        for (const articolo of ['34', '5']) coda.aggiungi({ tipo: 'scelta', testo: 'Art. ' + articolo, articolo });
        for (let t = 10000; t <= 100000; t += 10000) coda.passo(t, true);
        assert.deepEqual(viste, [
            'Cerco nella Costituzione…', 'Scorro gli articoli uno per uno…', 'Cerco l’articolo corrispondente…',
            'candidati', '34+5'
        ]);
    }
});

test('anche una scelta diretta e un nuovo diritto hanno un annuncio prima del risultato', () => {
    for (const [articolo, titolo, messaggio] of [
        ['34', 'La scuola', 'Cerco l’articolo corrispondente…'],
        [null, 'Spazi verdi', 'Sto scrivendo un nuovo diritto…']
    ]) {
        const viste = [];
        const coda = creaCoda({
            durataIngresso: () => 0,
            attesa: testo => viste.push(testo),
            scelta: ([dati]) => viste.push(dati.titolo)
        }, () => {});
        coda.aggiungi({ tipo: 'scelta', testo: titolo, articolo, titolo });
        for (let t = 0; t <= 100000; t += 10000) coda.passo(t, true);
        assert.deepEqual(viste, [...PENSIERI[messaggio], messaggio, titolo]);
    }
});

test('ogni lavoro mostra tutte e tre le frasi e termina con il suo messaggio', () => {
    for (const finale of [LETTURA, RICERCA, NUOVO_DIRITTO]) {
        assert.equal(PENSIERI[finale].length + 1, 3);
        for (const frase of [...PENSIERI[finale], finale]) assert.equal(inCorso(frase).lavoro, true);
    }
    const viste = [];
    const coda = creaCoda({
        durataIngresso: () => 0,
        attesa: testo => viste.push(testo),
        concetti: (elenco, etichetta) => viste.push(etichetta + ': ' + elenco.join(', '))
    }, () => {});
    // il primo messaggio e quello generico del server arrivano come attese facoltative, e il risultato è già pronto
    coda.aggiungi({ tipo: 'capita', testo: 'Sto leggendo', passa: true });
    coda.aggiungi({ tipo: 'capita', testo: LETTURA });
    coda.aggiungi({ tipo: 'concetti', testo: 'Temi', concetti: ['Scuola'] });
    for (let t = 0; t <= 100000; t += 10000) coda.passo(t, true);
    assert.deepEqual(viste, [...PENSIERI[LETTURA], LETTURA, 'Le tue parole chiave: Scuola']);
    // ogni pensiero resta il tempo di leggerlo, a ingresso concluso
    const tempi = [];
    const lenta = creaCoda({ durataIngresso: () => 500, attesa: testo => tempi.push(testo) }, () => {});
    lenta.aggiungi({ testo: RICERCA, passa: true });
    lenta.passo(0, false);
    assert.equal(lenta.passo(500 + MOVIMENTO.tempi.lettura.pensiero - 1, false), false);
    assert.equal(tempi.length, 1);
    lenta.passo(500 + MOVIMENTO.tempi.lettura.pensiero, false);
    assert.deepEqual(tempi, PENSIERI[RICERCA].slice(0, 2));
});

test('la stessa curva per testo e luce: i valori di una cubic-bezier come in CSS', () => {
    const ease = bezier([.25, .1, .25, 1]);
    assert.equal(ease.css, 'cubic-bezier(0.25, 0.1, 0.25, 1)');
    assert.equal(ease.valore(0), 0);
    assert.equal(ease.valore(1), 1);
    assert.ok(Math.abs(ease.valore(.25) - .4085) < 1e-3);      // il valore noto di ease a un quarto
    assert.ok(Math.abs(bezier([.42, 0, .58, 1]).valore(.5) - .5) < 1e-6);
    for (const curva of Object.values(CURVE_TESTO)) {
        let prima = 0;
        for (let x = 0; x <= 1; x += .01) { const y = curva.valore(x); assert.ok(y >= prima - 1e-9); prima = y; }
    }
});

test('il bagliore si raccoglie mentre la frase esce e si apre mentre la nuova entra, e resta aperto finché c’è', () => {
    const { lettura, ingresso } = MOVIMENTO.tempi;
    let attesa = 0;
    const viste = [];
    const coda = creaCoda({
        durataIngresso: () => attesa + ingresso,
        attesa: testo => viste.push(testo),
        candidati: () => viste.push('candidati'),
        ritmo: () => ({ attesa })
    }, () => {});
    const durata = USCITA + ingresso + lettura.pensiero;
    coda.aggiungi({ testo: RICERCA, passa: true });
    // la prima frase: niente da raccogliere, la luce si apre con il suo ingresso
    attesa = 160;
    coda.passo(0, false);
    assert.equal(coda.respiro(0), 0);
    assert.equal(coda.respiro(160), 0);
    assert.equal(coda.respiro(160 + ingresso / 2), CURVE_TESTO.entra.valore(.5));
    assert.equal(coda.respiro(160 + ingresso), 1);
    // dalla seconda: aperta al cambio, raccolta quando la vecchia è uscita, di nuovo aperta quando la nuova è entrata
    attesa = USCITA;
    let t = 160 + ingresso + lettura.pensiero;
    coda.passo(t, false);
    assert.equal(coda.respiro(t), 1);
    assert.equal(coda.respiro(t + USCITA / 2), 1 - CURVE_TESTO.esce.valore(.5));
    assert.equal(coda.respiro(t + USCITA), 0);
    assert.equal(coda.respiro(t + USCITA + ingresso), 1);
    for (let i = 2; i <= PENSIERI[RICERCA].length; i++) coda.passo(t += durata, false);
    assert.equal(viste.at(-1), RICERCA);
    // l'ultima aspetta il server con la luce aperta, e il risultato entra appena arriva, mentre la luce si raccoglie
    t += 3 * durata;
    assert.equal(coda.passo(t, false), false);
    assert.equal(coda.respiro(t), 1);
    coda.aggiungi({ tipo: 'candidati', testo: 'Articoli', articoli: [{ codice: '34' }, { codice: '5' }] });
    attesa = USCITA;
    coda.passo(t + 10, false);
    assert.equal(viste.at(-1), 'candidati');
    assert.ok(coda.respiro(t + 10 + USCITA / 2) < 1);
    assert.equal(coda.respiro(t + 10 + USCITA), 0);
    assert.equal(coda.respiro(t + 10 + 10 * USCITA), 0);
});

test('la prima frase di un lavoro espira da dove si trova la luce, come le frasi che seguono', () => {
    const { ingresso } = MOVIMENTO.tempi;
    const coda = creaCoda({
        durataIngresso: () => USCITA + ingresso,
        attesa() {},
        ritmo: () => ({ attesa: USCITA })
    }, () => {});
    assert.equal(coda.corrente, null);
    coda.aggiungi({ testo: RICERCA, passa: true });
    coda.passo(0, false);
    assert.equal(coda.corrente.lavoro, true);
    assert.equal(coda.corrente.attesa, USCITA);
    // dalle parole chiave, più ampie della misura raccolta: la luce comincia da lì e scende con la curva dell'uscita
    coda.espira(.5);
    assert.equal(coda.respiro(0), .5);
    assert.equal(coda.respiro(USCITA / 2), .5 * (1 - CURVE_TESTO.esce.valore(.5)));
    assert.equal(coda.respiro(USCITA), 0);
    // poi la frase entra e la luce si apre come sempre
    assert.equal(coda.respiro(USCITA + ingresso / 2), CURVE_TESTO.entra.valore(.5));
    assert.equal(coda.respiro(USCITA + ingresso), 1);
});

test('il banco può partire dall’articolo senza annunciare la ricerca', () => {
    const viste = [];
    const coda = creaCoda({
        durataIngresso: () => 0,
        attesa: testo => viste.push(testo),
        scelta: ([dati]) => viste.push(dati.titolo)
    }, () => {});
    coda.aggiungi({ tipo: 'scelta', testo: 'Art. 34', articolo: '34', titolo: 'La scuola' }, true);
    coda.passo(0, true);
    assert.deepEqual(viste, ['La scuola']);
});

test('un articolo e un nuovo diritto scelti insieme compaiono nella stessa schermata, senza annunci in mezzo', () => {
    const { lettura } = MOVIMENTO.tempi;
    const viste = [];
    const coda = creaCoda({
        durataIngresso: () => 0,
        attesa: testo => viste.push(testo),
        candidati: () => viste.push('candidati'),
        scelta: elenco => viste.push(elenco.map(s => s.codice ?? 'nuovo').join('+'))
    }, () => {});
    coda.aggiungi({ tipo: 'candidati', testo: 'Articoli', articoli: [{ codice: '34' }] });
    coda.aggiungi({ tipo: 'scelta', testo: 'Art. 34', articolo: '34', titolo: 'Diritto allo studio', nota: 'Parli di scuola.' });
    coda.aggiungi({ tipo: 'scelta', testo: 'Nuovo', articolo: null, titolo: 'Diritto al verde' });
    for (let t = 0; t <= 100000; t += 10000) coda.passo(t, true);
    assert.deepEqual(viste, [...PENSIERI[RICERCA], 'Cerco l’articolo corrispondente…', 'candidati', '34+nuovo']);
    // La sosta conta le parole di entrambi.
    const sola = creaCoda({ durataIngresso: () => 0, attesa() {}, scelta() {} }, () => {});
    sola.aggiungi({ tipo: 'scelta', testo: 'a', articolo: '34', titolo: 'Uno due' }, true);
    sola.aggiungi({ tipo: 'scelta', testo: 'b', articolo: '9', titolo: 'Tre quattro' }, true);
    sola.passo(0, true);
    assert.equal(sola.passo(lettura.scelta + 4 * lettura.parola - 1, true), false);
    assert.equal(sola.passo(lettura.scelta + 4 * lettura.parola, true), true);
});

test('il titolo e la motivazione dell’articolo si leggono insieme e contano entrambi nella sosta', () => {
    const { lettura } = MOVIMENTO.tempi;
    const dati = { codice: '34', titolo: 'Diritto allo studio', nota: 'Parli di scuola.' };
    const coda = creaCoda({
        durataIngresso: () => 0,
        attesa: () => {},
        scelta: risultato => assert.deepEqual(risultato, [dati])
    }, () => {});
    coda.aggiungi({ tipo: 'scelta', testo: 'Art. 34', articolo: dati.codice, titolo: dati.titolo, nota: dati.nota });
    const frasi = PENSIERI[RICERCA].length + 1;
    for (let i = 0; i < frasi; i++) coda.passo(i * lettura.pensiero, true);
    const inizio = frasi * lettura.pensiero;
    coda.passo(inizio, true);
    const fine = inizio + lettura.scelta + 6 * lettura.parola;
    assert.equal(coda.passo(fine - 1, true), false);
    assert.equal(coda.passo(fine, true), true);
});

test('dopo gli articoli la bozza arriva con la sua domanda, e effetto e regola si leggono per intero', () => {
    const { lettura } = MOVIMENTO.tempi;
    const viste = [], passi = [];
    const coda = creaCoda({
        durataIngresso: () => 0,
        attesa: testo => viste.push(testo),
        scelta: elenco => viste.push(elenco.map(s => s.codice).join('+')),
        bozza: ({ effetto, regola, nota }) => viste.push(effetto + ' | ' + regola + ' | ' + nota)
    }, tipo => passi.push(tipo));
    const testo = 'Ogni scuola del tuo quartiere avrebbe un cortile verde.';
    const regola = 'Una legge darebbe ai Comuni un fondo per trasformare i cortili asfaltati delle scuole in giardini entro tre anni.';
    for (const articolo of ['34', '9']) coda.aggiungi({ tipo: 'scelta', testo: 'Art. ' + articolo, articolo }, true);
    coda.passo(0, false);
    // Il modello scrive mentre si legge l'articolo: se la bozza arriva dopo, la lettura la aspetta.
    assert.equal(coda.passo(20000, false), false);
    const nota = 'Un’ipotesi dell’IA a partire da ciò che hai raccontato.';
    coda.aggiungi({ tipo: 'bozza', testo, regola, nota, codici: ['34', '9'] });
    const t = 20010, domanda = Math.max(lettura.altro, MOVIMENTO.tempi.ritardoTitolo);
    coda.passo(t, false);
    assert.deepEqual(viste, ['34+9', 'La tua voce modifica gli articoli 34 e 9']);
    coda.passo(t + domanda - 1, true);
    assert.equal(viste.length, 2);
    coda.passo(t + domanda, true);
    assert.equal(viste.at(-1), testo + ' | ' + regola + ' | ' + nota);
    assert.deepEqual(passi, ['scelta', 'bozza', 'bozza']);
    // la regola conta nella sosta, che ha un limite suo, più largo di quello degli altri passi
    const parole = (testo + ' ' + regola + ' ' + nota).split(' ').length;
    const sosta = Math.min(lettura.limiteBozza, lettura.bozza + parole * lettura.parola);
    assert.ok(sosta > lettura.massimo);
    assert.equal(coda.passo(t + domanda + sosta - 1, true), false);
    assert.equal(coda.passo(t + domanda + sosta, true), true);
});

test('la bozza torna anche con la risposta: se la tappa si era persa si legge, altrimenti non si ripete', () => {
    const bozza = { tipo: 'bozza', testo: 'I musei sarebbero aperti.', regola: 'Una legge lo garantirebbe.', nota: '', codici: ['9'] };
    for (const arrivi of [1, 2]) {
        const viste = [];
        const coda = creaCoda({ durataIngresso: () => 0, attesa() {}, scelta() {}, bozza: ({ effetto }) => viste.push(effetto) }, () => {});
        coda.aggiungi({ tipo: 'scelta', testo: 'Art. 9', articolo: '9' }, true);
        for (let i = 0; i < arrivi; i++) coda.aggiungi({ ...bozza });
        for (let t = 0; !coda.passo(t, true) && t < 120000; t += 100);
        assert.deepEqual(viste, [bozza.testo]);
    }
});

test('i messaggi che finiscono con i puntini sono lavori in corso, le etichette no', () => {
    for (const messaggio of [LETTURA, RICERCA, NUOVO_DIRITTO]) {
        const { testo, lavoro } = inCorso(messaggio);
        assert.equal(lavoro, true);
        assert.match(testo, /\p{L}$/u);
    }
    assert.deepEqual(inCorso('Le tue parole chiave'), { testo: 'Le tue parole chiave', lavoro: false });
    assert.equal(inCorso(etichettaBozza({ codici: ['34'] })).lavoro, false);
});

test('gli articoli vicini restano finché lo sguardo è passato su tutti', () => {
    const { lettura, soppesa, ritardoTitolo } = MOVIMENTO.tempi;
    for (const quanti of [1, 3, 5, 8]) {
        const coda = creaCoda({ durataIngresso: () => 0, attesa() {}, candidati() {} }, () => {});
        const articoli = Array.from({ length: quanti }, (_, i) => ({ codice: String(i + 1) }));
        coda.aggiungi({ tipo: 'candidati', testo: 'Articoli', articoli });
        const frasi = PENSIERI[RICERCA].length + 1;
        for (let i = 0; i < frasi; i++) coda.passo(i * lettura.pensiero, false);
        const annuncio = frasi * lettura.pensiero;
        coda.passo(annuncio, false);
        const sosta = quanti > 1 ? Math.max(lettura.candidati, (quanti + 1) * soppesa) : lettura.candidati;
        assert.equal(coda.passo(annuncio + sosta - 1, true), false);
        assert.equal(coda.passo(annuncio + sosta, true), true);
    }
});

test('il titolo della bozza nomina gli articoli appena letti, o un nuovo diritto', () => {
    assert.equal(etichettaBozza({ codici: ['34'] }), 'La tua voce modifica l’articolo 34');
    assert.equal(etichettaBozza({ codici: ['3', '34', '9'] }), 'La tua voce modifica gli articoli 3, 34 e 9');
    assert.equal(etichettaBozza({ codici: [], nuovo: true }), 'La tua voce aggiunge un nuovo diritto');
    assert.equal(etichettaBozza({ codici: ['34'], nuovo: true }), 'La tua voce modifica la Costituzione');
    assert.equal(etichettaBozza(), 'La tua voce modifica la Costituzione');
});

test('ogni parametro del preset ha un controllo e fa il giro JSON senza perdite', () => {
    const copia = JSON.parse(JSON.stringify(PRESET));
    assert.equal(valida(copia), '');
    const campi = Object.values(GRUPPI).flat().map(([nome]) => nome);
    const percorsi = oggetto => Object.entries(oggetto).flatMap(([k, v]) =>
        typeof v === 'object' ? percorsi(v).map(p => k + '.' + p) : [k]);
    assert.deepEqual(campi.sort(), percorsi(copia.parametri).sort());
    copia.parametri.tempi.collasso = 6100;
    copia.parametri.tempi.lettura.scelta = 4200;
    const destinazione = structuredClone(PRESET.parametri);
    trasferisci(copia.parametri, destinazione);
    assert.deepEqual(destinazione, copia.parametri);
    assert.notEqual(PRESET.parametri.tempi.collasso, 6100);
});

test('il banco importa la durata dei vecchi preset come dissolvenza', () => {
    const prima = structuredClone(PRESET);
    delete prima.parametri.tempi.dissolvenzaArticolo;
    assert.equal(valida(prima), '');
    const copia = structuredClone(PRESET.parametri);
    copia.tempi.dissolvenzaArticolo = 200;
    trasferisci(prima.parametri, copia);
    assert.deepEqual(copia, PRESET.parametri);
    prima.parametri.tempi.assorbimentoArticolo = 950;
    assert.equal(valida(prima), '');
    trasferisci(prima.parametri, copia);
    assert.equal(copia.tempi.dissolvenzaArticolo, 950);
    prima.parametri.tempi.dissolvenzaArticolo = null;
    assert.ok(valida(prima));
});

test('i preset salvati prima restano validi con i tempi e le misure dell’app, e le chiavi tolte si ignorano', () => {
    const prima = structuredClone(PRESET);
    const { tempi, crescita, finale } = prima.parametri;
    for (const k of ['scrittura', 'soppesa', 'collasso']) delete tempi[k];
    for (const k of ['atterraggio', 'riempimento']) delete finale[k];
    // il vecchio collasso a fasi, come nel preset esportato dal banco il 17 dicembre
    Object.assign(tempi, { tensione: 1000, scatto: 1000, distanza: 3740, raccordo: .39 });
    Object.assign(finale, { convogliato: .14, inizioZoom: 2, fineZoom: 2 });
    for (const k of ['pensiero', 'bozza', 'limiteBozza']) delete tempi.lettura[k];
    for (const k of ['raccolta', 'aperta', 'margine']) delete crescita[k];
    Object.assign(tempi, { frase: { esce: 1400, entra: 1800 }, pensa: 640, pulsazione: 3600 });
    tempi.lettura.capita = 1450;
    Object.assign(crescita, { capita: .62, concetti: .78, candidati: .96, pulsazione: .30, respiroMinimo: .20 });
    assert.equal(valida(prima), '');
    const copia = structuredClone(PRESET.parametri);
    copia.tempi.scrittura = copia.tempi.soppesa = 1;
    copia.tempi.lettura.pensiero = copia.tempi.lettura.bozza = copia.tempi.lettura.limiteBozza = 1;
    copia.crescita.raccolta = copia.crescita.aperta = copia.crescita.margine = 1;
    copia.tempi.collasso = copia.finale.atterraggio = copia.finale.riempimento = 1;
    trasferisci(prima.parametri, copia);
    assert.deepEqual(copia, PRESET.parametri);
    // la luce aperta deve restare più ampia di quella raccolta
    const storta = structuredClone(PRESET);
    storta.parametri.crescita.aperta = storta.parametri.crescita.raccolta;
    assert.ok(valida(storta));
});

test('il bagliore ha due misure standard, chiare solo dove c’è il testo, sotto la luce dell’articolo', () => {
    const { crescita } = MOVIMENTO;
    const ampiezza = crescita.aperta - crescita.raccolta;
    // la parte chiara non copre il disco: la misura aperta resta dentro il bordo
    assert.ok(crescita.raccolta < crescita.aperta && crescita.aperta < 1);
    // una frase corta sta nelle misure standard: tutte le frasi respirano uguale
    for (const estensione of [0, .2, .3, crescita.aperta - crescita.margine]) {
        assert.equal(minimoLuce(estensione, true), crescita.raccolta);
        assert.equal(aperturaLuce(minimoLuce(estensione, true)), crescita.aperta);
    }
    // una frase più lunga allarga la luce aperta quanto basta a contenerla, e la raccolta la segue: stessa ampiezza
    for (const estensione of [.6, .7, .8]) {
        const minimo = minimoLuce(estensione, true);
        assert.ok(Math.abs(aperturaLuce(minimo) - (estensione + crescita.margine)) < 1e-9);
        assert.ok(Math.abs(aperturaLuce(minimo) - minimo - ampiezza) < 1e-9);
    }
    // i risultati non respirano: la misura raccolta contiene il loro testo con il margine
    for (const estensione of [0, .1]) assert.equal(minimoLuce(estensione), crescita.raccolta);
    for (const estensione of [.4, .6]) assert.equal(minimoLuce(estensione), estensione + crescita.margine);
    // neanche con molto testo la luce aperta riempie il disco come l'articolo
    assert.ok(minimoLuce(5) < crescita.piena && minimoLuce(5, true) < crescita.piena);
    assert.ok(aperturaLuce(minimoLuce(5, true)) <= crescita.piena);
    assert.ok(crescita.piena < crescita.scelta);
});

test('il bagliore segue la durata di comparsa dei testi scelta nel banco', t => {
    t.after(() => trasferisci(PRESET.parametri, MOVIMENTO));
    MOVIMENTO.tempi.ingresso = 900;
    const coda = creaCoda({ attesa() {}, durataIngresso: () => 900 }, () => {});
    coda.aggiungi({ testo: LETTURA });
    coda.passo(0, false);
    assert.equal(coda.respiro(450), CURVE_TESTO.entra.valore(.5));
    assert.equal(coda.respiro(900), 1);
});

test('l’aura nasce con l’articolo e resta ferma attorno al testo fino alla chiusura', () => {
    const { tempi, finale } = MOVIMENTO;
    assert.equal(profiloOnda(0).carica, 0);
    assert.ok(profiloOnda(100).carica > 0);
    // Durante la lettura, anche lunga, non si muove e non comincia a chiudersi.
    for (const aura of [tempi.colore, tempi.colore + tempi.lettura.massimo, 60000]) {
        assert.deepEqual(profiloOnda(aura), { carica: 1, fronte: finale.bordo, corsa: 0, quota: 0 });
    }
    // Il bordo si posa senza arresti bruschi.
    const passo = ms => profiloOnda(ms - 10).fronte - profiloOnda(ms).fronte;
    assert.ok(passo(tempi.colore) < passo(tempi.colore / 2) / 10);
    // All'inizio della chiusura il testo è ancora intero.
    assert.equal(opacitaArticolo(0, creaCollasso()), 1);
});

test('il colore entra gradualmente e continua a crescere per tutta la durata del preset', t => {
    t.after(() => trasferisci(PRESET.parametri, MOVIMENTO));
    const { tempi } = MOVIMENTO;
    for (const [ritardoBordo, colore] of [[0, 1030], [500, 200], [0, 5000]]) {
        Object.assign(tempi, { ritardoBordo, colore });
        const carica = quota => profiloOnda(ritardoBordo + quota * colore).carica;
        assert.equal(carica(0), 0);
        assert.equal(carica(1), 1);
        // Partenza e arrivo morbidi. Almeno un terzo del colore resta per la seconda metà.
        assert.ok(carica(.01) < .001 && 1 - carica(.99) < .001);
        assert.ok(carica(.5) <= 2 / 3);
        for (let i = 1; i <= 100; i++) {
            const passo = carica(i / 100) - carica((i - 1) / 100);
            assert.ok(passo > 0 && passo < .016);
        }
    }
});

test('il testo resta, poi sfuma sul posto e se ne va quando l’aura si è chiusa per la quota di attrazione', t => {
    t.after(() => trasferisci(PRESET.parametri, MOVIMENTO));
    const { tempi, finale } = MOVIMENTO;
    for (const [collasso, dissolvenzaArticolo] of [[5200, 1400], [1500, 5000]]) {
        Object.assign(tempi, { collasso, dissolvenzaArticolo });
        const curva = creaCollasso(), via = testoVia(curva);
        assert.ok(Math.abs(profiloOnda(10000, via, curva).corsa - finale.attrazione) < 1e-6);
        const inizio = Math.max(0, via - dissolvenzaArticolo);
        assert.equal(opacitaArticolo(inizio, curva), 1);
        assert.ok(Math.abs(opacitaArticolo((inizio + via) / 2, curva) - .5) < 1e-9);
        for (let ms = Math.ceil(inizio) + 1; ms < via; ms++) {
            assert.ok(opacitaArticolo(ms, curva) < opacitaArticolo(ms - 1, curva) && opacitaArticolo(ms, curva) > 0);
        }
        assert.equal(opacitaArticolo(via, curva), 0);
        assert.equal(opacitaArticolo(collasso, curva), 0);
    }
});

test('scarta dati incompleti e tempi incompatibili prima di applicarli', () => {
    for (const dati of [null, [], {}, { versione: 1, nome: 'raso', parametri: { velocita: 1.27 } }]) assert.ok(valida(dati));
    for (const modifica of [
        p => p.onda.giro = NaN, p => p.voce.pieghe = '1', p => p.tempi.lettura = {},
        p => p.tempi.collasso = 0, p => p.finale.atterraggio = 0,
        p => p.crescita.piena = p.crescita.scelta, p => p.tocco.orlo = p.tocco.durata,
        p => { p.finale.riempimento = .6; p.tempi.divisione = .5; }
    ]) {
        const copia = structuredClone(PRESET);
        modifica(copia.parametri);
        assert.ok(valida(copia));
    }
});

test('il collasso è un movimento solo: parte da fermo, accelera in modo esponenziale e si posa senza soste', t => {
    t.after(() => trasferisci(PRESET.parametri, MOVIMENTO));
    const { tempi, finale } = MOVIMENTO;
    for (const [collasso, esponente, atterraggio] of [[tempi.collasso, finale.esponente, finale.atterraggio], [5200, 4, .35], [2000, 1, .2], [9000, 8, .6]]) {
        Object.assign(tempi, { collasso });
        Object.assign(finale, { esponente, atterraggio });
        const quota = creaCollasso();
        assert.equal(quota(0), 0);
        assert.equal(quota(collasso), 1);
        assert.equal(quota(collasso + 500), 1);
        const passo = collasso / 1000, velocita = [];
        for (let i = 1; i <= 1000; i++) velocita.push((quota(i * passo) - quota((i - 1) * passo)) / passo);
        // nessuna sosta fra l'inizio e la fine: la quota avanza sempre
        assert.ok(velocita.every(v => v > 0));
        // parte e arriva quasi ferma, senza scatti di velocità fra un fotogramma e l'altro
        const massimo = Math.max(...velocita);
        assert.ok(velocita[0] < massimo / 50 && velocita.at(-1) < massimo / 50);
        for (let i = 1; i < velocita.length; i++) assert.ok(Math.abs(velocita[i] - velocita[i - 1]) < massimo / 40);
        // prima dell'atterraggio accelera sempre, e in modo esponenziale: la velocità cresce più in fretta della quota
        const picco = velocita.indexOf(massimo);
        assert.ok(picco >= (1 - atterraggio) * 1000 - 2);
        for (let i = 1; i <= picco; i++) assert.ok(velocita[i] >= velocita[i - 1]);
        if (esponente >= 4) assert.ok(velocita[Math.floor(picco / 2)] < massimo / 4);
        // istante è l'inverso della quota
        for (const q of [.05, .35, .8]) assert.ok(Math.abs(quota(quota.istante(q)) - q) < 1e-6);
    }
});

test('aura e zoom seguono la stessa quota: il colore riempie la pallina alla quota di riempimento', t => {
    t.after(() => trasferisci(PRESET.parametri, MOVIMENTO));
    const { tempi, finale } = MOVIMENTO;
    for (const riempimento of [finale.riempimento, .2, .7]) {
        finale.riempimento = riempimento;
        const quota = creaCollasso(), pieno = quota.istante(riempimento);
        const onda = ms => profiloOnda(10000, ms, quota);
        assert.equal(onda(0).corsa, 0);
        assert.equal(onda(0).fronte, finale.bordo);
        assert.ok(Math.abs(onda(pieno).corsa - 1) < 1e-6);
        assert.equal(onda(tempi.collasso).corsa, 1);
        // l'aura si chiude senza fermarsi e senza tornare indietro
        for (let ms = 10; ms <= pieno; ms += 10) {
            assert.ok(onda(ms).fronte < onda(ms - 10).fronte);
            assert.equal(onda(ms).quota, quota(ms));
        }
    }
});
