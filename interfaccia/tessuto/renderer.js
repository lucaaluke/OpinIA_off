import { VERTICE } from './shader/vertice.js';
import { FRAMMENTO } from './shader/frammento.js';

export const PIXEL_MAX = 2.4e6;                // oltre, il tessuto si disegna più piccolo: è morbido e non si nota

function compila(gl, tipo, sorgente) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, sorgente);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
}

// Il programma WebGL del tessuto su una tela che non si ricrea mai: un solo triangolo che la copre.
// costanti: gli uniform che non cambiano a ogni fotogramma (colori dei token, coefficienti del materiale): si
// cambiano con aggiorna(), senza ricompilare, e si reimpostano da soli dopo un ripristino del contesto.
// alRidimensiona: chiamato quando la misura cambia, per ridisegnare subito; alRipristino: quando il contesto torna.
// pixelMax: il tetto di pixel della tela, cambiabile con cambiaTetto().
// Restituisce null senza WebGL o se gli shader non si compilano: la tela resta trasparente.
export function creaRenderer(tela, { costanti: iniziali, pixelMax = PIXEL_MAX, alRidimensiona, alRipristino }) {
    const gl = tela?.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) return null;   // senza WebGL la tela resta trasparente e il disco è quello di sempre

    const costanti = { ...iniziali };
    let u = null, risorse = null;   // risorse: programma, shader e buffer, da liberare in distruggi()
    // Un numero è un float, gli array sono vettori di 2, 3 o 4 componenti.
    function uniforme(nome, valore) {
        if (!Array.isArray(valore)) gl.uniform1f(u[nome], valore);
        else if (valore.length === 4) gl.uniform4fv(u[nome], valore);
        else if (valore.length === 3) gl.uniform3fv(u[nome], valore);
        else gl.uniform2fv(u[nome], valore);
    }
    function prepara() {
        try {
            const p = gl.createProgram();
            const vs = compila(gl, gl.VERTEX_SHADER, VERTICE), fs = compila(gl, gl.FRAGMENT_SHADER, FRAMMENTO);
            gl.attachShader(p, vs);
            gl.attachShader(p, fs);
            gl.linkProgram(p);
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
            gl.useProgram(p);
            // un solo triangolo che copre la tela
            const buffer = gl.createBuffer();
            risorse = { p, vs, fs, buffer };
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
            const a = gl.getAttribLocation(p, 'aPunto');
            gl.enableVertexAttribArray(a);
            gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
            u = {};
            const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
            for (let i = 0; i < n; i++) { const nome = gl.getActiveUniform(p, i).name; u[nome] = gl.getUniformLocation(p, nome); }
            for (const [nome, valore] of Object.entries(costanti)) uniforme(nome, valore);
            return true;
        } catch (e) {
            console.error('Tessuto: shader non compilati', e);
            return false;
        }
    }
    let pronto = prepara();
    if (!pronto) return null;

    // Uniform che cambiano a ogni fotogramma, compresi i vettori dei tocchi.
    function disegna(valori) {
        gl.uniform2f(u.uRis, tela.width, tela.height);
        for (const nome in valori) uniforme(nome, valori[nome]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // la tela segue la misura del disco in cui sta (le scale animate non contano: non cambiano la misura)
    let misura = null;
    function adatta(w, h) {
        if (w < 1 || h < 1) return;   // disco non visibile: si tiene la misura di prima
        misura = [w, h];
        const dpr = window.devicePixelRatio || 1;
        const scala = Math.min(dpr, Math.sqrt(pixelMax / Math.max(1, w * h)));
        const W = Math.max(1, Math.round(w * scala)), H = Math.max(1, Math.round(h * scala));
        if (tela.width === W && tela.height === H) return;
        tela.width = W;
        tela.height = H;
        gl.viewport(0, 0, W, H);
        if (pronto) alRidimensiona();   // subito: una tela ridimensionata è vuota
    }
    const osserva = new ResizeObserver(([m]) => adatta(m.contentRect.width, m.contentRect.height));
    osserva.observe(tela);
    // un tetto nuovo vale subito, con l'ultima misura nota
    function cambiaTetto(n) {
        pixelMax = n;
        if (misura) adatta(...misura);
    }

    // se la scheda grafica perde il contesto la tela si svuota (resta il disco di sempre) e la seta torna appena può
    const perso = (e) => { e.preventDefault(); pronto = false; };
    const ritrovato = () => { pronto = prepara(); alRipristino(); };
    tela.addEventListener('webglcontextlost', perso);
    tela.addEventListener('webglcontextrestored', ritrovato);

    // cambia alcune costanti: subito sul programma (se il contesto c'è) e per i ripristini futuri
    function aggiorna(nuove) {
        Object.assign(costanti, nuove);
        if (pronto) for (const [nome, valore] of Object.entries(nuove)) uniforme(nome, valore);
    }

    // libera tutto e lascia la tela trasparente; il contesto resta alla tela (un canvas ne ha uno solo)
    function distruggi() {
        osserva.disconnect();
        tela.removeEventListener('webglcontextlost', perso);
        tela.removeEventListener('webglcontextrestored', ritrovato);
        if (!gl.isContextLost() && risorse) {
            gl.deleteProgram(risorse.p);
            gl.deleteShader(risorse.vs);
            gl.deleteShader(risorse.fs);
            gl.deleteBuffer(risorse.buffer);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
        }
        risorse = null;
        pronto = false;
    }

    return { get pronto() { return pronto; }, disegna, aggiorna, cambiaTetto, distruggi };
}
