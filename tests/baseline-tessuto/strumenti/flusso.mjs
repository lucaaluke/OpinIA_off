// Il flusso completo dell'app con il server di prova: accesso, registrazione con il microfono finto, ragionamento (la
// trascrizione si fa intanto, senza conferma), opinione che diventa una pallina della panoramica, ritorno all'inizio.
// Con FOTO=1 salva uno screenshot nei momenti chiave (confronto visivo, a tempo reale: non deterministico).
// Senza, misura solo il ritmo dei fotogrammi (gli screenshot fermerebbero il compositore e falserebbero la misura).
// Con SENZA=1 il contesto WebGL del tessuto viene negato: la stessa misura senza la seta, per riferimento.
// Con VOCE_FORTE=1 l'AnalyserNode restituisce una voce sintetica (4 sillabe al secondo, --livello da ~0,2 a ~0,8) al posto
// del tono debole del microfono finto: il resto del percorso (materia.js, --livello, tessuto) è quello vero.
// Con RIDUCI=1 il browser chiede movimento ridotto e il grafico segue direttamente la lettura.
// uso: [FOTO=1] [SENZA=1] [VOCE_FORTE=1] [RIDUCI=1] node flusso.mjs <porta Chrome> <server> <cartella>
import fs from 'node:fs';
import path from 'node:path';
import { collega, pausa } from './cdp.mjs';

const [porta, server, cartella] = process.argv.slice(2);
const FOTO = !!process.env.FOTO, SENZA = !!process.env.SENZA, VOCE_FORTE = !!process.env.VOCE_FORTE, RIDUCI = !!process.env.RIDUCI;
fs.mkdirSync(cartella, { recursive: true });
const cdp = await collega(porta);
const fase = (f) => `document.body.dataset.fase === '${f}'`;
const passaggio = (nome) => `document.getElementById('tondo').dataset.ragionamento === '${nome}'`;
const clic = (id) => `document.getElementById('${id}').click()`;
// nome: la cattura (stessi nomi del banco deterministico); fai: cosa fare; aspetta: la condizione; attesa: ms dopo la condizione
const PASSI = [
    { nome: '01-accesso-attesa', attesa: 2500 },
    { nome: '02-accesso-saluto', fai: clic('btnTessera'), aspetta: "document.body.dataset.accesso === 'saluto'", attesa: 2600 },
    { fai: clic('btnProseguiAccesso'), attesa: 2200 },
    { fai: clic('btnProseguiAccesso'), attesa: 2200 },
    { nome: '03-accesso-cerchi', fai: clic('btnProseguiAccesso'), aspetta: "document.body.dataset.accesso === 'cerchi'", attesa: 3500 },
    { nome: '04-pronto', fai: clic('accesso'), aspetta: fase('pronto'), attesa: 2500 },
    { nome: '05-ascolto', fai: clic('tondoDisco'), aspetta: fase('ascolto'), attesa: 3000, segno: 'voce-inizio' },
    { attesa: 5000, segno: 'voce-fine' },
    // finito l'ascolto il ragionamento comincia subito: non c'è più la conferma della trascrizione
    { nome: '08-analisi', fai: clic('anello'), aspetta: passaggio(RIDUCI ? 'lettura' : 'bevuta'), attesa: 350 },
    ...RIDUCI ? [] : [
        { nome: '08-lettura', aspetta: passaggio('lettura'), attesa: 1500 },
        { nome: '09-associata', aspetta: "document.querySelector('.rag-scelta')", attesa: 1800, limite: 90000 },
        { nome: '09-bozza', aspetta: "document.querySelector('.rag-bozza')", attesa: 3200 },
        { nome: '10-distanza', aspetta: passaggio('distanza'), attesa: 1200 },
        { nome: '10-posa', aspetta: passaggio('posa'), attesa: 500 }
    ],
    { nome: '11-inizio', aspetta: fase('inizio'), attesa: 2500, limite: 60000 }
];

const blocca = "const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, o) { return this.id === 'tessuto' ? null : g.call(this, t, o); };";
// solo timestamp di rAF e letture dello stile inline (nessun ricalcolo di stile o layout)
const registra = `window.__t = []; window.__segni = []; window.__livelli = [];
    (function giro(t) { window.__t.push(t); requestAnimationFrame(giro); })(performance.now());
    setInterval(() => { if (document.body.dataset.fase === 'ascolto') window.__livelli.push(+document.body.style.getPropertyValue('--livello') || 0); }, 100);`;
const voceForte = `const t0 = performance.now();
    AnalyserNode.prototype.getByteTimeDomainData = function (a) {
        const t = (performance.now() - t0) / 1000, sillaba = Math.max(0, Math.sin(t * 2 * Math.PI * 4)) ** 2;
        const ampiezza = .05 + .18 * sillaba * (.6 + .4 * Math.sin(t * 1.3));
        for (let i = 0; i < a.length; i++) a[i] = 128 + Math.round(127 * ampiezza * Math.sin(i * .7 + t * 900));
    };`;
