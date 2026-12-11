/* OpinIA — il tessuto
 * Il tratto vivo dell'esperienza, dentro il cerchio: una seta nei colori del progetto, mossa dal vento e illuminata
 * come da una finestra, con il lucido doppio del raso. Il colore segue la luce lungo la rampa
 * blu → pervinca → lavanda → rosa → neutral-100, così l'ombra di ogni colore è il colore prima (seta cangiante).
 * Quanto la seta occupa il disco dipende dalla fase: nell'ascolto lo riempie ed è la protagonista; dove servono
 * testi e dati si ritira verso il bordo o schiarisce il centro. Fuori dal cerchio non c'è niente.
 * È una sola tela che non si ricrea mai: durante l'accesso sta nel disco dell'accesso, poi nel tondo; cambia umore
 * con le fasi (attributi del body e classi del tondo, solo letti) e reagisce alla voce (--livello, che materia.js
 * scrive sul body durante l'ascolto): il volume la gonfia dal centro, ogni sillaba è una raffica nelle pieghe.
 */

// I colori sono solo i token di materia.css (:root).
const TOKEN = {
    uBlu: '--color-blue-500', uPervinca: '--color-pervinca', uLavanda: '--color-lavanda',
    uRosa: '--color-rosa', uChiaro: '--color-neutral-100'
};

// Per movimento, intensità e grana non ci sono token: i valori del tessuto stanno tutti qui.
//   centro     fin dove la seta entra dal bordo: 0 arriva al centro, 1 resta sul bordo
//   pieno      1: la seta copre tutto il disco, senza più un orlo
//   chiarore   quanto il centro si schiarisce per i testi
//   intensita  quanto è coprente la seta (0 trasparente, 1 piena)
//   luce       quanto è chiara: alta, va verso rosa e neutral-100; bassa, verso blu e pervinca
//   tinta      quale rampa: 0 fredda (blu, pervinca, lavanda), 1 calda (pervinca, lavanda, rosa)
//   pieghe     ampiezza delle pieghe
//   onde       increspature dal centro; verso 1 escono (la voce), -1 entrano (la lettura)
//   giro       torsione, in radianti sul bordo (la ruota dell'assegnazione)
//   velocita   quanto scorre il tempo del tessuto; respiro: quanto l'orlo va e viene da solo
const UMORI = {
    quiete:    { centro: .58, pieno: 0,   chiarore: .60, intensita: .90, luce: .45, tinta: .50, pieghe: 1,   onde: 0,   verso: 1,  giro: 0,   velocita: .35, respiro: .05 },
    benvenuto: { centro: .45, pieno: .55, chiarore: .85, intensita: .95, luce: .52, tinta: .65, pieghe: 1,   onde: .20, verso: 1,  giro: 0,   velocita: .50, respiro: .03 },
    invito:    { centro: .40, pieno: .70, chiarore: .80, intensita: .95, luce: .50, tinta: .45, pieghe: 1.05, onde: .15, verso: 1, giro: 0,   velocita: .50, respiro: .04 },
    voce:      { centro: .20, pieno: 1,   chiarore: .55, intensita: 1,   luce: .48, tinta: .50, pieghe: 1.1, onde: .30, verso: 1,  giro: 0,   velocita: .60, respiro: 0 },
    sospeso:   { centro: .62, pieno: .35, chiarore: .90, intensita: .80, luce: .52, tinta: .40, pieghe: .90, onde: 0,   verso: 1,  giro: 0,   velocita: .35, respiro: .03 },
    lettura:   { centro: .55, pieno: .45, chiarore: .85, intensita: .90, luce: .46, tinta: .15, pieghe: .90, onde: .55, verso: -1, giro: 0,   velocita: .55, respiro: 0 },
    giro:      { centro: .80, pieno: 0,   chiarore: .30, intensita: .55, luce: .55, tinta: .45, pieghe: .90, onde: .20, verso: -1, giro: .80, velocita: .45, respiro: 0 },
    coro:      { centro: .86, pieno: 0,   chiarore: 0,   intensita: .40, luce: .60, tinta: .75, pieghe: .85, onde: 0,   verso: 1,  giro: 0,   velocita: .28, respiro: .02 },
    altro:     { centro: .80, pieno: 0,   chiarore: 0,   intensita: .40, luce: .65, tinta: .70, pieghe: .70, onde: 0,   verso: 1,  giro: 0,   velocita: .25, respiro: 0 }
};
// la voce si somma all'umore: il volume gonfia la seta dal centro, la colora e la muove;
// ogni sillaba (un salto del volume) è una raffica che accelera e alza le pieghe, poi si calma
const VOCE = { soffio: .9, chiarore: -.10, luce: -.04, pieghe: .30, onde: .50, velocita: 1.1 };
const RAFFICA = { pieghe: .35, velocita: 1.6, massimo: 1.5, guadagno: 2.6, soglia: .08, distanzaMs: 130 };
const PIEGHE_MAX = 1.6;                // oltre, le pieghe diventano taglienti e la seta sembra un liquido
const TAU_UMORE = 1.6;                  // s: il passaggio da un umore all'altro
const TAU_PRESENZA = .9;                // s: la seta che compare alla prima accensione
const TAU_VOCE_SU = .06, TAU_VOCE_GIU = .35;   // s: la seta risponde subito e si posa con calma
const TAU_VOCE_LENTA = .45;             // s: il volume medio, per riconoscere le sillabe
const TAU_RAFFICA = .55;                // s: quanto dura una raffica
const AGGANCIO = .005;                  // sotto questa differenza un valore è arrivato
const VELOCITA_ONDE = 2.2;              // rad/s: quanto corrono le increspature (più la voce)
const PERIODO_RESPIRO = 7;              // s
const GRANA = .045;                     // la grana del tessuto: si sente, ma non sporca il gradiente
const PIXEL_MAX = 2.4e6;                // oltre, il tessuto si disegna più piccolo: è morbido e non si nota

