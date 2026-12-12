import { gsap, CustomEase } from '../lib/gsap.js';

const riduciMovimento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const durataAccesso = (stile) => Number.parseFloat(stile.getPropertyValue('--lento'));
function curvaAccesso(stile) {
    const curva = stile.getPropertyValue('--curva-tondo').trim().slice('cubic-bezier('.length, -1);
    return CustomEase.create('curva-tondo', curva);
}

export function sfumaTestoAccesso(contesto, testo, cambia, completa) {
    if (riduciMovimento()) {
        cambia();
        completa?.();
        return;
    }
    contesto.add(() => {
        const stile = getComputedStyle(testo);
        const duration = durataAccesso(stile) / 2;
        const timeline = gsap.timeline({ defaults: { duration, ease: curvaAccesso(stile) } });
        timeline.to(testo, { opacity: 0 }).call(cambia);
        if (completa) timeline.to(testo, { opacity: 1 }).call(completa);
    });
}

// Contatore dimostrativo: cresce a ritmo costante, una persona ogni intervalloMs, senza dissolvenze.
// Il valore si calcola dal tempo trascorso, così il ritmo resta lo stesso anche se un fotogramma salta.
export function avviaContatoreAccesso(numero, intervalloMs) {
    const partenza = Number(numero.textContent);
    const inizio = performance.now();
    const scrivi = (valore) => numero.replaceChildren(...Array.from(valore, (cifra) => {
        const cella = document.createElement('span');
        cella.className = 'accesso-cifra';
        cella.textContent = cifra;
        return cella;
    }));
    const aggiorna = () => {
        const valore = String(partenza + Math.floor((performance.now() - inizio) / intervalloMs));
        if (valore !== numero.textContent) scrivi(valore);
    };
    gsap.ticker.add(aggiorna);
    return () => gsap.ticker.remove(aggiorna);
}

// La parentesi di tessera.svg, in unità del disco da 838 (le stesse del viewBox delle tracce):
// raggio del bordo esterno, spessore e ampiezza dell'arco (in centesimi di giro, come pathLength="100").
const PARENTESI = { raggio: 89.67, spessore: 21.82, arco: 42.8 };

// Dove si trova la parentesi, nelle coordinate della traccia: da lì parte l'anello.
function partenzaTraccia(traccia, parentesi, sinistra) {
    const riquadro = traccia.getBoundingClientRect();
    if (!riquadro.width) return null;  // con il tessuto gli anelli sono nascosti
    const forma = parentesi.getBoundingClientRect();
    const unita = riquadro.width / traccia.viewBox.baseVal.width;
    const bordo = ((sinistra ? forma.left : forma.right) - riquadro.left) / unita;
    return {
        cx: bordo + (sinistra ? PARENTESI.raggio : -PARENTESI.raggio),
        cy: (forma.top + forma.height / 2 - riquadro.top) / unita,
        r: PARENTESI.raggio - PARENTESI.spessore / 2,
        'stroke-width': PARENTESI.spessore,
        'stroke-dasharray': `${PARENTESI.arco} ${100 - PARENTESI.arco}`,
        // l'arco resta centrato sul lato esterno e si chiude verso l'interno, tra i due cerchi
        'stroke-dashoffset': sinistra ? PARENTESI.arco / 2 - 50 : PARENTESI.arco / 2,
    };
}

export function mostraCerchiAccesso(contesto, accesso, completa) {
    const scritte = accesso.querySelectorAll('.accesso-indicazione');
    const parentesi = accesso.querySelectorAll('.accesso-parentesi');
    const tracce = accesso.querySelectorAll('.accesso-traccia');
    const scure = accesso.querySelectorAll('.accesso-traccia-scura');
    const sfumate = accesso.querySelectorAll('.accesso-traccia-sfumata');
    const pieni = accesso.querySelectorAll('.accesso-anello-pieno');

    contesto.add(() => {
        const stile = getComputedStyle(accesso);
        // la variabile vive su .accesso-disco: si legge dal cerchio, che la eredita
        const opacita = Number.parseFloat(getComputedStyle(pieni[0]).getPropertyValue('--opacita-cerchio-accesso'));
        if (riduciMovimento()) {
            gsap.set([parentesi, scure], { opacity: 0 });
            gsap.set([sfumate, pieni], { opacity: opacita });
            gsap.set(scritte, { opacity: 1 });
            completa();
            return;
        }
        const durata = durataAccesso(stile);
        const dissolvenza = durata / 2;
        const ease = curvaAccesso(stile);
        // tracce e cerchi pieni su livelli propri finché si muovono: il disco sotto non si ridisegna a ogni fotogramma
        const livelli = [...tracce, ...pieni];
        const timeline = gsap.timeline({ defaults: { duration: durata, ease }, onComplete: completa });
        timeline.set(livelli, { willChange: 'transform, opacity' }, 0);
        // ogni parentesi diventa la traccia scura nello stesso punto, che cresce e si chiude nel cerchio
        tracce.forEach((traccia, indice) => {
            const attr = partenzaTraccia(traccia, parentesi[indice], indice === 0);
            if (attr) timeline.from(traccia.querySelectorAll('circle'), { attr }, 0);
        });
        timeline
            .to(parentesi, { opacity: 0, duration: dissolvenza / 2 }, 0)
            // mentre si chiude, il bordo passa dal blu notte del logo al gradiente
            .to(scure, { opacity: 0, duration: durata * .75 }, durata * .25)
            .to(sfumate, { opacity: opacita, duration: durata * .75 }, durata * .25)
            .to(pieni, { opacity: opacita, duration: dissolvenza }, durata * .6)
            .to(scritte, { opacity: 1, duration: dissolvenza }, durata)
            .set(livelli, { clearProps: 'willChange' });
    });
}

export function animaAccesso(accesso, completa) {
    const trova = (classe) => accesso.querySelector(classe);
    const saluto = trova('.accesso-saluto');
    const parentesi = accesso.querySelectorAll('.accesso-parentesi');
    const daNascondere = [trova('.accesso-istruzione'), trova('.accesso-quadrato')];
    const distanza = (trova('.accesso-cerchi').getBoundingClientRect().width - trova('.accesso-simbolo').getBoundingClientRect().width) / 2;
    const apertura = (indice) => indice === 0 ? -distanza : distanza;

    return gsap.context(() => {
        if (riduciMovimento()) {
            gsap.set(daNascondere, { opacity: 0 });
            gsap.set(parentesi, { x: apertura });
            gsap.set(saluto, { opacity: 1 });
            completa();
            return;
        }

        const stile = getComputedStyle(accesso);
        const durata = durataAccesso(stile);
        const dissolvenza = durata / 2;
        const ease = curvaAccesso(stile);
        gsap.timeline({ defaults: { duration: durata, ease }, onComplete: completa })
            .to(daNascondere, { opacity: 0, duration: dissolvenza })
            .set(parentesi, { willChange: 'transform' })
            .to(parentesi, { x: apertura })
            .set(parentesi, { clearProps: 'willChange' })
            .to(saluto, { opacity: 1, duration: dissolvenza }, '-=0.25');
    }, accesso);
}
