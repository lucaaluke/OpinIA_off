/* OpinIA — logica dell'interfaccia
 * Fasi della voce: grafico -> pronto -> ascolto -> trascrizione -> conferma -> analisi -> concetti -> grafico
 *       panoramica <-> dettaglio (clic su un organismo, sul registro o sugli articoli più discussi)
 * Le rotte del server sono le stesse di sempre: /trascrivi, /analizza, /dati, /provvedimento/<codice>, /provvedimenti,
 * /test_td, /azzera, più /articoli (titolo e argomento breve di ogni articolo).
 */
import { animaAccesso, avviaContatoreAccesso, mostraCerchiAccesso, sfumaTestoAccesso } from './accesso/animazione.js';
import { animaRegistrazione, creaIndicatoreRegistrazione, fasiRegistrazione, sfumaParoleRegistrazione } from './registrazione.js';
import { animaAssegnazione, preparaLogoArticoli } from './articoli/animazione.js';
import { avviaTessuto } from './tessuto.js';

(function () {
    'use strict';

    const $ = (id) => document.getElementById(id);
    const aggiornaIndicatoreRegistrazione = creaIndicatoreRegistrazione($('recAnello'));
    const DURATA_MAX_SECONDI = 60;     // una registrazione si ferma da sola dopo un minuto
    const SECONDI_ESITO = 15;          // i due articoli restano tanto, poi si passa alla panoramica
    const SECONDI_AVVISO = 7;
    const SECONDI_INATTIVITA = 75;     // la panoramica e il dettaglio, se nessuno li tocca, tornano all'inizio
    const INTERVALLO_DATI_MS = 3000;
    const INTERVALLO_TURNO_MS = 3000;
    const INTERVALLO_PARTECIPANTI_MS = 150;   // contatore dimostrativo dell'accesso: una persona in più ogni 150 ms
    const MAX_VOCI_FLUSSO = 240;
    const COLORI = [['#4e73f5', '#ffffff'], ['#ffdde2', '#19214a'], ['#dfc2f2', '#19214a'], ['#8b89e8', '#ffffff']];
    const riduci = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (riduci) Organismi.CONFIG.MOTO = 0;
    avviaTessuto($('tessuto'), $('tondo'), $('accesso'), riduci);   // la seta nel cerchio: segue da sola fasi e voce

    const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
    const finisciAnimazioni = (animazioni) => Promise.allSettled(animazioni.map((a) => a.finished));
    const limita = (x, a, b) => Math.min(b, Math.max(a, x));
    const due = (n) => String(n).padStart(2, '0');
    const normalizza = (t) => String(t || '').replace(/\s+/g, ' ').trim();

    // ==================================================================== fasi
    const GRUPPI = {
        inizio: 'inizio', panoramica: 'riposo', pronto: 'voce', ascolto: 'voce', trascrizione: 'voce', conferma: 'voce', avviso: 'voce',
        analisi: 'lettura', concetti: 'lettura', esito: 'esito', dettaglio: 'dettaglio'
    };
    const TESTI_CERCHIO = {
        inizio: ['INIZIA A', 'PARLARE'], pronto: ['INIZIA A', 'PARLARE'], panoramica: ['INIZIA A', 'PARLARE'], ascolto: ['TOCCA PER', 'FINIRE'], trascrizione: ['TRASCRIVO'],
        conferma: ['È GIUSTO?'], avviso: ['RIPROVA'], analisi: [''], concetti: [''], esito: ['PARLA', 'ANCORA'], dettaglio: ['INIZIA A', 'PARLARE']
    };
    let fase = 'inizio';
    let contestoRegistrazione = null;
    let timerFase = 0;
    let sequenza = 0;                  // annulla le animazioni di un percorso interrotto

    function impostaFase(nuova, mantieniGrafico = false) {
        if (nuova !== 'concetti') proseguiDaiConcetti?.();
        if (fase === 'analisi' && nuova !== fase) {
            azzeraTappe();
            $('tondo').classList.remove('analisi-risultato');
        }
        contestoRegistrazione?.revert();
        contestoRegistrazione = null;
        fase = nuova;
        document.body.dataset.fase = nuova;
        document.body.dataset.gruppo = GRUPPI[nuova];
        const registrazione = fasiRegistrazione.has(nuova);
        document.body.toggleAttribute('data-rec', registrazione);
        if (registrazione) {
            const ascolto = nuova === 'ascolto';
            const comando = $('btnRec');
            comando.textContent = ascolto ? '' : 'Tieni premuto per registrare';
            comando.setAttribute('aria-label', ascolto ? 'Ferma la registrazione' : 'Tieni premuto per registrare. Puoi anche fare clic per iniziare.');
            contestoRegistrazione = animaRegistrazione($('tondo'), nuova, riduci);
        }
        if (nuova !== 'panoramica' && nuova !== 'dettaglio') document.body.classList.remove('sopra-organismo');
        clearTimeout(timerFase);
        const testo = $('cerchioTesto');
        testo.replaceChildren();
        TESTI_CERCHIO[nuova].forEach((riga, i) => { if (i) testo.appendChild(document.createElement('br')); testo.appendChild(document.createTextNode(riga)); });
        $('cerchio').setAttribute('aria-label', nuova === 'ascolto' ? 'Termina la registrazione' : (nuova === 'avviso' ? 'Riprova a registrare' : 'Inizia a parlare'));
        $('dettaglio').setAttribute('aria-hidden', nuova === 'dettaglio' ? 'false' : 'true');
        if (nuova !== 'panoramica') chiudiRegistro();
        if (nuova === 'inizio') {
            impostaGruppo(-1);
            pulisciTondo(mantieniGrafico);
            if (!mantieniGrafico) mostraRiposo();
        }
        aggiornaLedAzioneArduino();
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
    const assegnazioniDi = (item) => item.assegnazioni?.length ? item.assegnazioni : [item];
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
        const mia = attesa && !attesa.celle.length && normalizza(item.testo) === normalizza(attesa.testo);
        for (const a of assegnazioniDi(item)) {
            const chiave = chiaveDi(a);
            if (!chiave) continue;
            segnaDiscusso(codiceDi(a.articolo));
            const voce = Array.isArray(a.indici_concetti) ? {
                ...item, ...a,
                concetti: a.indici_concetti.map((i) => item.concetti[i]),
                etichette: a.indici_concetti.map((i) => etichettaDi(item, i))
            } : item;
            const org = perChiave[chiave] || creaOrganismo(voce, silenzioso);
            const genesi = org.opinioni.length === 0;
            org.opinioni.push(voce);
            org.ultimo = Number(item.id) || 0;
            registraConcetti(voce, org);
            const cella = Organismi.aggiungiCella(org, voce, mia ? 'attesa' : (silenzioso ? 'ferma' : 'arrivo'), performance.now());
            if (mia) attesa.celle.push(cella);
            aggiungiAlFlusso(voce, org, genesi, silenzioso);
        }
        aggiornaGruppi(silenzioso);
        ultimoItem = item;
        layoutSporco = true;
    }

    // letture di /dati in fila: una lettura richiesta dopo un invio vede sicuramente la nuova opinione
    let catena = Promise.resolve(), inCoda = 0;
    const tondoInMovimento = () => ['ascolto', 'trascrizione', 'conferma', 'analisi', 'concetti'].includes(fase);
    function controllaNuoviDati(forza) {
        if (!forza && (inCoda > 1 || tondoInMovimento())) return catena;
        inCoda++;
        catena = catena.then(leggiDati).catch(() => {}).then(() => { inCoda--; });
        return catena;
    }
    async function leggiDati() {
        const gen = generazione;
        const res = await fetch('/dati', { cache: 'no-store' });
        const dati = await res.json();
        if (!Array.isArray(dati) || gen !== generazione || tondoInMovimento()) return;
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
        ultimaVoce.clear();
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
            if (da >= 0) tratti.push({ da, a: da + ago.length, indice: i });
        });
        tratti.sort((p, q) => p.da - q.da);
        if (apri) contenitore.appendChild(document.createTextNode(apri));
        let cursore = 0;
        for (const t of tratti) {
            if (t.da < cursore) continue;
            if (t.da > cursore) contenitore.appendChild(document.createTextNode(testo.slice(cursore, t.da)));
            const segno = document.createElement('span');
            segno.className = 'ck';
            segno.dataset.colore = String(t.indice % COLORI.length);
            segno.dataset.indice = String(t.indice);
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
        $('ultimaArtTesto').textContent = assegnazioniDi(ultimoItem).map((a) => {
            const org = perChiave[chiaveDi(a)];
            return (org ? nomeArticolo(org) : String(a.articolo).toUpperCase()) + ' — ' + String(a.titolo_articolo || '').toUpperCase();
        }).join(' · ');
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
        requestAnimationFrame(frame);
        aggiornaAnello(ora);
        if (fase === 'inizio') aggiornaTimer();   // l'anello del tempo avanza a ogni fotogramma solo a riposo: durante le animazioni dei concetti basta il giro ogni 250 ms
        if (!DISEGNA_ORGANISMI && fase !== 'panoramica' && fase !== 'dettaglio') {
            tPrec = ora;
            return;
        }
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
    let avvioAscoltoInCorso = false, ascoltoDaArduino = false;
    let arduinoCollegato = false, pulsanteRegistrazionePremuto = false;
    let proseguiDaiConcetti = null;
    let scrittoreArduino = null, statoLedAzioneArduino = null;
    let paginaArduinoAttiva = true;
    const codificaArduino = new TextEncoder();

    function etichettaAscolto() {
        return ascoltoDaArduino ? 'TI ASCOLTO  ·  RILASCIA IL PULSANTE PER FINIRE' : 'TI ASCOLTO  ·  TOCCA IL CERCHIO PER FINIRE';
    }

    // ---------------------------------------------------------------- il tondo
    let paroleMostrate = [];
    function rilasciaOpinioneInAttesa() {
        const ora = performance.now();
        for (const cella of attesa?.celle || []) Organismi.rilascia(cella, null, ora);
        attesa = null;
    }
    function pulisciTondo(mantieniGrafico = false) {
        chiudiElaborazione();
        fermaRotazioneAnello();
        paroleMostrate = [];
        $('tondoFrase').replaceChildren();
        $('tondoFrase').classList.remove(...CLASSI_CONCETTI);
        $('tondoFraseSfocata')?.remove();
        $('tondoArticoli').replaceChildren();
        $('tondoStato').textContent = '';
        $('tondo').classList.remove('diviso', 'anello-attivo', 'grafico-piccolo', 'grafico-grande', 'grafico-via');
        if (!mantieniGrafico) {
            $('tondoSpicchi').replaceChildren();
            spicchi = null;
        }
        $('tondoTempo').textContent = tempoRestante(DURATA_MAX_SECONDI);
        scriviTempo($('recTempoResiduo'), tempoPanoramica(DURATA_MAX_SECONDI).slice(1));
        aggiornaIndicatoreRegistrazione(0);
    }
    function tempoRestante(secondi) {
        const s = Math.max(0, Math.ceil(secondi));
        return Math.floor(s / 60) + ':' + due(s % 60);
    }
    // Il riconoscimento in diretta corregge spesso solo la coda: lascia intatte le parole già visibili.
    function tondoFrase(testo) {
        const p = $('tondoFrase');
        testo = normalizza(testo);
        const parole = testo ? testo.split(' ') : [];
        let comune = 0;
        while (comune < parole.length && parole[comune] === paroleMostrate[comune]) comune++;
        if (comune === parole.length && comune === paroleMostrate.length) return;
        while (p.childNodes.length > Math.max(0, comune * 2 - 1)) p.lastChild.remove();
        const frammento = document.createDocumentFragment();
        const paroleRec = [];
        const nelRec = fasiRegistrazione.has(fase);
        const nuove = parole.length - comune;
        const dissolvenzaIntera = nuove > 24;
        const passo = Math.min(42, 490 / Math.max(1, nuove));
        for (let i = comune; i < parole.length; i++) {
            if (i) frammento.appendChild(document.createTextNode(' '));
            const w = document.createElement('span');
            w.className = 'w';
            w.textContent = parole[i];
            if (nelRec) paroleRec.push(w);
            else if (!riduci && !dissolvenzaIntera) {
                w.classList.add('nuova');
                w.style.animationDelay = (i - comune) * passo + 'ms';
            }
            frammento.appendChild(w);
        }
        p.appendChild(frammento);
        if (nelRec) {
            sfumaParoleRegistrazione(contestoRegistrazione, dissolvenzaIntera ? [p] : paroleRec, passo / 1000, riduci);
            if (fase === 'ascolto') p.scrollTop = p.scrollHeight;
        } else if (!riduci && dissolvenzaIntera) {
            p.animate([{ opacity: comune ? .8 : 0 }, { opacity: 1 }], { duration: 620, easing: 'ease-out' });
        }
        paroleMostrate = parole;
        misuraFrase(testo);
    }
    function misuraFrase(testo) {
        const n = String(testo || '').length;
        const f = n < 170 ? .03 : n < 300 ? .025 : n < 480 ? .021 : n < 700 ? .018 : .015;
        $('tondoFrase').style.setProperty('--fs', 'calc(var(--d) * ' + f + ')');
    }

    // ---------------------------------------------------------------- l'attesa: l'anello gira, in basso il passo in corso
    // L'anello sfumato gira finché la macchina lavora e frena quando arriva il risultato.
    // Intanto il server dice in che passo è (/avanzamento/<chiave>) e il messaggio in basso lo racconta.
    const MESSAGGI_PASSI = {
        coda: 'Un attimo, sto finendo un’altra opinione…',
        trascrizione: 'Sto trascrivendo la tua voce…',
        concetti: 'Individuo parole chiave…',
        articolo: 'Ricerco l’articolo…',
        nuovo_diritto: 'Sto scrivendo un nuovo diritto…'
    };
    const INTERVALLO_AVANZAMENTO_MS = 300;
    let rotazioneAnello = null, elaborazione = null;

    function giraAnello() {
        if (riduci) return;
        const anello = $('elaboraAnello');
        const trasformazione = getComputedStyle(anello).transform;
        const matrice = new DOMMatrixReadOnly(trasformazione === 'none' ? undefined : trasformazione);
        const angolo = Math.atan2(matrice.b, matrice.a) * 180 / Math.PI;
        rotazioneAnello?.cancel();
        rotazioneAnello = anello.animate([
            { transform: 'rotate(' + angolo + 'deg)' },
            { transform: 'rotate(' + (angolo + 360) + 'deg)' }
        ], { duration: 3600, iterations: Infinity });
    }
    // dalla rotazione continua a fermo, con una breve frenata di 30°
    async function frenaAnello() {
        if (riduci || !rotazioneAnello) return;
        const anello = rotazioneAnello.effect.target;
        const matrice = new DOMMatrixReadOnly(getComputedStyle(anello).transform);
        const angolo = Math.atan2(matrice.b, matrice.a) * 180 / Math.PI;
        rotazioneAnello.cancel();
        rotazioneAnello = anello.animate([
            { transform: 'rotate(' + angolo + 'deg)' },
            { transform: 'rotate(' + (angolo + 30) + 'deg)' }
        ], { duration: 600, easing: 'cubic-bezier(.32,.64,.5,1)', fill: 'forwards' });
        await rotazioneAnello.finished.catch(() => {});
    }
    function fermaRotazioneAnello() {
        rotazioneAnello?.cancel();
        rotazioneAnello = null;
    }

    // il passo in corso, in basso, con il riflesso che scorre
    function scriviElaborazione(testo) {
        const p = $('tondoElabora');
        const prima = p.querySelector('.elabora-passo');
        if (prima && prima.textContent === testo) return;
        const s = document.createElement('span');   // un elemento nuovo: il messaggio entra di nuovo con la sua animazione
        s.className = 'elabora-passo';
        s.textContent = testo;
        if (prima) prima.replaceWith(s);
        else p.appendChild(s);
    }

    // Le tappe arrivate da /avanzamento restano in coda finché il cerchio non ha assorbito i concetti.
    const TAPPA_INTERVALLO_MS = 900;
    const TAPPA_FINALE_MS = 2400;      // tempo di lettura della motivazione prima della curva degli articoli
    const tappe = { ricevute: 0, coda: [], timer: 0, ultimaMostrata: null, svuotata: null, centratura: null };
    function azzeraTappe() {
        clearTimeout(tappe.timer);
        tappe.svuotata?.();
        tappe.centratura?.cancel();
        Object.assign(tappe, { ricevute: 0, coda: [], timer: 0, ultimaMostrata: null, svuotata: null, centratura: null });
    }
    function riceviTappe(elenco) {
        if (!Array.isArray(elenco) || elenco.length <= tappe.ricevute) return;
        const nuove = elenco.slice(tappe.ricevute);
        tappe.ricevute = elenco.length;
        tappe.coda.push(...nuove);
        if ($('tondo').classList.contains('analisi-risultato') && !tappe.timer) prossimaTappa();
    }
    function mostraRisultatoAnalisi(anima = true) {
        const tondo = $('tondo');
        if (tondo.classList.contains('analisi-risultato')) return;
        const cerchio = $('elaboraAnello').parentElement;
        const prima = anima && !riduci ? cerchio.getBoundingClientRect() : null;
        tondo.classList.add('analisi-risultato');
        if (prima) {
            const dopo = cerchio.getBoundingClientRect();
            const spostamento = prima.top - dopo.top;
            const stile = getComputedStyle(tondo);
            tappe.centratura = cerchio.animate([
                { transform: `translateY(${spostamento}px)` },
                { transform: 'none' },
            ], {
                duration: Number.parseFloat(stile.getPropertyValue('--lento')) * 1000,
                easing: stile.getPropertyValue('--curva-tondo').trim(),
                fill: 'backwards',
            });
        }
        if (!tappe.timer) prossimaTappa();
    }
    function prossimaTappa() {
        tappe.timer = 0;
        if (!tappe.coda.length) return;
        const tappa = tappe.coda.shift();
        mostraTappa(tappa);
        tappe.ultimaMostrata = performance.now();
        const durata = tappa?.tipo === 'scelta' && tappa.nota ? TAPPA_FINALE_MS : TAPPA_INTERVALLO_MS;
        tappe.timer = setTimeout(prossimaTappa, durata);
        if (!tappe.coda.length) {
            tappe.svuotata?.();
            tappe.svuotata = null;
        }
    }
    async function attendiTappe() {
        if (tappe.coda.length) await new Promise((resolve) => { tappe.svuotata = resolve; });
        if (tappe.ultimaMostrata === null) return;
        const resta = TAPPA_FINALE_MS - (performance.now() - tappe.ultimaMostrata);
        if (resta > 0) await pausa(resta);
    }
    function mostraTappa(tappa) {
        const p = $('tondoElabora');
        const t = document.createElement('span');
        t.className = 'elabora-tappa';
        const testo = document.createElement('span');
        testo.className = 'elabora-tappa-testo';
        testo.textContent = String(tappa?.testo || '');
        t.appendChild(testo);
        if (tappa?.nota) {
            const nota = document.createElement('span');
            nota.className = 'elabora-tappa-nota';
            nota.textContent = String(tappa.nota);
            t.appendChild(nota);
        }
        const precedente = p.querySelector('.elabora-tappa');
        if (precedente) precedente.replaceWith(t);
        else p.insertBefore(t, p.querySelector('.elabora-passo'));
        p.scrollTop = 0;
    }
    // L'articolo scelto può arrivare insieme al risultato: leggi /avanzamento un'ultima volta.
    async function ultimeTappe() {
        const e = elaborazione;
        if (!e) return;
        e.finita = true;
        clearTimeout(e.timer);
        try {
            const res = await fetch('/avanzamento/' + e.chiave, { cache: 'no-store' });
            const dati = res.ok ? await res.json() : null;
            if (elaborazione === e) riceviTappe(dati?.tappe);
        } catch (err) {}
    }
    function chiaveAvanzamento() {
        if (window.crypto?.randomUUID) return crypto.randomUUID();
        return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
    }
    // messaggio: quello mostrato finché il server non dice il primo passo. Restituisce la chiave da mandare al server.
    function avviaElaborazione(messaggio, testo = '', seguiAvanzamento = true) {
        chiudiElaborazione();
        const e = {
            chiave: chiaveAvanzamento(), timer: 0, finita: false,
            testo, concetti: '', evidenza: null, assorbimento: null, movimenti: [],
        };
        elaborazione = e;
        azzeraTappe();
        $('tondoElabora').replaceChildren();
        scriviElaborazione(messaggio);
        if (fase !== 'trascrizione') giraAnello();
        if (!seguiAvanzamento) return e.chiave;
        const leggi = async () => {
            if (elaborazione !== e || e.finita) return;
            try {
                const res = await fetch('/avanzamento/' + e.chiave, { cache: 'no-store' });
                const dati = res.ok ? await res.json() : null;
                if (elaborazione !== e || e.finita) return;
                evidenziaAnalisi(e, dati?.concetti);
                if (!riduci && dati?.passo === 'articolo' && e.evidenza) assorbiAnalisi(e);
                else if (MESSAGGI_PASSI[dati?.passo]) scriviElaborazione(MESSAGGI_PASSI[dati.passo]);
                riceviTappe(dati?.tappe);
            } catch (err) {}
            if (elaborazione === e && !e.finita) e.timer = setTimeout(leggi, INTERVALLO_AVANZAMENTO_MS);
        };
        e.timer = setTimeout(leggi, 150);
        return e.chiave;
    }
    function chiudiElaborazione() {
        if (!elaborazione) return;
        clearTimeout(elaborazione.timer);
        for (const { copia, animazione } of elaborazione.movimenti) {
            animazione.cancel();
            copia.remove();
        }
        elaborazione = null;
    }

    function evidenziaAnalisi(e, concetti) {
        if (!e?.testo || !Array.isArray(concetti) || !concetti.length) return;
        const chiave = JSON.stringify(concetti);
        if (chiave === e.concetti) return;
        e.concetti = chiave;
        const p = $('tondoFrase');
        const scroll = p.scrollTop;
        scriviConEvidenze(p, e.testo, { concetti }, '', '');
        paroleMostrate = [];
        p.scrollTop = scroll;
        p.querySelectorAll('.ck').forEach((segno, i) => {
            segno.dataset.evidenza = segno.textContent;
            segno.style.setProperty('--ritardo-evidenza', i * CONCETTI_INTERVALLO_MS + 'ms');
        });
        e.evidenza = finisciAnimazioni(p.getAnimations({ subtree: true })
            .filter((a) => a.animationName === 'elabora-evidenzia'));
    }

    function assorbiAnalisi(e) {
        if (!e?.evidenza) return;
        e.assorbimento ??= e.evidenza.then(async () => {
            if (elaborazione !== e || fase !== 'analisi') return false;
            const frase = $('tondoFrase');
            const segni = Array.from(frase.querySelectorAll('.ck[data-evidenza]'));
            if (!segni.length) return false;
            scriviElaborazione(MESSAGGI_PASSI.articolo);
            const disco = $('tondoDisco');
            const contorno = disco.getBoundingClientRect();
            const cerchio = $('elaboraAnello').parentElement.getBoundingClientRect();
            const lettura = frase.getBoundingClientRect();
            const posizioni = segni.map((segno) => segno.getBoundingClientRect());
            segni.forEach((segno, i) => {
                segno.classList.add('elabora-assorbita');
                const r = posizioni[i];
                if (riduci || r.top < lettura.top || r.bottom > lettura.bottom) return;
                // La copia vola sopra il disco, così può uscire dalla porzione scorrevole della frase.
                const copia = document.createElement('span');
                copia.className = 'elabora-parola';
                copia.textContent = segno.textContent;
                copia.setAttribute('aria-hidden', 'true');
                copia.style.left = r.left - contorno.left + 'px';
                copia.style.top = r.top - contorno.top + 'px';
                copia.style.width = r.width + 'px';
                disco.appendChild(copia);
                const dx = cerchio.left + cerchio.width / 2 - r.left - r.width / 2;
                const dy = cerchio.top + cerchio.height / 2 - r.top - r.height / 2;
                const animazione = copia.animate([
                    { transform: 'none', opacity: 1 },
                    { transform: 'translate(' + dx + 'px, ' + dy + 'px) scale(.25)', opacity: 0 },
                ], {
                    duration: CONCETTI_RACCOLTA_MS, delay: i * CONCETTI_RACCOLTA_STAGGER_MS,
                    easing: CURVA_RACCOLTA_CONCETTI, fill: 'both',
                });
                e.movimenti.push({ copia, animazione });
                animazione.finished.then(() => copia.remove(), () => copia.remove());
            });
            await finisciAnimazioni(e.movimenti.map(({ animazione }) => animazione));
            e.movimenti = [];
            if (elaborazione !== e) return false;
            mostraRisultatoAnalisi();
            return true;
        });
        return e.assorbimento;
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
            const secondiRimasti = limita(DURATA_MAX_SECONDI - (ora - inizioAscolto) / 1000, 0, DURATA_MAX_SECONDI);
            const resto = tempoRestante(secondiRimasti);
            if (resto !== $('tondoTempo').textContent) $('tondoTempo').textContent = resto;
            const tempoRec = riduci ? Math.ceil(secondiRimasti) : secondiRimasti;
            aggiornaIndicatoreRegistrazione(1 - tempoRec / DURATA_MAX_SECONDI);
        }
        if (fase === 'ascolto') {
            const trascorsi = Math.floor((ora - inizioAscolto) / 1000);
            const rec = $('recTempo');
            const testo = 'REC ' + due(Math.floor(trascorsi / 60)) + ':' + due(trascorsi % 60) + '  ·  TOCCA L’ANELLO O PREMI SPAZIO PER FINIRE';
            if (rec.textContent !== testo) rec.textContent = testo;
        }
        if (Math.abs(p - arcoPrec) < 0.0008) return;
        arcoPrec = p;
        const anello = $('anello');
        anello.style.setProperty('--arco', (p * 100).toFixed(2));
        const a = -Math.PI / 2 + p * Math.PI * 2;
        anello.style.setProperty('--px', (50 + 50 * Math.cos(a)).toFixed(2) + '%');
        anello.style.setProperty('--py', (50 + 50 * Math.sin(a)).toFixed(2) + '%');
    }

    function puoParlare() { return !ffInCorso && (!turnoStato || turnoStato.stato === 'aperto'); }
    let contestoAccesso = null;
    let fermaContatoreAccesso = null;
    function fermaAnimazioneAccesso() {
        fermaContatoreAccesso?.();
        fermaContatoreAccesso = null;
        contestoAccesso?.revert();
        contestoAccesso = null;
    }
    function chiudiAccesso() {
        if (!document.body.dataset.accesso) return;
        delete document.body.dataset.accesso;
        $('accesso').hidden = true;
        $('tondo').inert = false;
        fermaAnimazioneAccesso();
    }
    function apriRegistrazione() {
        if (fase !== 'inizio') return;
        // l'accesso (tessera, saluto, cerchi) va avanti anche a turno chiuso: il turno si riapre sui cerchi
        if (document.body.dataset.accesso) {
            if (document.body.dataset.accesso !== 'attesa') return;
            const prosegui = $('btnProseguiAccesso');
            prosegui.disabled = true;
            $('accessoSaluto').hidden = false;
            $('accessoVoce').hidden = true;
            document.body.dataset.accesso = 'saluto';
            contestoAccesso = animaAccesso($('accesso'), () => {
                prosegui.disabled = false;
                if (document.activeElement === $('btnTessera')) prosegui.focus();
            });
            return;
        }
        if (!puoParlare()) return;
        pulisciTondo();
        impostaFase('pronto');
    }
    function premiCerchio() {
        if (fase === 'inizio') apriRegistrazione();
        else if ((fase === 'pronto' || fase === 'avviso') && puoParlare()) avviaAscolto();
        else if (fase === 'ascolto') fermaAscolto();
    }

    function avvisa(messaggio) {
        impostaFase('avviso');
        chiudiElaborazione();
        fermaRotazioneAnello();
        $('tondo').classList.remove('anello-attivo');
        $('anello').classList.remove('gira');
        scriviAnello(String(messaggio).toUpperCase(), '');
        $('tondoStato').textContent = '';
        tondoFrase(String(messaggio));
        timerFase = setTimeout(() => { if (fase === 'avviso') tornaInizio(); }, SECONDI_AVVISO * 1000);
    }

    async function avviaAscolto(daArduino = false) {
        if (avvioAscoltoInCorso || !puoParlare()) return;
        avvioAscoltoInCorso = true;
        const percorso = ++sequenza;
        const faseIniziale = fase;
        let flusso;
        try {
            flusso = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (e) {
            if (percorso === sequenza && fase === faseIniziale && (!daArduino || pulsanteRegistrazionePremuto)) {
                avvisa('Microfono non disponibile: controlla che sia collegato e consentito.');
            }
            return;
        } finally {
            avvioAscoltoInCorso = false;
        }
        if (percorso !== sequenza || fase !== faseIniziale || !puoParlare() || (daArduino && !pulsanteRegistrazionePremuto)) {
            flusso.getTracks().forEach((t) => t.stop());
            return;
        }
        $('volo').replaceChildren();
        rilasciaOpinioneInAttesa();
        focus = null;
        testoDaConfermare = null;
        const pezzi = [];
        flussoMic = flusso;
        registratore = new MediaRecorder(flusso);
        registratore.ondataavailable = (e) => { if (e.data && e.data.size) pezzi.push(e.data); };
        const questo = registratore;
        registratore.onstop = () => {
            if (questo.annullato) return;
            if (fase === 'ascolto') fermaAscolto();          // il registratore si è fermato da solo (microfono scollegato)
            trascrivi(new Blob(pezzi, { type: questo.mimeType || 'audio/webm' }));
        };
        registratore.start();
        ascoltoDaArduino = daArduino;
        inizioAscolto = performance.now();
        durataAscolto = 0;
        arcoPrec = -1;
        pulisciTondo();
        impostaFase('ascolto');
        $('anello').classList.remove('gira');
        scriviAnello(etichettaAscolto(), '');
        avviaLivello(flussoMic);
        avviaParoleLive();
        timerFine = setTimeout(() => { if (fase === 'ascolto') fermaAscolto(); }, DURATA_MAX_SECONDI * 1000);
    }

    function chiudiMicrofono() {
        ascoltoDaArduino = false;
        clearTimeout(timerFine);
        fermaParoleLive();
        fermaLivello();
        try { if (registratore && registratore.state !== 'inactive') registratore.stop(); } catch (e) {}
        if (flussoMic) flussoMic.getTracks().forEach((t) => t.stop());
        flussoMic = null;
    }
    function fermaAscolto() {
        durataAscolto = (performance.now() - inizioAscolto) / 1000;
        aggiornaIndicatoreRegistrazione(durataAscolto / DURATA_MAX_SECONDI);
        impostaFase('trascrizione');
        $('tondo').classList.add('anello-attivo');      // la persona ha finito di parlare: l'anello compare e gira
        $('anello').classList.add('gira');
        scriviAnello('TRASCRIVO', testoLive.trim());
        avviaElaborazione(MESSAGGI_PASSI.trascrizione);
        chiudiMicrofono();
    }
    function annullaAscolto() {
        if (registratore) registratore.annullato = true;
        chiudiMicrofono();
        tornaInizio();
    }

    function azioneArduino() {
        if (fase === 'conferma' && testoDaConfermare) return confermaInvio;
        if (fase === 'concetti') return proseguiDaiConcetti;
        if (fase === 'inizio' && turnoStato && !ffInCorso) return avantiVeloce;
        return null;
    }

    async function aggiornaLedAzioneArduino(acceso = paginaArduinoAttiva && Boolean(azioneArduino()), reinvia = false) {
        const scrittore = scrittoreArduino;
        if (!scrittore || (!reinvia && acceso === statoLedAzioneArduino)) return;
        if (reinvia && scrittore.desiredSize <= 0) return;
        statoLedAzioneArduino = acceso;
        try {
            await scrittore.write(codificaArduino.encode(acceso ? 'L2:1\n' : 'L2:0\n'));
        } catch {
            if (scrittoreArduino === scrittore && statoLedAzioneArduino === acceso) statoLedAzioneArduino = null;
        }
    }

    function gestisciPulsanteArduino(segnale) {
        // Lo sketch numera i pin 2, 3 e 4 come pulsanti 1, 2 e 3.
        if (/^P[1-3]$/.test(segnale)) {
            $('statoArduino').textContent = 'Arduino collegato · ultimo pulsante: pin ' + (Number(segnale[1]) + 1);
        }
        switch (segnale) {
            case 'P1': apriRegistrazione(); break;
            case 'P2':
                if (pulsanteRegistrazionePremuto) break;
                pulsanteRegistrazionePremuto = true;
                if ((fase === 'pronto' || fase === 'avviso' || fase === 'conferma') && puoParlare()) avviaAscolto(true);
                break;
            case 'R2':
                pulsanteRegistrazionePremuto = false;
                if (ascoltoDaArduino && fase === 'ascolto') fermaAscolto();
                break;
            case 'P3': azioneArduino()?.(); break;
        }
    }

    async function collegaArduino(porta) {
        const pulsante = $('btnArduino');
        const stato = $('statoArduino');
        const indicazione = $('indicazioneRegistrazione');
        if (pulsante.disabled) return;
        pulsante.disabled = true;
        stato.textContent = '';
        let reader, writer, timerAvvioArduino, timerLedArduino;
        try {
            porta ??= await navigator.serial.requestPort();
            await porta.open({ baudRate: 115200 });
            reader = porta.readable.getReader();
            writer = porta.writable?.getWriter();
            arduinoCollegato = true;
            pulsante.hidden = true;
            stato.textContent = 'Arduino collegato';
            indicazione.textContent = 'Premi il pulsante di accesso per registrare';
            if (writer) {
                // Dopo il riavvio, ripeti lo stato per recuperare eventuali comandi persi.
                timerAvvioArduino = setTimeout(() => {
                    scrittoreArduino = writer;
                    aggiornaLedAzioneArduino();
                    timerLedArduino = setInterval(() => aggiornaLedAzioneArduino(undefined, true), 1000);
                }, 1200);
            }

            const decodifica = new TextDecoder();
            let rigaIncompleta = '';
            while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                const righe = (rigaIncompleta + decodifica.decode(value, { stream: true })).split('\n');
                rigaIncompleta = righe.pop();
                for (const riga of righe) gestisciPulsanteArduino(riga.trim());
            }
        } catch (e) {
            if (!reader && e.name !== 'NotFoundError') {
                stato.textContent = 'Porta seriale non disponibile. Chiudi il Monitor Seriale o le altre schede di OpinIA e riprova.';
            }
        } finally {
            clearTimeout(timerAvvioArduino);
            clearInterval(timerLedArduino);
            arduinoCollegato = false;
            pulsanteRegistrazionePremuto = false;
            const spegnimento = aggiornaLedAzioneArduino(false);
            scrittoreArduino = null;
            statoLedAzioneArduino = null;
            if (ascoltoDaArduino && fase === 'ascolto') annullaAscolto();
            proseguiDaiConcetti?.();
            if (reader) {
                reader.releaseLock();
                stato.textContent = 'Arduino scollegato';
            }
            await spegnimento;
            writer?.releaseLock();
            if (porta?.readable || porta?.writable) await porta.close().catch(() => {});
            indicazione.textContent = 'Clicca per registrare';
            pulsante.hidden = false;
            pulsante.disabled = false;
        }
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
            if (fase === 'ascolto') scriviAnello(etichettaAscolto(), testoLive.trim(), provvisorio);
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
        const intestazioni = elaborazione ? { 'X-Avanzamento': elaborazione.chiave } : {};
        try {
            const res = await fetch('/trascrivi', { method: 'POST', body: fd, headers: intestazioni });
            const dati = await res.json();
            if (fase !== 'trascrizione') return;                     // nel frattempo si è tornati indietro
            if (res.ok && dati.testo) {
                chiudiElaborazione();
                testoDaConfermare = String(dati.testo);
                impostaFase('conferma');
                $('anello').classList.remove('gira');
                scriviAnello(arduinoCollegato ? 'CONTROLLA IL TESTO E PREMI IL TASTO AZIONE PER INVIARE' : 'HO CAPITO COSÌ — CONTROLLA PRIMA DI INVIARE', testoDaConfermare);
                $('tondoFrase').scrollTop = 0;
            } else {
                avvisa((dati && dati.errore) || 'Non sono riuscito a capire. Riprova.');
            }
        } catch (e) {
            if (fase === 'trascrizione') avvisa('Il servizio non risponde. Riprova tra poco.');
        }
    }

    function riregistra() {
        if (fase !== 'conferma') return;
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
        if (!riduci) preparaLogoArticoli();
        const testo = testoDaConfermare;
        const mio = ++sequenza;
        attesa = { testo, celle: [] };
        impostaFase('analisi');
        const chiave = avviaElaborazione(MESSAGGI_PASSI.concetti, testo);
        $('letturaEtichetta').textContent = 'STO INTERPRETANDO LA TUA OPINIONE';
        scriviLettura(testo, null);
        try {
            const res = await fetch('/analizza', {
                method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Avanzamento': chiave },
                body: JSON.stringify({ testo: testo })
            });
            const dati = await res.json();
            if (mio !== sequenza) return;
            if (res.ok) {
                testoDaConfermare = null;
                if (attesa) attesa.testo = dati.testo;
                const turnoPronto = leggiTurno();
                await ultimeTappe();
                if (mio !== sequenza) return;
                evidenziaAnalisi(elaborazione, dati.concetti);
                frenaAnello();
                const assorbiti = await assorbiAnalisi(elaborazione);
                if (mio !== sequenza) return;
                if (!assorbiti && tappe.coda.length) mostraRisultatoAnalisi();
                await attendiTappe();
                if (mio !== sequenza) return;
                chiudiElaborazione();
                await mostraConcetti(dati, mio, turnoPronto, assorbiti);
            } else if (res.status === 503) {
                chiudiElaborazione();
                await frenaAnello();
                if (mio !== sequenza) return;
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
            chiudiElaborazione();
            await frenaAnello();
            if (mio !== sequenza) return;
            attesa = null;
            impostaFase('conferma');
            scriviAnello('IL SERVIZIO NON RISPONDE — RIPROVA', testo);
        }
    }

    // Tempi della fase dei concetti chiave: prima si lascia leggere la frase, poi i concetti si accendono uno alla
    // volta mentre il resto si sfoca; il resto sparisce e i concetti si raccolgono al centro del cerchio, dove
    // restano un momento prima che compaia il grafico.
    const CONCETTI_LETTURA_MS = 300;      // prima che parta l'evidenziazione: la frase nitida c'è già da tutta l'analisi
    const CONCETTI_INTERVALLO_MS = 450;   // tra l'accensione di un concetto e il successivo
    const CONCETTI_SOSTA_MS = 1000;       // concetti accesi e resto sfocato, dopo l'ultima evidenziazione
    const CONCETTI_SPARISCE_MS = 900;     // il resto della frase svanisce mentre i concetti partono (come in materia.css)
    const CONCETTI_RACCOLTA_MS = 1300;    // i concetti scivolano al centro del cerchio
    const CONCETTI_RACCOLTA_STAGGER_MS = 110;
    const CURVA_RACCOLTA_CONCETTI = 'cubic-bezier(.37, 0, .25, 1)';
    const CONCETTI_AL_CENTRO_MS = 3000;   // i concetti fermi al centro, prima del grafico
    const CLASSI_CONCETTI = ['concetti-accesi', 'contesto-via', 'concetti-raccolti', 'concetti-assorbiti'];

    // La sfocatura del resto della frase non si anima sul testo (filter su testo inline: Chrome la ridisegna a ogni
    // fotogramma e l'animazione va a scatti). Sopra la frase si mette una sua copia, già sfocata e su un livello
    // proprio, con i concetti invisibili: si passa dall'una all'altra solo con l'opacità, che è fluida.
    function preparaFraseSfocata(p) {
        togliFraseSfocata();
        const copia = p.cloneNode(true);
        copia.id = 'tondoFraseSfocata';
        copia.classList.add('tondo-frase-sfocata');
        copia.setAttribute('aria-hidden', 'true');
        p.after(copia);
        return copia;
    }
    function togliFraseSfocata() {
        const copia = $('tondoFraseSfocata');
        if (copia) copia.remove();
    }
    function statoFrase(p, classe) {
        p.classList.add(classe);
        const copia = $('tondoFraseSfocata');
        if (copia) copia.classList.add(classe);
    }

    // I concetti passano dalla loro posizione nella frase a una colonna al centro del cerchio, e nello stesso momento
    // il resto della frase (la copia sfocata) svanisce: un solo movimento continuo, senza un'attesa a scena ferma tra
    // l'evidenziazione e lo scivolamento. La copia ha una disposizione sua, quindi svanisce dov'era mentre i concetti
    // si spostano. FLIP: si misura dove sono, si cambia la disposizione, si anima la differenza.
    async function raccogliConcetti(p, segni, vivo) {
        if (riduci) { togliFraseSfocata(); p.classList.add('contesto-via', 'concetti-raccolti'); return; }
        const prima = segni.map((s) => s.getBoundingClientRect());
        const copia = $('tondoFraseSfocata');
        copia?.classList.add('contesto-via');
        p.classList.add('contesto-via', 'concetti-raccolti');
        const dopo = segni.map((s) => s.getBoundingClientRect());
        const animazioni = segni.map((s, i) => {
            const a = prima[i], b = dopo[i];
            const dx = a.left + a.width / 2 - (b.left + b.width / 2);
            const dy = a.top + a.height / 2 - (b.top + b.height / 2);
            return s.animate([
                { transform: 'translate(' + dx + 'px, ' + dy + 'px)' },
                { transform: 'none' }
            ], { duration: CONCETTI_RACCOLTA_MS, delay: i * CONCETTI_RACCOLTA_STAGGER_MS, easing: CURVA_RACCOLTA_CONCETTI, fill: 'backwards' });
        });
        const svanita = copia ? pausa(CONCETTI_SPARISCE_MS).then(() => copia.remove()) : null;
        await finisciAnimazioni(animazioni);
        await svanita;
        if (!vivo()) return;
    }

    // ruota, se c'è, è il cerchio delle voci visto da vicino su cui gira l'assegnazione (ruotaAssegnazione)
    async function mostraAssegnazioneArticolo(dati, mio, ruota = null) {
        if (tappe.centratura) await tappe.centratura.finished.catch(() => {});
        if (mio !== sequenza || fase !== 'analisi') return;
        const codice = codiceDi(dati.articolo);
        if (!codice) return;
        const schede = postiGrafico(new Map([[codice, 1]])).flatMap((gruppo) => gruppo.codici)
            .map((chiave) => ({
                codice: chiave,
                titolo: chiave === codice ? dati.titolo_articolo || articoli[chiave]?.titolo : articoli[chiave]?.titolo,
            })).filter((articolo) => articolo.titolo || articolo.codice === codice);
        return animaAssegnazione($('assegnazioneArticolo'), schede, codice, riduci,
            () => mio === sequenza && fase === 'analisi', ruota);
    }
    // la frase con i concetti nel tondo; restituisce i segni dei concetti
    function scriviFraseConcetti(dati, assorbiti) {
        const p = $('tondoFrase');
        p.classList.remove(...CLASSI_CONCETTI);
        scriviConEvidenze(p, dati.testo, dati, '', '');
        misuraFrase(dati.testo);
        if (assorbiti) {
            p.classList.add('concetti-assorbiti');
            $('tondoStato').textContent = '';
        }
        return Array.from(p.querySelectorAll('.ck'));
    }
    const turnoValido = (dati) => turnoStato && turnoStato.stato === 'aperto'
        && !('numero_turno' in dati && dati.numero_turno !== turnoStato.numero);
    // gli articoli dove va l'opinione, ciascuno con i segni dei concetti che gli appartengono
    function destinazioniDi(dati, segni) {
        const assegnazioni = assegnazioniDi(dati);
        const perIndice = new Map();
        for (const a of assegnazioni) {
            for (const i of a.indici_concetti || []) perIndice.set(i, codiceDi(a.articolo));
        }
        const destinazioni = new Map();
        for (const segno of segni) {
            const codice = perIndice.get(Number(segno.dataset.indice)) || codiceDi(dati.articolo);
            if (!destinazioni.has(codice)) destinazioni.set(codice, []);
            destinazioni.get(codice).push(segno);
            segno.dataset.articolo = codice;
        }
        for (const a of assegnazioni) {
            const codice = codiceDi(a.articolo);
            if (!destinazioni.has(codice)) destinazioni.set(codice, []);
        }
        return destinazioni;
    }
    // dopo l'ingresso dell'opinione il grafico diventa la schermata di riposo
    function chiudiConcetti() {
        rilasciaOpinioneInAttesa();
        const conteggi = conteggiGrafico();
        const mantieniGrafico = turnoStato.stato === 'aperto' && conteggi.size === spicchi.voci.length
            && spicchi.voci.every((v) => conteggi.get(v.codice) === v.opinioni);
        impostaFase('inizio', mantieniGrafico);
        controllaNuoviDati(true);
    }

    async function mostraConcetti(dati, mio, turnoPronto = leggiTurno(), assorbiti = false) {
        if (mio !== sequenza || fase !== 'analisi') return;
        // Con i concetti già assorbiti, e senza il tasto Arduino da aspettare, l'assegnazione gira sulla ruota vera: il cerchio
        // delle voci visto da vicino, che alla fine si allontana fino alla panoramica (ruotaAssegnazione).
        let ruota = null;
        if (assorbiti && !arduinoCollegato && !riduci && codiceDi(dati.articolo)) {
            await turnoPronto;
            if (mio !== sequenza || fase !== 'analisi') return;
            if (turnoValido(dati)) {
                ruota = preparaRuota(codiceDi(dati.articolo), Array.from(destinazioniDi(dati, []).keys()), () => {
                    impostaFase('concetti');
                    scriviFraseConcetti(dati, true);
                });
            }
        }
        await mostraAssegnazioneArticolo(dati, mio, ruota);
        if (ruota?.fine) {
            await ruota.fine;
            if (mio === sequenza && fase === 'concetti') chiudiConcetti();
            return;
        }
        if (mio !== sequenza || fase !== 'analisi') return;
        const vivo = () => mio === sequenza && fase === 'concetti';
        impostaFase('concetti');
        const p = $('tondoFrase');
        const segni = scriviFraseConcetti(dati, assorbiti);
        if (!assorbiti) {
            for (const nodo of Array.from(p.childNodes)) {
                if (nodo.nodeType !== Node.TEXT_NODE) continue;
                const contesto = document.createElement('span');
                contesto.className = 'contesto-concetti';
                nodo.replaceWith(contesto);
                contesto.appendChild(nodo);
            }
            $('tondoStato').textContent = segni.length ? 'I CONCETTI CHIAVE' : 'NESSUN CONCETTO CHIAVE RICONOSCIUTO';
            if (segni.length) preparaFraseSfocata(p);
            else togliFraseSfocata();
            if (!riduci && segni.length) {
                await pausa(CONCETTI_LETTURA_MS);
                if (!vivo()) return;
            }
            if (segni.length) statoFrase(p, 'concetti-accesi');
            segni.forEach((s, i) => {
                if (!riduci) s.style.setProperty('--ritardo-evidenza', i * CONCETTI_INTERVALLO_MS + 'ms');
                s.classList.add('acceso');
            });
            if (!riduci) {
                await finisciAnimazioni(p.getAnimations({ subtree: true }).filter((a) => a.animationName === 'tondo-evidenza'));
                if (!vivo()) return;
                await pausa(segni.length ? CONCETTI_SOSTA_MS : 680);
                if (!vivo()) return;
            }
            if (segni.length) {
                await raccogliConcetti(p, segni, vivo);
                if (!vivo()) return;
            }
        }
        if (arduinoCollegato) {
            $('tondoStato').textContent = 'PREMI IL TASTO AZIONE PER VEDERE IL GRAFICO';
            const continua = $('btnContinua');
            continua.hidden = false;
            await new Promise((resolve) => {
                proseguiDaiConcetti = resolve;
                aggiornaLedAzioneArduino();
            });
            proseguiDaiConcetti = null;
            continua.hidden = true;
            aggiornaLedAzioneArduino();
        } else if (!assorbiti && segni.length && !riduci) {
            await pausa(CONCETTI_AL_CENTRO_MS);
        }
        await turnoPronto;
        if (!vivo()) return;
        if (!turnoValido(dati)) {
            tornaInizio();
            controllaNuoviDati(true);
            return;
        }
        const destinazioni = destinazioniDi(dati, segni);
        preparaSpicchi({ nuovi: destinazioni.keys() });
        // il grafico compare già ravvicinato sul posto della nuova opinione...
        const primo = Array.from(destinazioni.keys())
            .map((codice) => spicchi.voci.find((v) => v.codice === codice && v.opinioni < v.n))
            .find(Boolean);
        if (primo && !riduci) muoviVista(inquadratura(primo, primo.opinioni + 1), 0);
        $('tondo').classList.add('diviso', 'grafico-grande');
        if (!riduci) await finisciAnimazioni($('tondoGrafico').getAnimations());
        if (!vivo()) return;
        await alimentaSpicchi(destinazioni, vivo, true);
        if (!vivo()) return;
        // ...poi si allontana piano fino alla panoramica, con le opinioni di tutti
        if (primo && !riduci) {
            await pausa(SP_SOSTA_RAVVICINATA_MS);
            if (!vivo()) return;
            await muoviVista('none', SP_ALLONTANA_MS, 'cubic-bezier(.55, 0, .2, 1)');
            if (!vivo()) return;
            await pausa(500);
            if (!vivo()) return;
        }
        chiudiConcetti();
    }

    // ---------------------------------------------------------------- la panoramica del turno: il cerchio delle voci (Figma "speculiamo", nodo 6423:231)
    // I 54 articoli stanno in cerchio, in senso orario, raccolti nei 5 gruppi della Costituzione (MACRO). Ogni articolo è un raggio
    // con un pallino per opinione, dall'interno verso l'esterno e sempre più piccolo; un articolo senza opinioni ha un cerchio vuoto.
    // Tre cerchi tratteggiati segnano la 5ª, la 10ª e la 15ª opinione. Ogni gruppo ha il suo arco, con il nome e il totale delle
    // opinioni; l'alone rosa sta sul gruppo dell'articolo più discusso, scritto al centro. Dentro gira l'anello del tempo del turno.
    // Il viewBox usa i px del frame Figma (disco di 813, da -406,5 a 406,5), così i token in px valgono così come sono.
    // I dati stanno in un livello scalato come nel file (×813/960): lì il disco misura 960 unità e i tratti 1.
    // I nuovi diritti ("51-bis") seguono il loro articolo.
    const SVGNS = 'http://www.w3.org/2000/svg';
    const PANO_LATO = 813;
    const PANO_SCALA_DATI = 813 / 960;
    // angoli, in passi da un articolo al successivo (5,675° con 54 articoli): stacco tra due gruppi, stacco largo in basso
    // (dopo i Rapporti civili) e in alto (dopo i Rapporti politici), posizione del primo articolo
    const PANO_STACCO = 12.76 / 5.675, PANO_STACCO_LARGO = 21.8 / 5.675, PANO_PRIMO = 9.83 / 5.675;
    const PANO_STACCHI_LARGHI = new Set([1, 4]);
    // misure del livello dei dati (disco di 960)
    const PANO_R_RAGGI = [214.7, 374.3];          // il raggio di ogni articolo, dall'interno all'esterno
    const PANO_R_ETICHETTE = 385.5;               // dove comincia "art. N"
    const PANO_R_ARCO = 440, PANO_TACCA_ARCO = 5, PANO_R_TITOLI = 461.7;
    const PANO_ARCO_OLTRE = 2.43 * Math.PI / 180; // l'arco del gruppo sporge oltre il primo e l'ultimo articolo
    const PANO_GUIDE = [291.3, 336.5, 362.4];     // cerchi tratteggiati, subito dopo la 5ª, la 10ª e la 15ª opinione
    const PANO_GUIDE_APERTURA = 7 * Math.PI / 180;    // i cerchi tratteggiati si aprono in alto e in basso
    const PANO_PUNTO = 10.57, PANO_PUNTO_MIN = 1.3, PANO_RIDUZIONE = .86, PANO_SPAZIO = 1.59;
    const PANO_CERCHIO_VUOTO = 10.07;             // con il suo tratto di 1 è grande quanto il primo pallino
    const PANO_PUNTI_MAX = 16;                    // oltre, il numero in più accanto all'etichetta ("+N")
    const PANO_COLORI = ['lavanda', 'pervinca', 'blu'];   // dall'interno verso l'esterno, in parti circa uguali come nel file
    // nei px del frame: l'alone del gruppo (distanza del centro e raggio) e l'anello del tempo (tacche, raggio, lunghezze)
    const PANO_ALONE_DISTANZA = 322.8, PANO_ALONE_RAGGIO = 323;
    const PANO_TACCHE = 131, PANO_R_TEMPO = 142.6, PANO_TACCA_PASSATA = 8.55, PANO_TACCA_FUTURA = 3.9;
    // il centro e il raggio di ogni pallino lungo il raggio dell'articolo: ognuno è più piccolo del precedente
    const PANO_POSTI = [];
    for (let k = 0, r = PANO_R_RAGGI[0]; k < PANO_PUNTI_MAX; k++) {
        const raggio = Math.max(PANO_PUNTO_MIN, PANO_PUNTO * PANO_RIDUZIONE ** k);
        if (k) r += PANO_POSTI[k - 1].raggio + PANO_SPAZIO + raggio;
        PANO_POSTI.push({ r, raggio });
    }
    const SP_SUFFISSI = ['bis', 'ter', 'quater', 'quinquies', 'sexies', 'septies', 'octies', 'novies', 'decies'];
    // l'aggiunta di un'opinione si vede da vicino: ingrandimento, punto del tondo dove finisce il cerchio (sotto la frase),
    // quanto resta ravvicinata dopo l'ultimo cerchio, durata dello spostamento tra due articoli e dell'allontanamento
    const SP_ZOOM = 2.6, SP_ZOOM_Y = 34;
    const SP_SOSTA_RAVVICINATA_MS = 650, SP_PASSA_MS = 900, SP_ALLONTANA_MS = 2200;
    // la ruota dell'assegnazione (ruotaAssegnazione): centro della curva degli articoli nel Figma, in % del disco (472,54 px a
    // sinistra e 11,11 sopra il centro, su un disco di 838), scala che porta il primo pallino sulla curva (raggio 322,5),
    // articoli che girano prima di quello scelto, durata dell'allontanamento fino alla panoramica
    const RUOTA_CENTRO = { x: -472.54 / 838 * 100, y: -11.11 / 838 * 100 };
    const RUOTA_SCALA = (322.5 / 838) / (PANO_R_RAGGI[0] * PANO_SCALA_DATI / PANO_LATO);
    const RUOTA_PASSI = 8, RUOTA_ALLONTANA_MS = 2600;
    let spicchi = null;
    const opinioniProva = new Map();
    let numeroTurnoProva = null, sorteggioProva = null;
    function polare(r, a) { return [r * Math.sin(a), -r * Math.cos(a)]; }
    function svgEl(tag, attributi, padre) {
        const e = document.createElementNS(SVGNS, tag);
        for (const k in attributi) e.setAttribute(k, attributi[k]);
        if (padre) padre.appendChild(e);
        return e;
    }
    function conteggiGrafico() {
        if (numeroTurnoProva !== turnoStato?.numero) {
            opinioniProva.clear();
            sorteggioProva = null;
            numeroTurnoProva = turnoStato?.numero;
            $('statoOpinioniProva').textContent = '';
        }
        const conteggi = new Map((turnoStato?.articoli || []).map((a) => [String(a.codice), a.n]));
        for (const [codice, n] of opinioniProva) conteggi.set(codice, (conteggi.get(codice) || 0) + n);
        return conteggi;
    }
    // i gruppi con i loro posti: gli articoli del gruppo, più i nuovi diritti dopo il loro articolo affine
    function postiGrafico(conteggi) {
        const gruppiGrafico = MACRO.map((g) => ({ ...g, codici: [] }));
        const gruppoDi = (numero) => gruppiGrafico.find((g) => numero >= g.da && numero <= g.a) || gruppiGrafico[gruppiGrafico.length - 1];
        for (const g of gruppiGrafico) for (let n = g.da; n <= g.a; n++) g.codici.push(String(n));
        const ordine = (codice) => {
            const [numero, suffisso] = String(codice).split('-');
            return parseInt(numero, 10) * 100 + (suffisso ? SP_SUFFISSI.indexOf(suffisso) + 1 || 99 : 0);
        };
        for (const codice of conteggi.keys()) {
            const numero = parseInt(codice, 10);
            if (!Number.isFinite(numero)) continue;
            const g = gruppoDi(numero);
            if (!g.codici.includes(codice)) g.codici.push(codice);
        }
        for (const g of gruppiGrafico) g.codici.sort((x, y) => ordine(x) - ordine(y));
        return gruppiGrafico;
    }
    // un arco da a0 ad a1; se è un giro intero, due mezzi archi
    function pathArco(r, a0, a1) {
        if (Math.abs(a1 - a0) >= 2 * Math.PI - 1e-6) return pathArco(r, a0, a0 + Math.PI) + pathArco(r, a0 + Math.PI, a1).replace(/^M[^A]*/, '');
        const [x0, y0] = polare(r, a0), [x1, y1] = polare(r, a1);
        const verso = a1 > a0 ? 1 : 0;
        return 'M' + x0.toFixed(3) + ' ' + y0.toFixed(3) + 'A' + r + ' ' + r + ' 0 ' + (Math.abs(a1 - a0) > Math.PI ? 1 : 0)
            + ' ' + verso + ' ' + x1.toFixed(3) + ' ' + y1.toFixed(3);
    }
    function lineaRadiale(r0, r1, a, attributi, padre) {
        const [x1, y1] = polare(r0, a), [x2, y2] = polare(r1, a);
        return svgEl('line', { ...attributi, x1: x1.toFixed(2), y1: y1.toFixed(2), x2: x2.toFixed(2), y2: y2.toFixed(2) }, padre);
    }
    // a sinistra del cerchio il testo radiale si gira, per leggersi sempre da sinistra a destra
    const aSinistra = (a) => (a % (2 * Math.PI)) > Math.PI;
    // testo disposto lungo il raggio a partire dal punto: a destra va verso l'esterno, a sinistra finisce sul punto
    function radiale(el, r, a) {
        const [x, y] = polare(r, a);
        const gradi = a * 180 / Math.PI;
        el.setAttribute('transform', 'translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ') rotate(' + (aSinistra(a) ? gradi + 90 : gradi - 90).toFixed(2) + ')');
        el.setAttribute('text-anchor', aSinistra(a) ? 'end' : 'start');
    }
    // il posto della k-esima opinione di un articolo (da 0), nel livello dei dati: centro, raggio e diametro del pallino
    function postoPanoramica(v, k) {
        const posto = PANO_POSTI[Math.min(k, PANO_PUNTI_MAX - 1)];
        const [x, y] = polare(posto.r, v.am);
        return { x, y, raggio: posto.raggio, d: posto.raggio * 2 };
    }
    // i colori delle opinioni di un articolo: ognuna ha il suo, sempre lo stesso (dipende dall'articolo e dal posto),
    // poi si mettono in ordine, lavanda all'interno e blu all'esterno, come nel file Figma
    function coloriPanoramica(codice, n) {
        const colori = [];
        for (let k = 0; k < n; k++) {
            let h = 2166136261;
            for (const c of codice + ':' + k) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
            colori.push((h >>> 0) % PANO_COLORI.length);
        }
        return colori.sort((x, y) => x - y);
    }
    // Gli articoli toccati dall'opinione partono con un'opinione in meno, che entra con l'animazione.
    function preparaSpicchi(opz = {}, conteggi = conteggiGrafico()) {
        const grafico = $('tondoGrafico');
        const scena = document.createDocumentFragment();
        const nuovi = new Set(opz.nuovi);
        const gruppiGrafico = postiGrafico(conteggi);
        const posti = gruppiGrafico.reduce((somma, g) => somma + g.codici.length, 0);
        const stacchi = gruppiGrafico.reduce((somma, g, i) => somma + (PANO_STACCHI_LARGHI.has(i) ? PANO_STACCO_LARGO : PANO_STACCO), 0);
        const unita = 2 * Math.PI / (posti - gruppiGrafico.length + stacchi);
        const tutte = [];
        spicchi = { voci: [], tutte, gruppi: [], tacche: [], unita };
        const defs = svgEl('defs', {}, scena);
        const sfumatura = (id, fermate) => {
            const g = svgEl('radialGradient', { id }, defs);
            fermate.forEach(([offset, classe]) => svgEl('stop', { offset, class: classe }, g));
        };
        sfumatura('pano-alone-gruppo', [[0, 'pano-stop-rosa'], [1, 'pano-stop-rosa-via']]);
        sfumatura('pano-alone', [[0, 'pano-stop-chiaro'], [.45, 'pano-stop-lavanda'], [1, 'pano-stop-lavanda-via']]);
        // nei px del frame: gli aloni dei gruppi e l'anello del tempo; sopra, il livello dei dati
        const aloni = svgEl('g', { class: 'pano-aloni' }, scena);
        const tempo = svgEl('g', { class: 'pano-tempo' }, scena);
        spicchi.arcoTempo = svgEl('path', { class: 'pano-tempo-arco' }, tempo);
        for (let i = 0; i < PANO_TACCHE; i++) {
            spicchi.tacche.push(lineaRadiale(PANO_R_TEMPO - PANO_TACCA_FUTURA, PANO_R_TEMPO, (i + .5) * 2 * Math.PI / PANO_TACCHE, { class: 'pano-tacca' }, tempo));
        }
        spicchi.taccheSegnate = 0;
        spicchi.gradiTempo = -1;
        const dati = svgEl('g', { class: 'pano-dati', transform: 'scale(' + PANO_SCALA_DATI.toFixed(6) + ')' }, scena);
        const cornice = svgEl('g', { class: 'pano-cornice' }, dati);
        for (const r of PANO_GUIDE) {
            svgEl('path', { class: 'pano-guida', d: pathArco(r, PANO_GUIDE_APERTURA, Math.PI - PANO_GUIDE_APERTURA) }, cornice);
            svgEl('path', { class: 'pano-guida', d: pathArco(r, Math.PI + PANO_GUIDE_APERTURA, 2 * Math.PI - PANO_GUIDE_APERTURA) }, cornice);
        }
        let cursore = unita * PANO_PRIMO;
        gruppiGrafico.forEach((g, i) => {
            const gruppo = { nome: g.nome, voci: [] };
            spicchi.gruppi.push(gruppo);
            const a0 = cursore;
            for (const codice of g.codici) {
                const n = conteggi.get(codice) || 0;
                const v = { codice, n, vince: codice === opz.vince, am: cursore, gruppo };
                v.opinioni = nuovi.has(codice) ? Math.max(0, n - 1) : n;
                tutte.push(v);
                gruppo.voci.push(v);
                cursore += unita;
            }
            const a1 = cursore - unita;
            cursore = a1 + unita * (PANO_STACCHI_LARGHI.has(i) ? PANO_STACCO_LARGO : PANO_STACCO);
            // l'arco del gruppo, con una tacca a ogni estremo
            const b0 = a0 - PANO_ARCO_OLTRE, b1 = a1 + PANO_ARCO_OLTRE;
            svgEl('path', { class: 'pano-arco', d: pathArco(PANO_R_ARCO, b0, b1) }, cornice);
            for (const a of [b0, b1]) lineaRadiale(PANO_R_ARCO - PANO_TACCA_ARCO, PANO_R_ARCO + PANO_TACCA_ARCO, a, { class: 'pano-arco' }, cornice);
            // il nome segue il cerchio; in basso il percorso va al contrario, per restare dritto
            const centro = (a0 + a1) / 2, ampiezza = 1.05;
            const sotto = centro > Math.PI / 2 && centro < 3 * Math.PI / 2;
            const id = 'pano-titolo-' + i;
            svgEl('path', { id, d: sotto ? pathArco(PANO_R_TITOLI, centro + ampiezza, centro - ampiezza) : pathArco(PANO_R_TITOLI, centro - ampiezza, centro + ampiezza) }, defs);
            const titolo = svgEl('text', { class: 'pano-testo pano-gruppo' }, cornice);
            const percorso = svgEl('textPath', { href: '#' + id, startOffset: '50%' }, titolo);
            percorso.textContent = g.nome;
            gruppo.conteggio = svgEl('tspan', { class: 'pano-gruppo-conteggio' }, percorso);
            const [x, y] = polare(PANO_ALONE_DISTANZA, centro);
            gruppo.alone = svgEl('circle', { class: 'pano-alone-gruppo', cx: x.toFixed(2), cy: y.toFixed(2), r: PANO_ALONE_RAGGIO, fill: 'url(#pano-alone-gruppo)' }, aloni);
        });
        for (const v of tutte) {
            lineaRadiale(PANO_R_RAGGI[0], PANO_R_RAGGI[1], v.am, { class: 'pano-raggio' }, cornice);
            v.g = svgEl('g', { class: 'spicchio' + (v.vince ? ' vince' : '') }, dati);
            v.accoglienza = svgEl('circle', { class: 'pano-accoglienza', r: 0, fill: 'url(#pano-alone)' }, v.g);
            const p = postoPanoramica(v, 0);
            v.vuoto = svgEl('circle', { class: 'pano-vuoto', cx: p.x.toFixed(2), cy: p.y.toFixed(2), r: PANO_CERCHIO_VUOTO }, v.g);
            v.bande = svgEl('g', {}, v.g);
            v.mostrate = 0;
            v.numero = svgEl('text', { class: 'pano-testo pano-numero', 'dominant-baseline': 'central' }, v.g);
            v.numero.append('art. ' + v.codice);
            v.oltre = svgEl('tspan', { class: 'pano-oltre' }, v.numero);
            radiale(v.numero, PANO_R_ETICHETTE, v.am);
            disegnaOpinioni(v);
            if (v.n) spicchi.voci.push(v);
        }
        const vincitore = tutte.find((v) => v.vince);
        if (vincitore) {
            dati.appendChild(vincitore.g);
            vincitore.g.classList.toggle('si-allarga', !!opz.anima);
        }
        grafico.classList.remove('ravvicinata');
        grafico.classList.toggle('con-vincitore', !!vincitore);
        grafico.classList.toggle('anima-selezione', !!vincitore && !!opz.anima);
        const vista = $('tondoVista');
        vista.getAnimations().forEach((a) => a.cancel());
        vista.style.transform = '';
        $('tondoSpicchi').replaceChildren(scena);
        aggiornaRilievo();
        aggiornaTimer();
    }
    // l'ordine in cui gli articoli sono stati discussi: per ognuno, il numero dell'ultima opinione che lo ha toccato
    const ultimaVoce = new Map();
    let contaVoci = 0;
    function segnaDiscusso(codice) {
        if (codice) ultimaVoce.set(codice, ++contaVoci);
    }
    // Al centro un solo articolo: il vincitore a turno concluso, altrimenti il più discusso; a pari merito quello discusso
    // per ultimo. L'alone sta sul suo gruppo; accanto a ogni gruppo il totale delle sue opinioni.
    // Si aggiorna anche mentre entrano le opinioni nuove.
    function aggiornaRilievo() {
        if (!spicchi) return;
        const massimo = Math.max(0, ...spicchi.tutte.map((v) => v.opinioni));
        const primi = spicchi.tutte.filter((v) => massimo && v.opinioni === massimo);
        for (const v of spicchi.tutte) v.g.classList.toggle('primo', primi.includes(v));
        const recente = (v) => ultimaVoce.get(v.codice) || 0;
        const centrale = spicchi.tutte.find((v) => v.vince)
            || primi.reduce((scelto, v) => (!scelto || recente(v) > recente(scelto) ? v : scelto), null);
        for (const g of spicchi.gruppi) {
            g.conteggio.textContent = ' ' + g.voci.reduce((somma, v) => somma + v.opinioni, 0);
            g.alone.classList.toggle('acceso', centrale?.gruppo === g);
        }
        $('panoPrimo').textContent = centrale ? 'Art. ' + centrale.codice : '';
    }
    // l'inquadratura ravvicinata sul pallino della k-esima opinione, portato appena sotto la frase
    function inquadratura(v, k) {
        const p = postoPanoramica(v, Math.max(0, Math.min(k, PANO_PUNTI_MAX) - 1));
        // le percentuali si contano sul lato del viewBox; i dati sono nel livello scalato
        const sposta = (c) => (-c * PANO_SCALA_DATI / PANO_LATO * 100).toFixed(3);
        return 'translateY(' + SP_ZOOM_Y / 2 + '%) scale(' + SP_ZOOM + ') translate(' + sposta(p.x) + '%, ' + sposta(p.y) + '%)';
    }
    // porta la vista a una trasformazione ('none' = il grafico intero), con un movimento fluido
    function muoviVista(verso, durata, curva = 'cubic-bezier(.45, 0, .25, 1)') {
        const vista = $('tondoVista');
        const anima = !riduci && durata > 0;
        const da = anima ? getComputedStyle(vista).transform : null;
        vista.getAnimations().forEach((a) => a.cancel());
        vista.style.transform = verso === 'none' ? '' : verso;
        $('tondoGrafico').classList.toggle('ravvicinata', verso !== 'none');   // da vicino la scritta al centro si nasconde
        if (!anima) return Promise.resolve();
        return vista.animate([{ transform: da }, { transform: verso }], { duration: durata, easing: curva, fill: 'backwards' }).finished.catch(() => {});
    }
    // La ruota dell'assegnazione: il cerchio delle voci visto da vicino, al posto della curva disegnata degli articoli
    // (Figma, frame 12–13.5). Il centro della ruota sta fuori dal disco come il centro della curva; RUOTA_SCALA porta il
    // primo pallino sulla curva. L'articolo scelto si ferma orizzontale: verso destra se è nella metà destra del cerchio
    // (ruota a sinistra), verso sinistra se è nell'altra (ruota a destra), così raddrizzarla costa al massimo un quarto di
    // giro. v ha l'opinione nuova in sospeso; altri sono gli altri articoli toccati dalla stessa opinione; cambiaFase porta
    // alla fase del grafico. Restituisce i passi per animaAssegnazione (articoli/animazione.js): gira(t) per il giro da 0 a 1,
    // posto() ed etichetta() in px dal centro del disco, riempi() quando il logo entra nel posto, esci() per allontanarsi
    // fino alla panoramica completa (la promessa resta in fine).
    function ruotaAssegnazione(v, altri, cambiaFase) {
        const vista = $('tondoVista'), grafico = $('tondoGrafico'), tondo = $('tondo');
        const gradi = (a) => a * 180 / Math.PI;
        const verso = (v.am % (2 * Math.PI)) < Math.PI ? 1 : -1;
        let scelto = (verso > 0 ? 90 : 270) - gradi(v.am);
        scelto -= 360 * Math.round(scelto / 360);
        const giro = RUOTA_PASSI * gradi(spicchi.unita);
        const centro = { x: verso * RUOTA_CENTRO.x, y: RUOTA_CENTRO.y };
        const camera = (rotazione) => 'translate(' + centro.x.toFixed(3) + '%, ' + centro.y.toFixed(3) + '%) rotate('
            + rotazione.toFixed(3) + 'deg) scale(' + RUOTA_SCALA.toFixed(4) + ') translate(0%, 0%)';
        const lato = () => $('tondoDisco').offsetWidth;
        const pxDati = () => PANO_SCALA_DATI * RUOTA_SCALA * lato() / PANO_LATO;   // px sullo schermo per unità dei dati
        const posto = PANO_POSTI[Math.min(v.opinioni, PANO_PUNTI_MAX - 1)];
        vista.getAnimations().forEach((animazione) => animazione.cancel());
        grafico.classList.add('ravvicinata');
        const ruota = {
            verso,
            fine: null,
            gira(t) { vista.style.transform = camera(scelto + (1 - t) * giro); },
            posto() {
                return { x: centro.x / 100 * lato() + verso * posto.r * pxDati(), y: centro.y / 100 * lato(), raggio: posto.raggio * pxDati() };
            },
            etichetta() { return { x: centro.x / 100 * lato() + verso * PANO_R_ETICHETTE * pxDati(), y: centro.y / 100 * lato() }; },
            riempi() {
                v.g.classList.add('in-assegnazione');   // al posto di "art. N" c'è la scheda dell'assegnazione
                alimentaSpicchio(v, []);
            },
            esci() {
                // il disco del grafico è un po' più piccolo di quello dell'analisi: parte alla misura di prima e si stringe
                // con una scala, che non rifà l'impaginazione a ogni fotogramma
                const prima = lato();
                tondo.classList.add('diviso', 'grafico-grande');
                cambiaFase();
                const dopo = lato();
                const curva = 'cubic-bezier(.45, 0, .2, 1)';
                const stringe = prima && Math.abs(prima / dopo - 1) > .001
                    ? tondo.animate([{ transform: 'scale(' + (prima / dopo).toFixed(4) + ')' }, { transform: 'none' }],
                        { duration: RUOTA_ALLONTANA_MS, easing: curva }) : null;
                grafico.classList.remove('ravvicinata');
                v.g.classList.remove('in-assegnazione');
                const movimento = vista.animate([
                    { transform: camera(scelto) },
                    { transform: 'translate(0%, 0%) rotate(0deg) scale(1) translate(0%, 0%)' },
                ], { duration: RUOTA_ALLONTANA_MS, easing: curva });
                vista.style.transform = '';
                const nuovi = pausa(RUOTA_ALLONTANA_MS * .3).then(() => Promise.all(altri.map((voce) => alimentaSpicchio(voce, []))));
                ruota.fine = finisciAnimazioni([movimento, stringe].filter(Boolean)).then(() => nuovi);
                return ruota.fine;
            },
        };
        ruota.gira(0);
        return ruota;
    }
    // prepara il cerchio delle voci per la ruota dell'assegnazione: l'opinione nuova è in sospeso negli articoli toccati
    function preparaRuota(codice, codici, cambiaFase) {
        preparaSpicchi({ nuovi: codici });
        const voci = codici.map((c) => spicchi.voci.find((v) => v.codice === c && v.opinioni < v.n)).filter(Boolean);
        const v = voci.find((voce) => voce.codice === codice) || voci[0];
        return v ? ruotaAssegnazione(v, voci.filter((voce) => voce !== v), cambiaFase) : null;
    }
    // un pallino per opinione, dall'interno verso l'esterno; oltre l'ultimo posto l'etichetta dice quante sono in più ("+N")
    function disegnaOpinioni(v) {
        const quanti = Math.min(v.opinioni, PANO_PUNTI_MAX);
        while (v.mostrate < quanti) {
            const p = postoPanoramica(v, v.mostrate++);
            svgEl('circle', { class: 'pano-opinione', cx: p.x.toFixed(2), cy: p.y.toFixed(2), r: p.raggio.toFixed(2) }, v.bande);
        }
        const colori = coloriPanoramica(v.codice, quanti);
        Array.from(v.bande.children).forEach((pallino, k) => {
            pallino.classList.remove(...PANO_COLORI.map((c) => 'pano-' + c));
            pallino.classList.add('pano-' + PANO_COLORI[colori[k]]);
        });
        v.vuoto.classList.toggle('nascosto', quanti > 0);
        const oltre = v.opinioni - PANO_PUNTI_MAX;
        v.oltre.textContent = oltre > 0 ? ' +' + oltre : '';
    }
    async function alimentaSpicchi(destinazioni, vivo, ravvicinata = false) {
        const voci = new Map(spicchi?.voci.map((v) => [v.codice, v]));
        let primo = true;
        for (const [codice, parole] of destinazioni) {
            if (!vivo()) return;
            const v = voci.get(codice);
            if (v && v.opinioni < v.n) {
                if (ravvicinata && !primo && !riduci) {
                    await muoviVista(inquadratura(v, v.opinioni + 1), SP_PASSA_MS);
                    if (!vivo()) return;
                }
                primo = false;
                await alimentaSpicchio(v, parole);
            } else parole.forEach((parola) => { parola.style.opacity = '0'; });
        }
    }

    // Il pallino dell'opinione si riempie, con un alone che si accende e si spegne, mentre svaniscono i suoi concetti.
    async function alimentaSpicchio(v, parole) {
        v.opinioni++;
        disegnaOpinioni(v);
        segnaDiscusso(v.codice);
        aggiornaRilievo();
        if (riduci) {
            parole.forEach((parola) => { parola.style.opacity = '0'; });
        } else {
            const tempo = { duration: 1180, easing: 'ease-in-out' };
            const p = postoPanoramica(v, Math.min(v.opinioni, PANO_PUNTI_MAX) - 1);
            v.accoglienza.setAttribute('cx', p.x.toFixed(2));
            v.accoglienza.setAttribute('cy', p.y.toFixed(2));
            v.accoglienza.setAttribute('r', (p.d * 1.9).toFixed(2));
            const luce = v.accoglienza.animate([
                { opacity: 0 }, { opacity: .8, offset: .43 }, { opacity: 0 },
            ], tempo);
            const pallino = v.opinioni <= PANO_PUNTI_MAX ? v.bande.lastElementChild : null;
            const entra = pallino ? pallino.animate([
                { opacity: 0, transform: 'scale(.2)' }, { opacity: 0, transform: 'scale(.2)', offset: .12 },
                { opacity: 1, transform: 'scale(1.12)', offset: .7 }, { opacity: 1, transform: 'none' },
            ], tempo) : null;
            const dissolvenze = parole.map((parola) => parola.animate([
                { opacity: 1 }, { opacity: 1, offset: .16 }, { opacity: 0 },
            ], { ...tempo, fill: 'forwards' }));
            await finisciAnimazioni([luce, entra, ...dissolvenze].filter(Boolean));
        }
    }

    // ---------------------------------------------------------------- il turno di 15 minuti
    let turnoStato = null, turnoLetto = 0, ffInCorso = false, avantiFino = 0;
    let esitoTurnoDaAprire = false;
    function applicaTurno(dati) {
        if (!Number.isInteger(dati?.numero) || !['aperto', 'concluso'].includes(dati.stato)) {
            throw new Error('Stato del turno non valido');
        }
        const prima = turnoStato;
        if (prima && (dati.numero < prima.numero
                || (dati.numero === prima.numero && (dati.adesso < prima.adesso
                    || (prima.stato === 'concluso' && dati.stato === 'aperto'))))) return;
        if (!prima) esitoTurnoDaAprire = dati.stato === 'concluso';
        else if (prima.numero !== dati.numero) esitoTurnoDaAprire = false;
        turnoStato = dati;
        turnoLetto = performance.now();
        const cambiati = !prima || prima.numero !== dati.numero || prima.stato !== dati.stato || prima.in_pausa !== dati.in_pausa
            || prima.vincitore !== dati.vincitore
            || JSON.stringify(prima.articoli) !== JSON.stringify(dati.articoli);
        if (fase === 'pronto' && dati.stato === 'concluso') tornaInizio();
        else if (cambiati && fase === 'inizio') mostraRiposo();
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
    // un conto alla rovescia in minuti, secondi e centesimi ("11:27:00"), oggi usato dal tempo della registrazione.
    // Ogni cifra sta in una casella di larghezza fissa: il carattere non ha cifre tabellari (lo "0" è largo quasi il doppio
    // dell'"1") e il timer è centrato, quindi con il testo semplice ogni cifra nuova lo farebbe saltare avanti e indietro.
    function scriviTempo(el, testo) {
        if (el.dataset.testo === testo) return;
        if (el.children.length !== testo.length) {
            el.replaceChildren(...Array.from(testo, (c) => {
                const casella = document.createElement('span');
                casella.className = c === ':' ? 'pano-due-punti' : 'pano-cifra';
                return casella;
            }));
        }
        Array.from(testo).forEach((c, i) => { if (el.children[i].textContent !== c) el.children[i].textContent = c; });
        el.dataset.testo = testo;
    }
    function tempoPanoramica(secondi) {
        const centesimi = Math.max(0, Math.ceil(secondi * 100));
        return due(Math.floor(centesimi / 6000)) + ':' + due(Math.floor(centesimi / 100) % 60) + ':' + due(centesimi % 100);
    }
    // L'anello del tempo nel cerchio delle voci: dall'alto in senso orario, le tacche del tempo passato sono piene e quelle del
    // tempo che resta chiare; l'arco segue il tempo passato. A turno concluso l'anello è pieno.
    function aggiornaTimer() {
        // Durante l’accesso il grafico è coperto: evita di riscriverne l'anello a ogni fotogramma.
        if (!spicchi || document.body.dataset.accesso) return;
        const durata = turnoStato?.durata || 0;
        const passato = turnoStato?.stato === 'concluso' ? 1 : (durata ? limita(1 - secondiRestanti() / durata, 0, 1) : 0);
        const segnate = Math.floor(passato * PANO_TACCHE);
        if (segnate !== spicchi.taccheSegnate) {
            spicchi.tacche.forEach((tacca, i) => {
                const piena = i < segnate;
                if (tacca.classList.contains('passata') === piena) return;
                const [x, y] = polare(PANO_R_TEMPO - (piena ? PANO_TACCA_PASSATA : PANO_TACCA_FUTURA), (i + .5) * 2 * Math.PI / PANO_TACCHE);
                tacca.setAttribute('x1', x.toFixed(2));
                tacca.setAttribute('y1', y.toFixed(2));
                tacca.classList.toggle('passata', piena);
            });
            spicchi.taccheSegnate = segnate;
        }
        const gradi = Math.round(passato * 3600) / 10;
        if (gradi !== spicchi.gradiTempo) {
            spicchi.arcoTempo.setAttribute('d', gradi > 0 ? pathArco(PANO_R_TEMPO, 0, gradi * Math.PI / 180) : '');
            spicchi.gradiTempo = gradi;
        }
    }
    // la schermata di riposo (e finale): il grafico del turno, oppure il provvedimento se il turno è concluso
    function mostraRiposo() {
        if (turnoStato?.stato === 'concluso' && !esitoTurnoDaAprire) mostraDecisione();
        else {
            decisioneMostrata = '';
            fermaOpinioniStesura();
            $('tondo').classList.remove('deciso', 'esito-visibile');
            preparaSpicchi({ vince: esitoTurnoDaAprire ? String(turnoStato.vincitore || '') : '' });
        }
    }
    function apriEsitoTurno() {
        if (fase !== 'inizio' || !esitoTurnoDaAprire || ffInCorso) return;
        chiudiAccesso();
        esitoTurnoDaAprire = false;
        mostraRiposo();
        aggiornaPulsanteTurno();
    }
    function apriAnteprimaAssegnazione() {
        const mio = ++sequenza;
        chiudiAccesso();
        pulisciTondo();
        impostaFase('analisi');
        $('tondoElabora').replaceChildren();
        mostraRisultatoAnalisi(false);
        return mio;
    }
    async function aggiungiOpinioneProva() {
        if (fase !== 'inizio' || $('btnAddOpinion').disabled) return;
        const presenti = spicchi?.voci.map((v) => v.codice) || [];
        const candidati = presenti.length && Math.random() < .5 ? presenti : Object.keys(articoli);
        const codici = candidati.length ? candidati : presenti;
        const codice = codici[Math.floor(Math.random() * codici.length)];
        if (!codice) return;
        const numeroTurno = turnoStato?.numero;
        const mio = apriAnteprimaAssegnazione();
        // l'opinione di prova entra nel grafico; restituisce il suo articolo nel grafico
        const aggiungi = () => {
            if (mio !== sequenza || fase !== 'analisi') return null;
            if (numeroTurno !== turnoStato?.numero) {
                impostaFase('inizio');
                return null;
            }
            opinioniProva.set(codice, (opinioniProva.get(codice) || 0) + 1);
            segnaDiscusso(codice);
            impostaFase('inizio');
            const totale = Array.from(opinioniProva.values()).reduce((somma, n) => somma + n, 0);
            $('statoOpinioniProva').textContent = 'Anteprima · ' + totale + (totale === 1 ? ' opinione di prova' : ' opinioni di prova');
            return spicchi?.voci.find((v) => v.codice === codice) || null;
        };
        // come per un'opinione vera, l'assegnazione gira sulla ruota vera e si allontana fino alla panoramica
        let ruota = null;
        if (!riduci) {
            opinioniProva.set(codice, (opinioniProva.get(codice) || 0) + 1);
            ruota = preparaRuota(codice, [codice], () => impostaFase('concetti'));
            if (ruota) {
                const totale = Array.from(opinioniProva.values()).reduce((somma, n) => somma + n, 0);
                $('statoOpinioniProva').textContent = 'Anteprima · ' + totale + (totale === 1 ? ' opinione di prova' : ' opinioni di prova');
            } else if (opinioniProva.get(codice) > 1) opinioniProva.set(codice, opinioniProva.get(codice) - 1);
            else opinioniProva.delete(codice);
        }
        await mostraAssegnazioneArticolo({ articolo: codice }, mio, ruota);
        if (ruota?.fine) {
            await ruota.fine;
            if (mio === sequenza && fase === 'concetti') chiudiConcetti();
            return;
        }
        if (ruota) return;
        const voce = aggiungi();
        if (voce) {
            voce.bande.lastElementChild?.classList.add('nuova');
            ravvicinaAnteprima(voce);
        }
    }
    // il blocchetto di prova entra da vicino, poi la vista torna al grafico intero
    async function ravvicinaAnteprima(v) {
        if (riduci) return;
        const grafico = spicchi;
        muoviVista(inquadratura(v, v.opinioni), 0);
        await pausa(1050 + SP_SOSTA_RAVVICINATA_MS);
        if (spicchi === grafico) muoviVista('none', SP_ALLONTANA_MS, 'cubic-bezier(.55, 0, .2, 1)');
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
    // che tipo di modifica è, detto in breve sopra il testo
    function tipoModifica(proposta) {
        const c = proposta.confronto;
        if (proposta.nuovo_diritto || !c) return proposta.nuovo_diritto ? 'Nuovo articolo' : 'Testo proposto';
        if (c.rimosso) {
            const comma = (c.prefisso === '' || /\n\n$/.test(c.prefisso)) && (!c.suffisso || /^\n\n/.test(c.suffisso));
            return comma ? 'Comma sostituito' : 'Parole sostituite';
        }
        if (c.prefisso === undefined) return 'Comma aggiunto in fine';
        if (!/\n\n$/.test(c.prefisso)) return 'Parole aggiunte';
        return c.suffisso ? 'Comma aggiunto' : 'Comma aggiunto in fine';
    }
    // Solo la modifica, non l'articolo intero: il testo tolto (barrato, piccolo) e il testo nuovo (grande, con il
    // tratto rosa). Quando cambiano poche parole dentro un comma, attorno restano poche parole tenui per capire dove.
    const DEC_PAROLE_CONTESTO = 5;      // parole di contesto prima e dopo, solo per le parole aggiunte o sostituite
    const DEC_MAX_TOLTO = 160;          // oltre, il testo tolto si accorcia con "…"
    function tronca(testo, massimo) {
        testo = testo.trim();
        if (testo.length <= massimo) return testo;
        const taglio = testo.slice(0, massimo);
        return taglio.slice(0, Math.max(taglio.lastIndexOf(' '), massimo * .6)).replace(/[\s,;:.]+$/, '') + '…';
    }
    // Qwen spesso riscrive frasi che l'articolo ha già e aggiunge poche parole. Si confronta il testo nuovo, frase per
    // frase e parola per parola, con quello vigente: le frasi ricopiate tali e quali spariscono, le parole già presenti
    // diventano poco contesto tenue (accorciato con "…"), e resta evidenziato solo quello che cambia davvero.
    // Restituisce una lista di pezzi { testo, nuovo }, oppure null se non c'è niente di già presente da togliere.
    function veriCambiamenti(testoNuovo, testoVigente) {
        const frasi = (t) => t.split(/\n+|(?<=[.!?;])\s+/).map((f) => f.trim()).filter(Boolean);
        const chiave = (parola) => parola.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
        const vigenti = frasi(testoVigente).map((f) => f.split(/\s+/).map(chiave).filter(Boolean));
        function comuni(a, b) {   // per ogni parola di a: fa parte della sottosequenza comune più lunga con b?
            const t = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
            for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
                t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
            }
            const tenute = new Array(a.length).fill(false);
            for (let i = 0, j = 0; i < a.length && j < b.length;) {
                if (a[i] === b[j]) { tenute[i] = true; i++; j++; } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
            }
            return { tenute, n: t[0][0] };
        }
        const pezzi = [];
        let toltoQualcosa = false;
        for (const frase of frasi(testoNuovo)) {
            const parole = frase.split(/\s+/), chiavi = parole.map(chiave);
            const conta = chiavi.filter(Boolean).length;
            let migliore = { tenute: chiavi.map(() => false), n: 0 };
            for (const v of vigenti) { const c = comuni(chiavi, v); if (c.n > migliore.n) migliore = c; }
            // la punteggiatura da sola segue la parola che la precede
            migliore.tenute = migliore.tenute.map((t, i) => chiavi[i] ? t : (i > 0 ? migliore.tenute[i - 1] : true));
            if (migliore.n >= conta) { toltoQualcosa = true; continue; }                 // frase già nell'articolo
            // contano solo i tratti di almeno 4 parole di fila già presenti: "la", "di", "in ragione" sparsi no
            for (let i = 0; i < chiavi.length;) {
                let j = i;
                while (j < chiavi.length && migliore.tenute[j] === migliore.tenute[i]) j++;
                if (migliore.tenute[i] && chiavi.slice(i, j).filter(Boolean).length < 4) migliore.tenute.fill(false, i, j);
                i = j;
            }
            const presenti = chiavi.filter((c, i) => c && migliore.tenute[i]).length;
            if (presenti < 8 || presenti < conta * .3) { pezzi.push({ testo: frase, nuovo: true }); continue; }   // frase nuova
            toltoQualcosa = true;
            let i = 0;
            while (i < parole.length) {   // tratti consecutivi di parole nuove o già presenti
                let j = i;
                while (j < parole.length && migliore.tenute[j] === migliore.tenute[i]) j++;
                const tratto = parole.slice(i, j);
                if (!migliore.tenute[i]) pezzi.push({ testo: tratto.join(' '), nuovo: true });
                else {
                    const k = DEC_PAROLE_CONTESTO, inizio = i === 0, fine = j === parole.length;
                    let testo = tratto.join(' ');
                    if (inizio && tratto.length > k) testo = '…' + tratto.slice(-k).join(' ');
                    else if (fine && tratto.length > k) testo = tratto.slice(0, k).join(' ') + '…';
                    else if (!inizio && !fine && tratto.length > 2 * k) testo = tratto.slice(0, k).join(' ') + ' … ' + tratto.slice(-k).join(' ');
                    pezzi.push({ testo, nuovo: false });
                }
                i = j;
            }
        }
        return toltoQualcosa && pezzi.some((p) => p.nuovo) ? pezzi : null;
    }
    function mostraTestoFinale(proposta) {
        const confronto = proposta.confronto;
        const parte = (tag, classe, testo) => {
            const e = document.createElement(tag);
            e.className = classe;
            if (testo !== undefined) e.textContent = testo;
            return e;
        };
        const nuovoTesto = proposta.testo.trim();
        const prima = confronto?.prefisso ?? (confronto?.prima ? confronto.prima + '\n\n' : '');
        const dopo = confronto?.suffisso || '';
        // dentro un comma: il prefisso non finisce con un a capo, oppure il suffisso non ne comincia uno
        const dentroComma = !!confronto && ((prima && !/\n\n$/.test(prima)) || (dopo && !/^\n\n/.test(dopo)));
        // a quale comma tocca (1°, 2°…): quanti commi ci sono prima, più quello in corso
        const comma = confronto?.prefisso !== undefined && confronto ? confronto.prefisso.split('\n\n').length : 0;

        const blocchi = [];
        if (confronto?.rimosso) {
            const tolto = parte('div', 'dec-blocco dec-blocco-tolto');
            tolto.append(parte('p', 'dec-etichetta-blocco', 'Si toglie'), parte('del', 'dec-tolto', tronca(confronto.rimosso, DEC_MAX_TOLTO)));
            blocchi.push(tolto);
        }
        const nuovo = parte('div', 'dec-blocco dec-blocco-nuovo');
        const etichetta = proposta.nuovo_diritto ? 'Nuovo articolo' : confronto?.rimosso ? 'Al suo posto' : 'Si aggiunge';
        const frase = parte('p', 'dec-nuovo');
        if (dentroComma) {
            const ultime = prima.split('\n\n').pop().trim().split(/\s+/).filter(Boolean);
            const prime = dopo.split('\n\n')[0].trim().split(/\s+/).filter(Boolean);
            if (ultime.length) frase.append(parte('span', 'dec-contesto', (ultime.length > DEC_PAROLE_CONTESTO ? '…' : '') + ultime.slice(-DEC_PAROLE_CONTESTO).join(' ')), ' ');
            frase.append(parte('ins', 'dec-aggiunto', nuovoTesto));
            if (prime.length) frase.append(/^[.,;:!?]/.test(prime[0]) ? '' : ' ', parte('span', 'dec-contesto', prime.slice(0, DEC_PAROLE_CONTESTO).join(' ') + (prime.length > DEC_PAROLE_CONTESTO ? '…' : '')));
        } else {
            const vigente = confronto ? (confronto.rimosso || (prima || '') + '\n\n' + (dopo || '')) : '';
            const pezzi = vigente.trim() && !proposta.nuovo_diritto ? veriCambiamenti(nuovoTesto, vigente) : null;
            if (pezzi) {
                pezzi.forEach((p, i) => {
                    if (i) frase.append(/^[.,;:!?]/.test(p.testo) ? '' : ' ');
                    frase.append(parte(p.nuovo ? 'ins' : 'span', p.nuovo ? 'dec-aggiunto' : 'dec-contesto', p.testo));
                });
            } else {
                frase.append(parte('ins', 'dec-aggiunto', nuovoTesto));
            }
        }
        frase.classList.toggle('lungo', frase.textContent.length > 240);   // conta quello che si vede, non tutto il testo
        nuovo.append(parte('p', 'dec-etichetta-blocco', etichetta), frase);
        blocchi.push(nuovo);
        $('decTestoFinale').replaceChildren(...blocchi);
        $('decIntervento').textContent = tipoModifica(proposta) + (comma && !proposta.nuovo_diritto ? ' · ' + comma + '° comma' : '');
    }
    // il testo dell'articolo scorre da solo fino alla modifica
    function portaAllaModifica() {
        const contenitore = $('decRisultatoTesto'), aggiunta = $('decTestoFinale').querySelector('.dec-aggiunto');
        if (!aggiunta || contenitore.scrollHeight <= contenitore.clientHeight) return;
        const c = contenitore.getBoundingClientRect(), a = aggiunta.getBoundingClientRect();
        const alto = contenitore.scrollTop + a.top - c.top - (contenitore.clientHeight - Math.min(a.height, contenitore.clientHeight)) / 2;
        contenitore.scrollTo({ top: Math.max(0, alto), behavior: riduci ? 'auto' : 'smooth' });
    }
    async function caricaOpinioniDecisione(chiave, numero, codice, nProva, scenaPronta) {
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
        await scenaPronta;
        avviaOpinioniStesura(chiave);
    }
    const VOCI_INTERVALLO_MS = 2700;
    function fermaOpinioniStesura() {
        if (flussoOpinioni) clearTimeout(flussoOpinioni.timer);
        flussoOpinioni = null;
        $('decVociFluttuanti').replaceChildren();
    }
    function avviaOpinioniStesura(chiave) {
        const contenitore = $('decVociFluttuanti');
        if (flussoOpinioni || decisioneMostrata !== chiave || !$('tondoDecisione').classList.contains('in-stesura')
                || !$('tondo').classList.contains('esito-visibile')) return;
        const testi = Array.from($('decOpinioni').querySelectorAll('blockquote'), (citazione) => citazione.textContent.trim()).filter(Boolean);
        if (!testi.length) {
            contenitore.textContent = $('decVociStato').textContent;
            return;
        }
        const flusso = { timer: 0 };
        flussoOpinioni = flusso;
        let indice = 0;
        function mostra() {
            if (flussoOpinioni !== flusso || decisioneMostrata !== chiave) return;
            const citazione = document.createElement('blockquote');
            citazione.textContent = '“' + tronca(testi[indice], 200) + '”';
            contenitore.replaceChildren(citazione);
            indice = (indice + 1) % testi.length;
            if (!riduci && testi.length > 1) flusso.timer = setTimeout(mostra, VOCI_INTERVALLO_MS);
        }
        mostra();
    }
    async function mostraProvvedimentoPronto(proposta, chiave, prova, inizio) {
        if (decisioneMostrata !== chiave) return;
        if (!riduci) {
            // Lascia vedere la stesura (le opinioni che arrivano) anche quando la proposta è già in cache.
            await pausa(Math.max(0, 6000 - (performance.now() - inizio)));
            if (decisioneMostrata !== chiave) return;
            await riunisciOpinioni();
        }
        if (decisioneMostrata !== chiave) return;
        fermaOpinioniStesura();
        $('tondoDecisione').classList.remove('in-stesura');
        $('decTitolo').textContent = proposta.titolo || proposta.sintesi || '';
        $('decNota').textContent = prova ? 'PROPOSTA GENERATA PER L’ANTEPRIMA CON OPINIONI DI PROVA.'
            : 'PROPOSTA SCRITTA DA UN MODELLO LINGUISTICO A PARTIRE DALLE OPINIONI.';
        mostraTestoFinale(proposta);
        $('decStato').textContent = prova ? 'Esito di prova' : '';
        $('btnVediProvvedimento').hidden = false;
        // le opinioni si sono appena raccolte al centro: il provvedimento compare da lì, senza aspettare un tocco
        // (il pulsante resta per tornarci dopo aver guardato le opinioni)
        cambiaVistaProvvedimento(true);
    }
    async function caricaProvvedimentoDecisione(codice, chiave, numero, prova, scenaPronta = Promise.resolve()) {
        const stato = $('decStato');
        const inizio = scenaPronta.then(() => performance.now());
        $('tondoDecisione').classList.add('in-stesura');
        $('btnRiprovaProvvedimento').hidden = true;
        const articolo = document.createElement('strong');
        articolo.className = 'dec-articolo dec-articolo-in-corso';
        articolo.textContent = 'Art. ' + codice;
        stato.replaceChildren(articolo, ' Prendo il provvedimento');
        avviaOpinioniStesura(chiave);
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
            await mostraProvvedimentoPronto(p, chiave, prova, await inizio);
        } catch {
            await scenaPronta;
            if (decisioneMostrata !== chiave) return;
            fermaOpinioniStesura();
            $('tondoDecisione').classList.remove('in-stesura');
            stato.textContent = 'Provvedimento non disponibile.';
            $('btnRiprovaProvvedimento').hidden = false;
        }
    }
    async function rivelaDecisione(chiave, anima) {
        const tondo = $('tondo');
        if (anima && !riduci) {
            tondo.classList.remove('esito-visibile');
            const spicchio = spicchi.voci.find((v) => v.vince)?.g;
            if (spicchio) await finisciAnimazioni(spicchio.getAnimations());
        }
        if (decisioneMostrata !== chiave) return;
        tondo.classList.add('esito-visibile');
        if (!riduci) {
            await finisciAnimazioni($('tondoDecisione').getAnimations().filter((a) => a.transitionProperty === 'opacity'));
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
        fermaOpinioniStesura();
        $('btnVediProvvedimento').hidden = true;
        $('btnRiprovaProvvedimento').hidden = true;
        $('decStato').textContent = vince ? '' : 'Nessuna opinione in questo turno';
        const scenaPronta = rivelaDecisione(chiave, anima);
        if (!vince) return;
        caricaOpinioniDecisione(chiave, t.numero, vince, opinioniProva.get(vince) || 0, scenaPronta);
        caricaProvvedimentoDecisione(vince, chiave, t.numero, prova, scenaPronta);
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
        if (provvedimento) {
            $('decRisultatoTesto').scrollTop = 0;
            setTimeout(portaAllaModifica, riduci ? 0 : 900);   // dopo l'ingresso, mentre il tratto rosa si disegna
        }
        $(provvedimento ? 'btnOpinioniTurno' : 'btnVediProvvedimento').focus({ preventScroll: true });
        if (riduci) {
            uscente.hidden = true;
            return;
        }
        const uscita = uscente.animate([{ opacity: 1 }, { opacity: 0 }],
            { duration: 430, easing: 'ease-in-out', fill: 'forwards' });
        const ingresso = entrante.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'translateY(0)' }],
            { duration: 580, delay: 130, easing: 'ease-in-out', fill: 'both' });
        await finisciAnimazioni([uscita, ingresso]);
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
        $('btnEsitoTurno').hidden = !esitoTurnoDaAprire;
        $('btnEsitoTurno').disabled = ffInCorso;
        $('btnAddOpinion').disabled = !turnoStato || ffInCorso || !(Object.keys(articoli).length || turnoStato.articoli?.length);
        document.body.classList.toggle('turno-in-pausa', !!(turnoStato && turnoStato.in_pausa));
        aggiornaLedAzioneArduino();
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
    // NUOVO TURNO: dal pulsante del turno o dall'accesso, quando il turno precedente è scaduto
    async function apriNuovoTurno() {
        ffInCorso = true; aggiornaPulsanteTurno();
        try {
            const risposta = await fetch('/turno/nuovo', { method: 'POST' });
            if (!risposta.ok) throw new Error('Nuovo turno non disponibile');
            const dati = await risposta.json();
            decisioneMostrata = '';
            applicaTurno(dati);
        } catch {
            decisioneMostrata = '';
            await leggiTurno();
        } finally {
            ffInCorso = false;
            aggiornaPulsanteTurno();
        }
    }
    // FAST FORWARD: il countdown corre fino a zero in poco più di un secondo, poi il turno si chiude
    async function avantiVeloce() {
        if (ffInCorso || !turnoStato) return;
        chiudiAccesso();
        if (turnoStato.stato === 'concluso') {
            await apriNuovoTurno();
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
        rilasciaOpinioneInAttesa();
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
        const mio = fase === 'inizio' ? apriAnteprimaAssegnazione() : null;
        if (mio !== null) $('tondoElabora').textContent = b.textContent;
        try {
            const risposta = await fetch('/test_td', { method: 'POST' });
            if (risposta.ok && mio === sequenza && fase === 'analisi') {
                await mostraAssegnazioneArticolo(await risposta.json(), mio);
            }
        } catch (e) {
        } finally {
            if (mio === sequenza && fase === 'analisi') impostaFase('inizio');
            simulazioneInCorso = false;
            b.classList.remove('attesa');
            b.textContent = '+ SIMULA OPINIONE';
            controllaNuoviDati(true);
        }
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
    if ('serial' in navigator) {
        $('btnArduino').hidden = false;
        $('btnArduino').addEventListener('click', () => collegaArduino());
        navigator.serial.getPorts().then((porte) => {
            if (porte.length === 1) collegaArduino(porte[0]);
        }).catch(() => {});
        window.addEventListener('pagehide', () => {
            paginaArduinoAttiva = false;
            aggiornaLedAzioneArduino();
        });
        window.addEventListener('pageshow', () => {
            paginaArduinoAttiva = true;
            aggiornaLedAzioneArduino();
        });
    }
    $('btnTessera').addEventListener('click', apriRegistrazione);
    window.addEventListener('pagehide', (evento) => {
        if (!evento.persisted) {
            fermaAnimazioneAccesso();
            contestoRegistrazione?.revert();
        }
    });
    $('btnProseguiAccesso').addEventListener('click', (evento) => {
        const pulsante = evento.currentTarget;
        const voce = $('accessoVoce');
        const avevaFocus = document.activeElement === pulsante;
        pulsante.disabled = true;
        if (voce.hidden) {
            sfumaTestoAccesso(contestoAccesso, pulsante, () => {
                $('accessoSaluto').hidden = true;
                voce.hidden = false;
            }, () => {
                pulsante.disabled = false;
                if (avevaFocus && document.activeElement === document.body) pulsante.focus();
            });
        } else {
            sfumaTestoAccesso(contestoAccesso, pulsante, () => {
                const registra = $('btnAccessoRegistra');
                registra.disabled = true;
                document.body.dataset.accesso = 'cerchi';
                mostraCerchiAccesso(contestoAccesso, $('accesso'), () => {
                    registra.disabled = false;
                    fermaContatoreAccesso = avviaContatoreAccesso($('accessoPartecipanti'), INTERVALLO_PARTECIPANTI_MS);
                    if (avevaFocus && document.activeElement === document.body) registra.focus();
                });
            });
        }
    });
    $('accesso').addEventListener('click', async (evento) => {
        const registra = $('btnAccessoRegistra');
        if (evento.target.closest('#btnProseguiAccesso') || document.body.dataset.accesso !== 'cerchi' || registra.disabled) return;
        registra.disabled = true;
        if (turnoStato?.stato === 'concluso' && !ffInCorso) {
            const accessoCorrente = contestoAccesso;
            fermaContatoreAccesso?.();
            fermaContatoreAccesso = null;
            await apriNuovoTurno();
            if (contestoAccesso !== accessoCorrente) return;   // nel frattempo si è tornati indietro
        }
        chiudiAccesso();
        apriRegistrazione();
    });
    $('cerchio').addEventListener('click', premiCerchio);
    $('btnRec').addEventListener('click', premiCerchio);
    $('cerchio').addEventListener('pointermove', (e) => {
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
        e.currentTarget.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
    });
    $('tondoDisco').addEventListener('scroll', (e) => { e.currentTarget.scrollTop = 0; e.currentTarget.scrollLeft = 0; });
    // Il cerchio apre la registrazione dal grafico e avvia o ferma l'ascolto.
    $('tondoDisco').addEventListener('click', (e) => { if (!e.target.closest('button')) premiCerchio(); });
    $('btnTurno').addEventListener('click', (e) => { e.currentTarget.blur(); avantiVeloce(); });
    $('btnConferma').addEventListener('click', confermaInvio);
    $('btnRiregistra').addEventListener('click', riregistra);
    $('btnContinua').addEventListener('click', () => proseguiDaiConcetti?.());
    $('btnEsitoTurno').addEventListener('click', apriEsitoTurno);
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
    $('btnParlaAncora').addEventListener('click', () => { tornaInizio(); apriRegistrazione(); });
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
        if (document.body.dataset.accesso && document.body.dataset.accesso !== 'attesa') {
            document.body.dataset.accesso = 'attesa';
            $('btnProseguiAccesso').disabled = true;
            $('btnAccessoRegistra').disabled = true;
            fermaAnimazioneAccesso();
            $('btnTessera').focus();
        }
        else if (fase === 'dettaglio') chiudiDettaglio();
        else if (fase === 'ascolto') annullaAscolto();
        else if (fase === 'pronto' || fase === 'esito' || fase === 'avviso' || fase === 'conferma') tornaInizio();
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
        aggiornaRilievo();   // il titolo dell'articolo più discusso, al centro della panoramica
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
        const codice = codiceDi(articolo);
        const conteggi = conteggiGrafico();
        if (!conteggi.has(codice)) conteggi.set(codice, 1);
        preparaSpicchi({ nuovi: [codice] }, conteggi);
        $('tondo').classList.add('grafico-piccolo');
        if (stato === 'grande') {
            await alimentaSpicchi(new Map([[codice, []]]), () => true);
            $('tondo').classList.replace('grafico-piccolo', 'grafico-grande');
        }
    }
    async function provaConcetti(dati) {
        const mio = ++sequenza;
        chiudiAccesso();
        pulisciTondo();
        impostaFase('analisi');
        focus = perChiave[chiaveDi(dati)] || null;
        const turnoPronto = leggiTurno();
        scriviAnello('', dati.testo);
        avviaElaborazione(MESSAGGI_PASSI.concetti, dati.testo, false);
        evidenziaAnalisi(elaborazione, dati.concetti);
        const assorbiti = await assorbiAnalisi(elaborazione);
        if (mio !== sequenza) return;
        frenaAnello();
        chiudiElaborazione();
        return mostraConcetti(dati, mio, turnoPronto, assorbiti);
    }
    window.Materia = { provaSpicchi, provaConcetti, get organismi() { return organismi; }, get gruppi() { return gruppi; }, apriGruppo: impostaGruppo, get fase() { return fase; }, renderer, apriDettaglio };
})();
