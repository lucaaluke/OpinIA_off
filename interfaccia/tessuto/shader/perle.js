// Le palline della panoramica: una per opinione, tutte in un disegno solo. Sono fatte della stessa stoffa del fondo
// (COMUNE), tinta con il colore del momento in cui l'opinione è arrivata. Da vicino si vedono le pieghe; quando sono
// piccole resta solo la curvatura. Un filo di chiaro attorno le stacca dalle vicine e dal velo.
import { COMUNE } from './frammento.js';

// per vertice: angolo del quadrato (2), centro (2) e raggio (1) in raggi del disco, colore (3), opacità e seme (2)
export const PERLA = [['aAngolo', 2], ['aCentro', 2], ['aRaggio', 1], ['aColore', 3], ['aDati', 2]];
export const PERLA_FLOAT = PERLA.reduce((n, [, k]) => n + k, 0);

export const VERTICE_PERLE = `
attribute vec2 aAngolo, aCentro, aDati;
attribute float aRaggio;
attribute vec3 aColore;
uniform vec2 uMisura;
uniform vec3 uVista;
varying vec2 vPunto, vDati;
varying vec3 vColore;
varying float vPixel;
void main() {
    float u = 0.5 * min(uMisura.x, uMisura.y);
    float raggio = aRaggio / uVista.z;
    float largo = raggio + 3.0 / u;
    vPunto = aAngolo * largo / max(raggio, 1e-5);
    vColore = aColore;
    vDati = aDati;
    vPixel = raggio * u;
    vec2 p = (aCentro - uVista.xy) / uVista.z + aAngolo * largo;
    gl_Position = vec4(p * 2.0 * u / uMisura, 0.0, 1.0);
}`;

export const FRAMMENTO_PERLE = COMUNE + `
varying vec2 vPunto, vDati;
varying vec3 vColore;
varying float vPixel;
void main() {
    float lato = 0.5 * min(uRis.x, uRis.y);
    vec2 sul = (gl_FragCoord.xy - 0.5 * uRis) / lato;
    float d = length(vPunto), fuori = (d - 1.0) * vPixel;
    float disco = 1.0 - smoothstep(-0.7, 0.7, fuori);
    float anello = (1.0 - smoothstep(0.6, 2.2, fuori)) * 0.85;
    float lente = 1.0 - smoothstep(1.0 - 1.5 / lato, 1.0, length(sul));
    if (max(disco, anello) * lente * vDati.x <= 0.0) discard;
    float bordo = smoothstep(0.05, 1.0, d);
    // di pochi pixel c'è solo la curvatura, con il chiaro dalla parte della luce; da vicino emergono le pieghe
    vec3 c = vColore * (1.05 - 0.15 * bordo * bordo + 0.16 * dot(vPunto, uDirezioneLuce.xy));
    float vicina = smoothstep(9.0, 34.0, vPixel);
    if (vicina > 0.0) {
        acceso = 0.0;
        pieno = 1.0;
        intensita = 1.0;
        centro = 0.0;
        tinta = vec4(vColore, 0.96);
        rilievo = 0.62 * bordo * bordo * vPunto / max(d, 1e-4);
        ingrandimento = 1.0;
        // leggere come l'opinione che è appena diventata pallina: più sfumatura che piega
        verso = vec2(0.60 + 0.34 * dot(vPunto, normalize(uDirezioneLuce.xy)), 0.66);
        vec2 p = 0.7 * vPunto + 3.0 * vec2(sin(40.0 * vDati.y), cos(23.0 * vDati.y));
        c = mix(c, stoffa(p, 0.5, vPixel).rgb / max(uPresenza, 0.01), vicina);
    }
    float a = max(disco, anello) * lente * vDati.x;
    gl_FragColor = vec4(mix(uChiaro, c, disco) * a, a);
}`;
