import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESET, MOVIMENTO } from '../interfaccia/movimento.js';
import { GRUPPI, trasferisci, valida } from '../interfaccia/animazioni/parametri.js';
import { creaCoda, creaImplosione, etichettaBozza, inCorso, inizioTensione, opacitaArticolo, profiloOnda,
    LETTURA, RICERCA, NUOVO_DIRITTO } from '../interfaccia/ragionamento.js';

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
        const annuncio = Math.max(lettura.altro, ingresso + MOVIMENTO.tempi.ritardoTitolo);
        const ricerca = annuncio + ingresso + lettura.concetti + 3 * lettura.parola;
        const scelta = ricerca + annuncio + ingresso + lettura.candidati;
        const fine = scelta + ingresso + lettura.massimo;
        for (const [t, previsto] of [
            [0, 'Le tue parole chiave'], [annuncio, 'concetti'],
            [ricerca, 'Cerco l’articolo corrispondente…'], [ricerca + annuncio, 'candidati'], [scelta, 'scelta']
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
        for (let t = 10000; t <= 50000; t += 10000) coda.passo(t, true);
        assert.deepEqual(viste, ['Cerco l’articolo corrispondente…', 'candidati', '34+5']);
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
        coda.passo(0, true);
        coda.passo(10000, true);
        assert.deepEqual(viste, [messaggio, titolo]);
    }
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
    for (let t = 0; t <= 40000; t += 10000) coda.passo(t, true);
    assert.deepEqual(viste, ['Cerco l’articolo corrispondente…', 'candidati', '34+nuovo']);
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
    coda.passo(0, true);
    const inizio = Math.max(lettura.altro, MOVIMENTO.tempi.ritardoTitolo);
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
        bozza: ({ effetto, regola }) => viste.push(effetto + ' | ' + regola)
    }, tipo => passi.push(tipo));
    const testo = 'Ogni scuola del tuo quartiere avrebbe un cortile verde.';
    const regola = 'Una legge darebbe ai Comuni un fondo per trasformare i cortili asfaltati delle scuole in giardini entro tre anni.';
    for (const articolo of ['34', '9']) coda.aggiungi({ tipo: 'scelta', testo: 'Art. ' + articolo, articolo }, true);
    coda.passo(0, false);
    // Il modello scrive mentre si legge l'articolo: se la bozza arriva dopo, la lettura la aspetta.
    assert.equal(coda.passo(20000, false), false);
    coda.aggiungi({ tipo: 'bozza', testo, regola, codici: ['34', '9'] });
    const t = 20010, domanda = Math.max(lettura.altro, MOVIMENTO.tempi.ritardoTitolo);
    coda.passo(t, false);
    assert.deepEqual(viste, ['34+9', 'Se la tua voce entrasse negli articoli 34 e 9']);
    coda.passo(t + domanda - 1, true);
    assert.equal(viste.length, 2);
    coda.passo(t + domanda, true);
    assert.equal(viste.at(-1), testo + ' | ' + regola);
    assert.deepEqual(passi, ['scelta', 'bozza', 'bozza']);
    // la regola conta nella sosta, che ha un limite suo, più largo di quello degli altri passi
    const parole = (testo + ' ' + regola).split(' ').length;
    const sosta = Math.min(lettura.limiteBozza, lettura.bozza + parole * lettura.parola);
    assert.ok(sosta > lettura.massimo);
    assert.equal(coda.passo(t + domanda + sosta - 1, true), false);
    assert.equal(coda.passo(t + domanda + sosta, true), true);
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
        const annuncio = Math.max(lettura.altro, ritardoTitolo);
        coda.passo(0, false);
        coda.passo(annuncio, false);
        const sosta = quanti > 1 ? Math.max(lettura.candidati, (quanti + 1) * soppesa) : lettura.candidati;
        assert.equal(coda.passo(annuncio + sosta - 1, true), false);
        assert.equal(coda.passo(annuncio + sosta, true), true);
    }
});