function umoreDi(corpo, tondo) {
    const accesso = corpo.dataset.accesso;
    if (accesso) return accesso === 'attesa' ? 'quiete' : 'benvenuto';
    switch (corpo.dataset.fase) {
        case 'pronto': return 'invito';
        case 'ascolto': return 'voce';
        case 'trascrizione': case 'conferma': case 'avviso': return 'sospeso';
        case 'analisi': return tondo.classList.contains('ruota-visibile') ? 'giro' : 'lettura';
        case 'concetti': case 'inizio': return 'coro';
        default: return 'altro';
    }
}

const VS = `
attribute vec2 aPunto;
void main() { gl_Position = vec4(aPunto, 0.0, 1.0); }`;

const FS = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRis;
uniform float uTempo, uFaseOnde, uPresenza, uGrana;
uniform float uCentro, uPieno, uChiarore, uIntensita, uLuce, uTinta, uPieghe, uOnde, uGiro, uSoffio;
uniform vec3 uBlu, uPervinca, uLavanda, uRosa, uChiaro;

vec2 ruota(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

// le coordinate della trama: lo spazio torto verso il bordo e mosso da un vento a tre strati, dal più ampio al più fine
vec2 trama(vec2 p) {
    p = ruota(p, uGiro * dot(p, p));
    float t = uTempo;
    vec2 q = p + 0.24 * vec2(sin(1.3 * p.y + 0.23 * t + 1.3), sin(1.1 * p.x - 0.19 * t + 0.4));
    q += 0.12 * vec2(sin(2.6 * q.y - 0.31 * t + 2.1), sin(2.9 * q.x + 0.27 * t + 5.2));
    return q + 0.05 * vec2(sin(5.1 * q.y + 0.43 * t + 0.7), sin(4.7 * q.x - 0.39 * t + 3.3));
}

// l'altezza della seta: pieghe lunghe, in diagonale, che si curvano lungo la loro lunghezza e si incrociano;
// più le increspature che partono dal centro (deformate dalle pieghe, non cerchi) e la cupola del respiro
float altezza(vec2 p, vec2 q) {
    float t = uTempo, r = length(p);
    float a = dot(q, vec2(0.86, 0.5)), b = dot(q, vec2(-0.5, 0.86));
    float h = sin(6.0 * a + 0.9 * sin(1.3 * b + 0.2 * t) + 0.35 * t)
            + 0.45 * sin(9.5 * a - 2.0 * b + 1.4 * sin(0.9 * b - 0.15 * t) - 0.5 * t + 1.0)
            + 0.12 * sin(15.0 * a + 3.0 * b + 0.8 * t + 2.0);
    h *= uPieghe;
    // le increspature non nascono nel centro, così non disegnano anelli attorno a un punto
    float onde = sin(12.0 * r * (1.0 + 0.15 * h) - uFaseOnde) * smoothstep(0.15, 0.6, r);
    return h + uOnde * 0.3 * onde + uSoffio * 0.8 * exp(-2.5 * r * r);
}

// le rampe del progetto ordinate per chiarezza, fino a neutral-100: l'ombra di ogni colore è il colore prima
// (seta cangiante). Fredda: blu, pervinca, lavanda; calda: pervinca, lavanda, rosa.
vec3 rampa(float s, vec3 c1, vec3 c2, vec3 c3) {
    s = clamp(s, 0.0, 1.0);
    vec3 c = mix(c1, c2, clamp(s / 0.35, 0.0, 1.0));
    c = mix(c, c3, clamp((s - 0.35) / 0.35, 0.0, 1.0));
    return mix(c, uChiaro, clamp((s - 0.7) / 0.3, 0.0, 1.0));
}

float caso(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
}

void main() {
    float u = 0.5 * min(uRis.x, uRis.y);
    vec2 p = (gl_FragCoord.xy - 0.5 * uRis) / u;      // il bordo del disco è a 1
    float r = length(p);
    // fuori dal disco, e al centro quando la seta resta sul bordo, non si calcola niente
    if (r > 1.02 || (uPieno < 0.01 && r < uCentro - 0.5)) { gl_FragColor = vec4(0.0); return; }
    vec2 q = trama(p);
    float h = altezza(p, q);
    float e = 1.5 / u;
    vec2 px = p + vec2(e, 0.0), py = p + vec2(0.0, e);
    vec2 g = vec2(altezza(px, trama(px)) - h, altezza(py, trama(py)) - h) / e;
    vec3 n = normalize(vec3(-0.1 * g, 1.0));

    // una luce morbida da sinistra in alto, come da una finestra; il raso ha due riflessi, uno largo e uno stretto
    vec3 l = normalize(vec3(-0.6, 0.55, 0.58));
    float diffusa = max(dot(n, l), 0.0);
    float nm = max(dot(n, normalize(l + vec3(0.0, 0.0, 1.0))), 0.0);
    float raso = pow(nm, 8.0), lucido = pow(nm, 60.0);
    // zone lente di colore che scorrono con la trama
    float tono = 0.12 * sin(0.8 * q.x - 0.5 * q.y + 0.8) + 0.06 * sin(1.3 * q.y + 0.6 * q.x + 2.0);
    float s = 0.42 + (diffusa - 0.58) * 1.15 + tono + (uLuce - 0.5) * 0.6 + 0.12 * raso + 0.32 * lucido
            + 0.05 * clamp(h, -1.5, 1.5);                         // le pieghe in fondo sono più scure
    s -= 0.1 * smoothstep(0.8, 1.0, r);                           // verso il bordo la seta si incurva
    s += uChiarore * 0.5 * (1.0 - smoothstep(0.08, 0.62, r));     // il centro si schiarisce per i testi
    vec3 c = mix(rampa(s, uBlu, uPervinca, uLavanda), rampa(s, uPervinca, uLavanda, uRosa), uTinta);
    c += (caso(gl_FragCoord.xy) - 0.5) * uGrana;

    // la seta entra dal bordo con un orlo mosso dalle pieghe; "pieno" la stende su tutto il disco
    float orlo = uCentro + 0.1 * h;
    float a = mix(smoothstep(orlo - 0.22, orlo + 0.22, r), 1.0, uPieno) * uIntensita * uPresenza;
    gl_FragColor = vec4(c * a, a);
}`;

// un colore CSS qualsiasi in [r, g, b] da 0 a 1 (il canvas 2D lo riscrive come #rrggbb)
const pennello = document.createElement('canvas').getContext('2d');
function rgb(valore) {
    pennello.fillStyle = '#000';
    pennello.fillStyle = valore.trim();
    const n = Number.parseInt(String(pennello.fillStyle).slice(1), 16) || 0;
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

function compila(gl, tipo, sorgente) {
    const s = gl.createShader(tipo);
    gl.shaderSource(s, sorgente);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
}

// tela: il canvas, nel tondo subito sopra la sua superficie (.pano-sfondo); accesso: la sezione dell'accesso, nel
// cui disco la tela passa finché l'accesso è aperto (subito sopra .accesso-superficie)
export function avviaTessuto(tela, tondo, accesso, riduci) {
    const gl = tela?.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
    if (!gl) return;   // senza WebGL la tela resta trasparente e il disco è quello di sempre

    const stile = getComputedStyle(document.documentElement);
    const colori = Object.entries(TOKEN).map(([nome, token]) => [nome, rgb(stile.getPropertyValue(token))]);
    let u = null;
    function prepara() {
        try {
            const p = gl.createProgram();
            gl.attachShader(p, compila(gl, gl.VERTEX_SHADER, VS));
            gl.attachShader(p, compila(gl, gl.FRAGMENT_SHADER, FS));
            gl.linkProgram(p);
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
            gl.useProgram(p);
            // un solo triangolo che copre la tela
            gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
            const a = gl.getAttribLocation(p, 'aPunto');
            gl.enableVertexAttribArray(a);
            gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
            u = {};
            const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
            for (let i = 0; i < n; i++) { const nome = gl.getActiveUniform(p, i).name; u[nome] = gl.getUniformLocation(p, nome); }
            for (const [nome, c] of colori) gl.uniform3fv(u[nome], c);
            gl.uniform1f(u.uGrana, GRANA);
            return true;
        } catch (e) {
            console.error('Tessuto: shader non compilati', e);
            return false;
        }
    }
    let pronto = prepara();
    if (!pronto) return;

    let tempo = 40, faseOnde = 0, presenza = 0, tPrec = performance.now();   // tempo 40: pieghe già ben disposte
    let voce = 0, voceLenta = 0, raffica = 0, ultimaSillaba = 0;
    const stato = { ...UMORI.quiete };
    const chiavi = Object.keys(stato);
    let bersaglio = UMORI.quiete;

    function disegna(ora) {
        const respiro = riduci ? 0 : stato.respiro * Math.sin(ora / 1000 * 2 * Math.PI / PERIODO_RESPIRO);
        const limita = (x) => Math.min(1, Math.max(0, x));
        gl.uniform2f(u.uRis, tela.width, tela.height);
        gl.uniform1f(u.uTempo, tempo);
        gl.uniform1f(u.uFaseOnde, faseOnde);
        gl.uniform1f(u.uPresenza, presenza);
        gl.uniform1f(u.uCentro, limita(stato.centro + respiro));
        gl.uniform1f(u.uPieno, stato.pieno);
        gl.uniform1f(u.uChiarore, limita(stato.chiarore + VOCE.chiarore * voce));
        gl.uniform1f(u.uIntensita, stato.intensita);
        gl.uniform1f(u.uLuce, limita(stato.luce + VOCE.luce * voce));
        gl.uniform1f(u.uTinta, stato.tinta);
        gl.uniform1f(u.uPieghe, Math.min(PIEGHE_MAX, stato.pieghe + VOCE.pieghe * voce + RAFFICA.pieghe * raffica));
        gl.uniform1f(u.uOnde, riduci ? 0 : stato.onde + VOCE.onde * voce);
        gl.uniform1f(u.uGiro, riduci ? 0 : stato.giro);
        gl.uniform1f(u.uSoffio, riduci ? 0 : VOCE.soffio * voce);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // la tela segue la misura del disco in cui sta (le scale animate non contano: non cambiano la misura)
    function adatta(w, h) {
        if (w < 1 || h < 1) return;   // disco non visibile: si tiene la misura di prima
        const dpr = window.devicePixelRatio || 1;
        const scala = Math.min(dpr, Math.sqrt(PIXEL_MAX / Math.max(1, w * h)));
        const W = Math.max(1, Math.round(w * scala)), H = Math.max(1, Math.round(h * scala));
        if (tela.width === W && tela.height === H) return;
        tela.width = W;
        tela.height = H;
        gl.viewport(0, 0, W, H);
        if (pronto) disegna(performance.now());   // subito: una tela ridimensionata è vuota
    }
    new ResizeObserver(([misura]) => adatta(misura.contentRect.width, misura.contentRect.height)).observe(tela);

    // l'umore segue le fasi, e la tela il disco visibile: si leggono solo attributi e classi, senza ricalcolare gli stili
    const nelTondo = tela.previousElementSibling;
    const nellAccesso = accesso.querySelector('.accesso-superficie');
    function aggiorna() {
        bersaglio = UMORI[umoreDi(document.body, tondo)];
        const casa = document.body.dataset.accesso ? nellAccesso : nelTondo;
        if (casa && tela.previousElementSibling !== casa) casa.after(tela);
    }
    aggiorna();
    Object.assign(stato, bersaglio);
    const osserva = new MutationObserver(aggiorna);
    osserva.observe(document.body, { attributes: true, attributeFilter: ['data-fase', 'data-accesso'] });
    osserva.observe(tondo, { attributes: true, attributeFilter: ['class'] });

    // se la scheda grafica perde il contesto la tela si svuota (resta il disco di sempre) e la seta torna appena può
    tela.addEventListener('webglcontextlost', (e) => { e.preventDefault(); pronto = false; });
    tela.addEventListener('webglcontextrestored', () => { pronto = prepara(); presenza = 0; });

    function frame(ora) {
        requestAnimationFrame(frame);
        const dt = Math.min(.05, Math.max(0, (ora - tPrec) / 1000));
        tPrec = ora;
        if (!pronto || tela.width < 2) return;
        // ogni valore va verso il suo bersaglio e ci si aggancia quando la differenza non si vede più
        const avvicina = (da, a, tau) => Math.abs(a - da) < AGGANCIO ? a : da + (a - da) * (1 - Math.exp(-dt / tau));
        const livello = Number.parseFloat(document.body.style.getPropertyValue('--livello')) || 0;
        voce = avvicina(voce, livello, livello > voce ? TAU_VOCE_SU : TAU_VOCE_GIU);
        voceLenta = avvicina(voceLenta, livello, TAU_VOCE_LENTA);
        // una sillaba: il volume salta sopra la sua media; la raffica cresce e poi si spegne da sola
        if (!riduci && livello - voceLenta > RAFFICA.soglia && ora - ultimaSillaba > RAFFICA.distanzaMs) {
            raffica = Math.min(RAFFICA.massimo, raffica + (livello - voceLenta) * RAFFICA.guadagno);
            ultimaSillaba = ora;
        }
        raffica = avvicina(raffica, 0, TAU_RAFFICA);
        presenza = avvicina(presenza, 1, TAU_PRESENZA);
        let fermo = voce === livello && presenza === 1 && raffica === 0;
        for (const c of chiavi) {
            stato[c] = avvicina(stato[c], bersaglio[c], TAU_UMORE);
            if (stato[c] !== bersaglio[c]) fermo = false;
        }
        // con meno movimento il tessuto sta fermo: si ridisegna solo quando cambia l'umore o la voce
        if (riduci && fermo) return;
        if (!riduci) {
            tempo += dt * (stato.velocita + VOCE.velocita * voce + RAFFICA.velocita * raffica);
            faseOnde += dt * stato.verso * VELOCITA_ONDE * (1 + voce);
        }
        disegna(ora);
    }
    requestAnimationFrame(frame);
}
