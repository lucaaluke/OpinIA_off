// La seta, in GLSL ES 1.0 (WebGL 1): pieghe mosse dal vento, luce da una finestra con il doppio lucido del raso,
// colore lungo le rampe dei token (seta cangiante), grana ferma legata al pixel, alfa premoltiplicato.
// I colori arrivano solo come uniform (uBlu, uPervinca, uLavanda, uRosa, uChiaro), letti dai token da token.js.
// I coefficienti del materiale (materiali.js) arrivano come uniform: tra parentesi il valore della seta.
// Gli stessi valori sono scritti anche in main, per la seta (uSeta): devono restare uguali a SHADER in materiali.js.
export const FRAMMENTO = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRis;
uniform float uTempo, uFaseOnde, uPresenza, uGrana;
uniform float uCentro, uPieno, uChiarore, uIntensita, uLuce, uTinta, uPieghe, uOnde, uGiro, uSoffio;
uniform vec3 uBlu, uPervinca, uLavanda, uRosa, uChiaro;
uniform float uFrequenza;           // la piega principale (6.0)
uniform vec2 uAsse;                 // la direzione delle pieghe (0.86, 0.5)
uniform vec3 uVento;                // i tre strati del vento, dal più ampio al più fine (0.24, 0.12, 0.05)
uniform vec3 uDirezioneLuce;        // la luce, già normalizzata: normalize(-0.6, 0.55, 0.58)
uniform vec3 uMezzo;                // tra la luce e lo sguardo: normalize(luce + (0, 0, 1))
uniform vec2 uEsponenti;            // riflesso largo e stretto del raso (8, 60)
uniform vec2 uOrlo;                 // le soglie dell'orlo, verso il centro e verso il bordo (0.22, 0.22)
uniform float uSeta;                // 1: i coefficienti sono quelli della seta, scritti come numeri (vedi main)

struct Materiale { float frequenza; vec2 asse; vec3 vento; vec3 luce; vec3 mezzo; vec2 esponenti; vec2 orlo; };

vec2 ruota(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

// le coordinate della trama: lo spazio torto verso il bordo e mosso da un vento a tre strati, dal più ampio al più fine
vec2 trama(vec2 p, Materiale m) {
    p = ruota(p, uGiro * dot(p, p));
    float t = uTempo;
    vec2 q = p + m.vento.x * vec2(sin(1.3 * p.y + 0.23 * t + 1.3), sin(1.1 * p.x - 0.19 * t + 0.4));
    q += m.vento.y * vec2(sin(2.6 * q.y - 0.31 * t + 2.1), sin(2.9 * q.x + 0.27 * t + 5.2));
    return q + m.vento.z * vec2(sin(5.1 * q.y + 0.43 * t + 0.7), sin(4.7 * q.x - 0.39 * t + 3.3));
}

// l'altezza della seta: pieghe lunghe, in diagonale, che si curvano lungo la loro lunghezza e si incrociano;
// più le increspature che partono dal centro (deformate dalle pieghe, non cerchi) e la cupola del respiro
float altezza(vec2 p, vec2 q, Materiale m) {
    float t = uTempo, r = length(p);
    float a = dot(q, m.asse), b = dot(q, vec2(-m.asse.y, m.asse.x));
    float h = sin(m.frequenza * a + 0.9 * sin(1.3 * b + 0.2 * t) + 0.35 * t)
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

vec4 seta(vec2 p, float r, float u, Materiale m) {
    vec2 q = trama(p, m);
    float h = altezza(p, q, m);
    float e = 1.5 / u;
    vec2 px = p + vec2(e, 0.0), py = p + vec2(0.0, e);
    vec2 g = vec2(altezza(px, trama(px, m), m) - h, altezza(py, trama(py, m), m) - h) / e;
    vec3 n = normalize(vec3(-0.1 * g, 1.0));

    // una luce morbida da sinistra in alto, come da una finestra; il raso ha due riflessi, uno largo e uno stretto
    float diffusa = max(dot(n, m.luce), 0.0);
    float nm = max(dot(n, m.mezzo), 0.0);
    float raso = pow(nm, m.esponenti.x), lucido = pow(nm, m.esponenti.y);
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
    float a = mix(smoothstep(orlo - m.orlo.x, orlo + m.orlo.y, r), 1.0, uPieno) * uIntensita * uPresenza;
    return vec4(c * a, a);
}

void main() {
    float u = 0.5 * min(uRis.x, uRis.y);
    vec2 p = (gl_FragCoord.xy - 0.5 * uRis) / u;      // il bordo del disco è a 1
    float r = length(p);
    // fuori dal disco, e al centro quando la seta resta sul bordo, non si calcola niente
    if (r > 1.02 || (uPieno < 0.01 && r < uCentro - 0.5)) { gl_FragColor = vec4(0.0); return; }
    // la seta con i suoi numeri scritti nello shader: il compilatore li combina come nell'originale, e il disegno è
    // identico bit per bit; con un materiale diverso gli stessi calcoli usano gli uniform
    if (uSeta > 0.5) {
        vec3 l = normalize(vec3(-0.6, 0.55, 0.58));
        gl_FragColor = seta(p, r, u, Materiale(6.0, vec2(0.86, 0.5), vec3(0.24, 0.12, 0.05), l, normalize(l + vec3(0.0, 0.0, 1.0)), vec2(8.0, 60.0), vec2(0.22, 0.22)));
    } else {
        gl_FragColor = seta(p, r, u, Materiale(uFrequenza, uAsse, uVento, uDirezioneLuce, uMezzo, uEsponenti, uOrlo));
    }
}`;
