import { gsap, CustomEase } from '../lib/gsap.js';

const CARTELLA = '/interfaccia/articoli/';
const DIAMETRO_FIGMA = 838;
const LOGO_INIZIALE = '/interfaccia/accesso/tessera-sfumata.svg';
// sulla ruota, mentre gira, il logo aspetta sul lato libero del disco (in px su un disco di 838)
const LOGO_RUOTA = 300;
let logoInCaricamento;

export function preparaLogoArticoli() {
    logoInCaricamento ??= fetch(LOGO_INIZIALE)
        .then((risposta) => risposta.ok ? risposta.text() : '')
        .then((svg) => {
            const documento = new DOMParser().parseFromString(svg, 'image/svg+xml');
            return Array.from(documento.querySelectorAll('svg g > path'), (tratto) => tratto.getAttribute('d'));
        }).catch(() => []);
    return logoInCaricamento;
}

function creaScheda(articolo, indice) {
    const scheda = document.createElement('div');
    scheda.className = 'articolo-curva';
    const numero = document.createElement('p');
    numero.className = 'articolo-curva-numero';
    const nome = document.createElement('p');
    nome.className = 'articolo-curva-nome';
    nome.textContent = articolo.titolo;
    const pallino = document.createElement('img');
    pallino.className = 'articolo-curva-pallino';
    pallino.width = pallino.height = 24;
    pallino.alt = '';
    scheda.append(numero, nome, pallino);
    return { articolo, indice, scheda, numero, pallino };
}

function disponiSchede(schede, posizione) {
    const centrale = Math.round(posizione);
    for (const voce of schede) {
        const distanza = voce.indice - posizione;
        const angolo = distanza * .62;
        const { scheda, numero, pallino, articolo } = voce;
        const evidenza = voce.indice === centrale;
        scheda.style.opacity = Math.max(0, Math.min(1, (1.55 - Math.abs(distanza)) * 2));
        scheda.style.left = 50 + 100 * (414.5 * Math.cos(angolo) - 472.54) / DIAMETRO_FIGMA + '%';
        scheda.style.top = 50 + 100 * (394 * Math.sin(angolo) - 11.11) / DIAMETRO_FIGMA + '%';
        scheda.style.transform = `translate(-50%, -50%) rotate(${angolo * .84}rad)`;
        if (scheda.classList.contains('in-evidenza') !== evidenza || !pallino.hasAttribute('src')) {
            scheda.classList.toggle('in-evidenza', evidenza);
            const codice = articolo.codice.padStart(2, '0');
            numero.textContent = evidenza ? 'Articolo ' + codice : codice;
            pallino.src = CARTELLA + (evidenza ? 'indicatore.svg' : 'indicatore-laterale.svg');
        }
    }
}

