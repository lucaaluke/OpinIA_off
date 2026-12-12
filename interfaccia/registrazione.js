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

// L'anello del tempo che si disegna all'invito. I testi entrano ed escono con transizioni.js.
export function animaRegistrazione(contenitore, fase, riduci) {
    return gsap.context(() => {
        if (riduci || fase !== 'pronto') return;
        const cerchio = contenitore.querySelector('#recAnello circle');
        const { duration, ease } = dissolvenzaRegistrazione(contenitore);
        // Un quarto di giro porta l’inizio della traccia dalla destra alla sommità del cerchio.
        gsap.fromTo(cerchio, { strokeDasharray: '0, 100', strokeDashoffset: 25 }, {
            strokeDasharray: '100, 0', duration: duration * 4, ease,
            clearProps: 'strokeDasharray,strokeDashoffset',
        });
    }, contenitore);
}
