import test from 'node:test';
import assert from 'node:assert/strict';
import { creaCadenza, OTTIMIZZAZIONE as config } from '../interfaccia/tessuto/ottimizzazione.js';

test('a 59,94, 60 e 120 Hz limita solo i disegni e misura tutti i rAF', () => {
    for (const hz of [59.94, 60, 120]) {
        const c = creaCadenza();
        const intervallo = Math.round(hz / config.fps);
        for (let i = 0; i < hz * 40; i++) {
            const ora = Math.round(i * 10000 / hz) / 10;
            assert.equal(c.passo(ora, true), i % intervallo === 0);
            assert.equal(c.tetto, config.pixelRagionamento[0]);
        }
    }
});

test('una finestra lenta abbassa il tetto, una veloce lo mantiene fino al grafico', () => {
    const c = creaCadenza();
    for (let t = 0; t < 500; t += 50) {
        assert.equal(c.passo(t, true), true);
        assert.equal(c.tetto, config.pixelRagionamento[0]);
    }
    c.passo(500, true);
    assert.equal(c.tetto, config.pixelRagionamento[1]);
    for (let t = 510; t <= 1600; t += 10) c.passo(t, true);
    assert.equal(c.tetto, config.pixelRagionamento[1]);
    for (let t = 1610; t <= 1700; t += 10) {
        assert.equal(c.passo(t, false), true);
        assert.equal(c.tetto, config.pixelMax);
    }
    assert.equal(c.passo(1710, true), true);
    assert.equal(c.tetto, config.pixelRagionamento[0]);
});

test('uno stallo pesa per intero nella media e non accoda disegni di recupero', () => {
    const c = creaCadenza();
    for (let t = 0; t <= 300; t += 20) c.passo(t, true);
    assert.equal(c.passo(510, true), true);
    assert.equal(c.tetto, config.pixelRagionamento[1]);
    assert.equal(c.passo(525, true), false);
    assert.equal(c.passo(544, true), true);
});
