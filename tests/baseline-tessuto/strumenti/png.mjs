// PNG RGBA a 8 bit senza dipendenze (zlib di Node). I pixel restano quelli letti dalla tela: alfa premoltiplicato.
import zlib from 'node:zlib';

const FIRMA = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
function blocco(tipo, dati) {
    const lunghezza = Buffer.alloc(4);
    lunghezza.writeUInt32BE(dati.length);
    const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dati]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(corpo) >>> 0);
    return Buffer.concat([lunghezza, corpo, crc]);
}

export function codifica(w, h, rgba, canali = 4) {
    const riga = w * canali, grezzi = Buffer.alloc((riga + 1) * h);
    for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * riga, riga).copy(grezzi, y * (riga + 1) + 1);
    const testa = Buffer.alloc(13);
    testa.writeUInt32BE(w, 0);
    testa.writeUInt32BE(h, 4);
    testa[8] = 8; testa[9] = canali === 4 ? 6 : 2;
    return Buffer.concat([FIRMA, blocco('IHDR', testa), blocco('IDAT', zlib.deflateSync(grezzi, { level: 9 })), blocco('IEND', Buffer.alloc(0))]);
}

export function decodifica(file) {
    let i = 8, w = 0, h = 0, canali = 4;
    const idat = [];
    while (i < file.length) {
        const n = file.readUInt32BE(i), tipo = file.toString('ascii', i + 4, i + 8), dati = file.subarray(i + 8, i + 8 + n);
        if (tipo === 'IHDR') { w = dati.readUInt32BE(0); h = dati.readUInt32BE(4); canali = dati[9] === 6 ? 4 : 3; }
        if (tipo === 'IDAT') idat.push(dati);
        i += 12 + n;
    }
    const grezzi = zlib.inflateSync(Buffer.concat(idat)), riga = w * canali, out = new Uint8Array(riga * h);
    for (let y = 0; y < h; y++) {
        const f = grezzi[y * (riga + 1)], src = y * (riga + 1) + 1, dst = y * riga;
        for (let x = 0; x < riga; x++) {
            const a = x >= canali ? out[dst + x - canali] : 0, b = y ? out[dst - riga + x] : 0, c = x >= canali && y ? out[dst - riga + x - canali] : 0;
            const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
            const predetto = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
            out[dst + x] = (grezzi[src + x] + predetto) & 255;
        }
    }
    return { w, h, canali, px: out };
}
