import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESET, MOVIMENTO } from '../interfaccia/movimento.js';
import { GRUPPI, trasferisci, valida } from '../interfaccia/animazioni/parametri.js';
import { creaCoda, creaImplosione, opacitaArticolo, profiloOnda } from '../interfaccia/ragionamento.js';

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
            [ricerca, 'Cerco il tuo articolo'], [ricerca + annuncio, 'candidati'], [scelta, 'scelta']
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

test('la ricerca già annunciata non si ripete e gli articoli si leggono uno per volta', () => {
    for (const inAttesa of [true, false]) {
        const viste = [];
        const coda = creaCoda({
            durataIngresso: () => 0,
            attesa: testo => viste.push(testo),
            candidati: () => viste.push('candidati'),
            scelta: ({ codice }) => viste.push(codice)
        }, () => {});
        coda.aggiungi({ testo: 'Cerco il tuo articolo', passa: true });
        if (inAttesa) coda.passo(0, false);
        coda.aggiungi({ tipo: 'candidati', testo: 'Articoli', articoli: [{ codice: '34' }, { codice: '5' }] });
        for (const articolo of ['34', '5']) coda.aggiungi({ tipo: 'scelta', testo: 'Art. ' + articolo, articolo });
        for (let t = 10000; t <= 50000; t += 10000) coda.passo(t, true);
        assert.deepEqual(viste, ['Cerco il tuo articolo', 'candidati', '34', '5']);
    }
});

test('anche una scelta diretta e un nuovo diritto hanno un annuncio prima del risultato', () => {
    for (const [articolo, titolo, messaggio] of [
        ['34', 'La scuola', 'Cerco il tuo articolo'],
        [null, 'Spazi verdi', 'Sto scrivendo un nuovo diritto…']
    ]) {
        const viste = [];
        const coda = creaCoda({
            durataIngresso: () => 0,
            attesa: testo => viste.push(testo),
            scelta: dati => viste.push(dati.titolo)
        }, () => {});
        coda.aggiungi({ tipo: 'scelta', testo: titolo, articolo, titolo });
        coda.passo(0, true);
        coda.passo(10000, true);
        assert.deepEqual(viste, [messaggio, titolo]);
    }
});

test('il titolo e la motivazione dell’articolo si leggono insieme e contano entrambi nella sosta', () => {
    const { lettura } = MOVIMENTO.tempi;
    const dati = { codice: '34', titolo: 'Diritto allo studio', nota: 'Parli di scuola.' };
    const coda = creaCoda({
        durataIngresso: () => 0,
        attesa: () => {},
        scelta: risultato => assert.deepEqual(risultato, dati)
    }, () => {});
    coda.aggiungi({ tipo: 'scelta', testo: 'Art. 34', articolo: dati.codice, titolo: dati.titolo, nota: dati.nota });
    coda.passo(0, true);
    const inizio = Math.max(lettura.altro, MOVIMENTO.tempi.ritardoTitolo);
    coda.passo(inizio, true);
    const fine = inizio + lettura.scelta + 6 * lettura.parola;
    assert.equal(coda.passo(fine - 1, true), false);
    assert.equal(coda.passo(fine, true), true);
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

test('il bordo si colora subito con l’articolo ancora leggibile', () => {
    const { tempi } = MOVIMENTO;
    assert.equal(profiloOnda(0).carica, 0);
    assert.ok(profiloOnda(100).carica > 0);
    assert.equal(profiloOnda(tempi.colore).carica, 1);
    assert.equal(opacitaArticolo(-tempi.colore), 1);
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
        p => Object.assign(p.tempi, { congedo: 2000, ritardoBordo: 120, colore: 1500 }),
        p => p.crescita.piena = p.crescita.scelta, p => p.tocco.orlo = p.tocco.durata,
        p => { p.tempi.distanza = 2000; p.tempi.scatto = 800; }
    ]) {
        const copia = structuredClone(PRESET);
        modifica(copia.parametri);
        assert.ok(valida(copia));
    }
});

test('il bordo entra in tensione senza fermarsi o cambiare velocità di colpo', t => {
    t.after(() => trasferisci(PRESET.parametri, MOVIMENTO));
    const { tempi, finale } = MOVIMENTO;
    Object.assign(tempi, { congedo: 420, ritardoBordo: 500, colore: 1030, tensione: 1990, distanza: 3740, raccordo: .39, scatto: 500 });
    Object.assign(finale, { bordo: .85, attrazione: .23, convogliato: .14 });
    const implosione = creaImplosione(.6);
    const onda = ms => profiloOnda(ms, implosione);
    const inizio = tempi.ritardoBordo + tempi.colore;
    const fine = inizio + tempi.tensione;
    assert.deepEqual(onda(tempi.congedo), profiloOnda(tempi.congedo));
    assert.equal(onda(tempi.ritardoBordo).carica, 0);
    assert.equal(onda(inizio).carica, 1);
    assert.ok(onda(inizio - 100).corsa > 0);
    assert.ok(Math.abs(onda(fine).corsa - finale.attrazione) < 1e-10);
    for (const ms of [inizio, fine]) {
        const prima = onda(ms - 10), ora = onda(ms), dopo = onda(ms + 10);
        for (const k of ['fronte', 'corsa']) {
            const ingresso = ora[k] - prima[k], uscita = dopo[k] - ora[k];
            assert.ok(Math.abs(uscita / ingresso - 1) < .05, k + ' a ' + ms + ' ms');
        }
    }
    let precedente = onda(tempi.ritardoBordo);
    for (let ms = tempi.ritardoBordo + 1; ms <= fine; ms++) {
        const attuale = onda(ms);
        assert.ok(attuale.fronte < precedente.fronte && attuale.corsa >= precedente.corsa);
        precedente = attuale;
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
