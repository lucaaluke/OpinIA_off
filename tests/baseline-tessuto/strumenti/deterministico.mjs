// Esegue i casi del banco deterministico e salva, per ciascuno, l'immagine esatta della tela e i dati della cattura.
// uso: node deterministico.mjs <porta Chrome> <server, es. http://127.0.0.1:8767> <cartella> [casi...]
import fs from 'node:fs';
import path from 'node:path';
import { collega, pausa } from './cdp.mjs';
import { codifica } from './png.mjs';

const [porta, server, cartella, ...scelti] = process.argv.slice(2);
fs.mkdirSync(cartella, { recursive: true });
const cdp = await collega(porta);
const banco = `${server}/tests/baseline-tessuto/strumenti/banco.html`;
await cdp.vai(banco, { attesa: 800 });
const casi = scelti.length ? scelti : await cdp.valuta('window.__casi');
const risultati = { quando: new Date().toISOString(), banco, ambiente: null, casi: {} };
risultati.ambiente = await cdp.valuta(`(() => { const gl = document.createElement('canvas').getContext('webgl'); const i = gl.getExtension('WEBGL_debug_renderer_info');
    return { userAgent: navigator.userAgent, renderer: i ? gl.getParameter(i.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), vendor: i ? gl.getParameter(i.UNMASKED_VENDOR_WEBGL) : '' }; })()`);
for (const caso of casi) {
    cdp.errori.length = 0;
    await cdp.vai(`${banco}?caso=${encodeURIComponent(caso)}`, { attesa: 300 });
    const esito = await cdp.valuta('window.__esito');
    if (esito.pixel) {
        // un'immagine per impronta: gli stati con lo stesso umore puntano allo stesso file
        const { w, h, base64 } = esito.pixel;
        const gia = Object.values(risultati.casi).find((c) => c.impronta === esito.impronta && c.pixel);
        if (!gia) fs.writeFileSync(path.join(cartella, caso + '.png'), codifica(w, h, new Uint8Array(Buffer.from(base64, 'base64'))));
        esito.pixel = { w, h, file: gia ? gia.pixel.file : caso + '.png' };
    }
    if (cdp.errori.length) esito.erroriConsole = cdp.errori.slice();
    risultati.casi[caso] = esito;
    console.log(caso.padEnd(26), esito.errore ? 'ERRORE ' + esito.errore
        : esito.gpu ? `gpu netto ${esito.gpu.nettoMs} ms (lordo ${esito.gpu.lordoMs}, banale ${esito.gpu.banaleMs}) timer ${JSON.stringify(esito.gpu.timerQuery)} tela ${esito.tela.w}x${esito.tela.h}`
        : `${esito.tela.w}x${esito.tela.h} ${esito.impronta.slice(0, 16)} disegni ${esito.conteggi.disegni} programmi ${esito.conteggi.programmi} contesti ${esito.conteggi.contesti}` + (Object.keys(esito.note).length ? ' ' + JSON.stringify(esito.note) : '') + (esito.erroriConsole ? ' console: ' + esito.erroriConsole.join(' | ') : ''));
    await pausa(50);
}
fs.writeFileSync(path.join(cartella, 'risultati.json'), JSON.stringify(risultati, null, 2) + '\n');
cdp.chiudi();
