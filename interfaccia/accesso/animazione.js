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

export function animaAccesso(accesso, completa) {
    const trova = (classe) => accesso.querySelector(classe);
    const saluto = trova('.accesso-messaggio');
    const parentesi = accesso.querySelectorAll('.accesso-parentesi');
    const quadrato = trova('.accesso-quadrato');
    // Apertura in percentuale del simbolo, anche quando il disco cambia misura.
    const apertura = indice => (indice === 0 ? -1 : 1) * (752 - 166) / (2 * 166) * 100;

    return gsap.context(() => {
        if (riduciMovimento()) {
            gsap.set(quadrato, { opacity: 0 });
            gsap.set(parentesi, { xPercent: apertura });
            gsap.set(saluto, { opacity: 1 });
            completa();
            return;
        }

        const stile = getComputedStyle(accesso);
        const durata = durataAccesso(stile);
        const dissolvenza = durata / 2;
        const ease = curvaAccesso(stile);
        gsap.timeline({ defaults: { duration: durata, ease }, onComplete: completa })
            .to(quadrato, { opacity: 0, duration: dissolvenza })
            .set(parentesi, { willChange: 'transform' })
            .to(parentesi, { xPercent: apertura })
            .set(parentesi, { clearProps: 'willChange' })
            .to(saluto, { opacity: 1, duration: dissolvenza }, '-=0.25');
    }, accesso);
}
