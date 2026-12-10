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

export function avviaContatoreAccesso(contesto, numero, intervalloMs) {
    const aggiorna = () => { numero.textContent = String(Number(numero.textContent) + 1); };
    if (riduciMovimento()) {
        const timer = setInterval(aggiorna, intervalloMs);
        return () => clearInterval(timer);
    }

    let timeline;
    contesto.add(() => {
        const stile = getComputedStyle(numero);
        const duration = durataAccesso(stile) / 2;
        const intervallo = intervalloMs / 1000;
        timeline = gsap.timeline({
            defaults: { duration, ease: curvaAccesso(stile) },
            delay: intervallo - duration,
            repeat: -1,
            repeatDelay: intervallo - 2 * duration,
        });
        timeline.to(numero, { opacity: 0 }).call(aggiorna).to(numero, { opacity: 1 });
    });
    return () => timeline.pause();
}

export function mostraCerchiAccesso(contesto, accesso, completa) {
    const scritte = accesso.querySelectorAll('.accesso-indicazione');
    const parentesi = accesso.querySelectorAll('.accesso-parentesi');
    const cerchi = accesso.querySelectorAll('.accesso-anello-scuro');
    const gradienti = accesso.querySelectorAll('.accesso-anello-gradiente');

    contesto.add(() => {
        if (riduciMovimento()) {
            gsap.set(parentesi, { opacity: 0 });
            gsap.set([gradienti, scritte], { opacity: 1 });
            completa();
            return;
        }
        const stile = getComputedStyle(accesso);
        const duration = durataAccesso(stile) / 2;
        const ease = curvaAccesso(stile);
        gsap.timeline({ defaults: { duration, ease }, onComplete: completa })
            .to(parentesi, { opacity: 0 })
            .to(cerchi, { opacity: 1 }, '<')
            .addLabel('cerchiCompleti')
            .to(scritte, { opacity: 1 }, 'cerchiCompleti')
            .to(gradienti, { opacity: 1 }, 'cerchiCompleti+=0.1');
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
