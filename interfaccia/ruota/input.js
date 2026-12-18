// Il primo passo richiede poco movimento. Tenendo il gesto si può continuare a scorrere
// senza sollevare le dita. Una piccola coda in decelerazione non trascina altri articoli.
export function creaFiltroScroll(step, soglia = 20, quiete = 90) {
    let ultimo = -Infinity, ultimoPasso = -Infinity, verso = 0, somma = 0, picco = 0;
    return (delta, ora, bloccato = false) => {
        if (!delta || !Number.isFinite(delta)) return;
        const intervallo = ora - ultimo;
        ultimo = ora;
        if (intervallo >= quiete || verso !== Math.sign(delta)) {
            verso = Math.sign(delta);
            ultimoPasso = -Infinity;
            somma = picco = 0;
        }
        const ampiezza = Math.abs(delta);
        picco = Math.max(ampiezza, picco * Math.exp(-intervallo / 300));
        const primo = ultimoPasso === -Infinity;
        if (bloccato || (!primo && ampiezza < picco * .5)) {
            somma = 0;
            return;
        }
        somma += ampiezza;
        // Impulsi distanziati della rotella, oppure tanti piccoli delta ravvicinati del trackpad.
        const rotella = intervallo >= 35 && ampiezza >= soglia;
        if (!primo && !rotella && ora - ultimoPasso < 70) return;
        if (somma < (primo || rotella ? soglia : 48)) return;
        somma = 0;
        ultimoPasso = ora;
        step(verso);
    };
}

export function collegaInput(ruota, disco) {
    const scorri = creaFiltroScroll(ruota.step);
    window.addEventListener('wheel', e => {
        if (!ruota.attiva || e.ctrlKey || e.metaKey) return;
        if (!ruota.dettaglio || ruota.bloccata) e.preventDefault();
        const unita = e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? innerHeight : 1;
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        scorri(delta * unita, e.timeStamp, ruota.dettaglio);
    }, { passive: false });
    disco.addEventListener('click', e => {
        if (ruota.attiva && !e.target.closest('button')) ruota.confirm();
    });
    document.addEventListener('keydown', e => {
        if (!ruota.attiva || e.altKey || e.ctrlKey || e.metaKey || e.target.closest('button, input, textarea')) return;
        if (e.key === 'Enter' && !e.repeat) ruota.confirm();
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            ruota.step(e.key === 'ArrowRight' ? 1 : -1);
        }
    });
}
