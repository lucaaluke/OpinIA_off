// La seta, in GLSL ES 1.0 (WebGL 1): pieghe mosse dal vento, luce da una finestra con il doppio lucido del raso,
// colore lungo le rampe dei token (seta cangiante), grana ferma legata al pixel, alfa premoltiplicato.
// I colori arrivano solo come uniform (uBlu, uPervinca, uLavanda, uRosa, uChiaro), letti dai token da token.js.
// I coefficienti del materiale (materiali.js) arrivano come uniform: tra parentesi il valore della seta.
// Gli stessi valori sono scritti anche in main, per la seta (uSeta): devono restare uguali a SHADER in materiali.js.
// Tre cose arrivano da fuori a ogni fotogramma: le righe di testo da illuminare (uRighe, misurate da spazioTesto.js),
// i corpi fluidi che stanno sulla seta (uGocce: i pulsanti, poi l'opinione che cresce e diventa una pallina) e quanto
// si parla in ogni direzione della panoramica (uDensita), che alza il velo sul bordo.
// COMUNE è la stoffa: la usano questo programma e quello delle palline (perle.js), che così sono dello stesso tessuto.
export const RIGHE_MAX = 8;
export const GOCCE_MAX = 28;
export const COMUNE = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRis;
uniform float uTempo, uFaseOnde, uPresenza, uGrana;
uniform float uCentro, uPieno, uChiarore, uIntensita, uLuce, uTinta, uPieghe, uOnde, uGiro, uSoffio;
uniform vec3 uBlu, uPervinca, uLavanda, uRosa, uChiaro, uNotte;
uniform float uFrequenza;           // la piega principale (6.0)
uniform float uDrappeggio, uTensione, uForzaTocco;
uniform vec4 uTocco, uPrecedente;   // posizione, tempo, forza
uniform vec2 uDirezioneTocco, uDirezionePrecedente;
uniform float uSpazioTesto;         // la luce tonda al centro (il ragionamento, le viste con molto testo)
uniform vec4 uRighe[${RIGHE_MAX}];            // le righe di testo: centro e metà dei lati, in raggi del disco
uniform float uPesi[${RIGHE_MAX}];            // quanto è accesa la luce di ogni riga
uniform float uAlone;               // quanto la luce si allarga oltre le righe
uniform vec2 uAsse;                 // la direzione delle pieghe (0.86, 0.5)
uniform vec3 uVento;                // i tre strati del vento, dal più ampio al più fine (0.24, 0.12, 0.05)
uniform vec3 uDirezioneLuce;        // la luce, già normalizzata: normalize(-0.6, 0.55, 0.58)
uniform vec3 uMezzo;                // tra la luce e lo sguardo: normalize(luce + (0, 0, 1))
uniform vec2 uEsponenti;            // riflesso largo e stretto del raso (8, 60)
uniform vec2 uOrlo;                 // le soglie dell'orlo, verso il centro e verso il bordo (0.22, 0.22)
uniform float uSeta;                // 1: i coefficienti sono quelli della seta, scritti come numeri (vedi main)

struct Materiale { float frequenza; vec2 asse; vec3 vento; vec3 luce; vec3 mezzo; vec2 esponenti; vec2 orlo; };

// Come è fatta la stoffa nel punto che si sta disegnando: cambia tra il fondo, un corpo fluido e una pallina.
float ingrandimento = 1.0;          // la trama si stringe con la goccia: è la stessa stoffa in meno spazio
vec2 rilievo = vec2(0.0);           // la curvatura del bordo della goccia
vec4 tinta = vec4(0.0);             // il colore in cui è tinta e quanto
vec2 schermo = vec2(0.0);           // il punto sul disco, anche quando la trama è ingrandita: il testo sta lì
float acceso = 1.0;                 // se la luce del testo la raggiunge
float interno = 0.0;                // quanto è luminosa dentro
float ombra = 0.0;                  // quanto è in ombra
float pieno, intensita, centro;     // quanto copre (per il fondo arrivano dagli umori)
float opaca = 0.0;                  // 1: un pulsante, che deve reggere la sua scritta: niente luce e niente riflessi chiari
vec2 verso = vec2(0.0);             // un punto della rampa verso cui portare il colore, e quanto: attenua le pieghe

vec2 ruota(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }

