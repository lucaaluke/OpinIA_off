// Dalla conferma al grafico. Tutti i tempi della sequenza sono in millisecondi.
export const TEMPI = {
    contrazione: 1200, dissolvenzaFrase: 950,
    riapertura: 1000, accelerazione: 7000,
    messaggi: {
        primoRitardo: 0, comparsa: 480, uscita: 260,
        intervalloMinimo: 550, letturaFinale: 1400, dissolvenzaFinale: 400
    },
    tensione: 600, collasso: 1200, rivelazione: 3000,
    // Quote della durata della rispettiva fase, da 0 a 1.
    passaggioPallino: .66,
    ingresso: {
        punti: .03, sfalsamento: .53, durata: .38,
        cornice: .16, aloni: .31, tempo: .41, centro: .66, durataCentro: .34,
        seta: .35, durataSeta: .65
    }
};
export const EASING = {
    contrazione: t => 1 - (1 - t) ** 3,
    riapertura: t => t * t * (2 - t),
    espansione: t => 1 - (1 - t) ** 2,
    // Intervalli sempre più brevi tra messaggi successivi.
    cadenza: t => t * (1.60 - .60 * t),
    dissolvenza: t => t * t * (3 - 2 * t),
    respiro: t => Math.sin(Math.PI * t) ** 2,
    collasso: t => 1 - (1 - Math.expm1(2.2 * t) / Math.expm1(2.2)) ** 2,
    spirale: t => t * (.45 + .55 * t),
    assorbimento: t => t * t,
    rivelazione: t => t < .5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2
};

// Nello shader l'apertura 1 corrisponde al 60% del raggio. Al culmine
// il bianco arriva all'86%, poi sfuma nel lembo di seta ancora visibile.
const LUCE = { minima: .26, lettura: .66, massima: 1.43, respiro: .018 };
const DIAMETRO_PALLINO = .055; // rispetto al diametro del disco, prima dell'allontanamento
const frazione = (t, durata) => durata > 0 ? Math.min(1, Math.max(0, t / durata)) : Number(t >= 0);
const tra = (a, b, t) => a + (b - a) * t;
const sfuma = (t, inizio, durata) => EASING.dissolvenza(frazione(t - inizio, durata));

// I messaggi arrivano dal server in più letture dello stesso elenco.
// I nodi in uscita e in ingresso condividono la stessa cella della griglia.
function messaggi(contenitore, riduci) {
    const elenco = [], visti = new Set();
    const tempi = TEMPI.messaggi;
    let indice = 0, ultimo = -Infinity, intervallo = Infinity;
    let corrente = null, uscente = null;
    function aggiungi({ testo, nota }) {
        if (!testo || visti.has(testo)) return;
        visti.add(testo);
        elenco.push({ testo, nota });
    }
    function mostra(voce) {
        uscente?.remove();
        uscente = corrente;
        uscente?.setAttribute('aria-hidden', 'true');
        corrente = document.createElement('span');
        corrente.className = 'elabora-tappa';
        corrente.textContent = voce.testo;
        if (voce.nota) {
            const nota = document.createElement('span');
            nota.className = 'elabora-tappa-nota';
            nota.textContent = voce.nota;
            corrente.append(nota);
        }
        contenitore.append(corrente);
    }
    function prossima(durata, completo) {
        if (!indice) return tempi.primoRitardo;
        // Il numero di tappe può aumentare durante la lettura. Ridistribuiamo
        // solo il tempo rimasto, senza allungare l'intervallo appena trascorso.
        const n = completo ? elenco.length : Math.max(5, elenco.length);
        const da = EASING.cadenza((indice - 1) / (n - 1));
        const a = EASING.cadenza(indice / (n - 1));
        const resta = Math.max(0, durata - tempi.letturaFinale - ultimo);
        const attesa = da < 1 ? resta * (a - da) / (1 - da) : 0;
        return ultimo + Math.max(tempi.intervalloMinimo, Math.min(intervallo, attesa));
    }
    function passo(t, durata, completo) {
        if (indice < elenco.length && t >= prossima(durata, completo)) {
            mostra(elenco[indice++]);
            intervallo = t - ultimo;
            ultimo = t;
        }
        if (corrente) corrente.style.opacity = riduci ? 1 : sfuma(t, ultimo, tempi.comparsa);
        if (uscente) {
            uscente.style.opacity = riduci ? 0 : 1 - sfuma(t, ultimo, tempi.uscita);
            if (riduci || t - ultimo >= tempi.uscita) {
                uscente.remove();
                uscente = null;
            }
        }
        if (!completo || indice < elenco.length) return false;
        const fine = Math.max(durata, ultimo + tempi.letturaFinale);
        // L'ultima dissolvenza parte solo quando sono pronti anche i dati del turno.
        return t >= fine - (riduci ? 0 : tempi.dissolvenzaFinale);
    }
    return { aggiungi, passo };
}

