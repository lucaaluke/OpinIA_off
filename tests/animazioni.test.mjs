import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESET, MOVIMENTO } from '../interfaccia/movimento.js';
import { GRUPPI, trasferisci, valida } from '../interfaccia/animazioni/parametri.js';
import { creaImplosione } from '../interfaccia/ragionamento.js';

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

test('la corsa resta continua e avanza anche con tensione corta o scatto lungo', t => {
    t.after(() => trasferisci(PRESET.parametri, MOVIMENTO));
    const { tempi, finale } = MOVIMENTO;
    const attuale = [tempi.tensione, tempi.scatto, finale.attrazione, finale.convogliato];
    for (const [tensione, scatto, attrazione, convogliato] of [attuale, [2300, 320, .18, .24], [100, 50, .5, .01], [8000, 1500, .01, .65]]) {
        Object.assign(tempi, { tensione, scatto });
        Object.assign(finale, { attrazione, convogliato });
        const fine = tensione + tempi.distanza * tempi.raccordo;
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
