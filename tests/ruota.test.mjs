import test from 'node:test';
import assert from 'node:assert/strict';
import { creaFiltroScroll } from '../interfaccia/ruota/input.js';
import { creaRuota, numeroDi, PASSO } from '../interfaccia/ruota/stato.js';
import { leggiArticolo } from '../interfaccia/ruota/server.js';

test('piccoli delta si sommano, un impulso isolato e la coda inerziale valgono un passo', () => {
    const passi = [];
    const scorri = creaFiltroScroll(direzione => passi.push(direzione));
    scorri(9, 0);
    scorri(10, 10);
    assert.deepEqual(passi, []);
    scorri(1, 20);
    for (let t = 30; t <= 900; t += 10) scorri(100 / t, t);
    assert.deepEqual(passi, [1]);
    scorri(1600, 1100);
    scorri(-48, 1500);
    scorri(-15, 1800);
    scorri(14, 1810);
    scorri(10, 2100, true);
    scorri(12, 2130);
    assert.deepEqual(passi, [1, 1, -1]);
});

test('un gesto continuo avanza più volte e reagisce subito all’inversione', () => {
    const passi = [];
    const scorri = creaFiltroScroll(direzione => passi.push(direzione));
    for (let t = 0; t < 300; t += 10) scorri(8, t);
    assert.deepEqual(passi, [1, 1, 1, 1]);
    scorri(-25, 300);
    scorri(-25, 340);
    scorri(25, 350);
    assert.deepEqual(passi.slice(4), [-1, -1, 1]);
});

test('la coda di un gesto veloce non accumula passi da eseguire dopo', () => {
    const passi = [];
    const scorri = creaFiltroScroll(direzione => passi.push(direzione));
    [80, 68, 51, 35, 29, 22, 17, 14, 12, 9, 6, 3].forEach((d, i) => scorri(d, i * 12));
    assert.deepEqual(passi, [1]);
    scorri(60, 150);
    assert.deepEqual(passi, [1, 1]);
});

function prepara(leggi = async numero => ({ numero })) {
    const eventi = [];
    const vista = Object.fromEntries(['apri', 'chiudi', 'scatto', 'azzera', 'mostra'].map(nome =>
        [nome, (...args) => { eventi.push([nome, ...args]); }]));
    const ruota = creaRuota({ vista, leggi });
    return { ruota, eventi, vista };
}

test('54 passi uguali e circolari, nessun giro lungo al passaggio per 1', async () => {
    const { ruota, eventi } = prepara();
    assert.equal(PASSO * 54, Math.PI * 2);
    assert.equal(numeroDi(-1), 54);
    await ruota.step(1);
    await ruota.confirm();
    assert.deepEqual(eventi, []);
    ruota.abilita(true);
    await ruota.step(3);
    await ruota.step(-1);
    await ruota.step(1);
    assert.deepEqual(eventi, [['scatto', -1], ['scatto', 0]]);
    for (let n = 1; n <= 54; n++) {
        assert.equal(ruota.numero, n);
        await ruota.step(1);
    }
    assert.equal(ruota.numero, 1);
});

test('gli impulsi durante lo scatto spostano la destinazione, il clic attende l’ultimo', async () => {
    const { ruota, vista, eventi } = prepara();
    const termina = [];
    vista.scatto = () => new Promise(resolve => termina.push(resolve));
    ruota.abilita(true);
    const primo = ruota.step(-1);
    const secondo = ruota.step(-1);
    const ultimo = ruota.step(1);
    assert.equal(ruota.numero, 54);
    termina[0]();
    termina[1]();
    await Promise.all([primo, secondo]);
    await ruota.confirm();
    assert.deepEqual(eventi, []);
    termina[2]();
    await ultimo;
    await ruota.confirm();
    assert.deepEqual(eventi.at(-1), ['mostra', 54, { numero: 54 }]);
});

test('blocco durante apertura e ritorno, nessuna richiesta alla rotazione', async () => {
    const richieste = [];
    const { ruota, eventi } = prepara(async n => { richieste.push(n); return { numero: n }; });
    ruota.abilita(true);
    await Promise.all([ruota.step(1), ruota.step(1), ruota.confirm()]);
    assert.deepEqual(richieste, []);
    await Promise.all([ruota.confirm(), ruota.confirm(), ruota.step(-1)]);
    assert.deepEqual(richieste, [3]);
    assert.deepEqual(eventi.at(-1), ['mostra', 3, { numero: 3 }]);
    await ruota.step(-1);
    await Promise.all([ruota.confirm(), ruota.confirm(), ruota.step(1)]);
    assert.equal(ruota.dettaglio, false);
    assert.equal(ruota.numero, 3);
    assert.equal(eventi.at(-1)[0], 'chiudi');
});

test('una risposta tardiva non riapre il dettaglio dopo uscita o cambio turno', async () => {
    for (const cambiaTurno of [true, false]) {
        let completa, signal;
        const { ruota, eventi } = prepara((n, s) => new Promise(resolve => { completa = resolve; signal = s; }));
        ruota.abilita(true);
        const attesa = ruota.confirm();
        await Promise.resolve();
        if (cambiaTurno) ruota.azzera(1);
        else await ruota.confirm();
        assert.equal(signal.aborted, true);
        completa({ numero: 1 });
        await attesa;
        assert.equal(ruota.dettaglio, false);
        assert.equal(eventi.some(([nome]) => nome === 'mostra'), false);
    }
});

test('errore di rete leggibile, si può chiudere e riaprire', async () => {
    const { ruota, eventi } = prepara(async () => { throw new Error('offline'); });
    ruota.abilita(true);
    await ruota.confirm();
    assert.deepEqual(eventi.at(-1), ['mostra', 1, null]);
    await ruota.confirm();
    await ruota.step(1);
    assert.equal(ruota.numero, 2);
});

test('la lettura chiede solo il numero selezionato e rifiuta risultati di altri turni', async t => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({ numero: 34, turno: 7 }));
    await leggiArticolo(34, 7);
    assert.equal(fetch.mock.calls[0].arguments[0], '/articolo/34');
    await assert.rejects(leggiArticolo(34, 8));
});