// Il pallino è già quello del grafico. Si inquadra il suo centro, poi si
// allontana la vista scoprendo per primi i raggi vicini all'articolo scelto.
function preparaRivelazione(tondo, pallino) {
    const vista = tondo.querySelector('#tondoVista');
    const centro = tondo.querySelector('#panoCentro');
    const disco = vista.getBoundingClientRect();
    const punto = pallino?.getBoundingClientRect();
    const diametro = punto?.width / disco.width || .05;
    const dx = punto ? (disco.left + disco.width / 2 - punto.left - punto.width / 2) / disco.width : 0;
    const dy = punto ? (disco.top + disco.height / 2 - punto.top - punto.height / 2) / disco.height : 0;
    const zoom = Math.min(3, DIAMETRO_PALLINO / diametro);
    const scalaPallino = DIAMETRO_PALLINO / (diametro * zoom);
    const raggi = Array.from(vista.querySelectorAll('.spicchio'));
    const scelto = pallino?.closest('.spicchio');
    const origine = Math.max(0, raggi.indexOf(scelto));
    const orari = TEMPI.ingresso;
    const elementi = [];
    function ingresso(nodo, ritardo, durata = orari.durata) {
        if (nodo) elementi.push({ nodo, ritardo, durata });
    }
    raggi.forEach((raggio, i) => {
        const distanza = Math.abs(i - origine);
        const ordine = Math.min(distanza, raggi.length - distanza) / (raggi.length / 2);
        const ritardo = orari.punti + ordine * orari.sfalsamento;
        if (raggio !== scelto) ingresso(raggio, ritardo);
        else {
            for (const nodo of raggio.querySelectorAll('.pano-opinione, .pano-numero')) {
                if (nodo !== pallino) ingresso(nodo, ritardo);
            }
        }
    });
    ingresso(vista.querySelector('.pano-cornice'), orari.cornice);
    ingresso(vista.querySelector('.pano-aloni'), orari.aloni);
    ingresso(vista.querySelector('.pano-tempo'), orari.tempo);
    ingresso(centro, orari.centro, orari.durataCentro);
    function disegna(t) {
        const p = EASING.rivelazione(t);
        const scala = tra(zoom, 1, p);
        // Compensiamo lo zoom per portare il punto dal centro alla posizione finale
        // senza oltrepassarla, anche per i punti più piccoli.
        const spostamento = 100 * (scala - p);
        vista.style.transform = 'translate(' + dx * spostamento + '%, ' + dy * spostamento + '%) scale(' + scala + ')';
        if (pallino) pallino.style.transform = 'scale(' + tra(scalaPallino, 1, p) + ')';
        for (const { nodo, ritardo, durata } of elementi) nodo.style.opacity = sfuma(t, ritardo, durata);
    }
    disegna(0);
    return {
        disegna,
        formaPallino(p) {
            if (!pallino) return;
            pallino.style.transform = 'scale(' + scalaPallino * p + ')';
            pallino.style.opacity = p;
        },
        ripristina() {
            vista.style.transform = '';
            if (pallino) pallino.style.transform = pallino.style.opacity = '';
            for (const { nodo } of elementi) nodo.style.opacity = '';
        }
    };
}

