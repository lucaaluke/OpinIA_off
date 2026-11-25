/* OpinIA — organismi radiali
 *
 * Un articolo = un organismo ad anello. Un'opinione = una cellula dell'anello.
 *   1-12 opinioni   cellule sull'anello (si ridistribuiscono quando ne arriva una nuova)
 *  13-24            gemme: cellule all'estremità di un piccolo stelo, verso l'esterno
 *  25-40            cellule sul bordo interno della cavità
 *  oltre 40         ogni nuova opinione ingrossa una cellula esistente (la massa resta proporzionale)
 *
 * Disegno WebGL in due passaggi:
 *  1. densità: ogni pezzo di materia è una macchia gaussiana ellittica, sommata in una texture
 *     (R = corpo, G = cellule, B = luce, A = alone)
 *  2. colore: la densità diventa colore nella palette (alone rosa, corpo lavanda/pervinca, cellule con bordo blu
 *     e nucleo chiaro), più i riflessi del vetro e un leggero moto liquido.
 */
const Organismi = (function () {
    'use strict';

    const CONFIG = {
        SCALA_DENSITA: 0.5,   // la texture di densità è a metà risoluzione: le forme sono morbide
        RISOLUZIONE: 1,       // pixel del canvas per pixel CSS
        VETRO: 0.8,           // intensità di riflessi e ombre del vetro
        MOTO: 0.85,           // ampiezza del moto liquido (0 = fermo): correnti ampie e lente, non tremolio
        VELOCITA: 1.5,        // ritmo del moto di forma e cellule a riposo
        VELOCITA_HOVER: 1.3,  // quanto accelera sotto il cursore
        AMPIEZZA: 1.4,        // escursione delle cellule a riposo
        AMPIEZZA_HOVER: 1.2   // escursione in più sotto il cursore
    };

    const SPESSORE = 0.44;                 // spessore del corpo rispetto al raggio dell'anello
    const ANELLO_MAX = 12, GEMME_MAX = 12, INTERNE_MAX = 16;
    const CELLE_DIRETTE = ANELLO_MAX + GEMME_MAX + INTERNE_MAX;
    const N_TESSUTO = 30, N_ALONE = 12;
    const ESTENSIONE = 2.6;                // una macchia è disegnata fino a 2,6 semiassi (oltre vale meno dell'1%)
    const DUE_PI = Math.PI * 2;

    // ------------------------------------------------------------------ casualità deterministica
    function hash(testo) {
        let h = 2166136261;
        testo = String(testo);
        for (let i = 0; i < testo.length; i++) { h ^= testo.charCodeAt(i); h = Math.imul(h, 16777619); }
        return h >>> 0;
    }
    function caso(seme, k) {
        const x = Math.sin(seme * 0.000123 + k * 12.9898) * 43758.5453;
        return x - Math.floor(x);
    }
    const limita = (x, a, b) => Math.min(b, Math.max(a, x));
    const morbido = (x) => { x = limita(x, 0, 1); return x * x * (3 - 2 * x); };
    function differenzaAngolare(a, b) {
        let d = (a - b) % DUE_PI;
        if (d > Math.PI) d -= DUE_PI;
        if (d < -Math.PI) d += DUE_PI;
        return d;
    }

    // ------------------------------------------------------------------ dimensioni
    // raggio dell'anello in unità di layout: crescita controllata (logaritmica) con il numero di opinioni
    function raggioPerOpinioni(n) { return 1 + 0.55 * Math.log2(Math.max(1, n)); }
    // ingombro esterno, in raggi d'anello
    function estensione(n) { return 1 + SPESSORE * (n > ANELLO_MAX ? 2.15 : 0.62); }
    // raggio libero della cavità (dove sta il numero), in raggi d'anello
    function cavita(n) { return 1 - SPESSORE * (n > ANELLO_MAX + GEMME_MAX ? 0.98 : 0.62); }

    // ------------------------------------------------------------------ cellule
    function aggiungiCella(org, item, stato, ora) {
        const indice = org.celle.length + (org.extra || 0);
        const seme = hash((item.id || '') + '|' + (item.testo || '') + '|' + indice);
        const lung = limita((Number(item.lunghezza) || 10) / 40, 0, 1);
        if (indice >= CELLE_DIRETTE) {
            // oltre la capienza: l'opinione ingrossa una cellula esistente
            org.extra = (org.extra || 0) + 1;
            const ospite = org.celle[(indice - CELLE_DIRETTE) % CELLE_DIRETTE];
            ospite.massa += 1;
            ospite.ids.push(item.id);
            if (stato !== 'ferma') { ospite.luceT0 = ora; }
            return ospite;
        }
        const cella = {
            id: item.id, ids: [item.id], indice: indice, seme: seme, lung: lung, massa: 1,
            stato: stato, t0: ora, luceT0: stato === 'ferma' ? -1e9 : ora, da: null,
            ang: NaN, rad: NaN
        };
        org.celle.push(cella);
        return cella;
    }

    function rilascia(cella, da, ora) {
        if (!cella || cella.stato !== 'attesa') return;
        cella.stato = 'arrivo';
        cella.t0 = ora;
        cella.luceT0 = ora;
        cella.da = da || null;       // punto di partenza, in coordinate locali dell'organismo (raggi d'anello)
    }

    function livelloDi(indice) {
        if (indice < ANELLO_MAX) return [0, indice];
        if (indice < ANELLO_MAX + GEMME_MAX) return [1, indice - ANELLO_MAX];
        return [2, indice - ANELLO_MAX - GEMME_MAX];
    }

    // posizione di riposo di una cellula (angolo e raggio relativo all'anello)
    function posto(org, cella, nAnello) {
        const [livello, j] = livelloDi(cella.indice);
        const c1 = caso(cella.seme, 1), c2 = caso(cella.seme, 2);
        if (livello === 0) {
            const n = Math.max(1, nAnello);
            return [org.fase0 + DUE_PI * (j + 0.34 * (c1 - 0.5)) / n, 1 + (c2 - 0.5) * 0.14 * SPESSORE, 0];
        }
        if (livello === 1) {
            return [org.fase0 + DUE_PI * (((j * 5) % GEMME_MAX) + 0.5 + 0.3 * (c1 - 0.5)) / GEMME_MAX, 1 + SPESSORE * (1.3 + 0.55 * c2), 1];
        }
        return [org.fase0 + DUE_PI * (((j * 7) % INTERNE_MAX) + 0.5) / INTERNE_MAX, 1 - SPESSORE * 0.6, 2];
    }

    function aggiornaCelle(org, dt) {
        let nAnello = 0;
        for (const c of org.celle) if (c.stato !== 'attesa' && c.indice < ANELLO_MAX) nAnello++;
        const k = 1 - Math.exp(-dt * 1.6);
        for (const c of org.celle) {
            if (c.stato === 'attesa') continue;
            const p = posto(org, c, nAnello);
            c.angT = p[0]; c.radT = p[1]; c.livello = p[2];
            if (isNaN(c.ang)) { c.ang = c.angT; c.rad = c.radT; continue; }
            c.ang += differenzaAngolare(c.angT, c.ang) * k;
            c.rad += (c.radT - c.rad) * k;
        }
    }

    // ------------------------------------------------------------------ emissione delle macchie
    // r(θ): raggio locale dell'anello, leggermente asimmetrico e vivo
    function raggioLocale(org, th, t, v) {
        const s = org.seme;
        const irregolare = 1 + 0.6 / Math.max(1, org.celle.length);
        return 1 + irregolare * (0.06 * Math.sin(2 * th + caso(s, 3) * 6.28 + 0.08 * t * v)
            + 0.045 * Math.sin(3 * th + caso(s, 4) * 6.28 - 0.06 * t * v)
            + 0.02 * Math.sin(5 * th + caso(s, 5) * 6.28 + 0.1 * t * v));
    }

    function emetti(org, t, ora, scrivi, riduci) {
        const p = org.presenza;
        if (p < 0.01 || org.R < 2) return;
        // l'orologio dell'organismo corre più svelto in hover (lo integra materia.js, così non ci sono salti)
        const tt = riduci ? 0 : (org.orologio !== undefined ? org.orologio : t);
        const v = 1;
        const amp = riduci ? 0 : (CONFIG.AMPIEZZA + CONFIG.AMPIEZZA_HOVER * org.hover);
        const g = morbido(org.crescita);                     // genesi: l'anello si forma
        const R = org.R * (0.45 + 0.55 * g);
        const cx = org.x, cy = org.y, s = org.seme;
        const spess = R * SPESSORE;

        // alone: velo rosato attorno e dentro l'anello
        for (let k = 0; k < N_ALONE; k++) {
            const th = DUE_PI * k / N_ALONE;
            const r = R * raggioLocale(org, th, tt, v);
            scrivi(cx + Math.cos(th) * r, cy + Math.sin(th) * r, spess * 1.7, spess * 1.7, 0, 0, 0, 0, 0.3 * p * g);
        }
        // tessuto: il corpo continuo dell'anello
        for (let k = 0; k < N_TESSUTO; k++) {
            const th = DUE_PI * k / N_TESSUTO;
            const r = R * raggioLocale(org, th, tt, v);
            const sp = spess * (0.84 + 0.16 * Math.sin(2 * th + caso(s, 6) * 6.28 + 0.13 * tt * v) + 0.1 * Math.sin(3 * th + caso(s, 7) * 6.28 - 0.1 * tt * v));
            scrivi(cx + Math.cos(th) * r, cy + Math.sin(th) * r, DUE_PI * r / N_TESSUTO * 0.95, sp * 0.6, th + Math.PI / 2,
                0.5 * p * g, 0, 0.12 * org.hover * p, 0.18 * p * g);
        }
        // cellule: una per opinione
        for (const c of org.celle) {
            if (c.stato === 'attesa' || isNaN(c.ang)) continue;
            const c1 = caso(c.seme, 11), c2 = caso(c.seme, 12), c3 = caso(c.seme, 13), c4 = caso(c.seme, 14), c5 = caso(c.seme, 15);
            let ang = c.ang + 0.02 * amp * Math.sin(tt * 0.22 * v + c1 * 6.28);
            const rl = raggioLocale(org, ang, tt, v);
            let rad = rl + (c.rad - 1) + 0.018 * amp * Math.sin(tt * 0.3 * v + c2 * 6.28);
            const respiro = 1 + (riduci ? 0 : 0.03 * Math.sin(tt * 0.4 + c3 * 6.28));
            const massa = 1 + 0.28 * Math.log2(c.massa);
            let a, b, w = 1;
            if (c.livello === 1) { a = SPESSORE * (0.2 + 0.05 * c4); b = SPESSORE * (0.26 + 0.06 * c5); }
            else if (c.livello === 2) { a = SPESSORE * (0.24 + 0.05 * c4); b = SPESSORE * (0.17 + 0.03 * c5); }
            else { a = SPESSORE * (0.46 + 0.3 * c.lung + 0.1 * c4); b = SPESSORE * (0.29 + 0.07 * c5); }
            a *= massa * respiro; b *= massa * respiro;

            let x = cx + Math.cos(ang) * rad * R, y = cy + Math.sin(ang) * rad * R;
            let scala = 1, integra = 0;
            if (c.stato === 'arrivo') {
                // 1 compare vicino all'organismo, 2 si avvicina, 3 si integra, 4 si stabilizza
                const e = (ora - c.t0) / 1000;
                scala = morbido(e / 0.5);
                const viaggio = morbido((e - 0.3) / 2.3);
                let dx, dy;
                if (c.da) { dx = c.da[0]; dy = c.da[1]; }
                else { const a0 = ang + 0.35; const r0 = rl + SPESSORE * 3.2; dx = Math.cos(a0) * r0; dy = Math.sin(a0) * r0; }
                x = cx + (dx * (1 - viaggio)) * R + (x - cx) * viaggio;
                y = cy + (dy * (1 - viaggio)) * R + (y - cy) * viaggio;
                integra = viaggio * (1 - viaggio) * 4;
                if (e > 3.9) c.stato = 'ferma';
            }
            const luce = Math.max(0, 1 - (ora - c.luceT0) / 2600);
            // la cellula ha l'asse lungo lungo l'anello (le gemme e le interne puntano verso il centro)
            const orient = ang + Math.PI / 2 + (c5 - 0.5) * 0.5;
            if (c.livello === 1) {
                // stelo dalla superficie alla gemma
                const base = rl + SPESSORE * 0.3;
                for (let q = 1; q <= 3; q++) {
                    const f = q / 4, rr = base + (rad - base) * f;
                    scrivi(cx + Math.cos(ang) * rr * R, cy + Math.sin(ang) * rr * R, SPESSORE * 0.15 * R * scala, SPESSORE * 0.15 * R * scala, 0,
                        0.48 * p * g, 0, 0, 0.08 * p);
                }
            }
            scrivi(x, y, -a * R * scala, b * R * scala, orient, w * p, w * p * scala, (luce * 0.9 + 0.25 * org.hover) * p, 0.25 * p);
            if (integra > 0.01) {
                // il tessuto si gonfia dove la cellula entra
                const xs = cx + Math.cos(ang) * rl * R, ys = cy + Math.sin(ang) * rl * R;
                scrivi(xs, ys, spess * 0.9, spess * 0.6, ang + Math.PI / 2, 0.35 * integra * p, 0, 0.2 * integra * p, 0.1 * integra * p);
            }
        }
    }

    // ------------------------------------------------------------------ WebGL
    const VS_MACCHIA = `
attribute vec4 a_pos; attribute vec4 a_geo; attribute vec4 a_peso;
uniform vec2 u_res;
varying vec2 v_loc; varying vec4 v_peso; varying float v_forma;
void main() {
    vec2 c = a_pos.xy * ${ESTENSIONE.toFixed(2)};
    v_forma = a_geo.x < 0.0 ? 1.0 : 0.0;
    vec2 l = vec2(c.x * abs(a_geo.x), c.y * a_geo.y);
    vec2 p = a_pos.zw + vec2(l.x * a_geo.z - l.y * a_geo.w, l.x * a_geo.w + l.y * a_geo.z);
    gl_Position = vec4(p.x / u_res.x * 2.0 - 1.0, 1.0 - p.y / u_res.y * 2.0, 0.0, 1.0);
    v_loc = c; v_peso = a_peso;
}`;
    const FS_MACCHIA = `
precision highp float;
varying vec2 v_loc; varying vec4 v_peso; varying float v_forma;
uniform float u_cod;
void main() {
    vec2 q = v_loc * v_loc;
    float d2 = mix(q.x + q.y, sqrt(q.x * q.x + q.y * q.y) * 1.2, v_forma * 0.6);
    gl_FragColor = v_peso * (exp(-0.693 * d2) * u_cod);
}`;

    const VS_SCHERMO = `
attribute vec2 a_v; varying vec2 v_uv;
void main() { v_uv = vec2(a_v.x * 0.5 + 0.5, 0.5 - a_v.y * 0.5); gl_Position = vec4(a_v, 0.0, 1.0); }`;

    const FS_COLORE = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_dens;
uniform vec2 u_res;
uniform float u_t, u_dec, u_moto, u_vetro;
uniform vec3 u_cur;
const vec3 BLU = vec3(0.306, 0.451, 0.961);
const vec3 PERVINCA = vec3(0.545, 0.537, 0.910);
const vec3 LAVANDA = vec3(0.875, 0.761, 0.949);
const vec3 ROSA = vec3(1.0, 0.867, 0.886);
const vec3 NUCLEO = vec3(1.0, 0.96, 0.965);
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rumore(vec2 p) {
    vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
}
vec4 D(vec2 px) { return texture2D(u_dens, vec2(px.x / u_res.x, 1.0 - px.y / u_res.y)) * u_dec; }
void main() {
    vec2 px0 = v_uv * u_res;
    vec2 px = px0;
    // moto liquido: la materia scorre piano su un campo di correnti
    vec2 q = px / 240.0;
    vec2 w = vec2(rumore(q + vec2(0.0, u_t * 0.045)) + 0.35 * rumore(q * 1.9 + vec2(3.1, -u_t * 0.06)),
                  rumore(q + vec2(5.2, -u_t * 0.04)) + 0.35 * rumore(q * 1.9 + vec2(-1.7, u_t * 0.055))) - 0.675;
    px += w * 11.0 * u_moto;
    // il cursore increspa la superficie vicina
    vec2 dc = px - u_cur.xy; float dist = length(dc);
    float vicino = exp(-dist * dist / 28800.0) * u_cur.z;
    px += dc / (dist + 1.0) * sin(dist * 0.06 - u_t * 2.4) * 6.0 * vicino * u_moto;
    vec4 d = D(px);
    float T = d.r, C = d.g, Lc = d.b, H = d.a;
    if (T + H < 0.004) { gl_FragColor = vec4(0.0); return; }
    float e = 3.0;
    float gx = D(px + vec2(e, 0.0)).r - D(px - vec2(e, 0.0)).r;
    float gy = D(px + vec2(0.0, e)).r - D(px - vec2(0.0, e)).r;
    vec3 n = normalize(vec3(-gx * 1.4, -gy * 1.4, 1.0));
    // alone
    float a = smoothstep(0.02, 1.1, H) * 0.32;
    vec3 col = mix(ROSA, LAVANDA, smoothstep(0.5, 1.4, H) * 0.55);
    // corpo: lavanda sui bordi, pervinca dove la materia è più densa
    float b = smoothstep(0.36, 0.6, T);
    vec3 corpo = mix(mix(LAVANDA, PERVINCA, 0.42), PERVINCA, smoothstep(0.8, 1.8, T) * 0.8);
    col = mix(col, corpo, b); a = mix(a, 0.96, b);
    // cellule: bordo blu sottile, interno rosa, nucleo chiaro
    col = mix(col, BLU, smoothstep(0.12, 0.25, C));
    col = mix(col, mix(ROSA, LAVANDA, 0.3), smoothstep(0.32, 0.47, C));
    col = mix(col, ROSA, smoothstep(0.5, 0.7, C));
    col = mix(col, NUCLEO, smoothstep(0.86, 1.08, C));
    a = max(a, smoothstep(0.1, 0.22, C) * 0.97);
    // vetro: la luce viene dall'alto a sinistra e si sposta un poco verso il cursore
    vec2 dirLuce = normalize(vec2(-0.55, -0.8) + (u_cur.xy - px) / 700.0 * u_cur.z);
    vec3 L = normalize(vec3(dirLuce * 0.75, 0.66));
    vec3 R = reflect(-L, n);
    float spec = pow(max(R.z, 0.0), 42.0) * b;
    float bordo = b * (1.0 - b) * 4.0 * 0.75;
    float ombra = max(0.0, dot(n.xy, -dirLuce)) * b;
    col = mix(col, BLU, clamp(ombra * 0.5, 0.0, 1.0) * 0.18 * u_vetro);
    col = mix(col, vec3(1.0), clamp(spec * 0.8 + bordo * 0.18, 0.0, 1.0) * u_vetro);
    col = mix(col, vec3(1.0), clamp(Lc, 0.0, 1.0) * 0.3);
    a = max(a, spec * b);
    col += (h21(floor(px0)) - 0.5) * 0.03;      // grana
    a = clamp(a, 0.0, 1.0);
    gl_FragColor = vec4(clamp(col, 0.0, 1.0) * a, a);
}`;

    function compila(gl, tipo, sorgente) {
        const s = gl.createShader(tipo);
        gl.shaderSource(s, sorgente);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        return s;
    }
    function programma(gl, vs, fs) {
        const p = gl.createProgram();
        gl.attachShader(p, compila(gl, gl.VERTEX_SHADER, vs));
        gl.attachShader(p, compila(gl, gl.FRAGMENT_SHADER, fs));
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
        const u = {};
        const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) { const nome = gl.getActiveUniform(p, i).name; u[nome] = gl.getUniformLocation(p, nome); }
        return { p: p, u: u };
    }

    function creaRenderer(canvas) {
        const opz = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false };
        let gl = canvas.getContext('webgl2', opz), versione = 2;
        if (!gl) { gl = canvas.getContext('webgl', opz) || canvas.getContext('experimental-webgl', opz); versione = 1; }
        if (!gl) return null;

        let pMacchia, pColore;
        try {
            pMacchia = programma(gl, VS_MACCHIA, FS_MACCHIA);
            pColore = programma(gl, VS_SCHERMO, FS_COLORE);
        } catch (e) { console.error('Organismi: shader non compilati', e); return null; }

        // formato della texture di densità: a virgola mobile se possibile, altrimenti 8 bit con scala
        const formati = [];
        if (versione === 2 && gl.getExtension('EXT_color_buffer_float')) formati.push({ interno: gl.RGBA16F, tipo: gl.HALF_FLOAT, dec: 1 });
        if (versione === 1) {
            const hf = gl.getExtension('OES_texture_half_float');
            const lin = gl.getExtension('OES_texture_half_float_linear');
            const cb = gl.getExtension('EXT_color_buffer_half_float');
            if (hf && lin && cb) formati.push({ interno: gl.RGBA, tipo: hf.HALF_FLOAT_OES, dec: 1 });
        }
        formati.push({ interno: gl.RGBA, tipo: gl.UNSIGNED_BYTE, dec: 4 });

        let tex = null, fbo = null, fW = 0, fH = 0, formato = null, larg = 0, alt = 0;
        function preparaTexture() {
            const w = Math.max(2, Math.round(larg * CONFIG.SCALA_DENSITA)), h = Math.max(2, Math.round(alt * CONFIG.SCALA_DENSITA));
            if (w === fW && h === fH && tex) return;
            for (const f of (formato ? [formato] : formati)) {
                if (tex) gl.deleteTexture(tex);
                if (fbo) gl.deleteFramebuffer(fbo);
                tex = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, tex);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                gl.texImage2D(gl.TEXTURE_2D, 0, f.interno, w, h, 0, gl.RGBA, f.tipo, null);
                fbo = gl.createFramebuffer();
                gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
                gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
                if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) { formato = f; break; }
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            fW = w; fH = h;
        }

        const quad = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quad);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
        const bufMacchie = gl.createBuffer();
        const ANGOLI = [-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1];
        const PASSO = 12;                       // float per vertice
        let dati = new Float32Array(PASSO * 6 * 512), n = 0;

        const aPos = gl.getAttribLocation(pMacchia.p, 'a_pos');
        const aGeo = gl.getAttribLocation(pMacchia.p, 'a_geo');
        const aPeso = gl.getAttribLocation(pMacchia.p, 'a_peso');
        const aV = gl.getAttribLocation(pColore.p, 'a_v');

        function scrivi(x, y, a, b, ang, wT, wC, wL, wH) {
            if ((n + 1) * PASSO * 6 > dati.length) { const d = new Float32Array(dati.length * 2); d.set(dati); dati = d; }
            const co = Math.cos(ang), si = Math.sin(ang);
            let o = n * PASSO * 6;
            for (let k = 0; k < 6; k++) {
                dati[o++] = ANGOLI[k * 2]; dati[o++] = ANGOLI[k * 2 + 1]; dati[o++] = x; dati[o++] = y;
                dati[o++] = a; dati[o++] = b; dati[o++] = co; dati[o++] = si;
                dati[o++] = wT; dati[o++] = wC; dati[o++] = wL; dati[o++] = wH;
            }
            n++;
        }

        function ridimensiona() {
            larg = canvas.clientWidth; alt = canvas.clientHeight;
            const w = Math.max(1, Math.round(larg * CONFIG.RISOLUZIONE)), h = Math.max(1, Math.round(alt * CONFIG.RISOLUZIONE));
            if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
            preparaTexture();
        }

        function disegna(t, cursore) {
            if (!larg) ridimensiona();
            // 1. densità
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.viewport(0, 0, fW, fH);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            if (n > 0) {
                gl.enable(gl.BLEND);
                gl.blendFunc(gl.ONE, gl.ONE);
                gl.useProgram(pMacchia.p);
                gl.uniform2f(pMacchia.u.u_res, larg, alt);
                gl.uniform1f(pMacchia.u.u_cod, 1 / formato.dec);
                gl.bindBuffer(gl.ARRAY_BUFFER, bufMacchie);
                gl.bufferData(gl.ARRAY_BUFFER, dati.subarray(0, n * PASSO * 6), gl.DYNAMIC_DRAW);
                gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 4, gl.FLOAT, false, PASSO * 4, 0);
                gl.enableVertexAttribArray(aGeo); gl.vertexAttribPointer(aGeo, 4, gl.FLOAT, false, PASSO * 4, 16);
                gl.enableVertexAttribArray(aPeso); gl.vertexAttribPointer(aPeso, 4, gl.FLOAT, false, PASSO * 4, 32);
                gl.drawArrays(gl.TRIANGLES, 0, n * 6);
                gl.disableVertexAttribArray(aPos); gl.disableVertexAttribArray(aGeo); gl.disableVertexAttribArray(aPeso);
                gl.disable(gl.BLEND);
            }
            // 2. colore
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            if (n === 0) return;
            gl.useProgram(pColore.p);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.uniform1i(pColore.u.u_dens, 0);
            gl.uniform2f(pColore.u.u_res, larg, alt);
            gl.uniform1f(pColore.u.u_t, t);
            gl.uniform1f(pColore.u.u_dec, formato.dec);
            gl.uniform1f(pColore.u.u_moto, CONFIG.MOTO);
            gl.uniform1f(pColore.u.u_vetro, CONFIG.VETRO);
            gl.uniform3f(pColore.u.u_cur, cursore[0], cursore[1], cursore[2]);
            gl.bindBuffer(gl.ARRAY_BUFFER, quad);
            gl.enableVertexAttribArray(aV);
            gl.vertexAttribPointer(aV, 2, gl.FLOAT, false, 0, 0);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
            gl.disableVertexAttribArray(aV);
        }

        ridimensiona();
        return {
            inizia() { n = 0; },
            scrivi: scrivi,
            disegna: disegna,
            ridimensiona: ridimensiona,
            get macchie() { return n; },
            get formato() { return formato ? (formato.dec === 1 ? 'virgola mobile' : '8 bit') : 'nessuno'; }
        };
    }

    return {
        CONFIG, SPESSORE, ANELLO_MAX, CELLE_DIRETTE,
        hash, caso, raggioPerOpinioni, estensione, cavita,
        aggiungiCella, rilascia, aggiornaCelle, emetti, creaRenderer
    };
})();