// ruota (facoltativa) è il cerchio delle voci visto da vicino, preparato da chi chiama (ruotaAssegnazione in materia.js):
// al posto della curva disegnata e delle schede che scorrono gira la ruota vera, il logo entra nel posto dell'opinione nuova
// e accanto compare la scheda dell'articolo; poi la ruota si allontana fino alla panoramica (ruota.esci) e la scena sfuma.
export async function animaAssegnazione(scena, articoli, codice, riduci, vivo, ruota = null) {
    const indice = articoli.findIndex((articolo) => articolo.codice === codice);
    if (indice < 0) return;
    const sagoma = riduci ? [] : await preparaLogoArticoli();
    if (!vivo()) return;

    const passi = Math.min(5, Math.max(0, articoli.length - 3));
    const schede = [];
    if (ruota) schede.push(creaScheda(articoli[indice], 0));
    else {
        for (let i = articoli.length > 1 ? -passi - 1 : 0; i <= (articoli.length > 2 ? 1 : 0); i++) {
            const articolo = articoli[(indice + i + articoli.length) % articoli.length];
            schede.push(creaScheda(articolo, i));
        }
    }
    const voci = scena.querySelector('.assegnazione-voci');
    voci.replaceChildren(...schede.map(({ scheda }) => scheda));
    const scelto = schede.find((voce) => voce.indice === 0);
    const annuncio = scena.querySelector('.assegnazione-annuncio');
    const riempi = () => {
        scelto.pallino.src = CARTELLA + 'indicatore-pieno.svg';
        annuncio.textContent = [scelto.numero.textContent, scelto.articolo.titolo].filter(Boolean).join(' · ');
    };

    const tondo = scena.parentElement;
    const origine = tondo.querySelector('.tondo-elaborazione').getBoundingClientRect();
    const simbolo = scena.querySelector('.assegnazione-logo');
    const curva = scena.querySelector('.assegnazione-curva');
    const gruppo = simbolo.querySelector('g');
    const tratti = Array.from(gruppo.querySelectorAll('path'));
    const formaIniziale = tratti.map((tratto) => tratto.getAttribute('d'));
    const stile = getComputedStyle(tondo);
    const durata = Number.parseFloat(stile.getPropertyValue('--lento'));
    const ease = CustomEase.create('curva-assegnazione', stile.getPropertyValue('--curva-tondo').trim().slice('cubic-bezier('.length, -1));
    const timeline = gsap.timeline({ paused: true, defaults: { duration: durata, ease } });
    scena.hidden = false;
    tondo.classList.add(ruota ? 'ruota-assegnazione' : 'assegna-articolo');
    try {
        if (ruota) {
            // la scheda dell'articolo scelto prende il posto della sua etichetta sulla ruota
            const { scheda, numero } = scelto;
            const etichetta = ruota.etichetta();
            scheda.classList.add('in-evidenza', 'su-ruota');
            scheda.classList.toggle('a-sinistra', ruota.verso < 0);
            numero.textContent = 'Articolo ' + scelto.articolo.codice.padStart(2, '0');
            scheda.style.left = `calc(50% + ${etichetta.x}px)`;
            scheda.style.top = `calc(50% + ${etichetta.y}px)`;
            scheda.style.opacity = 0;
            voci.style.opacity = 1;   // il contenitore delle schede: con la curva compariva insieme a lei
        }
        if (ruota && sagoma.length !== tratti.length) {
            // senza il logo: la ruota gira e l'opinione nuova si riempie da sola
            const giro = { t: 0 };
            timeline.call(() => tondo.classList.add('ruota-visibile'));
            timeline.to(giro, { t: 1, duration: durata * 2.5, onUpdate: () => ruota.gira(giro.t) });
            timeline.call(() => { ruota.riempi(); riempi(); });
            timeline.to(scelto.scheda, { opacity: 1, duration: durata / 2 });
            timeline.to({}, { duration: durata * .6 });
        } else if (riduci || sagoma.length !== tratti.length) {
            disponiSchede(schede, 0);
            riempi();
            timeline.set([curva, voci], { opacity: 1 }).to({}, { duration: durata });
        } else {
            timeline.timeScale(.88);
            const r = scena.getBoundingClientRect();
            const larghezzaLogo = simbolo.getBoundingClientRect().width;
            const altezzaLogo = simbolo.getBoundingClientRect().height;
            const percorso = { posizione: -passi };
            const aggiorna = () => disponiSchede(schede, percorso.posizione);
            if (!ruota) aggiorna();
            tratti[2].setAttribute('d', sagoma[2]);

            // con la seta protagonista (data-prova="tessuto") la bolla dell'analisi non c'è: il logo compare dalla seta
            // mentre si apre nelle parentesi, invece di partire da un cerchio
            const dallaSeta = document.body.dataset.prova === 'tessuto';
            timeline.set(simbolo, {
                xPercent: -50, yPercent: -50, opacity: dallaSeta ? 0 : 1,
                transformOrigin: '50% 50%',
                x: origine.left + origine.width / 2 - r.left - r.width / 2,
                y: origine.top + origine.height / 2 - r.top - r.height / 2,
                scaleX: origine.width / larghezzaLogo, scaleY: origine.height / altezzaLogo,
            }, 0);
            timeline.set(tratti[2], { opacity: 0 }, 0);
            if (dallaSeta) timeline.to(simbolo, { opacity: 1, duration: durata * .6, ease: 'none' }, durata * .15);
            // Dal diametro del cerchio al profilo delle due parentesi del logo.
            timeline.to(simbolo, { x: r.width / 4, y: 0, scale: r.width * 284 / DIAMETRO_FIGMA / larghezzaLogo }, 0);
            timeline.fromTo(gruppo, { opacity: .5 }, { opacity: 1 }, 0);
            timeline.to(tratti[0], { morphSVG: sagoma[0] }, 0);
            timeline.to(tratti[1], { morphSVG: sagoma[1] }, 0);
            timeline.to(tratti[2], { opacity: 1, duration: durata / 2 }, durata / 2);

            timeline.addLabel('curva', '+=' + durata / 5);
            if (ruota) {
                // la ruota compare e gira fino all'articolo scelto; il logo aspetta sul lato libero, poi entra nel posto
                // dell'opinione nuova, che si riempie mentre compare la scheda dell'articolo
                const giro = { t: 0 };
                timeline.call(() => tondo.classList.add('ruota-visibile'), null, 'curva');
                timeline.to(simbolo, { x: ruota.verso * r.width * LOGO_RUOTA / DIAMETRO_FIGMA, scale: r.width * 79 / DIAMETRO_FIGMA / larghezzaLogo }, 'curva');
                timeline.to(giro, { t: 1, duration: durata * 2.5, onUpdate: () => ruota.gira(giro.t) }, 'curva');
                timeline.to(simbolo, {
                    x: () => ruota.posto().x, y: () => ruota.posto().y, scale: () => ruota.posto().raggio * 2 / altezzaLogo,
                });
                timeline.call(() => { ruota.riempi(); riempi(); }).set(simbolo, { opacity: 0 });
                timeline.to(scelto.scheda, { opacity: 1, duration: durata / 2 });
                timeline.to({}, { duration: durata * .6 });
            } else {
                timeline.to([curva, voci], { opacity: 1, duration: durata / 2 }, 'curva');
                timeline.to(simbolo, { x: r.width * 188.46 / DIAMETRO_FIGMA, scale: r.width * 79 / DIAMETRO_FIGMA / larghezzaLogo }, 'curva');
                timeline.to(percorso, { posizione: 0, duration: durata * 2.5, onUpdate: aggiorna }, 'curva');

                const posizionePallino = () => scelto.pallino.getBoundingClientRect();
                timeline.to(simbolo, {
                    x: () => { const p = posizionePallino(); return p.left + p.width / 2 - r.left - r.width / 2; },
                    y: () => { const p = posizionePallino(); return p.top + p.height / 2 - r.top - r.height / 2; },
                    scale: () => posizionePallino().height / altezzaLogo,
                });
                timeline.call(riempi).set(simbolo, { opacity: 0 }).to({}, { duration: durata * .75 });
            }
        }
        await new Promise((resolve) => timeline.eventCallback('onComplete', resolve).play());
        if (ruota && vivo()) {
            // la ruota si allontana fino alla panoramica; la scheda sfuma mentre torna l'etichetta dell'articolo
            ruota.esci();
            await gsap.to(scena, { opacity: 0, duration: durata / 2, ease });
        }
    } finally {
        scena.hidden = true;
        gsap.set(scena, { clearProps: 'opacity' });
        tondo.classList.remove('assegna-articolo', 'ruota-assegnazione', 'ruota-visibile');
        voci.style.opacity = '';
        timeline.revert();
        tratti.forEach((tratto, i) => {
            if (formaIniziale[i]) tratto.setAttribute('d', formaIniziale[i]);
            else tratto.removeAttribute('d');
        });
        voci.replaceChildren();
        annuncio.textContent = '';
    }
}
