import { VERTICE } from './shader/vertice.js';
import { FRAMMENTO } from './shader/frammento.js';
import { VERTICE_PERLE, FRAMMENTO_PERLE, PERLA, PERLA_FLOAT } from './shader/perle.js';
import { OTTIMIZZAZIONE } from './ottimizzazione.js';

export const PIXEL_MAX = OTTIMIZZAZIONE.pixelMax;
export const DENSITA = 64;                     // le direzioni della panoramica in cui si misura quanto si parla

function compila(gl, tipo, sorgente) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, sorgente);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
}

// Il disegno WebGL del tessuto su una tela che non si ricrea mai. Due programmi: la seta, un triangolo che copre la
// tela, e le palline della panoramica, che si disegnano sopra solo quando ci sono.
// costanti: gli uniform che non cambiano a ogni fotogramma (colori dei token, coefficienti del materiale): si
// cambiano con aggiorna(), senza ricompilare, e si reimpostano da soli dopo un ripristino del contesto.
// alRidimensiona: chiamato quando la misura cambia, per ridisegnare subito; alRipristino: quando il contesto torna.
// pixelMax: il tetto di pixel della tela, cambiabile con cambiaTetto().
// Restituisce null senza WebGL o se gli shader non si compilano: la tela resta trasparente.
export function creaRenderer(tela, { costanti: iniziali, pixelMax = PIXEL_MAX, alRidimensiona, alRipristino }) {
    const gl = tela?.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) return null;   // senza WebGL la tela resta trasparente e il disco è quello di sempre

    const costanti = { ...iniziali };
    let seta = null, perle = null, densita = null;
    let primaPerla = true, scalaGrana = 1;
    let dati = new Float32Array(0), quante = 0, datiNuovi = false, misurata = new Float32Array(DENSITA);

    function programma(vertice, frammento) {
        const p = gl.createProgram();
        const vs = compila(gl, gl.VERTEX_SHADER, vertice), fs = compila(gl, gl.FRAGMENT_SHADER, frammento);
        gl.attachShader(p, vs);
        gl.attachShader(p, fs);
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        const u = {};
        const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) { const nome = gl.getActiveUniform(p, i).name; u[nome.replace('[0]', '')] = gl.getUniformLocation(p, nome); }
        return { p, vs, fs, u, buffer: gl.createBuffer() };
    }
    // Un numero è un float, gli array sono vettori di 2, 3 o 4 componenti. Un Float32Array è un elenco nello shader:
    // di float se il nome è uPesi, altrimenti di vec4. Un programma ignora gli uniform che non usa.
    function uniforme(u, nome, valore) {
        if (!u[nome]) return;
        if (valore instanceof Float32Array) gl[nome === 'uPesi' ? 'uniform1fv' : 'uniform4fv'](u[nome], valore);
        else if (!Array.isArray(valore)) gl.uniform1f(u[nome], valore);
        else if (valore.length === 4) gl.uniform4fv(u[nome], valore);
        else if (valore.length === 3) gl.uniform3fv(u[nome], valore);
        else gl.uniform2fv(u[nome], valore);
    }
    function prepara() {
        try {
            // La densità ha un solo livello. Se disponibile, selezioniamolo
            // esplicitamente anche dove il corpo copre solo parte del fondo.
            const livello = gl.getExtension('EXT_shader_texture_lod')
                ? '#extension GL_EXT_shader_texture_lod : enable\n#define LIVELLO_ESPLICITO\n' : '';
            seta = programma(VERTICE, livello + FRAMMENTO);
            gl.bindBuffer(gl.ARRAY_BUFFER, seta.buffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
            seta.punto = gl.getAttribLocation(seta.p, 'aPunto');
            perle = programma(VERTICE_PERLE, FRAMMENTO_PERLE);
            perle.attributi = PERLA.map(([nome, n]) => [gl.getAttribLocation(perle.p, nome), n]);
            densita = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, densita);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            caricaDensita();
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            for (const { p, u } of [seta, perle]) {
                gl.useProgram(p);
                for (const [nome, valore] of Object.entries(costanti)) uniforme(u, nome, valore);
            }
            primaPerla = datiNuovi = true;
            return true;
        } catch (e) {
            console.error('Tessuto: shader non compilati', e);
            return false;
        }
    }
    function caricaDensita() {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, DENSITA, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE,
            Uint8Array.from(misurata, (x) => Math.round(255 * Math.min(1, Math.max(0, x)))));
    }
    let pronto = prepara();
    if (!pronto) return null;

    // Uniform che cambiano a ogni fotogramma, compresi i vettori dei tocchi.
    function disegna(valori) {
        gl.useProgram(seta.p);
        gl.uniform2f(seta.u.uRis, tela.width, tela.height);
        for (const nome in valori) uniforme(seta.u, nome, valori[nome]);
        gl.bindBuffer(gl.ARRAY_BUFFER, seta.buffer);
        gl.enableVertexAttribArray(seta.punto);
        gl.vertexAttribPointer(seta.punto, 2, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        // Il primo draw prepara anche la pipeline delle perle. Opacità zero, nessun frammento visibile.
        const prova = primaPerla && !quante;
        primaPerla = false;
        if (prova) aggiornaPerle([[0, 0, 1 / tela.width, 0, 0, 0, 0, 0]]);
        if (!quante) return;
        gl.useProgram(perle.p);
        gl.uniform2f(perle.u.uRis, tela.width, tela.height);
        gl.uniform2f(perle.u.uMisura, tela.width, tela.height);
        for (const nome in valori) uniforme(perle.u, nome, valori[nome]);
        gl.bindBuffer(gl.ARRAY_BUFFER, perle.buffer);
        if (datiNuovi) { gl.bufferData(gl.ARRAY_BUFFER, dati, gl.DYNAMIC_DRAW); datiNuovi = false; }
        let da = 0;
        for (const [posto, n] of perle.attributi) {
            gl.enableVertexAttribArray(posto);
            gl.vertexAttribPointer(posto, n, gl.FLOAT, false, PERLA_FLOAT * 4, da * 4);
            da += n;
        }
        gl.enable(gl.BLEND);
        gl.drawArrays(gl.TRIANGLES, 0, quante * 6);
        gl.disable(gl.BLEND);
        for (const [posto] of perle.attributi) gl.disableVertexAttribArray(posto);
        if (prova) aggiornaPerle([]);
    }
    // elenco: [x, y, raggio, r, g, b, opacità, seme] per ogni pallina, in raggi del disco
    const ANGOLI = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
    function aggiornaPerle(elenco) {
        quante = elenco.length;
        if (dati.length < quante * 6 * PERLA_FLOAT) dati = new Float32Array(quante * 6 * PERLA_FLOAT);
        let i = 0;
        for (const perla of elenco) {
            for (let v = 0; v < 6; v++) {
                dati[i++] = ANGOLI[v * 2];
                dati[i++] = ANGOLI[v * 2 + 1];
                for (let k = 0; k < 8; k++) dati[i++] = perla[k];
            }
        }
        datiNuovi = true;
    }
    function aggiornaDensita(valori) {
        misurata = Float32Array.from(valori);
        if (pronto) caricaDensita();
    }

    // la tela segue la misura del disco in cui sta (le scale animate non contano: non cambiano la misura)
    let misura = null;
    function adatta(w, h) {
        if (w < 1 || h < 1) return;   // disco non visibile: si tiene la misura di prima
        misura = [w, h];
        const dpr = window.devicePixelRatio || 1;
        const scala = Math.min(dpr, Math.sqrt(pixelMax / Math.max(1, w * h)));
        // Conta la perdita rispetto alla misura ordinaria dello stesso disco, anche a DPR basso.
        scalaGrana = Math.min(1, scala / Math.min(dpr, Math.sqrt(PIXEL_MAX / (w * h))));
        const W = Math.max(1, Math.round(w * scala)), H = Math.max(1, Math.round(h * scala));
        if (tela.width === W && tela.height === H) return;
        tela.width = W;
        tela.height = H;
        gl.viewport(0, 0, W, H);
        if (pronto) alRidimensiona();   // subito: una tela ridimensionata è vuota
        return pronto;
    }
    const osserva = new ResizeObserver(([m]) => adatta(m.contentRect.width, m.contentRect.height));
    osserva.observe(tela);
    // un tetto nuovo vale subito, con l'ultima misura nota
    function cambiaTetto(n) {
        if (pixelMax === n) return false;
        pixelMax = n;
        return misura && adatta(...misura);
    }

    // se la scheda grafica perde il contesto la tela si svuota (resta il disco di sempre) e la seta torna appena può
    const perso = (e) => { e.preventDefault(); pronto = false; };
    const ritrovato = () => { pronto = prepara(); alRipristino(); };
    tela.addEventListener('webglcontextlost', perso);
    tela.addEventListener('webglcontextrestored', ritrovato);

    // cambia alcune costanti: subito sui programmi (se il contesto c'è) e per i ripristini futuri
    function aggiorna(nuove) {
        Object.assign(costanti, nuove);
        if (!pronto) return;
        for (const { p, u } of [seta, perle]) {
            gl.useProgram(p);
            for (const [nome, valore] of Object.entries(nuove)) uniforme(u, nome, valore);
        }
    }

    // libera tutto e lascia la tela trasparente; il contesto resta alla tela (un canvas ne ha uno solo)
    function distruggi() {
        osserva.disconnect();
        tela.removeEventListener('webglcontextlost', perso);
        tela.removeEventListener('webglcontextrestored', ritrovato);
        if (!gl.isContextLost()) {
            for (const risorse of [seta, perle]) {
                if (!risorse) continue;
                gl.deleteProgram(risorse.p);
                gl.deleteShader(risorse.vs);
                gl.deleteShader(risorse.fs);
                gl.deleteBuffer(risorse.buffer);
            }
            gl.deleteTexture(densita);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
        }
        seta = perle = densita = null;
        pronto = false;
    }

    return { get pronto() { return pronto; }, get scalaGrana() { return scalaGrana; },
        disegna, aggiorna, aggiornaPerle, aggiornaDensita, cambiaTetto, distruggi };
}
