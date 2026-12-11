import { gsap, CustomEase } from './lib/gsap.js';

export const fasiRegistrazione = new Set(['pronto', 'ascolto', 'trascrizione', 'conferma', 'avviso']);

function dissolvenzaRegistrazione(elemento) {
    const stile = getComputedStyle(elemento);
    const duration = Number.parseFloat(stile.getPropertyValue('--lento')) / 2;
    const curva = stile.getPropertyValue('--curva-tondo').trim().slice('cubic-bezier('.length, -1);
    return { duration, ease: CustomEase.create('curva-registrazione', curva) };
}

function puntoAnello(gradi) {
    const angolo = gradi * Math.PI / 180;
    // Il ritaglio avanza in senso antiorario, partendo dalla sommità del disco.
    return `${(50 - 75 * Math.sin(angolo)).toFixed(2)}% ${(50 - 75 * Math.cos(angolo)).toFixed(2)}%`;
}

export function creaIndicatoreRegistrazione(anello) {
    const ritaglia = gsap.quickSetter(anello, 'clipPath');
    const angoli = [45, 135, 225, 315, 360];
    const vertici = angoli.map(puntoAnello);
    let precedente;
    return (progresso) => {
        if (progresso === precedente) return;
        precedente = progresso;
        if (progresso <= 0) {
            ritaglia('none');
            return;
        }
        const gradi = Math.min(1, progresso) * 360;
        const limite = puntoAnello(gradi);
        const punti = angoli.map((angolo, indice) => angolo > gradi ? vertici[indice] : limite);
        ritaglia(`polygon(50% 50%, ${limite}, ${punti.join(', ')})`);
    };
}

export function animaRegistrazione(contenitore, fase, riduci) {
    return gsap.context(() => {
        if (riduci) return;
        if (fase === 'pronto') {
            const timer = contenitore.querySelector('#recTempoResiduo');
            const cerchio = contenitore.querySelector('#recAnello circle');
            const dissolvenza = dissolvenzaRegistrazione(contenitore);
            const timeline = gsap.timeline({ defaults: dissolvenza });
            timeline.from(timer, { opacity: 0 }, 0);
            // Un quarto di giro porta l’inizio della traccia dalla destra alla sommità del cerchio.
            timeline.fromTo(cerchio, { strokeDasharray: '0, 100', strokeDashoffset: 25 }, {
                strokeDasharray: '100, 0',
                duration: dissolvenza.duration * 4,
                clearProps: 'strokeDasharray,strokeDashoffset',
            }, 0);
        } else if (fase === 'conferma') {
            const conferma = contenitore.querySelectorAll('.rec-grazie, .azioni');
            gsap.from(conferma, { opacity: 0, ...dissolvenzaRegistrazione(contenitore), stagger: .08 });
        }
    }, contenitore);
}

export function sfumaParoleRegistrazione(contesto, elementi, stagger, riduci) {
    if (riduci || !contesto || !elementi.length) return;
    contesto.add(() => gsap.from(elementi, { opacity: 0, ...dissolvenzaRegistrazione(elementi[0]), stagger }));
}