// sempre: quanti contesti WebGL nascono sulla tela del tessuto e quanti programmi vengono creati (identità e continuità)
const conta = `window.__conta = { contesti: 0, programmi: 0 }; { const visti = new WeakSet(), g = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, o) { const c = g.call(this, t, o); if (c && /webgl/.test(t) && this.id === 'tessuto' && !visti.has(c)) { visti.add(c); window.__conta.contesti++; } return c; };
    const p = WebGLRenderingContext.prototype.createProgram; WebGLRenderingContext.prototype.createProgram = function () { window.__conta.programmi++; return p.call(this); }; }`;
const prima = conta + (SENZA ? blocca : '') + (VOCE_FORTE ? voceForte : '');
const nuovo = await cdp.invia('Page.addScriptToEvaluateOnNewDocument', { source: prima });
await cdp.vai(server + '/', { attesa: 2000, riduci: RIDUCI });
await cdp.valuta(registra + " window.__telaIniziale = document.getElementById('tessuto'); 1");
const t0 = Date.now();
const catture = [];
let ordine = 0;
for (const p of PASSI) {
    if (p.fai) await cdp.valuta(p.fai + '; 1');
    if (p.aspetta) {
        // il ragionamento si prende il suo tempo: tre pensieri per ogni lavoro prima del risultato
        const limite = Date.now() + (p.limite ?? 25000);
        while (!(await cdp.valuta(p.aspetta)) && Date.now() < limite) await pausa(50);
        if (Date.now() >= limite) { console.log('non raggiunto:', p.nome || p.aspetta); catture.push({ nome: p.nome, nonRaggiunto: p.aspetta }); continue; }
    }
    await pausa(p.attesa || 0);
    if (p.segno) await cdp.valuta(`window.__segni.push(['${p.segno}', performance.now()]); 1`);
    if (!p.nome) continue;
    const stato = await cdp.valuta(`(() => { const t = document.getElementById('tessuto'), b = document.body;
        return { fase: b.dataset.fase, accesso: b.dataset.accesso || null, rec: b.hasAttribute('data-rec'), ragionamento: document.getElementById('tondo').dataset.ragionamento || null,
            livello: b.style.getPropertyValue('--livello') || null, dpr: devicePixelRatio,
            stessaTela: t === window.__telaIniziale && document.querySelectorAll('canvas#tessuto, canvas.tessuto').length === 1, ...window.__conta,
            tela: { w: t.width, h: t.height, cssW: Math.round(t.getBoundingClientRect().width), genitore: t.parentElement.id || t.parentElement.className, prima: t.previousElementSibling?.className } }; })()`);
    const voce = { nome: p.nome, ordine: ++ordine, msDallInizio: Date.now() - t0, attesaMs: p.attesa || 0, ...stato };
    if (FOTO) {
        const foto = await cdp.invia('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
        fs.writeFileSync(path.join(cartella, p.nome + '.jpg'), Buffer.from(foto.result.data, 'base64'));
        voce.file = p.nome + '.jpg';
    }
    catture.push(voce);
    console.log(p.nome.padEnd(20), stato.fase, stato.accesso || '-', stato.ragionamento || '', `tela ${stato.tela.w}x${stato.tela.h} in ${stato.tela.genitore}`, 'livello', stato.livello,
        `stessa tela ${stato.stessaTela} contesti ${stato.contesti} programmi ${stato.programmi}`);
}
const ritmo = await cdp.valuta(`(() => {
    const stat = (t) => { const d = []; for (let i = 1; i < t.length; i++) d.push(t[i] - t[i - 1]); const s = d.slice().sort((a, b) => a - b);
        const q = (x) => +s[Math.min(s.length - 1, Math.floor(x * s.length))].toFixed(1); const sec = (t[t.length - 1] - t[0]) / 1000;
        return { fotogrammi: d.length, secondi: +sec.toFixed(2), fps: +(d.length / sec).toFixed(1), mediana: q(.5), p95: q(.95), p99: q(.99),
            peggiori: s.slice(-6).reverse().map((x) => Math.round(x)), oltre25ms: d.filter((x) => x > 25).length, oltre33ms: d.filter((x) => x > 33.4).length, oltre50ms: d.filter((x) => x > 50).length }; };
    const segno = (n) => (window.__segni.find((s) => s[0] === n) || [])[1];
    const a = segno('voce-inizio') - 3000, b = segno('voce-fine');
    const l = window.__livelli;
    return { flusso: stat(window.__t), voce: stat(window.__t.filter((t) => t >= a && t <= b)),
        livelloVoce: l.length ? { campioni: l.length, min: Math.min(...l), max: Math.max(...l), medio: +(l.reduce((x, y) => x + y, 0) / l.length).toFixed(3) } : null };
})()`);
const esito = { quando: new Date().toISOString(), modalita: { foto: FOTO, senzaTessuto: SENZA, voceForte: VOCE_FORTE, ridotto: RIDUCI }, server, viewport: '1206x844 @1x', catture, ritmo, errori: cdp.errori.slice() };
fs.writeFileSync(path.join(cartella, `flusso${FOTO ? '-foto' : ''}${SENZA ? '-senza' : ''}${VOCE_FORTE ? '-voceforte' : ''}${RIDUCI ? '-ridotto' : ''}.json`), JSON.stringify(esito, null, 2) + '\n');
console.log('ritmo', JSON.stringify(ritmo));
console.log('errori', JSON.stringify(cdp.errori));
await cdp.invia('Page.removeScriptToEvaluateOnNewDocument', { identifier: nuovo.result.identifier });
cdp.chiudi();