// La trazione si propaga più in fretta lungo il filo. La normale e i riflessi
// seguono la stessa deformazione della stoffa.
vec2 trazione(vec2 p, vec4 gesto, vec2 direzione, vec2 asse) {
    if (gesto.w <= 0.0) return vec2(0.0);
    vec2 tiro = direzione.x * asse + direzione.y * vec2(-asse.y, asse.x);
    // La piega rallenta, si allarga e ricade sotto il suo peso.
    float t = gesto.z;
    float viaggio = t * (2.0 - t);
    vec2 d = p - gesto.xy;
    d.y += 0.32 * t * t;
    float traverso = dot(d, tiro);
    float lungo = dot(d, vec2(-tiro.y, tiro.x));
    float distanza = length(vec3(traverso, 0.65 * lungo, 0.08));
    float fronte = (distanza - 1.50 * viaggio) / mix(0.32, 0.53, viaggio);
    return tiro * (uForzaTocco * gesto.w * exp(-fronte * fronte));
}

// le coordinate della trama: lo spazio torto verso il bordo e mosso da un vento a tre strati, dal più ampio al più fine
vec2 trama(vec2 p, Materiale m) {
    p += trazione(p, uTocco, uDirezioneTocco, m.asse)
       + trazione(p, uPrecedente, uDirezionePrecedente, m.asse);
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
    if (uDrappeggio > 0.0) {
        // Le creste si raccolgono verso un lembo. La trazione si propaga lungo la piega.
        float tratto = sin(2.3 * b - 0.65 * t);
        float fase = m.frequenza * a + 0.85 * sin(1.7 * b + 0.3 * t) + 0.35 * t
                    + uTensione * (0.95 * tratto + 0.45 * a);
        float piega = sin(fase);
        float costa = sin(2.0 * fase + 1.3 * b - 0.22 * t);
        float ordito = sin(3.0 * fase - 0.8 * b + 0.18 * t);
        h = mix(h, piega + (0.25 + 0.12 * tratto) * costa + 0.075 * ordito, uDrappeggio);
    }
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

// La luce che fa posto al testo. Ogni riga è una sorgente: le luci vicine si fondono in una forma sola, che cresce con
// le parole. Si misura nello spazio torto dalla trama e si allarga sulle creste, così il suo margine è fatto di pieghe.
float luceDelTesto(vec2 p, vec2 q, float h) {
    float cresta = clamp(h, -1.2, 1.2);
    vec2 w = schermo + 0.13 * (q - p);
    float buio = 1.0;
    float largo = uAlone * (1.0 + 0.30 * cresta);
    for (int i = 0; i < ${RIGHE_MAX}; i++) {
        if (uPesi[i] <= 0.0) continue;
        vec2 d = max(abs(w - uRighe[i].xy) - uRighe[i].zw, 0.0);
        buio *= 1.0 - uPesi[i] * exp(-dot(d, d) / (largo * largo));
    }
    if (uSpazioTesto > 0.0) {
        float interno = 0.60 * uSpazioTesto;
        float tonda = 1.0 - smoothstep(interno - 0.14, interno + 0.44, length(w) - 0.07 * cresta);
        buio *= 1.0 - smoothstep(0.0, 0.35, uSpazioTesto) * tonda;
    }
    return 1.0 - buio;
}

vec4 seta(vec2 p, float r, float u, Materiale m) {
    vec2 q = trama(p, m);
    float h = altezza(p, q, m);
    float e = 1.5 * ingrandimento / u;
    vec2 px = p + vec2(e, 0.0), py = p + vec2(0.0, e);
    vec2 g = vec2(altezza(px, trama(px, m), m) - h, altezza(py, trama(py, m), m) - h) / e;
    vec3 n = normalize(vec3(rilievo - 0.1 * g, 1.0));

    // una luce morbida da sinistra in alto, come da una finestra; il raso ha due riflessi, uno largo e uno stretto
    float diffusa = max(dot(n, m.luce), 0.0);
    float nm = max(dot(n, m.mezzo), 0.0);
    float raso = pow(nm, m.esponenti.x), lucido = pow(nm, m.esponenti.y);
    // zone lente di colore che scorrono con la trama
    float tono = 0.12 * sin(0.8 * q.x - 0.5 * q.y + 0.8) + 0.06 * sin(1.3 * q.y + 0.6 * q.x + 2.0);
    float s = 0.42 + (diffusa - 0.58) * 1.15 + tono + (uLuce - 0.5) * 0.6 + 0.12 * raso + 0.32 * lucido
            + 0.05 * clamp(h, -1.5, 1.5);                         // le pieghe in fondo sono più scure
    s -= 0.34 * length(rilievo);                                  // la goccia è più scura dove gira
    float fibre = 0.0;
    if (uDrappeggio > 0.0) {
        // Il riflesso del raso si allunga lungo le fibre inclinate sulla superficie.
        vec2 filo = vec2(-m.asse.y, m.asse.x);
        vec3 tangente = normalize(vec3(filo, 0.1 * dot(g, filo)));
        float lungo = dot(tangente, m.mezzo);
        float riflesso = pow(min(1.0, nm * nm + 0.86 * lungo * lungo), 0.5 * m.esponenti.y);
        float avvallo = smoothstep(-1.3, 0.45, h);
        float chiaro = 0.38 + 0.68 * (diffusa - 0.5) + 0.6 * tono + 0.6 * (uLuce - 0.5)
                   + 0.12 * raso + 0.38 * riflesso + 0.17 * (avvallo - 0.55) - 0.34 * length(rilievo);
        s = mix(s, chiaro, uDrappeggio);
        // Fili solidali alla trama, attenuati sui dischi piccoli per evitare il moiré.
        float passo = dot(q, m.asse) * 405.0;
        fibre = sin(passo + 0.6 * sin(0.37 * passo)) * smoothstep(230.0, 480.0, u / ingrandimento)
              * uDrappeggio * (0.32 + 0.45 * raso);
    }
    s -= 0.1 * smoothstep(0.8, 1.0, r);                           // verso il bordo la seta si incurva
    s += acceso * uChiarore * 0.5 * (1.0 - smoothstep(0.08, 0.62, r));     // il centro si schiarisce per i testi
    s = mix(s, verso.x, verso.y);
    s -= 0.62 * ombra;                                            // in ombra la stoffa va verso il blu, non verso il grigio
    // La luce non è un velo bianco sopra la stoffa: porta il colore su per la rampa, dal blu al rosa al chiaro. Al suo
    // interno le pieghe si distendono ma restano, appena visibili.
    float luce = 1.0 - (1.0 - acceso * luceDelTesto(p, q, h)) * (1.0 - interno);
    float tessuto = clamp(s, 0.0, 1.0);
    s = mix(s, 0.90 + 0.05 * clamp(h, -1.2, 1.2), luce);
    vec3 c = mix(rampa(s, uBlu, uPervinca, uLavanda), rampa(s, uPervinca, uLavanda, uRosa), uTinta);
    // tinta: le pieghe restano come chiari e scuri dello stesso colore
    // e le ombre virano al blu, non al grigio
    vec3 tinto = mix(tinta.rgb * mix(vec3(0.80, 0.80, 0.95), vec3(mix(1.14, 1.06, opaca)), tessuto), uChiaro,
                     0.42 * (1.0 - opaca) * smoothstep(0.62, 1.05, tessuto));
    c = mix(c, tinto, tinta.a * (1.0 - luce));
    c = mix(c, uChiaro, 0.62 * luce * luce);
    c = mix(c, uNotte, 0.42 * ombra * (1.0 - luce));
    c += (caso(gl_FragCoord.xy) - 0.5 + fibre * (1.0 - 0.8 * luce)) * uGrana;

    // la seta entra dal bordo con un orlo mosso dalle pieghe; "pieno" la stende su tutto il disco
    float orlo = centro + 0.1 * h;
    float a = mix(smoothstep(orlo - m.orlo.x, orlo + m.orlo.y, r), 1.0, pieno) * intensita * uPresenza;
    a = mix(a, 1.0, luce * uPresenza);
    return vec4(c * a, a);
}

// la seta con i suoi numeri scritti nello shader: il compilatore li combina come nell'originale; con un materiale
// diverso gli stessi calcoli usano gli uniform
vec4 stoffa(vec2 p, float r, float u) {
    if (uSeta > 0.5) {
        vec3 l = normalize(vec3(-0.6, 0.55, 0.58));
        return seta(p, r, u, Materiale(6.0, vec2(0.86, 0.5), vec3(0.24, 0.12, 0.05), l, normalize(l + vec3(0.0, 0.0, 1.0)), vec2(8.0, 60.0), vec2(0.22, 0.22)));
    }
    return seta(p, r, u, Materiale(uFrequenza, uAsse, uVento, uDirezioneLuce, uMezzo, uEsponenti, uOrlo));
}
`;

export const FRAMMENTO = COMUNE + `
uniform float uCorpi;               // 1: sulla seta ci sono dei corpi fluidi
uniform vec4 uGocce[${GOCCE_MAX}];           // centro, raggio, legame: 1 con la precedente, 0 nuovo corpo, -1 fine
uniform vec4 uTinte[${GOCCE_MAX}];           // il colore di ogni goccia e quanto è tinta
uniform vec4 uForma;                // morbidezza del bordo, ondulazione (in raggi locali), volume, luce all'interno
uniform float uVelo;                // 1: il corpo non è materia ma luce colorata, un gradiente senza pieghe né spessore
uniform float uCopertura;           // quanto il corpo guidato si vede: da 0 a 1 compare per dissolvenza sulla seta
uniform vec3 uSpirale;              // giro, piega, concentrazione della cresta
uniform vec3 uCresta;               // spinta radiale, rilievo, luminosità interna
uniform vec3 uOnda;                 // accumulo dell'opinione: intensità, posizione del fronte, avanzamento
uniform vec2 uFuori;                // la seta attorno ai corpi: quanta se ne vede, quanto è in ombra
uniform vec3 uCamera;               // la panoramica vista da vicino: punto al centro e inverso dell'ingrandimento
uniform sampler2D uDensita;         // quanto si parla in ogni direzione, dall'alto in senso orario
uniform float uSollevata;           // quanto la densità alza il velo

// Il corpo fluido in questo punto: restituisce quanto copre e prepara la stoffa (p diventa la trama del corpo).
// strato: 1 i corpi opachi (i pulsanti, riconoscibili dalla tinta oltre 1), che stanno sopra; 0 tutti gli altri.
float corpo(inout vec2 p, float u, float strato) {
    // La distanza dalla forma: ogni goccia è unita alla precedente da un collo che passa da un raggio all'altro. Intanto
    // si raccolgono centro, raggio e tinta della goccia più vicina, pesati, perché stoffa e colore scorrano con la forma.
    vec4 forma = strato > 0.5 ? vec4(0.004, 0.030, 0.42, 0.0) : uForma;      // i pulsanti restano sempre netti
    float velo = strato > 0.5 ? 0.0 : uVelo;
    float distanza = 10.0, raggio = 0.0, somma = 0.0, raggioPrima = 0.0;
    vec2 mezzo = vec2(0.0), prima = vec2(0.0);
    vec4 colore = vec4(0.0);
    for (int i = 0; i < ${GOCCE_MAX}; i++) {
        vec4 g = uGocce[i];
        if (g.w < 0.0) break;
        if (abs(step(1.5, uTinte[i].a) - strato) > 0.5) continue;
        vec2 vicino = g.xy;
        float rg = g.z;
        if (g.w > 0.5) {
            vec2 collo = prima - g.xy;
            float t = clamp(dot(p - g.xy, collo) / max(dot(collo, collo), 1e-6), 0.0, 1.0);
            vicino += collo * t;
            rg = mix(g.z, raggioPrima, t);
        }
        float d = length(p - vicino) - rg;
        distanza = min(distanza, d);
        float peso = exp(-16.0 * d);
        mezzo += peso * vicino;
        raggio += peso * rg;
        colore += peso * uTinte[i];
        somma += peso;
        prima = g.xy;
        raggioPrima = g.z;
    }
    if (somma == 0.0) return 0.0;
    mezzo /= somma;
    raggio = max(raggio / somma, 0.004);
    vec2 o = p - mezzo;
    // Il bordo ondeggia come un liquido trattenuto: onde larghe, mai regolari, proporzionate alla goccia.
    vec2 k = o / raggio;
    float onda = 0.55 * sin(1.9 * k.x + 1.3 * sin(1.1 * k.y + 0.9 * uTempo) + 0.8 * uTempo)
               + 0.45 * sin(2.3 * k.y - 1.2 * sin(1.4 * k.x - 0.7 * uTempo) - 1.1 * uTempo);
    distanza += forma.y * raggio * onda;
    float morbido = min(forma.x, 0.7 * raggio) + 1.2 / u;
    float copre = 1.0 - smoothstep(-morbido, morbido, distanza);
    if (strato < 0.5) copre *= uCopertura;
    if (copre <= 0.0) return 0.0;
    // la curvatura occupa una fascia lungo il bordo: tutta la goccia se è piccola, solo il margine se è grande
    float fascia = mix(min(0.95 * raggio, 0.34), min(0.95 * raggio, 0.62), velo);
    float bordo = smoothstep(-fascia, 0.0, distanza);
    rilievo = forma.z * bordo * bordo * o / max(length(o), 1e-4);
    ingrandimento = clamp(1.0 / raggio, 1.0, 4.5);
    tinta = colore / somma;
    // una tinta oltre 1 è di un corpo opaco (un pulsante): né la luce interna né quella del testo lo schiariscono
    opaca = smoothstep(0.0, 0.5, tinta.a - 1.0);
    // da velo le pieghe si distendono in una sfumatura sola, più chiara dalla parte della luce
    verso = vec2(0.60 + 0.34 * dot(clamp(k, -1.0, 1.0), normalize(uDirezioneLuce.xy)), 0.86 * velo);
    // Un pulsante è più quieto: la sua forma si deve riconoscere. Quando si scioglie in luce lo fa per gradi.
    verso = mix(verso, vec2(0.50, 0.70), opaca);
    tinta.a = min(tinta.a, 1.0);
    interno = forma.w * (1.0 - bordo) * (1.0 - opaca);
    acceso = 1.0 - opaca;
    pieno = 1.0;
    intensita = 1.0;
    p = o * ingrandimento;
    if (strato < 0.5 && uOnda.x > 0.0) {
        // Il bordo è quello visibile anche quando la goccia supera il disco.
        // La cresta insegue le pieghe, tira la trama e raccoglie la luce.
        float carica = uOnda.x, corsa = uOnda.z;
        float r = length(o) / min(1.0, raggio);
        float spinta = 4.0 * corsa * (1.0 - corsa);
        float giro = corsa * uSpirale.x * (1.0 - min(1.0, r));
        vec2 radiale = ruota(o, giro) / max(length(o), 0.001);
        float piega = 0.06 * onda + uSpirale.y * spinta * radiale.x * radiale.y;
        float d = r - uOnda.y + piega;
        float fasciaOnda = mix(0.31, 0.15, carica) - 0.05 * spinta;
        float lato = smoothstep(-fasciaOnda, fasciaOnda, d);
        float cresta = exp(-uSpirale.z * d * d);
        p = mix(p, ruota(p, giro) + radiale * (uCresta.x * cresta * spinta), carica);
        rilievo += carica * radiale * (0.28 * lato + uCresta.y * spinta * cresta);
        interno = mix(interno, uCresta.z * (1.0 - lato), carica);
        tinta.a *= 1.0 - 0.86 * carica;
        verso = mix(verso, vec2(0.43 + 0.28 * onda - 0.27 * lato + 0.24 * cresta, 0.46), carica);
    }
    return copre;
}

void main() {
    float u = 0.5 * min(uRis.x, uRis.y);
    vec2 p = (gl_FragCoord.xy - 0.5 * uRis) / u;      // il bordo del disco è a 1
    float r = length(p);
    if (r > 1.02) { gl_FragColor = vec4(0.0); return; }
    schermo = p;
    // dall'alto verso il basso: pulsanti, corpo fluido, seta di fondo; quello che è già coperto non si calcola
    float copre = 0.0;
    vec4 dentro = vec4(0.0);
    if (uCorpi > 0.0) {
        for (int strato = 1; strato >= 0; strato--) {
            if (copre >= 1.0) break;
            vec2 q = p;
            float c = corpo(q, u, float(strato)) * (1.0 - copre);
            if (c > 0.0) dentro += stoffa(q, min(length(q), 1.0), u) * c;
            copre += c;
        }
    }
    vec4 fuori = vec4(0.0);
    if (copre < 1.0 && uFuori.x > 0.0) {
        vec2 q = p * uCamera.z + uCamera.xy;
        float rq = length(q);
        float densita = 0.0;
        pieno = uPieno;
        intensita = uIntensita;
        centro = uCentro;
        if (uSollevata > 0.0) {
            // Il velo della panoramica è un dato: dove si parla di più si alza verso il centro, è più denso e va verso il
            // blu; dove non si parla resta un orlo quasi bianco. Le pieghe da sole non devono far sembrare che ci sia altro.
            vec2 uv = vec2(atan(q.x, q.y) / 6.2831853, 0.5);
            // Al margine della goccia i pixel vicini possono saltare questo ramo.
            // Il livello esplicito evita di calcolare le derivate fra quei pixel.
            #ifdef LIVELLO_ESPLICITO
            float quanto = texture2DLodEXT(uDensita, uv, 0.0).r;
            #else
            float quanto = texture2D(uDensita, uv).r;
            #endif
            centro -= uSollevata * (0.40 * quanto - 0.06);
            intensita += uSollevata * (0.48 * quanto - 0.14);
            densita = quanto;
        }
        // al centro, quando la seta resta sul bordo e non c'è testo, non si calcola niente
        if (rq < 1.6 && !(pieno < 0.01 && uSpazioTesto == 0.0 && uAlone == 0.0 && rq < centro - 0.5)) {
            ingrandimento = uCamera.z;
            rilievo = vec2(0.0);
            tinta = vec4(0.0);
            interno = 0.0;
            acceso = 1.0;
            opaca = 0.0;
            verso = vec2(0.86 - 0.80 * densita, 0.80 * uSollevata);
            ombra = uFuori.y;
            fuori = stoffa(q, min(rq, 1.0), u) * uFuori.x;
        }
    }
    gl_FragColor = dentro + fuori * (1.0 - copre);
}`;