export function creaRagionamento(tondo, tessuto, riduci) {
    const tela = tondo.querySelector('#tessuto');
    const frase = tondo.querySelector('#tondoFrase');
    const testo = tondo.querySelector('#tondoElabora');
    const coda = messaggi(testo, riduci);
    const iniziale = tessuto?.apertura ?? 1;
    const luce = { apertura: iniziale, stoffa: 0, moto: 1 };
    const disco = tondo.getBoundingClientRect();
    const prima = frase.getBoundingClientRect();
    const scroll = frase.scrollTop;
    let richiesta = 0, annullato = false, sblocca, pronto = false, grafico;

    function fase(nome) {
        if (tondo.dataset.ragionamento !== nome) tondo.dataset.ragionamento = nome;
    }
    function illumina(apertura, stoffa, moto) {
        Object.assign(luce, { apertura, stoffa, moto });
        if (!tessuto) tela.style.setProperty('--bagliore', (apertura * 60) + '%');
    }
    // Un solo orologio. L'uscita anticipata risolve anche l'attesa in corso.
    function scorri(passo) {
        if (annullato) return Promise.resolve(false);
        return new Promise(resolve => {
            sblocca = resolve;
            const inizio = performance.now();
            function frame(ora) {
                if (passo(Math.max(0, ora - inizio))) resolve(true);
                else richiesta = requestAnimationFrame(frame);
            }
            frame(inizio);
        });
    }

    function inizia() {
        testo.replaceChildren();
        fase('contrazione');
        if (!tessuto) tondo.classList.add('senza-seta');
        if (prima.height && disco.height) {
            frase.style.top = (prima.top - disco.top) / disco.height * 100 + '%';
            frase.style.height = prima.height / disco.height * 100 + '%';
            frase.scrollTop = scroll;
        }
        tessuto?.guidaLuce(riduci ? { apertura: 1, stoffa: 0, moto: 0 } : luce);
        const durata = TEMPI.riapertura + TEMPI.accelerazione;
        return scorri(ms => {
            const t = ms - TEMPI.contrazione;
            if (riduci) {
                frase.style.opacity = 0;
                fase('lettura');
                return coda.passo(ms, 0, pronto);
            }
            frase.style.opacity = 1 - sfuma(ms, 0, TEMPI.dissolvenzaFrase);
            if (t < 0) {
                const p = EASING.contrazione(frazione(ms, TEMPI.contrazione));
                illumina(tra(iniziale, LUCE.minima, p), p, 1);
                return false;
            }
            const letti = coda.passo(t, durata, pronto);
            if (t < TEMPI.riapertura) {
                fase('riapertura');
                const p = EASING.riapertura(frazione(t, TEMPI.riapertura));
                illumina(tra(LUCE.minima, LUCE.lettura, p), 1, 1);
            } else {
                fase('accelerazione');
                const espansione = TEMPI.accelerazione - TEMPI.messaggi.dissolvenzaFinale;
                const p = EASING.espansione(frazione(t - TEMPI.riapertura, espansione));
                illumina(tra(LUCE.lettura, LUCE.massima, p), 1, 1 - p);
            }
            return letti;
        });
    }

    function sfumaLettura() {
        if (riduci) return;
        const continua = tondo.querySelector('#btnContinua');
        return scorri(ms => {
            const p = sfuma(ms, 0, TEMPI.messaggi.dissolvenzaFinale);
            testo.style.opacity = 1 - p;
            if (!continua.hidden) continua.style.opacity = 1 - p;
            return p === 1;
        });
    }

    async function rivela(pallino, scalaDisco) {
        if (riduci || annullato) return;
        grafico = preparaRivelazione(tondo, pallino);
        grafico.formaPallino(0);
        const durata = TEMPI.tensione + TEMPI.collasso;
        const completata = await scorri(ms => {
            const t = ms - TEMPI.tensione;
            if (t < 0) {
                fase('tensione');
                const respiro = EASING.respiro(frazione(ms, TEMPI.tensione));
                illumina(LUCE.massima + LUCE.respiro * respiro, 1, 0);
            } else {
                fase('collasso');
                const u = frazione(t, TEMPI.collasso);
                const p = EASING.collasso(u);
                const giro = EASING.spirale(u);
                const scambio = sfuma(u, TEMPI.passaggioPallino, 1 - TEMPI.passaggioPallino);
                illumina(LUCE.massima * (1 - p), 1, p);
                // La tela resta ferma. Lo shader richiama la stoffa fino al bordo
                // del punto SVG, che nasce al centro mentre arrivano gli ultimi lembi.
                luce.risucchio = p;
                luce.giro = giro;
                luce.nucleo = DIAMETRO_PALLINO;
                if (!tessuto) {
                    tela.style.transform = 'rotate(' + giro + 'turn) scale(' + tra(1, DIAMETRO_PALLINO, p) + ')';
                    tela.style.setProperty('--orlo-raccolta', (100 - 18 * p) + '%');
                }
                tela.style.opacity = 1 - EASING.assorbimento(scambio);
                grafico.formaPallino(scambio);
            }
            return ms >= durata;
        });
        if (!completata) return;
        fase('rivelazione');
        tessuto?.guidaLuce(null);
        tela.style.transform = '';
        tela.style.removeProperty('--bagliore');
        tondo.classList.remove('senza-seta');
        await scorri(ms => {
            const t = frazione(ms, TEMPI.rivelazione);
            grafico.disegna(t);
            tondo.style.transform = 'scale(' + tra(scalaDisco, 1, EASING.rivelazione(t)) + ')';
            tela.style.opacity = sfuma(t, TEMPI.ingresso.seta, TEMPI.ingresso.durataSeta);
            return t === 1;
        });
    }

    function chiudi() {
        annullato = true;
        cancelAnimationFrame(richiesta);
        sblocca?.(false);
        grafico?.ripristina();
        tessuto?.guidaLuce(null);
        frase.style.top = frase.style.height = frase.style.opacity = '';
        tondo.querySelector('#btnContinua').style.opacity = '';
        testo.style.opacity = tela.style.transform = tela.style.opacity = tondo.style.transform = '';
        tela.style.removeProperty('--bagliore');
        tela.style.removeProperty('--orlo-raccolta');
        tondo.classList.remove('senza-seta');
        delete tondo.dataset.ragionamento;
        testo.replaceChildren();
    }
    return { inizia, aggiungi: coda.aggiungi, completa() { pronto = true; }, sfumaLettura, rivela, chiudi };
}
