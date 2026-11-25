/* OpinIA — logica dell'interfaccia
 * Fasi: panoramica -> ascolto -> trascrizione -> conferma -> analisi -> concetti -> esito -> panoramica
 *       panoramica <-> dettaglio (clic su un organismo, sul registro o sugli articoli più discussi)
 * Le rotte del server sono le stesse di sempre: /trascrivi, /analizza, /dati, /provvedimento/<codice>, /provvedimenti,
 * /test_td, /azzera, più /articoli (titolo e argomento breve di ogni articolo).
 */
(function () {
    'use strict';

    const $ = (id) => document.getElementById(id);
    const DURATA_MAX_SECONDI = 60;     // una registrazione si ferma da sola dopo un minuto
    const SECONDI_ESITO = 15;          // i due articoli restano tanto, poi si passa alla panoramica
    const SECONDI_AVVISO = 7;
    const SECONDI_INATTIVITA = 75;     // la panoramica e il dettaglio, se nessuno li tocca, tornano all'inizio
    const INTERVALLO_DATI_MS = 3000;
    const INTERVALLO_TURNO_MS = 3000;
    const MAX_VOCI_FLUSSO = 240;
    const COLORI = [['#4e73f5', '#ffffff'], ['#ffdde2', '#19214a'], ['#dfc2f2', '#19214a'], ['#8b89e8', '#ffffff']];
    const riduci = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (riduci) Organismi.CONFIG.MOTO = 0;

    const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
    const limita = (x, a, b) => Math.min(b, Math.max(a, x));
    const due = (n) => String(n).padStart(2, '0');
    const normalizza = (t) => String(t || '').replace(/\s+/g, ' ').trim();

    // ==================================================================== fasi
    const GRUPPI = {
        inizio: 'inizio', panoramica: 'riposo', ascolto: 'voce', trascrizione: 'voce', conferma: 'voce', avviso: 'voce',
        analisi: 'lettura', concetti: 'lettura', esito: 'esito', dettaglio: 'dettaglio'
    };
    const TESTI_CERCHIO = {
        inizio: ['INIZIA A', 'PARLARE'], panoramica: ['INIZIA A', 'PARLARE'], ascolto: ['TOCCA PER', 'FINIRE'], trascrizione: ['TRASCRIVO'],
        conferma: ['È GIUSTO?'], avviso: ['RIPROVA'], analisi: [''], concetti: [''], esito: ['PARLA', 'ANCORA'], dettaglio: ['INIZIA A', 'PARLARE']
    };
    let fase = 'inizio';
    let timerFase = 0;
    let sequenza = 0;                  // annulla le animazioni di un percorso interrotto

    function impostaFase(nuova) {
        fase = nuova;
        document.body.dataset.fase = nuova;
        document.body.dataset.gruppo = GRUPPI[nuova];
        clearTimeout(timerFase);
        const testo = $('cerchioTesto');
        testo.replaceChildren();
        TESTI_CERCHIO[nuova].forEach((riga, i) => { if (i) testo.appendChild(document.createElement('br')); testo.appendChild(document.createTextNode(riga)); });
        $('cerchio').setAttribute('aria-label', nuova === 'ascolto' ? 'Termina la registrazione' : (nuova === 'avviso' ? 'Riprova a registrare' : 'Inizia a parlare'));
        $('dettaglio').setAttribute('aria-hidden', nuova === 'dettaglio' ? 'false' : 'true');
        if (nuova !== 'panoramica') chiudiRegistro();
        if (nuova === 'inizio') { impostaGruppo(-1); pulisciTondo(); mostraRiposo(); }
    }
    function impostaGruppo(i) {
        gruppoAperto = i;
        document.body.dataset.livello = i >= 0 ? 'articoli' : 'gruppi';
        const g = gruppi[i];
        if (g) $('sezioneNome').textContent = g.nome.toUpperCase() + '  ·  ARTT. ' + g.da + '–' + g.a;
    }
    function chiudiRegistro() {
        document.body.classList.remove('registro-aperto');
        $('btnRegistro').setAttribute('aria-expanded', 'false');
    }

    // ==================================================================== dati
    let organismi = [], perChiave = {}, articoli = {};
    let ultimoIdLetto = 0, primaLettura = true, generazione = 0, ultimoItem = null;
    let focus = null;                  // organismo protagonista (concetti, esito, dettaglio)
    let attesa = null;                 // l'opinione appena confermata: la sua cellula aspetta i concetti
    let layoutSporco = true, unita = 40;
    // primo livello della panoramica: i 5 gruppi della Costituzione, ciascuno come un grande organismo
    // in cui ogni cellula è un suo articolo; entrando in un gruppo si vedono i suoi articoli
    const MACRO = [
        { nome: 'Principi fondamentali', da: 1, a: 12 },
        { nome: 'Rapporti civili', da: 13, a: 28 },
        { nome: 'Rapporti etico-sociali', da: 29, a: 34 },
        { nome: 'Rapporti economici', da: 35, a: 47 },
        { nome: 'Rapporti politici', da: 48, a: 54 }
    ];
    let gruppi = [], gruppoAperto = -1;
    const TONDO = true;
    const DISEGNA_ORGANISMI = false;   // la panoramica a bolle non fa più parte dell'esperienza: il grafico è la visualizzazione finale                // la fase della voce si svolge nel tondo: l'organismo non compare accanto all'esito

    const chiaveDi = (item) => String(item.articolo || '').trim().toUpperCase();
    const codiceDi = (articolo) => String(articolo || '').replace(/^art\.?\s*/i, '').trim().toLowerCase();
    function chiaveConcetto(testo) {
        const parole = String(testo || '').toLowerCase().match(/[a-zà-ÿ]+/g) || [];
        return parole.map((p) => (p.length > 4 && 'aeioàèéìòù'.indexOf(p[p.length - 1]) >= 0) ? p.slice(0, -1) : p).join(' ');
    }
    function etichettaDi(item, i) {
        const et = Array.isArray(item.etichette) ? item.etichette[i] : null;
        return et ? String(et) : String((item.concetti || [])[i] || '');
    }
    function nomeArticolo(org) { return String(org.articolo).toUpperCase() + (org.nuovo ? ' · NUOVO' : ''); }
    function infoArticolo(org) { return articoli[String(parseInt(org.codice, 10))] || null; }

    function creaOrganismo(item, silenzioso) {
        const chiave = chiaveDi(item);
        const org = {
            chiave: chiave, codice: codiceDi(item.articolo), articolo: item.articolo, titolo: item.titolo_articolo || '',
            nuovo: !!item.nuovo_diritto, tema: item.tema || '', seme: Organismi.hash(chiave),
            opinioni: [], celle: [], concetti: {}, voci: [], ultimo: 0,
            x: NaN, y: NaN, R: 0, presenza: 0, hover: 0, crescita: silenzioso ? 1 : 0,
            lx: NaN, ly: NaN, lR: 0, ox: NaN, oy: NaN,
            provvedimento: null, provvStato: '', provvErrore: ''
        };
        org.fase0 = Organismi.caso(org.seme, 9) * Math.PI * 2;
        const num = document.createElement('div');
        num.className = 'num';
        const parti = org.codice.toUpperCase().split('-');
        const art = document.createElement('span');
        art.className = 'num-art';
        art.textContent = 'ART.';
        num.appendChild(art);
        num.appendChild(document.createTextNode(parti[0]));
        if (parti[1]) { const s = document.createElement('small'); s.textContent = parti[1]; num.appendChild(s); }
        num.style.opacity = '0';
        $('etichette').appendChild(num);
        org.num = num;
        organismi.push(org);
        perChiave[chiave] = org;
        return org;
    }

    function creaGruppi() {
        gruppi = MACRO.map((m, i) => {
            const g = {
                gruppo: true, indice: i, nome: m.nome, da: m.da, a: m.a, seme: Organismi.hash('gruppo|' + m.nome),
                opinioni: [], celle: [], cellePer: {}, articoli: [], totale: 0,
                x: NaN, y: NaN, R: 0, presenza: 0, hover: 0, crescita: 1, lx: NaN, ly: NaN, lR: 0, ox: NaN, oy: NaN
            };
            g.fase0 = Organismi.caso(g.seme, 9) * Math.PI * 2;
            const et = document.createElement('div');
            et.className = 'gruppo-et';
            et.innerHTML = '<p class="gruppo-nome"></p><p class="gruppo-art"></p><p class="gruppo-conta"></p>';
            et.querySelector('.gruppo-nome').textContent = m.nome.toUpperCase();
            et.querySelector('.gruppo-art').textContent = 'ARTT. ' + m.da + '–' + m.a;
            et.style.opacity = '0';
            $('etichette').appendChild(et);
            g.et = et;
            return g;
        });
    }
    function gruppoDi(org) { return gruppi[nucleoDi(org)]; }
    // una cellula per articolo con opinioni; la cellula è più grande se l'articolo ha più opinioni
    function aggiornaGruppi(silenzioso) {
        const ora = performance.now();
        for (const g of gruppi) { g.articoli = []; g.totale = 0; }
        for (const org of organismi) {
            const g = gruppoDi(org);
            if (!g) continue;
            g.articoli.push(org);
            g.totale += org.opinioni.length;
            let cella = g.cellePer[org.chiave];
            if (!cella) {
                cella = Organismi.aggiungiCella(g, { id: org.chiave, testo: org.chiave, lunghezza: 10 }, silenzioso ? 'ferma' : 'arrivo', ora);
                g.cellePer[org.chiave] = cella;
            } else if (cella.massa !== org.opinioni.length && !silenzioso) {
                cella.luceT0 = ora;                       // l'articolo ha ricevuto un'opinione: la sua cellula si accende
            }
            cella.massa = Math.max(1, org.opinioni.length);
        }
        for (const g of gruppi) {
            g.opinioni = g.articoli;
            const n = g.articoli.length, t = g.totale;
            g.et.querySelector('.gruppo-conta').textContent = n
                ? t + (t === 1 ? ' OPINIONE' : ' OPINIONI') + ' · ' + n + (n === 1 ? ' ARTICOLO' : ' ARTICOLI')
                : 'ANCORA NESSUNA OPINIONE';
            g.et.classList.toggle('vuoto', !n);
        }
    }

    function registraConcetti(item, org) {
        const viste = {};
        (item.concetti || []).forEach((_, i) => {
            const etichetta = etichettaDi(item, i);
            const k = chiaveConcetto(etichetta);
            if (!k || viste[k]) return;
            viste[k] = true;
            if (!org.concetti[k]) org.concetti[k] = { testo: etichetta.toLowerCase(), n: 0 };
            org.concetti[k].n++;
        });
    }

    function integra(item, silenzioso) {
        const chiave = chiaveDi(item);
        if (!chiave) return;
        const org = perChiave[chiave] || creaOrganismo(item, silenzioso);
        const genesi = org.opinioni.length === 0;
        org.opinioni.push(item);
        org.ultimo = Number(item.id) || 0;
        registraConcetti(item, org);
        const mia = !!(attesa && !attesa.cella && normalizza(item.testo) === normalizza(attesa.testo));
        const cella = Organismi.aggiungiCella(org, item, mia ? 'attesa' : (silenzioso ? 'ferma' : 'arrivo'), performance.now());
        if (mia) { attesa.cella = cella; attesa.org = org; }
        aggiungiAlFlusso(item, org, genesi, silenzioso);
        aggiornaGruppi(silenzioso);
        ultimoItem = item;
        layoutSporco = true;
    }

    // letture di /dati in fila: una lettura richiesta dopo un invio vede sicuramente la nuova opinione
    let catena = Promise.resolve(), inCoda = 0;
    function controllaNuoviDati(forza) {
        if (!forza && inCoda > 1) return catena;
        inCoda++;
        catena = catena.then(leggiDati).catch(() => {}).then(() => { inCoda--; });
        return catena;
    }
    async function leggiDati() {
        const gen = generazione;
        const res = await fetch('/dati', { cache: 'no-store' });
        const dati = await res.json();
        if (!Array.isArray(dati) || gen !== generazione) return;
        if (dati.length < ultimoIdLetto) azzeraVisualizzazione();       // il server è ripartito o è stato azzerato
        if (dati.length > ultimoIdLetto) {
            const prima = primaLettura;
            for (let i = ultimoIdLetto; i < dati.length; i++) {
                const silenzioso = primaLettura || document.hidden || (dati.length - i) > 6;
                try { integra(dati[i], silenzioso); } catch (e) { console.error('Opinione non integrata:', e); }
            }
            ultimoIdLetto = dati.length;
            aggiornaStatistiche();
            aggiornaDiscussi();
            aggiornaUltima();
            if (prima) recuperaProvvedimenti();
            if (fase === 'dettaglio' && focus) riempiDettaglio(focus);
        }
        primaLettura = false;
    }

    function azzeraVisualizzazione() {
        generazione++;
        for (const org of organismi) org.num.remove();
        organismi = []; perChiave = {};
        for (const g of gruppi) { g.celle = []; g.cellePer = {}; g.extra = 0; g.articoli = []; g.opinioni = []; g.totale = 0; g.ox = NaN; g.oy = NaN; }
        aggiornaGruppi(true);
        impostaGruppo(-1);
        focus = null; attesa = null; ultimoItem = null;
        ultimoIdLetto = 0; primaLettura = true;
        $('flusso').replaceChildren();
        if (fase === 'dettaglio' || fase === 'esito' || fase === 'concetti') impostaFase('inizio');
        aggiornaStatistiche(); aggiornaDiscussi(); aggiornaUltima();
        layoutSporco = true;
    }

    // ==================================================================== testi con i concetti in evidenza
    function trovaParola(basso, ago) {
        const lettera = /[\p{L}\p{N}]/u;
        for (let da = basso.indexOf(ago); da >= 0; da = basso.indexOf(ago, da + 1)) {
            const prima = da > 0 ? basso[da - 1] : ' ', dopo = basso[da + ago.length] || ' ';
            if (!lettera.test(prima) && !lettera.test(dopo)) return da;
        }
        return -1;
    }
    // solo nodi di testo, mai HTML: il testo viene da chi ha parlato
    function scriviConEvidenze(contenitore, testo, item, apri, chiudi) {
        contenitore.replaceChildren();
        testo = String(testo || '');
        const basso = testo.toLowerCase();
        const tratti = [];
        const concetti = (item && Array.isArray(item.concetti)) ? item.concetti : [];
        concetti.forEach((c, i) => {
            const ago = String(c || '').toLowerCase();
            if (ago.length < 2) return;
            const da = trovaParola(basso, ago);
            if (da >= 0) tratti.push({ da: da, a: da + ago.length, colore: i % COLORI.length });
        });
        tratti.sort((p, q) => p.da - q.da);
        if (apri) contenitore.appendChild(document.createTextNode(apri));
        let cursore = 0;
        for (const t of tratti) {
            if (t.da < cursore) continue;
            if (t.da > cursore) contenitore.appendChild(document.createTextNode(testo.slice(cursore, t.da)));
            const segno = document.createElement('span');
            segno.className = 'ck';
            segno.dataset.colore = String(t.colore);
            segno.textContent = testo.slice(t.da, t.a);
            contenitore.appendChild(segno);
            cursore = t.a;
        }
        if (cursore < testo.length) contenitore.appendChild(document.createTextNode(testo.slice(cursore)));
        if (chiudi) contenitore.appendChild(document.createTextNode(chiudi));
    }
    function dimensionePerLunghezza(testo, misure) {
        const n = String(testo || '').length;
        for (const [fino, px] of misure) if (n < fino) return px;
        return misure[misure.length - 1][1];
    }

    // ==================================================================== registro
    function testoModifica(org) {
        const p = org.provvedimento;
        return p ? '→ ' + (p.titolo || p.sintesi || '') : '';
    }
    function aggiungiAlFlusso(item, org, genesi, silenzioso) {
        const li = document.createElement('li');
        if (!silenzioso) li.className = 'nuova';
        const b = document.createElement('button');
        b.type = 'button';
        const num = document.createElement('span');
        num.className = 'reg-num';
        num.textContent = org.codice.toUpperCase().split('-')[0];
        if (org.nuovo) { const s = document.createElement('small'); s.textContent = org.codice.split('-')[1] ? org.codice.split('-')[1].toUpperCase() + ' · NUOVO' : 'NUOVO'; num.appendChild(s); }
        const meta = document.createElement('span');
        meta.className = 'reg-meta';
        const tag = document.createElement('span');
        tag.className = 'reg-tag' + (genesi ? ' genesi' : '');
        tag.textContent = genesi ? 'GENESI' : 'AGGREGAZIONE';
        const ora = document.createElement('span');
        ora.textContent = String(item.orario || '').slice(0, 5);
        meta.append(tag, ora);
        const testo = document.createElement('p');
        testo.className = 'reg-testo';
        scriviConEvidenze(testo, item.testo, item, '“', '”');
        const mod = document.createElement('p');
        mod.className = 'reg-modifica';
        mod.textContent = testoModifica(org);
        b.append(num, meta, testo, mod);
        b.setAttribute('aria-label', nomeArticolo(org) + ', ' + (genesi ? 'genesi' : 'aggregazione') + ': apri il dettaglio');
        b.addEventListener('click', () => apriDettaglio(org));
        li.appendChild(b);
        const lista = $('flusso');
        lista.insertBefore(li, lista.firstChild);
        org.voci.push(mod);
        while (lista.children.length > MAX_VOCI_FLUSSO) lista.lastChild.remove();
    }
    function aggiornaModificheVoci(org) {
        const t = testoModifica(org);
        org.voci = org.voci.filter((m) => m.isConnected);
        for (const m of org.voci) if (m.textContent !== t) m.textContent = t;
    }
    function descrizioneOrganismo(org) {
        if (org.provvedimento) return org.provvedimento.titolo || org.provvedimento.sintesi;
        const top = Object.values(org.concetti).sort((a, b) => b.n - a.n).slice(0, 4).map((c) => c.testo);
        return top.length ? top.join(', ') : (org.titolo || '');
    }
    function aggiornaDiscussi() {
        const lista = $('discussi');
        lista.replaceChildren();
        const ordinati = organismi.slice().sort((a, b) => b.opinioni.length - a.opinioni.length || b.ultimo - a.ultimo).slice(0, 5);
        if (!ordinati.length) {
            const li = document.createElement('li');
            li.className = 'registro-vuoto';
            li.textContent = 'Nessun articolo ancora: la prima opinione aprirà il registro.';
            lista.appendChild(li);
            return;
        }
        ordinati.forEach((org, i) => {
            const li = document.createElement('li');
            const b = document.createElement('button');
            b.type = 'button';
            const pos = document.createElement('span'); pos.className = 'disc-pos'; pos.textContent = '.' + due(i + 1);
            const nome = document.createElement('span'); nome.className = 'disc-nome'; nome.textContent = nomeArticolo(org) + ' — ' + org.titolo;
            const n = document.createElement('span'); n.className = 'disc-n'; n.textContent = due(org.opinioni.length);
            const desc = document.createElement('span'); desc.className = 'disc-desc'; desc.textContent = descrizioneOrganismo(org);
            b.append(pos, nome, n, desc);
            b.addEventListener('click', () => apriDettaglio(org));
            li.appendChild(b);
            lista.appendChild(li);
        });
    }
    function aggiornaUltima() {
        const sezione = $('ultima');
        sezione.classList.toggle('vuota', !ultimoItem);
        if (!ultimoItem) return;
        $('ultimaOra').textContent = String(ultimoItem.orario || '').slice(0, 5);
        scriviConEvidenze($('ultimaTesto'), ultimoItem.testo, ultimoItem, '“', '”');
        const org = perChiave[chiaveDi(ultimoItem)];
        $('ultimaArtTesto').textContent = (org ? nomeArticolo(org) : String(ultimoItem.articolo).toUpperCase()) + ' — ' + String(ultimoItem.titolo_articolo || '').toUpperCase();
    }
    function aggiornaStatistiche() {
        $('statOrganismi').textContent = due(organismi.length);
        $('statOpinioni').textContent = String(ultimoIdLetto).padStart(3, '0');
        $('regConta').textContent = due(ultimoIdLetto);
        document.body.classList.toggle('con-materia', organismi.length > 0);
    }

    // ==================================================================== modifiche (provvedimenti)
    async function recuperaProvvedimenti() {
        const gen = generazione;
        try {
            const res = await fetch('/provvedimenti', { cache: 'no-store' });
            const tutti = await res.json();
            if (gen !== generazione || !tutti) return;
            for (const org of organismi) {
                const p = tutti[org.codice];
                if (p && !org.provvedimento) { org.provvedimento = p; aggiornaModificheVoci(org); }
            }
            aggiornaDiscussi();
        } catch (e) {}
    }
    async function richiediProvvedimento(org) {
        if (!org || org.provvStato === 'attesa') return;
        if (org.provvedimento && org.provvedimento.basato_su >= org.opinioni.length) return;     // già aggiornata
        const gen = generazione;
        org.provvStato = 'attesa';
        org.provvErrore = '';
        dopoProvvedimento(org);
        let esito = null, errore = 'SERVIZIO NON RAGGIUNGIBILE';
        try {
            const res = await fetch('/provvedimento/' + encodeURIComponent(org.codice), { method: 'POST' });
            const dati = await res.json();
            if (res.ok) esito = dati; else if (dati && dati.errore) errore = String(dati.errore).toUpperCase();
        } catch (e) {}
        if (gen !== generazione) return;              // nel frattempo l'archivio è stato azzerato
        if (esito) { org.provvedimento = esito; org.provvStato = ''; }
        else { org.provvStato = 'errore'; org.provvErrore = errore; }
        dopoProvvedimento(org);
    }
    function dopoProvvedimento(org) {
        aggiornaModificheVoci(org);
        aggiornaDiscussi();
        if (fase === 'dettaglio' && focus === org) riempiDettaglio(org);
        aggiornaTestoCavita();
    }

    // ==================================================================== composizione
    function calcolaArea() {
        const W = window.innerWidth, H = window.innerHeight;
        const testata = $('testata').getBoundingClientRect();
        if (W <= 640) return { x0: 12, x1: W - 12, y0: testata.bottom + 16, y1: H - 150 };
        // panoramica minimale: gli organismi hanno tutto lo schermo, tranne la fascia del cerchio in basso
        return { x0: 48, x1: W - 48, y0: Math.max(80, testata.bottom + 20), y1: H - 150 };
    }
    function ingombro(org) {
        const n = org.opinioni.length;
        return Organismi.raggioPerOpinioni(n) * Organismi.estensione(n) + 0.14;
    }
    // disposizione sparsa e irregolare: ogni gruppo della Costituzione ha il suo nucleo, sfalsato rispetto agli altri,
    // e i suoi articoli vi si raccolgono intorno a distanze diverse; posizioni stabili nel tempo
    const NUCLEI = [[0.46, 0.46], [0.2, 0.3], [0.74, 0.22], [0.78, 0.7], [0.26, 0.8]];
    const GRUPPI_COSTITUZIONE = ['principi fondamentali', 'rapporti civili', 'rapporti etico-sociali', 'rapporti economici', 'rapporti politici'];
    function nucleoDi(o) {
        const i = GRUPPI_COSTITUZIONE.indexOf(String(o.tema || '').toLowerCase());
        return i >= 0 ? i : Math.floor(Organismi.caso(o.seme, 31) * NUCLEI.length);
    }
    // dispone una lista di organismi senza sovrapposizioni, attorno a un centro per ciascuno; posizioni stabili nel tempo
    function disposizione(lista, area, opz) {
        const W = area.x1 - area.x0, H = area.y1 - area.y0;
        if (!lista.length || W < 60 || H < 60) return 0;
        let somma = 0, massimo = 0;
        for (const o of lista) { const i = opz.ingombro(o); somma += Math.PI * i * i; massimo = Math.max(massimo, i); }
        const u = Math.min(Math.sqrt(opz.copertura * W * H / somma), opz.massimo * Math.min(W, H) / massimo, opz.tetto * Math.min(W, H));
        const spazio = Math.min(W, H);
        const posti = [];
        lista.slice().sort((a, b) => opz.ingombro(b) - opz.ingombro(a)).forEach((o) => {
            const r = opz.ingombro(o) * u;
            // distanza minima propria: alcuni stanno quasi a contatto, altri si tengono larghi
            const gap = 12 + u * 0.9 + Math.pow(Organismi.caso(o.seme, 33), 2) * u * opz.varieta;
            const nu = opz.centro(o);
            const nx = area.x0 + nu[0] * W, ny = area.y0 + nu[1] * H;
            let px, py;
            if (!isNaN(o.ox)) { px = area.x0 + o.ox * W; py = area.y0 + o.oy * H; }
            else {
                const a0 = Organismi.caso(o.seme, 34) * Math.PI * 2;
                const d0 = Math.pow(Organismi.caso(o.seme, 35), 0.7) * spazio * opz.spargi;
                px = nx + Math.cos(a0) * d0 * (W / spazio); py = ny + Math.sin(a0) * d0;
                for (let k = 0; k < 900; k++) {
                    const a = a0 + k * 0.53, d = k * u * 0.07;
                    const qx = px + Math.cos(a) * d * 1.25, qy = py + Math.sin(a) * d;
                    if (posti.every((p) => Math.hypot(p.x - qx, p.y - qy) > p.r + r + Math.max(p.gap, gap))) { px = qx; py = qy; break; }
                }
            }
            posti.push({ o: o, x: px, y: py, r: r, gap: gap, nx: nx, ny: ny });
        });
        for (let it = 0; it < 160; it++) {
            for (let i = 0; i < posti.length; i++) {
                const p = posti[i];
                for (let j = i + 1; j < posti.length; j++) {
                    const q = posti[j];
                    let dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
                    const serve = p.r + q.r + Math.max(p.gap, q.gap);
                    if (d >= serve) continue;
                    if (d < 0.01) { dx = Math.cos(i + j); dy = Math.sin(i + j); d = 1; }
                    const spinta = (serve - d) * 0.5, wp = (q.r * q.r) / (p.r * p.r + q.r * q.r);
                    p.x -= dx / d * spinta * wp * 2; p.y -= dy / d * spinta * wp * 2;
                    q.x += dx / d * spinta * (1 - wp) * 2; q.y += dy / d * spinta * (1 - wp) * 2;
                }
            }
            for (const p of posti) {
                p.x += (p.nx - p.x) * opz.richiamo; p.y += (p.ny - p.y) * opz.richiamo;   // ognuno resta vicino al suo centro
                const m = u * 0.45;                                                       // margine per la deriva a riposo
                p.x = 2 * (p.r + m) > W ? area.x0 + W / 2 : limita(p.x, area.x0 + p.r + m, area.x1 - p.r - m);
                p.y = 2 * (p.r + m) > H ? area.y0 + H / 2 : limita(p.y, area.y0 + p.r + m, area.y1 - p.r - m);
            }
        }
        for (const p of posti) {
            const o = p.o;
            o.lx = p.x; o.ly = p.y; o.u = u;
            o.lR = opz.raggio(o) * u;
            o.ox = (p.x - area.x0) / W; o.oy = (p.y - area.y0) / H;
        }
        return u;
    }
    // base più ampia di un articolo: anche un gruppo con una sola opinione ha spazio per nome, articoli e conteggio
    function raggioGruppo(g) { return 1.1 + Organismi.raggioPerOpinioni(Math.max(1, g.totale)); }
    function ingombroGruppo(g) { return raggioGruppo(g) * Organismi.estensione(g.celle.length) + 0.14; }
    function disponi() {
        layoutSporco = false;
        const area = calcolaArea();
        // dentro ogni gruppo gli articoli occupano tutto lo schermo, sparsi in modo irregolare
        for (const g of gruppi) {
            disposizione(g.articoli, area, {
                ingombro: ingombro, raggio: (o) => Organismi.raggioPerOpinioni(o.opinioni.length), centro: () => [0.5, 0.5],
                copertura: 0.24, massimo: 0.42, tetto: 0.085, spargi: 0.3, varieta: 2.2, richiamo: 0.002
            });
        }
        // i 5 gruppi, ciascuno nella sua zona
        disposizione(gruppi, area, {
            ingombro: ingombroGruppo, raggio: raggioGruppo, centro: (g) => NUCLEI[g.indice],
            copertura: 0.4, massimo: 0.34, tetto: 0.14, spargi: 0, varieta: 0.8, richiamo: 0.01
        });
    }

    // dove sta ogni organismo nella fase corrente: [x, y, raggio dell'anello, presenza]
    function bersaglio(org) {
        const W = window.innerWidth, H = window.innerHeight, compatto = W <= 640;
        if (isNaN(org.lx)) return [W / 2, H / 2, 10, 0];
        const est = Organismi.estensione(org.opinioni.length);
        // a riposo ogni organismo galleggia piano attorno al suo posto, ciascuno con il suo ritmo
        const galleggia = (o, presenza) => {
            if (riduci) return [o.lx, o.ly, o.lR, presenza];
            const d = (o.u || unita) * 0.32, f = o.fase0;
            return [o.lx + d * (Math.sin(tempo * 0.13 + f) + 0.5 * Math.sin(tempo * 0.051 + f * 2.3)),
                    o.ly + d * (Math.cos(tempo * 0.11 + f * 1.7) + 0.5 * Math.sin(tempo * 0.043 + f * 3.1)), o.lR, presenza];
        };
        if (org.gruppo) {
            if (fase === 'panoramica' && gruppoAperto < 0) return galleggia(org, org.articoli.length ? 1 : 0.35);
            if (fase === 'panoramica' && gruppoAperto === org.indice) return [org.lx, org.ly, org.lR * 1.9, 0];   // si apre e svanisce
            if (fase === 'panoramica' || fase === 'dettaglio') return [org.lx, org.ly, org.lR * 0.8, 0];
            return [org.lx + W * 0.32, org.ly, org.lR, 0];
        }
        const g = gruppoDi(org);
        // un articolo fuori dal gruppo aperto resta raccolto dentro il suo gruppo, invisibile
        const dentroIlGruppo = g && !isNaN(g.x) ? [g.x, g.y, org.lR * 0.3, 0] : [org.lx, org.ly, org.lR * 0.3, 0];
        if (fase === 'panoramica') return gruppoAperto >= 0 && g && g.indice === gruppoAperto ? galleggia(org, 1) : dentroIlGruppo;
        if (fase === 'dettaglio' && focus && org !== focus && g !== gruppoDi(focus)) return dentroIlGruppo;
        if (fase === 'dettaglio' && focus) {
            const P = compatto ? 0 : (W <= 960 ? Math.min(520, W * 0.56) : Math.min(560, W * 0.42));
            const Ro = compatto ? Math.min(W * 0.4, H * 0.15) : Math.min((W - P) * 0.36, H * 0.38);
            const fx = compatto ? W / 2 : (W - P) / 2, fy = compatto ? H * 0.22 : H * 0.52;
            if (org === focus) return [fx, fy, Ro / est, 1];
            // gli altri diventano secondari: più piccoli, più tenui, spinti fuori dal protagonista
            const r = org.lR * 0.55, ro = r * est;
            let dx = org.lx - fx, dy = org.ly - fy, d = Math.hypot(dx, dy);
            if (d < 1) { dx = Math.cos(org.fase0); dy = Math.sin(org.fase0); d = 1; }
            const lontano = Math.max(d, Ro * 1.12 + ro);
            return [fx + dx / d * lontano, fy + dy / d * lontano, r, 0.5];
        }
        if ((fase === 'concetti' || fase === 'esito') && org === focus && !TONDO) {
            if (fase === 'concetti') {
                const Ro = compatto ? Math.min(W * 0.5, H * 0.3) : Math.min(H * 0.46, W * 0.3);
                return compatto ? [W / 2, H + Ro * 0.2, Ro / est, 1] : [W + Ro * 0.22, H * 0.5, Ro / est, 1];
            }
            const Ro = compatto ? Math.min(W * 0.44, H * 0.22) : Math.min(H * 0.4, W * 0.24);
            return compatto ? [W / 2, H * 0.76, Ro / est, 1] : [W * 0.73, H * 0.52, Ro / est, 1];
        }
        // nelle fasi della voce la materia scivola via verso destra
        return [org.lx + W * 0.32, org.ly, org.lR, 0];
    }

    function organismoSotto(x, y) {
        let migliore = null, punteggio = 1;
        const soglia = fase === 'dettaglio' ? 0.1 : 0.3;
        for (const org of gruppi.concat(organismi)) {
            if (org.presenza < soglia || (org.gruppo && !org.articoli.length)) continue;
            const est = org.R * Organismi.estensione(org.gruppo ? org.celle.length : org.opinioni.length);
            const s = Math.hypot(x - org.x, y - org.y) / est;
            if (s < punteggio) { punteggio = s; migliore = org; }
        }
        return migliore;
    }

    // ==================================================================== disegno
    const canvas = $('materia');
    const renderer = Organismi.creaRenderer(canvas);
    if (!renderer) {
        $('vuoto').textContent = 'LA GRAFICA WEBGL NON È DISPONIBILE IN QUESTO BROWSER: GLI ORGANISMI NON POSSONO ESSERE DISEGNATI.';
        document.body.classList.remove('con-materia');
    }
    const puntatore = { x: -10000, y: -10000, dentro: false };
    let cursore = 0, tempo = 0, tPrec = performance.now();

    function frame(ora) {
        const dt = Math.min(0.05, Math.max(0, (ora - tPrec) / 1000));
        tPrec = ora;
        tempo += dt;
        if (layoutSporco) disponi();
        let sotto = null;
        if (puntatore.dentro && (fase === 'panoramica' || fase === 'dettaglio')) {
            sotto = organismoSotto(puntatore.x, puntatore.y);
            if (fase === 'dettaglio' && sotto === focus) sotto = null;
        }
        document.body.classList.toggle('sopra-organismo', !!sotto);
        cursore += ((sotto && fase === 'panoramica' ? 1 : 0) - cursore) * (1 - Math.exp(-dt / 0.3));
        const W = window.innerWidth, H = window.innerHeight;
        if (renderer && DISEGNA_ORGANISMI) renderer.inizia();
        const k = 1 - Math.exp(-dt / 0.6), kp = 1 - Math.exp(-dt / 0.45);
        for (const org of gruppi.concat(organismi)) {
            const b = bersaglio(org);
            if (isNaN(org.x)) { org.x = b[0]; org.y = b[1]; org.R = b[2]; }
            org.x += (b[0] - org.x) * k;
            org.y += (b[1] - org.y) * k;
            org.R += (b[2] - org.R) * k;
            org.presenza += (b[3] - org.presenza) * kp;
            const h = (org === sotto && fase === 'panoramica') ? 1 : 0;   // gruppi e articoli: solo quello sotto il cursore
            org.hover += (h - org.hover) * (1 - Math.exp(-dt / (h ? 0.25 : 0.6)));
            // orologio proprio: la velocità cambia con l'hover senza salti di fase
            org.orologio = (org.orologio || 0) + dt * (Organismi.CONFIG.VELOCITA + Organismi.CONFIG.VELOCITA_HOVER * org.hover);
            if (org.crescita < 1) org.crescita = Math.min(1, org.crescita + dt / 1.8);
            Organismi.aggiornaCelle(org, dt);
            if (!renderer || !DISEGNA_ORGANISMI) continue;
            if (org.presenza < 0.01) continue;
            const est = org.R * Organismi.estensione(org.gruppo ? org.celle.length : org.opinioni.length) * 1.5;
            if (org.x + est < 0 || org.x - est > W || org.y + est < 0 || org.y - est > H) continue;
            Organismi.emetti(org, tempo, ora, renderer.scrivi, riduci);
        }
        if (renderer && DISEGNA_ORGANISMI) renderer.disegna(tempo, [puntatore.x, puntatore.y, cursore]);
        aggiornaEtichette();
        aggiornaAnello(ora);
        requestAnimationFrame(frame);
    }

    function aggiornaEtichette() {
        for (const g of gruppi) {
            const op = fase === 'panoramica' ? g.presenza : 0;
            const opS = (op < 0.02 ? 0 : op).toFixed(2);
            if (opS !== g._op) { g.et.style.opacity = opS; g._op = opS; }
            if (op < 0.02 || isNaN(g.x)) continue;
            const cav = Math.max(40, g.R * Organismi.cavita(g.celle.length));
            const w = Math.round(cav * 1.7);
            if (w !== g._w) { g.et.style.width = w + 'px'; g.et.style.setProperty('--fs', limita(cav * 0.15, 11, 22).toFixed(1) + 'px'); g._w = w; }
            const tr = 'translate(' + g.x.toFixed(1) + 'px,' + g.y.toFixed(1) + 'px) translate(-50%,-50%)';
            if (tr !== g._tr) { g.et.style.transform = tr; g._tr = tr; }
        }
        for (const org of organismi) {
            let op = org.presenza * Math.min(1, org.crescita * 1.4);
            if (fase !== 'panoramica') op = 0;          // fuori dalla panoramica al centro c'è la modifica, non il numero
            const cav = org.R * Organismi.cavita(org.opinioni.length);
            const fs = limita(cav * 0.62, 11, 64).toFixed(1);
            const opS = (op < 0.02 ? 0 : op).toFixed(2);
            if (opS !== org._op) { org.num.style.opacity = opS; org._op = opS; }
            if (op < 0.02) continue;
            const tr = 'translate(' + org.x.toFixed(1) + 'px,' + org.y.toFixed(1) + 'px) translate(-50%,-50%)';
            if (tr !== org._tr) { org.num.style.transform = tr; org._tr = tr; }
            if (fs !== org._fs) { org.num.style.fontSize = fs + 'px'; org._fs = fs; }
            const stretto = cav < 34;                   // cavità piccola: ART. va sopra il numero, non accanto
            if (stretto !== org._stretto) { org.num.classList.toggle('stretto', stretto); org._stretto = stretto; }
        }
        const cv = $('cavita');
        const mostra = focus && ((fase === 'esito' && !TONDO) || fase === 'dettaglio');
        const cav = mostra ? focus.R * Organismi.cavita(focus.opinioni.length) : 0;
        if (!mostra || cav < 64) { if (cv._vis !== false) { cv.classList.remove('visibile'); cv._vis = false; } return; }
        if (cv._vis !== true) { cv.classList.add('visibile'); cv._vis = true; aggiornaTestoCavita(); }
        const w = Math.round(cav * 1.5);
        if (w !== cv._w) { cv.style.width = w + 'px'; cv.style.setProperty('--fs', limita(cav * 0.072, 11, 15.5).toFixed(1) + 'px'); cv._w = w; }
        const tr = 'translate(' + focus.x.toFixed(1) + 'px,' + focus.y.toFixed(1) + 'px) translate(-50%,-50%)';
        if (tr !== cv._tr) { cv.style.transform = tr; cv._tr = tr; }
    }
    function aggiornaTestoCavita() {
        if (!focus) return;
        const t = $('cavitaTesto');
        const p = focus.provvedimento;
        const vecchia = p && p.basato_su < focus.opinioni.length;
        if (focus.provvStato === 'attesa') {
            $('cavitaEtichetta').textContent = vecchia ? 'AGGIORNO LA MODIFICA…' : 'POSSIBILE PROVVEDIMENTO:';
            t.textContent = vecchia ? (p.titolo || p.sintesi) : 'STO SCRIVENDO LA MODIFICA A PARTIRE DALLE OPINIONI…';
            t.classList.add('attesa');
        } else if (p) {
            $('cavitaEtichetta').textContent = 'POSSIBILE PROVVEDIMENTO:';
            t.textContent = p.titolo || p.sintesi;
            t.classList.remove('attesa');
        } else {
            $('cavitaEtichetta').textContent = 'POSSIBILE PROVVEDIMENTO:';
            t.textContent = focus.provvStato === 'errore' ? 'LA MODIFICA NON È DISPONIBILE ORA.' : '—';
            t.classList.add('attesa');
        }
    }

    // ==================================================================== 01 voce
    let registratore = null, flussoMic = null, contestoAudio = null, analizzatore = null, datiLivello = null;
    let riconoscimento = null, testoLive = '', testoDaConfermare = null;
    let inizioAscolto = 0, durataAscolto = 0, timerFine = 0, cicloLivello = 0;
    const ETICHETTA_ASCOLTO = 'TI ASCOLTO  ·  TOCCA IL CERCHIO PER FINIRE';

    // ---------------------------------------------------------------- il tondo
    let fraseMostrata = '';            // il testo già comparso nel tondo (le lettere nuove compaiono una alla volta)
    function pulisciTondo() {
        fraseMostrata = '';
        $('tondoFrase').replaceChildren();
        $('tondoPezzi').replaceChildren();
        $('tondoArticoli').replaceChildren();
        $('tondoStato').textContent = '';
        $('tondo').classList.remove('diviso', 'anello-attivo', 'grafico-piccolo', 'grafico-grande', 'grafico-via');
        $('tondoGrafico').replaceChildren();
        spicchi = null;
        $('tondoTempo').textContent = tempoRestante(DURATA_MAX_SECONDI);
    }
    function tempoRestante(secondi) {
        const s = Math.max(0, Math.ceil(secondi));
        return Math.floor(s / 60) + ':' + due(s % 60);
    }
    // la frase compare lettera per lettera: ogni lettera nuova sale e si accende, 31 ms dopo la precedente
    function tondoFrase(testo) {
        const p = $('tondoFrase');
        testo = normalizza(testo);
        let comune = 0;
        while (comune < testo.length && comune < fraseMostrata.length && testo[comune] === fraseMostrata[comune]) comune++;
        const passo = Math.min(31, 1400 / Math.max(1, testo.length - comune));   // un testo lungo che arriva tutto insieme non si trascina
        p.replaceChildren();
        let i = 0, nuove = 0;
        testo.split(' ').forEach((parola, k) => {
            if (k) { p.appendChild(document.createTextNode(' ')); i++; }
            const w = document.createElement('span');
            w.className = 'w';
            for (const lettera of parola) {
                const c = document.createElement('span');
                c.className = 'c';
                c.textContent = lettera;
                if (i >= comune && !riduci) { c.classList.add('nuova'); c.style.animationDelay = (nuove++ * passo).toFixed(0) + 'ms'; }
                w.appendChild(c);
                i++;
            }
            p.appendChild(w);
        });
        fraseMostrata = testo;
        misuraFrase(testo);
    }
    function misuraFrase(testo) {
        const n = String(testo || '').length;
        const f = n < 170 ? .03 : n < 300 ? .025 : n < 480 ? .021 : n < 700 ? .018 : .015;
        $('tondoFrase').style.setProperty('--fs', 'calc(var(--d) * ' + f + ')');
    }

    function scriviAnello(etichetta, testo, provvisorio) {
        $('anelloEtichetta').textContent = etichetta || '';
        const p = $('anelloTesto');
        p.textContent = testo || '';
        if (provvisorio) {
            const s = document.createElement('span');
            s.className = 'provvisorio';
            s.textContent = (testo ? ' ' : '') + provvisorio;
            p.appendChild(s);
        }
        p.style.setProperty('--fs', dimensionePerLunghezza((testo || '') + (provvisorio || ''), [[150, '19px'], [260, '16.5px'], [400, '14.5px'], [99999, '13px']]));
        $('tondoStato').textContent = etichetta || '';
        tondoFrase((testo || '') + (provvisorio ? ' ' + provvisorio : ''));
    }
    let arcoPrec = -1;
    function aggiornaAnello(ora) {
        let p;
        if (fase === 'ascolto') p = (ora - inizioAscolto) / 1000 / DURATA_MAX_SECONDI;
        else if (fase === 'conferma' || fase === 'avviso' || fase === 'trascrizione') p = durataAscolto / DURATA_MAX_SECONDI;
        else return;
        p = limita(p, 0.004, 1);
        if (fase === 'ascolto') {
            const resto = tempoRestante(DURATA_MAX_SECONDI - (ora - inizioAscolto) / 1000);
            if (resto !== $('tondoTempo').textContent) $('tondoTempo').textContent = resto;
        }
        if (fase === 'ascolto') $('recTempo').textContent = 'REC ' + due(Math.floor((ora - inizioAscolto) / 60000)) + ':' + due(Math.floor((ora - inizioAscolto) / 1000) % 60) + '  ·  TOCCA L’ANELLO O PREMI SPAZIO PER FINIRE';
        if (Math.abs(p - arcoPrec) < 0.0008) return;
        arcoPrec = p;
        const anello = $('anello');
        anello.style.setProperty('--arco', (p * 100).toFixed(2));
        const a = -Math.PI / 2 + p * Math.PI * 2;
        anello.style.setProperty('--px', (50 + 50 * Math.cos(a)).toFixed(2) + '%');
        anello.style.setProperty('--py', (50 + 50 * Math.sin(a)).toFixed(2) + '%');
    }

    function puoParlare() { return !ffInCorso && (!turnoStato || turnoStato.stato === 'aperto'); }
    function premiCerchio() {
        if ((fase === 'inizio' || fase === 'avviso') && puoParlare()) avviaAscolto();
        else if (fase === 'ascolto') fermaAscolto();
    }

    function avvisa(messaggio) {
        impostaFase('avviso');
        $('tondo').classList.remove('anello-attivo');
        $('anello').classList.remove('gira');
        scriviAnello(String(messaggio).toUpperCase(), '');
        $('tondoStato').textContent = '';
        tondoFrase(String(messaggio));
        timerFase = setTimeout(() => { if (fase === 'avviso') tornaInizio(); }, SECONDI_AVVISO * 1000);
    }

    async function avviaAscolto() {
        sequenza++;
        $('volo').replaceChildren();
        if (attesa && attesa.cella) Organismi.rilascia(attesa.cella, null, performance.now());
        attesa = null;
        focus = null;
        testoDaConfermare = null;
        try {
            flussoMic = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (e) {
            avvisa('Microfono non disponibile: controlla che sia collegato e consentito.');
            return;
        }
        const pezzi = [];
        registratore = new MediaRecorder(flussoMic);
        registratore.ondataavailable = (e) => { if (e.data && e.data.size) pezzi.push(e.data); };
        const questo = registratore;
        registratore.onstop = () => {
            if (questo.annullato) return;
            if (fase === 'ascolto') fermaAscolto();          // il registratore si è fermato da solo (microfono scollegato)
            trascrivi(new Blob(pezzi, { type: questo.mimeType || 'audio/webm' }));
        };
        registratore.start();
        inizioAscolto = performance.now();
        durataAscolto = 0;
        arcoPrec = -1;
        pulisciTondo();
        impostaFase('ascolto');
        $('anello').classList.remove('gira');
        scriviAnello(ETICHETTA_ASCOLTO, '');
        avviaLivello(flussoMic);
        avviaParoleLive();
        timerFine = setTimeout(() => { if (fase === 'ascolto') fermaAscolto(); }, DURATA_MAX_SECONDI * 1000);
    }

    function chiudiMicrofono() {
        clearTimeout(timerFine);
        fermaParoleLive();
        fermaLivello();
        try { if (registratore && registratore.state !== 'inactive') registratore.stop(); } catch (e) {}
        if (flussoMic) flussoMic.getTracks().forEach((t) => t.stop());
        flussoMic = null;
    }
    function fermaAscolto() {
        durataAscolto = (performance.now() - inizioAscolto) / 1000;
        impostaFase('trascrizione');
        $('tondo').classList.add('anello-attivo');      // la persona ha finito di parlare: parte l'anello
        $('anello').classList.add('gira');
        scriviAnello('TRASCRIVO', testoLive.trim());
        chiudiMicrofono();
    }
    function annullaAscolto() {
        if (registratore) registratore.annullato = true;
        chiudiMicrofono();
        tornaInizio();
    }

    // l'alone del cerchio respira con la voce
    function avviaLivello(flusso) {
        try {
            contestoAudio = new (window.AudioContext || window.webkitAudioContext)();
            analizzatore = contestoAudio.createAnalyser();
            analizzatore.fftSize = 256;
            contestoAudio.createMediaStreamSource(flusso).connect(analizzatore);
            datiLivello = new Uint8Array(analizzatore.fftSize);
        } catch (e) { return; }
        let livello = 0;
        const passo = () => {
            if (fase !== 'ascolto' || !analizzatore) return;
            analizzatore.getByteTimeDomainData(datiLivello);
            let somma = 0;
            for (let i = 0; i < datiLivello.length; i++) { const v = (datiLivello[i] - 128) / 128; somma += v * v; }
            livello += (Math.min(1, Math.sqrt(somma / datiLivello.length) * 5) - livello) * 0.25;
            document.body.style.setProperty('--livello', livello.toFixed(3));
            cicloLivello = requestAnimationFrame(passo);
        };
        passo();
    }
    function fermaLivello() {
        cancelAnimationFrame(cicloLivello);
        document.body.style.setProperty('--livello', '0');
        if (contestoAudio && contestoAudio.state !== 'closed') { try { contestoAudio.close(); } catch (e) {} }
        analizzatore = null;
    }

    // anteprima delle parole mentre si parla (riconoscimento del browser; in Chrome passa dai server di Google)
    function avviaParoleLive() {
        testoLive = '';
        const Riconoscitore = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!Riconoscitore) return;
        riconoscimento = new Riconoscitore();
        riconoscimento.lang = 'it-IT';
        riconoscimento.continuous = true;
        riconoscimento.interimResults = true;
        riconoscimento.onresult = (evento) => {
            let provvisorio = '';
            for (let i = evento.resultIndex; i < evento.results.length; i++) {
                if (evento.results[i].isFinal) testoLive += evento.results[i][0].transcript + ' ';
                else provvisorio += evento.results[i][0].transcript;
            }
            if (fase === 'ascolto') scriviAnello(ETICHETTA_ASCOLTO, testoLive.trim(), provvisorio);
        };
        riconoscimento.onerror = () => {};
        riconoscimento.onend = () => { if (fase === 'ascolto' && riconoscimento) { try { riconoscimento.start(); } catch (e) {} } };
        try { riconoscimento.start(); } catch (e) {}
    }
    function fermaParoleLive() {
        if (riconoscimento) { const r = riconoscimento; riconoscimento = null; try { r.stop(); } catch (e) {} }
    }

    async function trascrivi(audio) {
        const fd = new FormData();
        fd.append('audio', audio, 'audio.webm');
        fd.append('live_fallback', testoLive.trim());
        try {
            const res = await fetch('/trascrivi', { method: 'POST', body: fd });
            const dati = await res.json();
            if (fase !== 'trascrizione') return;                     // nel frattempo si è tornati indietro
            if (res.ok && dati.testo) {
                testoDaConfermare = String(dati.testo);
                impostaFase('conferma');
                $('anello').classList.remove('gira');
                scriviAnello('HO CAPITO COSÌ — CONTROLLA PRIMA DI INVIARE', testoDaConfermare);
            } else {
                avvisa((dati && dati.errore) || 'Non sono riuscito a capire. Riprova.');
            }
        } catch (e) {
            if (fase === 'trascrizione') avvisa('Il servizio non risponde. Riprova tra poco.');
        }
    }

    function riregistra() {
        if (fase !== 'conferma') return;
        testoDaConfermare = null;
        avviaAscolto();
    }

    // ==================================================================== 02 interpretazione
    function scriviLettura(testo, item) {
        const p = $('letturaTesto');
        scriviConEvidenze(p, testo, item, '', '');
        p.style.setProperty('--fs', dimensionePerLunghezza(testo, [[160, '26px'], [280, '22px'], [450, '18px'], [99999, '15px']]));
    }

    async function confermaInvio() {
        if (fase !== 'conferma' || !testoDaConfermare) return;
        const testo = testoDaConfermare;
        const mio = ++sequenza;
        attesa = { testo: testo, cella: null, org: null, da: null };
        impostaFase('analisi');
        $('tondoStato').textContent = 'STO INTERPRETANDO LA TUA OPINIONE…';
        $('letturaEtichetta').textContent = 'STO INTERPRETANDO LA TUA OPINIONE';
        scriviLettura(testo, null);
        try {
            const res = await fetch('/analizza', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ testo: testo }) });
            const dati = await res.json();
            if (mio !== sequenza) return;
            if (res.ok) {
                testoDaConfermare = null;
                attesa.testo = dati.testo;
                await controllaNuoviDati(true);
                if (mio !== sequenza) return;
                focus = (attesa && attesa.org) || perChiave[chiaveDi(dati)] || null;
                mostraConcetti(dati, mio);
            } else if (res.status === 503) {
                attesa = null;
                impostaFase('conferma');
                scriviAnello('ANALISI NON DISPONIBILE ORA — RIPROVA TRA POCO', testo);
            } else {
                attesa = null;
                testoDaConfermare = null;
                avvisa((dati && dati.errore) || 'Questa opinione non può essere inserita.');
            }
        } catch (e) {
            if (mio !== sequenza) return;
            attesa = null;
            impostaFase('conferma');
            scriviAnello('IL SERVIZIO NON RISPONDE — RIPROVA', testo);
        }
    }

    async function mostraConcetti(dati, mio) {
        const vivo = () => mio === sequenza;
        impostaFase('concetti');
        const p = $('tondoFrase');
        scriviConEvidenze(p, dati.testo, dati, '', '');
        fraseMostrata = normalizza(dati.testo);
        misuraFrase(dati.testo);
        const segni = Array.from(p.querySelectorAll('.ck'));
        $('tondoStato').textContent = segni.length ? 'I CONCETTI CHIAVE' : 'NESSUN CONCETTO CHIAVE RICONOSCIUTO';
        await pausa(riduci ? 60 : 500);
        for (const s of segni) {                  // un tratto ogni mezzo secondo, nell'ordine di lettura
            if (!vivo()) return;
            s.classList.add('acceso');
            await pausa(riduci ? 0 : 500);
        }
        await pausa(riduci ? 0 : 600);
        if (!vivo()) return;
        const pezzi = await preparaParoleArticolo(segni);         // resta solo una copia delle parole, pronta a entrare nello spicchio
        if (!vivo()) return;
        if (attesa && attesa.cella) Organismi.rilascia(attesa.cella, null, performance.now());
        await leggiTurno();
        if (!vivo()) return;
        if (!turnoStato || turnoStato.stato !== 'aperto') { impostaFase('inizio'); return; }   // il turno si è chiuso nel frattempo
        ultimoCodice = codiceDi(dati.articolo);
        preparaSpicchi({ mio: ultimoCodice, senzaNuova: true });   // lo spicchio dell'articolo, ancora senza questa opinione
        $('tondo').classList.add('grafico-grande');                // la mappa è già aperta: le parole raggiungono lo spicchio corretto
        await pausa(riduci ? 0 : 1100);
        if (!vivo()) return;
        await alimentaSpicchi(pezzi || [], vivo);                  // le parole entrano nello spicchio e la fetta cresce
        if (!vivo()) return;
        await pausa(riduci ? 0 : 1600);
        if (!vivo()) return;
        impostaFase('inizio');                                     // resta il grafico, con il timer del turno
    }

    // ---------------------------------------------------------------- la classifica circolare a spicchi
    // uno spicchio per ogni articolo discusso nel turno di 15 minuti, in ordine di classifica dall'alto in senso orario;
    // Ogni opinione aggiunge una fascia concentrica di uguale spessore, dal centro verso l'esterno.
    const SVGNS = 'http://www.w3.org/2000/svg';
    const SP = { r0: 23, r1: 100, etichetta: 70 };
    let spicchi = null, ultimoCodice = '';
    const opinioniProva = new Map();
    let numeroTurnoProva = null, sorteggioProva = null;
    function polare(r, a) { return [r * Math.sin(a), -r * Math.cos(a)]; }
    function pathSettore(ra, rb, a0, a1, spazio = 0, angolo = 0) {
        const apertura = a1 - a0;
        const punto = (r, a) => polare(r, a).map((v) => v.toFixed(4)).join(' ');
        const arco = (r, ampiezza, verso, a) => 'A' + r + ' ' + r + ' 0 ' + (ampiezza > Math.PI ? 1 : 0) + ' ' + verso + ' ' + punto(r, a);
        if (apertura >= 2 * Math.PI - 1e-6) {
            return 'M' + punto(rb, 0) + arco(rb, Math.PI, 1, Math.PI) + arco(rb, Math.PI, 1, 0) + 'Z'
                + 'M' + punto(ra, 0) + arco(ra, Math.PI, 0, Math.PI) + arco(ra, Math.PI, 0, 0) + 'Z';
        }
        if (!angolo) {
            return 'M' + punto(ra, a0) + 'L' + punto(rb, a0) + arco(rb, apertura, 1, a1)
                + 'L' + punto(ra, a1) + arco(ra, apertura, 0, a0) + 'Z';
        }
        // Lo scarto angolare varia con il raggio per mantenere paralleli i bordi tra gli spicchi.
        const da = Math.asin(spazio / ra), db = Math.asin(spazio / rb);
        const smusso = Math.min(angolo, (rb - ra) * .44, ra * (apertura / 2 - da) * .8);
        const sa = smusso / ra, sb = smusso / rb;
        const inizio = a0 + db + sb, fine = a1 - db - sb;
        const raggioLato = (r, spostamento) => Math.hypot(Math.sqrt(r * r - spazio * spazio) + spostamento, spazio);
        const vicinoInterno = raggioLato(ra, smusso), vicinoEsterno = raggioLato(rb, -smusso);
        const lato = (r, a, segno) => punto(r, a + segno * Math.asin(spazio / r));
        return 'M' + lato(vicinoInterno, a0, 1) + 'L' + lato(vicinoEsterno, a0, 1)
            + 'Q' + lato(rb, a0, 1) + ' ' + punto(rb, inizio) + arco(rb, fine - inizio, 1, fine)
            + 'Q' + lato(rb, a1, -1) + ' ' + lato(vicinoEsterno, a1, -1) + 'L' + lato(vicinoInterno, a1, -1)
            + 'Q' + lato(ra, a1, -1) + ' ' + punto(ra, a1 - da - sa)
            + arco(ra, apertura - 2 * (da + sa), 0, a0 + da + sa)
            + 'Q' + lato(ra, a0, 1) + ' ' + lato(vicinoInterno, a0, 1) + 'Z';
    }
    function svgEl(tag, attributi, padre) {
        const e = document.createElementNS(SVGNS, tag);
        for (const k in attributi) e.setAttribute(k, attributi[k]);
        if (padre) padre.appendChild(e);
        return e;
    }
    function conteggiGrafico(mio) {
        if (numeroTurnoProva !== turnoStato?.numero) {
            opinioniProva.clear();
            sorteggioProva = null;
            numeroTurnoProva = turnoStato?.numero;
            $('statoOpinioniProva').textContent = '';
        }
        const conteggi = new Map((turnoStato?.articoli || []).map((a) => [String(a.codice), a.n]));
        if (mio && !conteggi.has(mio)) conteggi.set(mio, 1);
        for (const [codice, n] of opinioniProva) conteggi.set(codice, (conteggi.get(codice) || 0) + n);
        return conteggi;
    }
    // opz.mio: codice dell'articolo da evidenziare; opz.senzaNuova: il suo spicchio parte con un tassello in meno
    // (quello dell'opinione appena data, che entrerà con l'animazione); opz.vince: codice del vincitore del turno
    function preparaSpicchi(opz = {}, conteggi = conteggiGrafico(opz.mio)) {
        const svg = $('tondoGrafico');
        svg.replaceChildren();
        svg.classList.remove('mira');
        const voci = Array.from(conteggi, ([codice, n]) => ({ codice, n, mio: codice === opz.mio, vince: codice === opz.vince }));
        voci.sort((a, b) => b.n - a.n || parseInt(a.codice, 10) - parseInt(b.codice, 10));
        const n = voci.length;
        const apertura = 2 * Math.PI / Math.max(1, n);
        const massimo = Math.max(1, ...voci.map((v) => v.n));
        const spessore = (SP.r1 - SP.r0) / Math.max(13, massimo);
        const raggioBanda = (k) => Math.min(SP.r1, SP.r0 + k * spessore);
        spicchi = { voci, raggioBanda };
        svg.style.setProperty('--tratto-banda', Math.min(.45, spessore * .15));
        const defs = svgEl('defs', {}, svg);
        function gradiente(id, luce, mezzotono, ombra) {
            const g = svgEl('radialGradient', { id, gradientUnits: 'userSpaceOnUse', cx: -43, cy: -51, r: 166 }, defs);
            svgEl('stop', { offset: 0, 'stop-color': luce }, g);
            svgEl('stop', { offset: .54, 'stop-color': mezzotono }, g);
            svgEl('stop', { offset: 1, 'stop-color': ombra }, g);
        }
        gradiente('sp-toni-traccia', '#faf7fc', '#eeebf5', '#d9d3eb');
        gradiente('sp-toni-bande', '#f5d4ec', '#cab9ec', '#a19ce4');
        gradiente('sp-toni-accoglienza', '#fff0f6', '#f9d5eb', '#eeb2dd');
        if (!voci.length) svgEl('path', { class: 'sp-traccia', d: pathSettore(SP.r0, SP.r1, 0, 2 * Math.PI), 'fill-rule': 'evenodd' }, svg);
        const spazio = n > 1 ? Math.min(.75, SP.r0 * Math.sin(apertura / 2) * .25) : 0;
        const scalaEtichetta = Math.min(1, 2 * Math.PI * SP.etichetta / Math.max(1, n) / 24);
        voci.forEach((v, i) => {
            v.a0 = apertura * i;
            v.a1 = v.a0 + apertura;
            v.am = n === 1 ? 0 : (v.a0 + v.a1) / 2;
            v.spazio = spazio;
            v.g = svgEl('g', { class: 'spicchio' + (v.vince ? ' vince' : '') }, svg);
            const d = pathSettore(SP.r0, SP.r1, v.a0, v.a1, spazio, 9);
            svgEl('path', { class: 'sp-traccia', d, 'fill-rule': 'evenodd' }, v.g);
            svgEl('path', { class: 'sp-accoglienza', d, 'fill-rule': 'evenodd' }, v.g);
            const bordo = svgEl('clipPath', { id: 'sp-bordo-' + i }, defs);
            svgEl('path', { d, 'clip-rule': 'evenodd' }, bordo);
            const interno = svgEl('g', { 'clip-path': 'url(#sp-bordo-' + i + ')' }, v.g);
            const clip = svgEl('clipPath', { id: 'sp-riempimento-' + i }, defs);
            v.sagoma = svgEl('path', { 'clip-rule': 'evenodd' }, clip);
            v.bande = svgEl('g', { 'clip-path': 'url(#sp-riempimento-' + i + ')' }, interno);
            v.mostrate = 0;
            v.opinioni = v.mio && opz.senzaNuova ? Math.max(0, v.n - 1) : v.n;
            disegnaBande(v, false);
            const [lx, ly] = polare(SP.etichetta, v.am);
            v.etichetta = svgEl('g', { class: 'sp-etichetta', transform: 'translate(' + lx.toFixed(2) + ' ' + ly.toFixed(2) + ') scale(' + scalaEtichetta + ')' }, v.g);
            v.conteggio = svgEl('text', { class: 'sp-conteggio', y: -1.5 }, v.etichetta);
            v.conteggio.textContent = v.opinioni;
            svgEl('text', { class: 'sp-articolo', y: 6 }, v.etichetta).textContent = 'Art. ' + v.codice;
        });
        const vincitore = voci.find((v) => v.vince);
        if (vincitore) {
            svg.appendChild(vincitore.g);
            vincitore.g.classList.toggle('si-allarga', !!opz.anima);
        }
        svg.classList.toggle('con-vincitore', !!vincitore);
        svg.classList.toggle('anima-selezione', !!vincitore && !!opz.anima);
        const c = svgEl('g', { class: 'sp-centro' }, svg);
        spicchi.tempo = svgEl('text', { class: 'tempo', x: 0, y: -1.5, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, c);
        spicchi.sotto = svgEl('text', { class: 'sotto', x: 0, y: 8.5, 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, c);
        aggiornaTimer();
    }
    function disegnaBande(v, nuova) {
        const raggio = spicchi.raggioBanda;
        v.sagoma.setAttribute('d', v.opinioni ? pathSettore(SP.r0, raggio(v.opinioni), v.a0, v.a1, v.spazio, 9) : '');
        while (v.mostrate < v.opinioni) {
            const k = v.mostrate++;
            svgEl('path', {
                class: 'sp-banda' + (nuova ? ' nuova' : ''),
                d: pathSettore(raggio(k), raggio(k + 1), v.a0, v.a1),
                'fill-rule': 'evenodd'
            }, v.bande);
        }
    }
    async function inviaPuntoOpinione(parola, area, x, y, ritardo) {
        const r = parola.getBoundingClientRect();
        const sx = r.left + r.width / 2 - area.left, sy = r.top + r.height / 2 - area.top;
        const punto = document.createElement('span');
        punto.className = 'pezzo-punto';
        punto.setAttribute('aria-hidden', 'true');
        punto.style.left = sx + 'px';
        punto.style.top = sy + 'px';
        $('tondoPezzi').appendChild(punto);
        parola.animate([
            { transform: 'scale(1)', opacity: 1 },
            { transform: 'scale(.48)', opacity: 0 }
        ], { duration: 350, delay: ritardo, easing: 'ease-in-out', fill: 'forwards' });
        const fermo = 'translate(-50%, -50%)';
        const arrivo = fermo + ' translate(' + (x - sx) + 'px, ' + (y - sy) + 'px)';
        const volo = punto.animate([
            { opacity: 0, transform: fermo + ' scale(.3)', offset: .16 },
            { opacity: 1, transform: fermo + ' scale(1)', offset: .32 },
            { opacity: 1, transform: fermo + ' scale(1)', offset: .47, easing: 'cubic-bezier(.36,.05,.4,1)' },
            { opacity: 1, transform: arrivo + ' scale(.56)' }
        ], { duration: 1160, delay: ritardo, fill: 'both' });
        try {
            await volo.finished;
        } catch {
            punto.remove();
            return;
        }
        const dissolvenza = punto.animate([
            { opacity: 1, transform: arrivo + ' scale(.56)' },
            { opacity: 0, transform: arrivo + ' scale(.18)', offset: 1 }
        ], { duration: 260, easing: 'ease-out', fill: 'both' });
        volo.cancel();
        dissolvenza.finished.then(() => punto.remove(), () => punto.remove());
    }
    // Ogni parola diventa un punto. L'arrivo di tutti i punti aggiunge una sola opinione.
    async function alimentaSpicchi(pezzi, vivo) {
        const v = spicchi && spicchi.voci.find((x) => x.mio);
        const svg = $('tondoGrafico');
        if (!v) return;
        svg.classList.add('mira');
        v.g.classList.add('bersaglio');
        if (!riduci && pezzi.length) {
            await pausa(380);
            if (!vivo()) return;
            const area = $('tondoDisco').getBoundingClientRect();
            const raggio = (spicchi.raggioBanda(v.mostrate) + spicchi.raggioBanda(v.mostrate + 1)) / 2;
            const [dx, dy] = polare(raggio * area.width / 200, v.am);
            await Promise.all(pezzi.map((parola, i) => inviaPuntoOpinione(parola, area, area.width / 2 + dx, area.height / 2 + dy, i * 120)));
        } else {
            pezzi.forEach((parola) => parola.remove());
        }
        if (!vivo()) return;
        v.opinioni = Math.min(v.n, v.opinioni + 1);
        v.g.classList.add('arrivato');
        disegnaBande(v, true);
        v.conteggio.textContent = v.opinioni;
        v.etichetta.classList.add('piu');
        await pausa(riduci ? 0 : 900);
        if (!vivo()) return;
        v.g.classList.remove('bersaglio');
        svg.classList.remove('mira');
    }

    // ---------------------------------------------------------------- il turno di 15 minuti
    let turnoStato = null, turnoLetto = 0, ffInCorso = false, avantiFino = 0;
    function applicaTurno(dati) {
        if (!Number.isInteger(dati?.numero) || !['aperto', 'concluso'].includes(dati.stato)) {
            throw new Error('Stato del turno non valido');
        }
        const prima = turnoStato;
        if (prima && (dati.numero < prima.numero
                || (dati.numero === prima.numero && prima.stato === 'concluso' && dati.stato === 'aperto'))) return;
        turnoStato = dati;
        turnoLetto = performance.now();
        const cambiati = !prima || prima.numero !== dati.numero || prima.stato !== dati.stato || prima.in_pausa !== dati.in_pausa
            || prima.vincitore !== dati.vincitore
            || JSON.stringify(prima.articoli) !== JSON.stringify(dati.articoli);
        if (cambiati && fase === 'inizio') mostraRiposo();
        aggiornaPulsanteTurno();
    }
    async function leggiTurno() {
        try {
            const res = await fetch('/turno', { cache: 'no-store' });
            if (res.ok) applicaTurno(await res.json());
        } catch (e) {}
    }
    function secondiRestanti() {
        if (!turnoStato || turnoStato.stato !== 'aperto') return 0;
        if (turnoStato.in_pausa) return Math.max(0, turnoStato.resta);
        let resta = turnoStato.resta - (performance.now() - turnoLetto) / 1000;
        if (avantiFino) resta = Math.min(resta, Math.max(0, (avantiFino - performance.now()) / 1000) * resta / 1.4);
        return Math.max(0, resta);
    }
    function aggiornaTimer() {
        if (!spicchi || !spicchi.tempo) return;
        const deciso = turnoStato && turnoStato.stato === 'concluso';
        const testo = tempoRestante(deciso ? 0 : secondiRestanti());
        if (spicchi.tempo.textContent !== testo) spicchi.tempo.textContent = testo;
        const sotto = deciso ? (opinioniProva.size ? 'ESITO DI PROVA' : (turnoStato.vincitore ? 'PROVVEDIMENTO IN CORSO' : 'TURNO CONCLUSO'))
            : (turnoStato && turnoStato.in_pausa ? 'TIMER IN PAUSA' : 'AL PROVVEDIMENTO');
        if (spicchi.sotto.textContent !== sotto) { spicchi.sotto.textContent = sotto; spicchi.sotto.classList.toggle('attivo', deciso); }
    }
    // la schermata di riposo (e finale): il grafico del turno, oppure il provvedimento se il turno è concluso
    function mostraRiposo() {
        if (turnoStato && turnoStato.stato === 'concluso') mostraDecisione();
        else {
            decisioneMostrata = '';
            fermaVociFluttuanti();
            $('tondo').classList.remove('deciso', 'esito-visibile');
            preparaSpicchi({ mio: ultimoCodice });
        }
    }
    function aggiungiOpinioneProva() {
        if (fase !== 'inizio' || $('btnAddOpinion').disabled) return;
        const presenti = spicchi?.voci.map((v) => v.codice) || [];
        const candidati = presenti.length && Math.random() < .5 ? presenti : Object.keys(articoli);
        const codici = candidati.length ? candidati : presenti;
        const codice = codici[Math.floor(Math.random() * codici.length)];
        opinioniProva.set(codice, (opinioniProva.get(codice) || 0) + 1);
        mostraRiposo();
        spicchi.voci.find((v) => v.codice === codice).bande.lastElementChild.classList.add('nuova');
        const totale = Array.from(opinioniProva.values()).reduce((somma, n) => somma + n, 0);
        $('statoOpinioniProva').textContent = 'Anteprima · ' + totale + (totale === 1 ? ' opinione di prova' : ' opinioni di prova');
    }
    function scegliVincitoreProva(conteggi) {
        const massimo = Math.max(...conteggi.values());
        const primi = Array.from(conteggi).filter(([, n]) => n === massimo).map(([codice]) => codice).sort();
        if (primi.length === 1) {
            sorteggioProva = null;
            return primi[0];
        }
        const chiave = primi.join(',');
        if (sorteggioProva?.chiave !== chiave) {
            sorteggioProva = { chiave, codice: primi[Math.floor(Math.random() * primi.length)] };
        }
        return sorteggioProva.codice;
    }
    let decisioneMostrata = '', flussoOpinioni = null;
    function mostraTestoFinale(proposta) {
        const confronto = proposta.confronto;
        const aggiunta = document.createElement('strong');
        aggiunta.textContent = proposta.testo.trim();
        const prima = confronto?.prefisso ?? (confronto?.prima ? confronto.prima + '\n\n' : '');
        const dopo = confronto?.suffisso || '';
        const spazioPrima = !confronto?.rimosso && prima && !/\s$/.test(prima) && !/^[.,;:!?]/.test(aggiunta.textContent) ? ' ' : '';
        const spazioDopo = !confronto?.rimosso && dopo && !/^[\s.,;:!?]/.test(dopo) ? ' ' : '';
        $('decTestoFinale').replaceChildren(prima + spazioPrima, aggiunta, spazioDopo + dopo);
    }
    async function caricaOpinioniDecisione(chiave, numero, codice, nProva) {
        const stato = $('decVociStato'), lista = $('decOpinioni');
        lista.hidden = true;
        lista.replaceChildren();
        stato.textContent = 'Caricamento delle opinioni…';
        let testi, frasiProva;
        try {
            const percorso = '/turno/' + numero + '/opinioni/' + encodeURIComponent(codice);
            const res = await fetch(percorso + (nProva ? '?anteprima=1' : ''), { cache: 'no-store' });
            if (!res.ok) throw new Error('Opinioni non disponibili');
            const dati = await res.json();
            testi = nProva ? dati.opinioni : dati;
            frasiProva = dati.frasi_prova || [];
            if (!Array.isArray(testi)) throw new Error('Opinioni non disponibili');
        } catch {
            if (decisioneMostrata === chiave) stato.textContent = 'Opinioni non disponibili.';
            return;
        }
        if (decisioneMostrata !== chiave) return;
        function aggiungiTrascrizione(testo, prova = false) {
            const riga = document.createElement('li');
            riga.classList.toggle('dec-opinione-estesa', testo.length > 220);
            if (prova) {
                const etichetta = document.createElement('span');
                etichetta.className = 'dec-opinione-prova';
                etichetta.textContent = 'Opinione di prova';
                riga.appendChild(etichetta);
            }
            const citazione = document.createElement('blockquote');
            citazione.textContent = testo;
            riga.appendChild(citazione);
            lista.appendChild(riga);
        }
        for (const testo of testi) aggiungiTrascrizione(testo);
        if (frasiProva.length) {
            for (let i = 0; i < nProva; i++) aggiungiTrascrizione(frasiProva[i % frasiProva.length], true);
        }
        lista.hidden = !lista.childElementCount;
        lista.scrollTop = 0;
        stato.textContent = lista.hidden ? 'Nessuna opinione da mostrare.' : '';
        avviaVociFluttuanti(chiave);
    }
    function fermaVociFluttuanti(svuota = true) {
        flussoOpinioni = null;
        if (svuota) {
            const scena = $('decVociFluttuanti');
            scena.getAnimations({ subtree: true }).forEach((a) => a.cancel());
            scena.replaceChildren();
        }
    }
    function inserisciBrano(carta, caratteri, altezza) {
        const citazione = carta.querySelector('blockquote');
        let minimo = 1, massimo = caratteri.length;
        while (minimo < massimo) {
            const mezzo = Math.ceil((minimo + massimo) / 2);
            citazione.textContent = caratteri.slice(0, mezzo).join('');
            if (carta.offsetHeight <= altezza) minimo = mezzo;
            else massimo = mezzo - 1;
        }
        let fine = minimo;
        if (fine < caratteri.length && !/\s/.test(caratteri[fine])) {
            while (fine > 0 && !/\s/.test(caratteri[fine - 1])) fine--;
            if (fine === 0) fine = minimo;
        }
        citazione.textContent = caratteri.slice(0, fine).join('').trimEnd();
        return caratteri.slice(fine).join('').trimStart();
    }
    function avviaVociFluttuanti(chiave) {
        const scena = $('decVociFluttuanti'), lista = $('decOpinioni');
        if (flussoOpinioni || decisioneMostrata !== chiave || !$('tondoDecisione').classList.contains('in-stesura')) return;
        const voci = Array.from(lista.children, (voce) => {
            const testo = voce.querySelector('blockquote').textContent;
            return { voce, testo, resto: testo };
        }).filter((v) => v.testo.trim());
        if (!voci.length) return;
        const flusso = { chiave };
        flussoOpinioni = flusso;
        const altezza = scena.clientHeight;
        const spazioCentro = $('decStato').offsetHeight / 2 + 10;
        const fasciaAlta = [$('decArticolo').offsetHeight + 5, altezza / 2 - spazioCentro];
        const fasciaBassa = [altezza / 2 + spazioCentro, altezza - 4];
        const spazioSopra = fasciaAlta[1] - fasciaAlta[0] >= 42;
        let prossima = 0;

        function emetti(corsia, passaggio) {
            if (flussoOpinioni !== flusso) return;
            const v = voci[prossima++ % voci.length];
            const carta = document.createElement('div');
            carta.className = 'dec-voce-fluttuante';
            carta.append(...Array.from(v.voce.children, (elemento) => elemento.cloneNode(true)));
            const sopra = spazioSopra && (voci.length === 1 ? passaggio % 2 === 0 : corsia === 0);
            const [inizio, fine] = sopra ? fasciaAlta : fasciaBassa;
            const x = [36, 64, 48][(passaggio + corsia) % 3];
            Object.assign(carta.style, { left: x + '%', top: (inizio + fine) / 2 + 'px', opacity: riduci ? '1' : '0' });
            scena.appendChild(carta);
            v.resto = inserisciBrano(carta, Array.from(v.resto), Math.max(35, fine - inizio - 14)) || v.testo;
            if (riduci) return;
            const dx = x < 50 ? 13 : -13, dy = sopra ? 9 : -9;
            const movimento = (x, y, scala) => 'translate(-50%, -50%) translate(' + x + 'px, ' + y + 'px) scale(' + scala + ')';
            const animazione = carta.animate([
                { opacity: 0, transform: movimento(-dx, -dy, .985), easing: 'ease-out' },
                { opacity: 1, offset: .2 },
                { opacity: 1, offset: .76, easing: 'ease-in' },
                { opacity: 0, transform: movimento(dx, dy, 1.015) }
            ], { duration: 4600 + corsia * 450, fill: 'both' });
            animazione.finished.then(() => {
                carta.remove();
                setTimeout(() => emetti(corsia, passaggio + 1), 180);
            }, () => {});
        }

        emetti(0, 0);
        if (!riduci && spazioSopra && voci.length > 1) setTimeout(() => emetti(1, 0), 1150);
    }
    async function riunisciOpinioni() {
        const scena = $('decVociFluttuanti');
        fermaVociFluttuanti(false);
        const centro = $('tondoDisco').getBoundingClientRect();
        const movimenti = Array.from(scena.children, (carta) => {
            const css = getComputedStyle(carta);
            const opacita = Number(css.opacity), posizione = css.transform;
            const box = carta.getBoundingClientRect();
            carta.getAnimations().forEach((a) => a.cancel());
            if (opacita < .12) {
                carta.remove();
                return Promise.resolve();
            }
            const dx = centro.left + centro.width / 2 - box.left - box.width / 2;
            const dy = centro.top + centro.height / 2 - box.top - box.height / 2;
            return carta.animate([
                { opacity: opacita, transform: posizione },
                { opacity: opacita * .84, offset: .38, easing: 'ease-out' },
                { opacity: 0, transform: 'translate(' + dx + 'px, ' + dy + 'px) ' + posizione + ' scale(.24)' }
            ], { duration: 820, easing: 'cubic-bezier(.35,.07,.42,1)', fill: 'both' }).finished.finally(() => carta.remove());
        });
        await Promise.allSettled(movimenti);
    }
    async function mostraProvvedimentoPronto(proposta, chiave, prova, inizio) {
        if (decisioneMostrata !== chiave) return;
        if (!riduci) {
            // Lascia vedere la stesura anche quando la proposta è già in cache.
            await pausa(Math.max(0, 1600 - (performance.now() - inizio)));
            if (decisioneMostrata !== chiave) return;
            await riunisciOpinioni();
        }
        if (decisioneMostrata !== chiave) return;
        fermaVociFluttuanti();
        $('tondoDecisione').classList.remove('in-stesura');
        $('decTitolo').textContent = proposta.titolo || proposta.sintesi || '';
        $('decNota').textContent = prova ? 'PROPOSTA GENERATA PER L’ANTEPRIMA CON OPINIONI DI PROVA.'
            : 'PROPOSTA SCRITTA DA UN MODELLO LINGUISTICO A PARTIRE DALLE OPINIONI.';
        mostraTestoFinale(proposta);
        $('decStato').textContent = prova ? 'Esito di prova' : '';
        $('btnVediProvvedimento').hidden = false;
    }
    async function caricaProvvedimentoDecisione(codice, chiave, numero, prova) {
        const stato = $('decStato');
        const inizio = performance.now();
        $('tondoDecisione').classList.add('in-stesura');
        $('btnRiprovaProvvedimento').hidden = true;
        const titolo = document.createElement('strong');
        titolo.className = 'dec-articolo dec-articolo-in-corso';
        titolo.textContent = $('decArticolo').textContent;
        stato.replaceChildren(titolo, ' Provvedimento in corso…');
        avviaVociFluttuanti(chiave);
        try {
            const articolo = encodeURIComponent(codice);
            const percorso = prova ? '/turno/' + numero + '/provvedimento-prova/' + articolo : '/provvedimento/' + articolo;
            const opzioni = { method: 'POST' };
            if (prova) {
                opzioni.headers = { 'Content-Type': 'application/json' };
                opzioni.body = JSON.stringify({ opinioni_prova: opinioniProva.get(codice) || 0 });
            }
            const res = await fetch(percorso, opzioni);
            const p = await res.json();
            if (!res.ok || !p?.testo) throw new Error('Provvedimento non disponibile');
            await mostraProvvedimentoPronto(p, chiave, prova, inizio);
        } catch {
            if (decisioneMostrata !== chiave) return;
            fermaVociFluttuanti();
            $('tondoDecisione').classList.remove('in-stesura');
            stato.textContent = 'Provvedimento non disponibile.';
            $('btnRiprovaProvvedimento').hidden = false;
        }
    }
    function mostraDecisione() {
        const t = turnoStato;
        const tondo = $('tondo');
        const conteggi = conteggiGrafico();
        const prova = opinioniProva.size > 0;
        const vince = prova ? scegliVincitoreProva(conteggi) : String(t.vincitore || '');
        tondo.classList.add('deciso');
        const chiaveGrafico = JSON.stringify([t.numero, vince, Array.from(conteggi)]);
        const anima = !!vince && (spicchi?.voci.find((v) => v.vince)?.codice !== vince);
        if (spicchi?.chiaveDecisione !== chiaveGrafico) {
            preparaSpicchi({ vince, anima }, conteggi);
            spicchi.chiaveDecisione = chiaveGrafico;
        }
        const chiave = prova ? t.numero + '|prova|' + vince + '|' + (opinioniProva.get(vince) || 0) : t.numero + '|' + vince;
        if (decisioneMostrata === chiave) return;
        decisioneMostrata = chiave;
        const voce = (t.articoli || []).find((a) => String(a.codice) === vince);
        const titolo = (articoli[vince] && articoli[vince].titolo) || (voce && voce.titolo) || '';
        const articolo = vince ? 'Art. ' + vince + (titolo ? ' · ' + titolo : '') : '';
        $('decArticolo').textContent = articolo;
        $('decArticoloProposta').textContent = articolo;
        $('decAttesa').hidden = false;
        $('decAttesa').inert = false;
        $('decRisultato').hidden = true;
        $('decRisultato').inert = true;
        $('decVoci').hidden = !vince;
        $('tondoDecisione').classList.remove('in-stesura', 'mostra-trascrizioni');
        fermaVociFluttuanti();
        $('btnVediProvvedimento').hidden = true;
        $('btnRiprovaProvvedimento').hidden = true;
        $('decStato').textContent = prova ? 'Esito di prova'
            : (vince ? 'Provvedimento in corso…' : 'Nessuna opinione in questo turno');
        if (anima && !riduci) {
            tondo.classList.remove('esito-visibile');
            setTimeout(() => {
                if (decisioneMostrata === chiave) tondo.classList.add('esito-visibile');
            }, 620);
        } else {
            tondo.classList.add('esito-visibile');
        }
        if (!vince) return;
        caricaOpinioniDecisione(chiave, t.numero, vince, opinioniProva.get(vince) || 0);
        caricaProvvedimentoDecisione(vince, chiave, t.numero, prova);
    }
    async function cambiaVistaProvvedimento(provvedimento) {
        const entrante = $(provvedimento ? 'decRisultato' : 'decAttesa');
        const uscente = $(provvedimento ? 'decAttesa' : 'decRisultato');
        if (!entrante.hidden || uscente.inert) return;
        const chiave = decisioneMostrata;
        if (!provvedimento) $('tondoDecisione').classList.add('mostra-trascrizioni');
        entrante.hidden = false;
        entrante.inert = false;
        uscente.inert = true;
        if (provvedimento) $('decRisultatoTesto').scrollTop = 0;
        $(provvedimento ? 'btnOpinioniTurno' : 'btnVediProvvedimento').focus({ preventScroll: true });
        if (riduci) {
            uscente.hidden = true;
            return;
        }
        const uscita = uscente.animate([{ opacity: 1 }, { opacity: 0, transform: 'translateY(-4px)' }],
            { duration: 230, easing: 'ease-in', fill: 'forwards' });
        const ingresso = entrante.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'translateY(0)' }],
            { duration: 430, delay: 90, easing: 'cubic-bezier(.24,.65,.35,1)', fill: 'both' });
        await Promise.allSettled([uscita.finished, ingresso.finished]);
        if (decisioneMostrata === chiave) uscente.hidden = true;
        uscita.cancel();
        ingresso.cancel();
    }
    function aggiornaPulsanteTurno() {
        const b = $('btnTurno'), concluso = turnoStato && turnoStato.stato === 'concluso';
        const testo = concluso ? 'NUOVO TURNO' : 'FAST FORWARD ▸▸';
        if (b.textContent !== testo) b.textContent = testo;
        b.classList.toggle('attesa', ffInCorso);
        const pausa = $('btnPausa');
        pausa.textContent = turnoStato && turnoStato.in_pausa ? 'RIPRENDI' : 'PAUSA';
        pausa.disabled = !turnoStato || concluso || ffInCorso;
        $('indicazioneRegistrazione').hidden = !puoParlare();
        $('btnAddOpinion').disabled = !turnoStato || ffInCorso || !(Object.keys(articoli).length || turnoStato.articoli?.length);
        document.body.classList.toggle('turno-in-pausa', !!(turnoStato && turnoStato.in_pausa));
    }
    async function alternaPausa() {
        if (!turnoStato || turnoStato.stato !== 'aperto' || ffInCorso) return;
        ffInCorso = true; aggiornaPulsanteTurno();
        try {
            const res = await fetch('/turno/pausa', { method: 'POST' });
            if (!res.ok) throw new Error('Pausa non disponibile: HTTP ' + res.status);
            turnoStato = await res.json();
            turnoLetto = performance.now();
            if (fase === 'inizio') mostraRiposo();
        } catch (e) {
            console.error(e);
            await leggiTurno();
        } finally {
            ffInCorso = false;
            aggiornaPulsanteTurno();
        }
    }
    // FAST FORWARD: il countdown corre fino a zero in poco più di un secondo, poi il turno si chiude
    async function avantiVeloce() {
        if (ffInCorso || !turnoStato) return;
        if (turnoStato.stato === 'concluso') {
            ffInCorso = true; aggiornaPulsanteTurno();
            try { await fetch('/turno/nuovo', { method: 'POST' }); } catch (e) {}
            ultimoCodice = ''; decisioneMostrata = '';
            await leggiTurno();
            ffInCorso = false; aggiornaPulsanteTurno();
            if (fase === 'inizio') mostraRiposo();
            return;
        }
        if (fase !== 'inizio') return;
        ffInCorso = true; aggiornaPulsanteTurno();
        avantiFino = performance.now() + (riduci ? 0 : 1400);
        await pausa(riduci ? 0 : 1500);
        try {
            const res = await fetch('/turno/avanti', { method: 'POST' });
            if (!res.ok) throw new Error('Fast Forward non disponibile');
            applicaTurno(await res.json());
        } catch {
            await leggiTurno();
        } finally {
            avantiFino = 0;
            ffInCorso = false;
            aggiornaPulsanteTurno();
        }
    }

    // il resto della frase svanisce; le parole chiave restano nella loro posizione e poi volano direttamente all'articolo
    async function preparaParoleArticolo(segni) {
        const disco = $('tondoDisco'), strato = $('tondoPezzi');
        strato.replaceChildren();
        const rd = disco.getBoundingClientRect();
        const fs = getComputedStyle($('tondoFrase')).fontSize;
        const pezzi = segni.map((s) => {
            const r = s.getClientRects()[0] || s.getBoundingClientRect();      // un concetto lungo può andare a capo
            const el = document.createElement('span');
            el.className = 'pezzo';
            el.textContent = s.textContent;
            el.style.fontSize = fs;
            el.style.left = (r.left - rd.left) + 'px';
            el.style.top = (r.top - rd.top) + 'px';
            strato.appendChild(el);
            return el;
        });
        $('tondo').classList.add('diviso');
        await pausa(riduci ? 0 : 250);
        return pezzi;
    }

    // ==================================================================== 03 associazione
    function mostraEsito(dati) {
        impostaFase('esito');
        $('tondo').classList.add('grafico-via');                  // la classifica lascia il posto ai due articoli
        const org = focus;
        const box = $('tondoArticoli');
        box.replaceChildren();
        const codice = codiceDi(dati.articolo);
        const principale = dati.nuovo_diritto ? dati.titolo_articolo : ((articoli[codice] && articoli[codice].titolo) || dati.titolo_articolo);
        const voci = [[codice, principale]];
        const alt = dati.alternativa ? String(dati.alternativa) : '';
        if (alt && alt !== codice && articoli[alt]) voci.push([alt, articoli[alt].titolo]);
        voci.forEach(([numero, titolo], i) => {
            const d = document.createElement('div');
            d.className = 'tondo-art';
            const a = document.createElement('span');
            a.textContent = 'art. ' + numero + ' – ';
            const t = document.createElement('span');
            t.className = 'titolo';
            t.textContent = String(titolo || '');
            d.append(a, t);
            box.appendChild(d);
            setTimeout(() => d.classList.add('visibile'), (riduci ? 0 : 600) + i * 500);   // uno dopo l'altro
        });
        // stessa dimensione per le due pillole: se un titolo è lungo, si rimpiccioliscono entrambe
        const lungo = voci.some(([n, t]) => ('art. ' + n + ' – ' + t).length > 34);
        box.querySelectorAll('.tondo-art').forEach((d) => d.classList.toggle('lungo', lungo));
        if (org) richiediProvvedimento(org);
        aggiornaTestoCavita();
        timerFase = setTimeout(() => { if (fase === 'esito') tornaPanoramica(); }, SECONDI_ESITO * 1000);
    }

    function torna(destinazione) {
        sequenza++;
        // dall'esito alla visualizzazione: si entra nel gruppo dell'articolo appena toccato
        if (destinazione === 'panoramica' && focus && gruppoDi(focus)) impostaGruppo(gruppoDi(focus).indice);
        $('volo').replaceChildren();
        if (attesa && attesa.cella) Organismi.rilascia(attesa.cella, null, performance.now());
        attesa = null;
        focus = null;
        testoDaConfermare = null;
        impostaFase(destinazione);
    }
    const tornaPanoramica = () => torna('panoramica');
    const tornaInizio = () => torna('inizio');

    // ==================================================================== dettaglio
    function apriDettaglio(org) {
        if (!org || !(fase === 'panoramica' || fase === 'dettaglio')) return;
        focus = org;
        if (gruppoDi(org)) impostaGruppo(gruppoDi(org).indice);   // chiudendo il dettaglio si torna agli articoli del suo gruppo
        impostaFase('dettaglio');
        $('dettaglio').scrollTop = 0;
        riempiDettaglio(org);
        aggiornaTestoCavita();
        richiediProvvedimento(org);
        $('btnChiudi').focus({ preventScroll: true });
    }
    function chiudiDettaglio() {
        if (fase !== 'dettaglio') return;
        focus = null;
        impostaFase('panoramica');
    }

    function riempiDettaglio(org) {
        const corpo = $('dettCorpo');
        const scorrimento = $('dettaglio').scrollTop;
        corpo.replaceChildren();
        const crea = (tag, classe, testo, padre) => {
            const e = document.createElement(tag);
            if (classe) e.className = classe;
            if (testo !== null && testo !== undefined) e.textContent = testo;
            if (padre) padre.appendChild(e);
            return e;
        };
        const sezione = (etichetta) => { const s = crea('section', 'dett-sezione', null, corpo); crea('p', 'dett-etichetta', etichetta, s); return s; };
        const info = infoArticolo(org);
        const n = org.opinioni.length;

        const s1 = sezione('01 — ARTICOLO');
        const art = crea('div', 'dett-articolo', null, s1);
        crea('span', 'dett-numero', org.codice.toUpperCase(), art);
        const tit = crea('div', null, null, art);
        crea('p', 'dett-titolo', org.titolo, tit);
        crea('p', 'dett-area', org.nuovo ? 'NUOVO DIRITTO PROPOSTO DAI CITTADINI' : (String(org.tema).toUpperCase() + (info ? ' · ' + info.argomento.toUpperCase() : '')), tit);

        const s2 = sezione('02 — PARTECIPAZIONE');
        const part = crea('div', 'dett-partecipa', null, s2);
        crea('span', 'dett-quante', due(n), part);
        const ultima = org.opinioni[n - 1];
        crea('span', 'micro', (n === 1 ? 'OPINIONE ASSOCIATA' : 'OPINIONI ASSOCIATE') + (ultima ? ' · ULTIMA ALLE ' + String(ultima.orario || '').slice(0, 5) : ''), part);
        const concetti = Object.values(org.concetti).sort((a, b) => b.n - a.n).slice(0, 8);
        if (concetti.length) {
            const box = crea('div', 'dett-concetti', null, s2);
            for (const c of concetti) { const sp = crea('span', null, c.testo, box); if (c.n > 1) crea('b', null, '×' + c.n, sp); }
        }

        const s3 = sezione('03 — MODIFICA PROPOSTA');
        const p = org.provvedimento;
        const bottone = (testo) => { const b = crea('button', 'azione dett-riprova', testo, s3); b.type = 'button'; b.addEventListener('click', () => richiediProvvedimento(org)); };
        if (org.provvStato === 'attesa') {
            crea('p', 'dett-attesa', p ? 'Aggiorno la modifica con le nuove opinioni' : 'Sto scrivendo la modifica a partire dalle opinioni', s3);
        } else if (org.provvStato === 'errore' && !p) {
            crea('p', 'dett-attesa', org.provvErrore || 'La modifica non è disponibile ora.', s3).classList.remove('dett-attesa');
            bottone('RIPROVA');
        }
        if (p) {
            if (p.titolo) crea('p', 'dett-misura', p.titolo, s3);
            crea('p', 'dett-intervento', String(p.intervento || '').toUpperCase(), s3);
            crea('p', 'dett-testo', '«' + p.testo + '»', s3);
            if (p.sintesi && p.sintesi !== p.titolo) crea('p', 'dett-sintesi', p.sintesi, s3);
            crea('p', 'dett-nota', 'PROPOSTA SCRITTA DA UN MODELLO LINGUISTICO A PARTIRE DA ' + p.basato_su + (p.basato_su === 1 ? ' OPINIONE' : ' OPINIONI')
                + (p.orario ? ' ALLE ' + String(p.orario).slice(0, 5) : '') + '. NON È UNA MODIFICA UFFICIALE DELLA COSTITUZIONE.', s3);
            if (p.basato_su < n && org.provvStato !== 'attesa') bottone('AGGIORNA CON LE NUOVE OPINIONI');
        } else if (org.provvStato !== 'attesa' && org.provvStato !== 'errore') {
            bottone('SCRIVI LA MODIFICA');
        }

        const s4 = sezione('04 — OPINIONI ORIGINALI');
        const lista = crea('ol', 'dett-opinioni', null, s4);
        org.opinioni.slice().reverse().forEach((item, i) => {
            const li = crea('li', null, null, lista);
            crea('p', 'dett-ora', String(item.orario || '').slice(0, 5) + (i === n - 1 ? ' · GENESI' : ''), li);
            scriviConEvidenze(crea('p', 'dett-opinione', null, li), item.testo, item, '“', '”');
        });
        $('dettaglio').scrollTop = scorrimento;
    }

    // ==================================================================== comandi di servizio
    let simulazioneInCorso = false;
    async function simula() {
        if (simulazioneInCorso) return;
        simulazioneInCorso = true;
        const b = $('btnSimula');
        b.classList.add('attesa');
        b.textContent = 'OPINIONE IN ARRIVO…';
        try { await fetch('/test_td', { method: 'POST' }); } catch (e) {}
        simulazioneInCorso = false;
        b.classList.remove('attesa');
        b.textContent = '+ SIMULA OPINIONE';
        controllaNuoviDati(true);
    }
    // il primo clic arma il comando, il secondo (entro 4 secondi) svuota archivio e schermo
    let armato = 0, azzeramentoInCorso = false;
    function disarma() {
        clearTimeout(armato);
        armato = 0;
        $('btnAzzera').classList.remove('armato', 'attesa');
        $('btnAzzera').textContent = 'AZZERA';
    }
    async function azzera() {
        if (azzeramentoInCorso) return;
        const b = $('btnAzzera');
        if (!armato) {
            b.classList.add('armato');
            b.textContent = 'CONFERMA AZZERAMENTO';
            armato = setTimeout(disarma, 4000);
            return;
        }
        clearTimeout(armato);
        azzeramentoInCorso = true;
        b.classList.remove('armato');
        b.classList.add('attesa');
        b.textContent = 'AZZERAMENTO…';
        let riuscito = false;
        try { riuscito = (await fetch('/azzera', { method: 'POST' })).ok; } catch (e) {}
        azzeramentoInCorso = false;
        disarma();
        if (riuscito) { azzeraVisualizzazione(); controllaNuoviDati(true); }
        else { b.textContent = 'AZZERAMENTO NON RIUSCITO'; setTimeout(disarma, 2500); }
    }

    // ==================================================================== eventi
    $('cerchio').addEventListener('click', premiCerchio);
    $('cerchio').addEventListener('pointermove', (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        e.currentTarget.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
    });
    $('tondoDisco').addEventListener('scroll', (e) => { e.currentTarget.scrollTop = 0; e.currentTarget.scrollLeft = 0; });
    // dentro il tondo: all'inizio si comincia, mentre si parla si finisce, sugli articoli si passa alla panoramica
    $('tondoDisco').addEventListener('click', (e) => {
        if (e.target.closest('button')) return;
        if ((fase === 'inizio' || fase === 'avviso') && puoParlare()) avviaAscolto();
        else if (fase === 'ascolto') fermaAscolto();
    });
    $('btnTurno').addEventListener('click', (e) => { e.currentTarget.blur(); avantiVeloce(); });
    $('btnConferma').addEventListener('click', confermaInvio);
    $('btnRiregistra').addEventListener('click', riregistra);
    $('btnPausa').addEventListener('click', alternaPausa);
    $('btnAddOpinion').addEventListener('click', aggiungiOpinioneProva);
    $('btnVediProvvedimento').addEventListener('click', () => cambiaVistaProvvedimento(true));
    $('btnOpinioniTurno').addEventListener('click', () => cambiaVistaProvvedimento(false));
    $('btnRiprovaProvvedimento').addEventListener('click', () => {
        const vincitore = spicchi?.voci.find((v) => v.vince);
        if (turnoStato?.stato === 'concluso' && vincitore) {
            caricaProvvedimentoDecisione(vincitore.codice, decisioneMostrata, turnoStato.numero, opinioniProva.size > 0);
        }
    });
    $('btnTorna').addEventListener('click', tornaPanoramica);
    $('btnParlaAncora').addEventListener('click', () => { tornaInizio(); avviaAscolto(); });
    $('btnEsplora').addEventListener('click', (e) => { e.currentTarget.blur(); if (fase === 'inizio') impostaFase('panoramica'); });
    $('btnRiprova').addEventListener('click', () => { if (fase === 'avviso') avviaAscolto(); });
    // durante l'ascolto il timer al centro è anche il comando per finire
    $('anello').addEventListener('click', (e) => { if (fase === 'ascolto' && !e.target.closest('button')) fermaAscolto(); });

    $('btnChiudi').addEventListener('click', chiudiDettaglio);
    $('btnGruppi').addEventListener('click', (e) => { e.currentTarget.blur(); if (fase === 'panoramica') impostaGruppo(-1); });
    $('btnSimula').addEventListener('click', simula);
    $('btnAzzera').addEventListener('click', azzera);
    $('btnRegistro').addEventListener('click', () => {
        const aperto = document.body.classList.toggle('registro-aperto');
        $('btnRegistro').setAttribute('aria-expanded', aperto ? 'true' : 'false');
    });

    canvas.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        puntatore.x = e.clientX; puntatore.y = e.clientY; puntatore.dentro = true;
    });
    canvas.addEventListener('pointerleave', () => { puntatore.dentro = false; });
    canvas.addEventListener('click', (e) => {
        const org = organismoSotto(e.clientX, e.clientY);
        if (fase === 'panoramica' && org && org.gruppo) impostaGruppo(org.indice);
        else if (fase === 'panoramica' && org) apriDettaglio(org);
        else if (fase === 'dettaglio' && org && org !== focus) apriDettaglio(org);
        else if (fase === 'panoramica') chiudiRegistro();
    });

    // spazio (o un pulsante fisico che "preme" lo spazio) = premere il cerchio; Esc = indietro
    // un passo indietro dentro l'esperienza (Esc, o il tasto indietro del browser)
    function indietro() {
        if (fase === 'dettaglio') chiudiDettaglio();
        else if (fase === 'ascolto') annullaAscolto();
        else if (fase === 'esito' || fase === 'avviso' || fase === 'conferma') tornaInizio();
        else if (fase === 'panoramica' && document.body.classList.contains('registro-aperto')) chiudiRegistro();
        else if (fase === 'panoramica' && gruppoAperto >= 0) impostaGruppo(-1);
        else if (fase === 'panoramica') impostaFase('inizio');
    }
    // il tasto indietro del browser non deve uscire dalla pagina (finirebbe sulle viste vecchie):
    // una voce "di guardia" nella cronologia lo intercetta e lo trasforma in un passo indietro qui dentro.
    // Chrome ignora le voci aggiunte senza un gesto della persona, quindi la guardia si rimette a ogni tocco o tasto.
    let guardia = false;
    function mettiGuardia() {
        if (guardia) return;
        try { history.pushState({ materia: 'guardia' }, ''); guardia = true; } catch (e) {}
    }
    ['pointerdown', 'keydown'].forEach((tipo) => window.addEventListener(tipo, mettiGuardia, { capture: true }));
    window.addEventListener('popstate', () => {
        guardia = false;
        indietro();
        mettiGuardia();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { indietro(); return; }
        // E: dall'inizio si apre la panoramica (come il link ESPLORA LA MATERIA)
        // N: chi gestisce l'installazione avvia un nuovo turno quando quello in vista è concluso
        if ((e.key === 'n' || e.key === 'N') && fase === 'inizio' && !e.repeat && turnoStato && turnoStato.stato === 'concluso') { avantiVeloce(); return; }
        if (e.code !== 'Space' || e.repeat) return;
        if (e.target && e.target.closest && e.target.closest('button, input, textarea')) return;
        e.preventDefault();
        if (fase === 'dettaglio') { chiudiDettaglio(); return; }
        premiCerchio();
    });

    window.addEventListener('resize', () => {
        if (renderer) renderer.ridimensiona();
        if (flussoOpinioni) {
            const { chiave } = flussoOpinioni;
            fermaVociFluttuanti();
            avviaVociFluttuanti(chiave);
        }
        layoutSporco = true;
    });

    // nessuno tocca la panoramica (o il dettaglio) per un po': si torna al cerchio
    let ultimaAttivita = performance.now();
    ['pointerdown', 'pointermove', 'keydown', 'wheel'].forEach((tipo) => window.addEventListener(tipo, () => { ultimaAttivita = performance.now(); }, { passive: true, capture: true }));
    setInterval(() => {
        if ((fase === 'panoramica' || fase === 'dettaglio') && performance.now() - ultimaAttivita > SECONDI_INATTIVITA * 1000) {
            focus = null;
            impostaFase('inizio');
        }
    }, 2000);

    // ==================================================================== avvio
    creaGruppi();
    impostaFase('inizio');
    aggiornaStatistiche();
    aggiornaDiscussi();
    aggiornaUltima();
    fetch('/articoli', { cache: 'no-store' }).then((r) => r.json()).then((a) => {
        articoli = a || {};
        aggiornaDiscussi();
        aggiornaPulsanteTurno();
    }).catch(() => {});
    controllaNuoviDati(true);
    setInterval(controllaNuoviDati, INTERVALLO_DATI_MS);
    leggiTurno();
    setInterval(leggiTurno, INTERVALLO_TURNO_MS);
    setInterval(aggiornaTimer, 250);
    requestAnimationFrame(frame);

    // per le prove dalla console
    // per le prove: la classifica a spicchi ferma in uno stato ('piccolo' o 'grande'), sull'articolo indicato
    async function provaSpicchi(articolo, stato) {
        await leggiTurno();
        impostaFase('concetti');
        $('tondo').classList.add('anello-attivo', 'diviso');
        ultimoCodice = codiceDi(articolo);
        preparaSpicchi({ mio: ultimoCodice, senzaNuova: true });
        $('tondo').classList.add('grafico-piccolo');
        if (stato === 'grande') { await alimentaSpicchi([], () => true); $('tondo').classList.replace('grafico-piccolo', 'grafico-grande'); }
    }
    window.Materia = { provaSpicchi: provaSpicchi, provaConcetti: (dati) => { focus = perChiave[chiaveDi(dati)] || null; return mostraConcetti(dati, ++sequenza); }, get organismi() { return organismi; }, get gruppi() { return gruppi; }, apriGruppo: impostaGruppo, get fase() { return fase; }, renderer: renderer, apriDettaglio: apriDettaglio };
})();
