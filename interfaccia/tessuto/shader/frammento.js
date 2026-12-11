// La seta, in GLSL ES 1.0 (WebGL 1): pieghe mosse dal vento, luce da una finestra con il doppio lucido del raso,
// colore lungo le rampe dei token (seta cangiante), grana ferma legata al pixel, alfa premoltiplicato.
// I colori arrivano solo come uniform (uBlu, uPervinca, uLavanda, uRosa, uChiaro), letti dai token da token.js.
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