test('la domanda della bozza nomina gli articoli appena letti, o un nuovo diritto', () => {
    assert.equal(etichettaBozza({ codici: ['34'] }), 'Se la tua voce entrasse nell’articolo 34');
    assert.equal(etichettaBozza({ codici: ['3', '34', '9'] }), 'Se la tua voce entrasse negli articoli 3, 34 e 9');
    assert.equal(etichettaBozza({ codici: [], nuovo: true }), 'Se la tua voce diventasse un nuovo diritto');
    assert.equal(etichettaBozza({ codici: ['34'], nuovo: true }), 'Se la tua voce entrasse nella Costituzione');
    assert.equal(etichettaBozza(), 'Se la tua voce entrasse nella Costituzione');
});

test('ogni parametro del preset ha un controllo e fa il giro JSON senza perdite', () => {
    const copia = JSON.parse(JSON.stringify(PRESET));
    assert.equal(valida(copia), '');
    const campi = Object.values(GRUPPI).flat().map(([nome]) => nome);
    const percorsi = oggetto => Object.entries(oggetto).flatMap(([k, v]) =>
        typeof v === 'object' ? percorsi(v).map(p => k + '.' + p) : [k]);
    assert.deepEqual(campi.sort(), percorsi(copia.parametri).sort());
    copia.parametri.tempi.tensione = 1800;
    copia.parametri.tempi.lettura.scelta = 4200;
    const destinazione = structuredClone(PRESET.parametri);
    trasferisci(copia.parametri, destinazione);
    assert.deepEqual(destinazione, copia.parametri);
    assert.notEqual(PRESET.parametri.tempi.tensione, 1800);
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

test('i preset salvati prima della bozza e dello sguardo restano validi con i tempi dell’app', () => {
    const prima = structuredClone(PRESET);
    delete prima.parametri.tempi.scrittura;
    delete prima.parametri.tempi.soppesa;
    delete prima.parametri.tempi.lettura.bozza;
    delete prima.parametri.tempi.lettura.limiteBozza;
    assert.equal(valida(prima), '');
    const copia = structuredClone(PRESET.parametri);
    copia.tempi.scrittura = copia.tempi.soppesa = copia.tempi.lettura.bozza = copia.tempi.lettura.limiteBozza = 1;
    trasferisci(prima.parametri, copia);
    assert.deepEqual(copia, PRESET.parametri);
});

test('l’aura nasce con l’articolo e resta ferma attorno al testo fino alla chiusura', () => {
    const { tempi, finale } = MOVIMENTO;
    assert.equal(profiloOnda(0).carica, 0);
    assert.ok(profiloOnda(100).carica > 0);
    // Durante la lettura, anche lunga, non si muove e non comincia a chiudersi.
    for (const aura of [tempi.colore, tempi.colore + tempi.lettura.massimo, 60000]) {
        assert.deepEqual(profiloOnda(aura), { carica: 1, fronte: finale.bordo, corsa: 0 });
    }
    // Il bordo si posa senza arresti bruschi.
    const passo = ms => profiloOnda(ms - 10).fronte - profiloOnda(ms).fronte;
    assert.ok(passo(tempi.colore) < passo(tempi.colore / 2) / 10);
    // All'inizio della chiusura il testo è ancora intero.
    assert.equal(opacitaArticolo(-inizioTensione()), 1);
    assert.equal(opacitaArticolo(0), 1);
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

test('il testo sfuma durante la tensione e scompare prima del risucchio', t => {
    t.after(() => trasferisci(PRESET.parametri, MOVIMENTO));
    const { tempi } = MOVIMENTO;
    for (const [tensione, dissolvenzaArticolo] of [[1990, 1400], [100, 5000]]) {
        Object.assign(tempi, { tensione, dissolvenzaArticolo });
        const inizio = Math.max(0, tensione - dissolvenzaArticolo);
        assert.equal(opacitaArticolo(inizio), 1);
        assert.equal(opacitaArticolo((inizio + tensione) / 2), .5);
        for (let ms = inizio + 1; ms < tensione; ms++) {
            assert.ok(opacitaArticolo(ms) < opacitaArticolo(ms - 1) && opacitaArticolo(ms) > 0);
        }
        assert.equal(opacitaArticolo(tensione), 0);
        assert.equal(opacitaArticolo(tensione + tempi.scatto), 0);
    }
});

test('scarta dati incompleti e tempi incompatibili prima di applicarli', () => {
    for (const dati of [null, [], {}, { versione: 1, nome: 'raso', parametri: { velocita: 1.27 } }]) assert.ok(valida(dati));
    for (const modifica of [
        p => p.onda.giro = NaN, p => p.voce.pieghe = '1', p => p.tempi.lettura = {},
        p => p.tempi.distanza = 0, p => p.tempi.raccordo = .75,
        p => p.crescita.piena = p.crescita.scelta, p => p.tocco.orlo = p.tocco.durata,
        p => { p.tempi.distanza = 2000; p.tempi.scatto = 800; }
    ]) {
        const copia = structuredClone(PRESET);
        modifica(copia.parametri);
        assert.ok(valida(copia));
    }
});

test('la chiusura parte da ferma dall’aura già formata e accelera senza scatti', t => {
    t.after(() => trasferisci(PRESET.parametri, MOVIMENTO));
    const { tempi, finale } = MOVIMENTO;
    Object.assign(finale, { bordo: .85, attrazione: .23, convogliato: .14 });
    for (const tensione of [1990, 300]) {
        Object.assign(tempi, { congedo: 420, colore: 1030, tensione, distanza: 3740, raccordo: .39, scatto: 500 });
        const implosione = creaImplosione(.6);
        const onda = ms => profiloOnda(10000, ms, implosione);
        const fine = inizioTensione() + tensione;
        // Finché la posizione sul grafico non è nota l'aura resta dov'è.
        assert.deepEqual(onda(tempi.congedo), profiloOnda(10000));
        assert.ok(Math.abs(onda(fine).corsa - finale.attrazione) < 1e-10);
        let precedente = onda(tempi.congedo), velocita = 0;
        for (let ms = tempi.congedo + 1; ms <= fine; ms++) {
            const attuale = onda(ms), passo = attuale.corsa - precedente.corsa;
            assert.equal(attuale.carica, 1);
            assert.ok(attuale.fronte <= precedente.fronte && passo >= 0);
            assert.ok(Math.abs(passo - velocita) < finale.attrazione / tensione / 50);
            precedente = attuale;
            velocita = passo;
        }
    }
});

test('la corsa resta continua e avanza anche con tensione corta o scatto lungo', t => {
    t.after(() => trasferisci(PRESET.parametri, MOVIMENTO));
    const { tempi, finale } = MOVIMENTO;
    const attuale = [tempi.tensione, tempi.scatto, finale.attrazione, finale.convogliato, tempi.distanza, tempi.raccordo];
    // I casi di stress mantengono un raccordo di 1560 ms anche se cambia il preset.
    for (const [tensione, scatto, attrazione, convogliato, distanza = 3900, raccordo = .40] of [
        attuale, [2300, 320, .18, .24], [100, 50, .5, .01], [8000, 1500, .01, .65]
    ]) {
        Object.assign(tempi, { tensione, scatto, distanza, raccordo });
        Object.assign(finale, { attrazione, convogliato });
        const fine = tensione + tempi.distanza * tempi.raccordo;
        assert.ok(fine - scatto > tensione);
        const corsa = creaImplosione(.6);
        assert.equal(corsa(0), 0);
        assert.ok(Math.abs(corsa(tensione) - attrazione) < 1e-10);
        assert.ok(Math.abs(corsa(fine - scatto) - (attrazione + (1 - attrazione) * convogliato)) < 1e-10);
        for (let ms = 1; ms <= fine; ms++) assert.ok(corsa(ms) >= corsa(ms - 1));
        assert.equal(corsa(fine), 1);
        for (const ms of [tensione, fine - scatto]) {
            const h = .001;
            assert.ok(Math.abs((corsa(ms + h) + corsa(ms - h) - 2 * corsa(ms)) / h) < 1e-6);
        }
    }
});
