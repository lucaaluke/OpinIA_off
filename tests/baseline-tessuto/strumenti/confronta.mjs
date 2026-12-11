// Confronta due cartelle di catture deterministiche, caso per caso: impronte, pixel diversi, scarto massimo e medio.
// uso: node confronta.mjs <cartella di riferimento> <cartella nuova>
import fs from 'node:fs';
import path from 'node:path';
import { decodifica } from './png.mjs';

const [rif, nuova] = process.argv.slice(2);
const A = JSON.parse(fs.readFileSync(path.join(rif, 'risultati.json'), 'utf8')).casi;
const B = JSON.parse(fs.readFileSync(path.join(nuova, 'risultati.json'), 'utf8')).casi;
let tuttiUguali = true;
for (const caso of Object.keys(A)) {
    const a = A[caso], b = B[caso];
    if (!b) { console.log(caso.padEnd(26), 'MANCA nella cartella nuova'); tuttiUguali = false; continue; }
    if (a.gpu) { console.log(caso.padEnd(26), `gpu netto ${a.gpu.nettoMs} → ${b.gpu?.nettoMs} ms (misura, non confronto)`); continue; }
    const stessaTela = a.tela.w === b.tela.w && a.tela.h === b.tela.h && a.tela.genitore === b.tela.genitore;
    const conteggi = ['disegni', 'programmi', 'compilazioni', 'contesti'].map((k) => `${k} ${a.conteggi[k]}${a.conteggi[k] === b.conteggi[k] ? '' : '→' + b.conteggi[k]}`).join(' ');
    const note = JSON.stringify(a.note) === JSON.stringify(b.note) ? '' : ` note ${JSON.stringify(a.note)}→${JSON.stringify(b.note)}`;
    if (a.impronta === b.impronta) { console.log(caso.padEnd(26), `IDENTICO  ${a.tela.w}x${a.tela.h} ${conteggi}${note}`); if (!stessaTela || note) tuttiUguali = false; continue; }
    tuttiUguali = false;
    if (!a.pixel || !b.pixel) { console.log(caso.padEnd(26), 'DIVERSO (solo impronta)', conteggi); continue; }
    const pa = decodifica(fs.readFileSync(path.join(rif, a.pixel.file))), pb = decodifica(fs.readFileSync(path.join(nuova, b.pixel.file)));
    if (pa.w !== pb.w || pa.h !== pb.h) { console.log(caso.padEnd(26), `DIVERSO: misure ${pa.w}x${pa.h} → ${pb.w}x${pb.h}`); continue; }
    let diversi = 0, massimo = 0, somma = 0;
    for (let i = 0; i < pa.px.length; i += 4) {
        let d = 0;
        for (let k = 0; k < 4; k++) { const x = Math.abs(pa.px[i + k] - pb.px[i + k]); d = Math.max(d, x); somma += x; }
        if (d) diversi++;
        massimo = Math.max(massimo, d);
    }
    const n = pa.px.length / 4;
    console.log(caso.padEnd(26), `DIVERSO   pixel diversi ${diversi}/${n} (${(diversi / n * 100).toFixed(3)} %), scarto massimo ${massimo}/255, medio ${(somma / pa.px.length).toFixed(4)} ${conteggi}${note}`);
}
console.log(tuttiUguali ? '\nTutti i casi sono identici bit per bit.' : '\nCi sono differenze: vedi sopra.');
