/* OpinIA — logica dell'interfaccia
 * Fasi della voce: grafico -> pronto -> ascolto -> trascrizione -> conferma -> analisi -> concetti -> grafico
 *       panoramica <-> dettaglio (clic su un organismo, sul registro o sugli articoli più discussi)
 * Le rotte del server sono le stesse di sempre: /trascrivi, /analizza, /dati, /provvedimento/<codice>, /provvedimenti,
 * /test_td, /azzera, più /articoli (titolo e argomento breve di ogni articolo).
 */
import { animaAccesso, avviaContatoreAccesso, mostraCerchiAccesso, sfumaTestoAccesso } from './accesso/animazione.js';
import { animaRegistrazione, creaIndicatoreRegistrazione, fasiRegistrazione } from './registrazione.js';
import { creaPanorama } from './panorama.js';
import { creaProvvedimento } from './provvedimento.js';
import { creaRagionamento } from './ragionamento.js';
import { avviaTessuto } from './tessuto.js';
import { creaFrase, creaTransizioni } from './transizioni.js';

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
    const tessuto = avviaTessuto($('tessuto'), $('tondo'), $('accesso'), riduci);
    const animaGesto = tessuto?.reagisci;
    const transizioni = creaTransizioni($('tondo'), riduci);
    const frase = creaFrase($('tondoFrase'), riduci, () => fase === 'ascolto' || fase === 'trascrizione', transizioni.sciogliParola);
    // da chiamare prima di cambiare quello che si vede: i testi vecchi si sciolgono, i nuovi emergono, gli altri scivolano
    function passaggio() {
        transizioni.prepara();
        frase.segna();
    }
    let ragionamento = null;

    const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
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

    function impostaFase(nuova) {
        passaggio();
        if (nuova !== 'concetti') proseguiDaiConcetti?.();
        if (nuova !== 'analisi') $('tondo').classList.remove('analisi-risultato');
        if (ragionamento && nuova !== 'analisi' && nuova !== 'concetti') {
            ragionamento.chiudi();
            ragionamento = null;
            chiudiElaborazione();
            $('btnContinua').hidden = true;
        }
        // chi comincia a parlare chiude il provvedimento che si stava leggendo
        if (nuova !== 'inizio' && provvedimento.aperto) chiudiProvvedimento(true);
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
            pulisciTondo();
            mostraRiposo();
        }
        aggiornaVisibilita();
        aggiornaLedAzioneArduino();
    }
    // la panoramica è la schermata di riposo: si vede all'inizio, tranne durante l'accesso e l'esito del turno
    function aggiornaVisibilita() {
        if (ragionamento) return;
        panorama?.mostra(fase === 'inizio' && !document.body.dataset.accesso && !provvedimento.copre);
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
    function rilasciaOpinioneInAttesa() {
        const ora = performance.now();
        for (const cella of attesa?.celle || []) Organismi.rilascia(cella, null, ora);
        attesa = null;
    }
    function pulisciTondo() {
        passaggio();
        chiudiElaborazione();
        frase.svuota();
        $('tondoArticoli').replaceChildren();
        $('tondoStato').textContent = '';
        $('tondo').classList.remove('diviso', 'anello-attivo', 'grafico-grande');
        $('tondoTempo').textContent = tempoRestante(DURATA_MAX_SECONDI);
        scriviTempo($('recTempoResiduo'), tempoPanoramica(DURATA_MAX_SECONDI).slice(1));
        aggiornaIndicatoreRegistrazione(0);
    }
    function tempoRestante(secondi) {
        const s = Math.max(0, Math.ceil(secondi));
        return Math.floor(s / 60) + ':' + due(s % 60);
    }
    function tondoFrase(testo) {
        testo = normalizza(testo);
        frase.scrivi(testo);
        misuraFrase(testo);
    }
    function misuraFrase(testo) {
        const n = String(testo || '').length;
        const f = n < 170 ? .03 : n < 300 ? .025 : n < 480 ? .021 : n < 700 ? .018 : .015;
        $('tondoFrase').style.setProperty('--fs', 'calc(var(--d) * ' + f + ')');
    }

    // ---------------------------------------------------------------- messaggi dal server
    const MESSAGGI_PASSI = {
        coda: 'Un attimo, sto finendo un’altra opinione…',
        trascrizione: 'Sto trascrivendo la tua voce…',
        concetti: 'Leggo la tua opinione',
        articolo: 'Cerco il tuo articolo',
        nuovo_diritto: 'Sto scrivendo un nuovo diritto…'
    };
    const INTERVALLO_AVANZAMENTO_MS = 300;
    let elaborazione = null;
    // il passo in corso, in basso, con il riflesso che scorre
    function scriviElaborazione(testo) {
        const p = $('tondoElabora');
        const prima = p.querySelector('.elabora-passo');
        if (prima && prima.textContent === testo) return;
        passaggio();
        const s = document.createElement('span');   // un elemento nuovo: il messaggio entra di nuovo con la sua animazione
        s.className = 'elabora-passo';
        s.textContent = testo;
        if (prima) prima.replaceWith(s);
        else p.appendChild(s);
    }

    // Le letture di /avanzamento contengono anche le tappe già mostrate.
    function riceviTappe(e, dati) {
        const passo = MESSAGGI_PASSI[dati?.passo];
        if (!e.scena) {
            if (passo) scriviElaborazione(passo);
            return;
        }
        const tappe = dati?.tappe || [];
        for (const tappa of tappe.slice(e.ricevute)) {
            if (tappa.tipo === 'scelta') e.scelta = true;
            if (tappa.tipo === 'candidati') e.candidati = true;
            e.scena.aggiungi(tappa);
        }
        e.ricevute = Math.max(e.ricevute, tappe.length);
        // il messaggio generico serve solo finché il server non ha detto qualcosa di più preciso
        if (passo && !e.scelta && !e.candidati) e.scena.aggiungi({ testo: passo, passa: true });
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
            if (elaborazione === e) riceviTappe(e, dati);
        } catch (err) {}
    }
    function chiaveAvanzamento() {
        if (window.crypto?.randomUUID) return crypto.randomUUID();
        return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
    }
    // messaggio: quello mostrato finché il server non dice il primo passo. Restituisce la chiave da mandare al server.
    function avviaElaborazione(messaggio, scena = null) {
        chiudiElaborazione();
        const e = { chiave: chiaveAvanzamento(), timer: 0, finita: false, scena, ricevute: 0, scelta: false, candidati: false };
        elaborazione = e;
        if (scena) scena.aggiungi({ testo: messaggio, passa: true });
        else {
            $('tondoElabora').replaceChildren();
            scriviElaborazione(messaggio);
        }
        const leggi = async () => {
            if (elaborazione !== e || e.finita) return;
            try {
                const res = await fetch('/avanzamento/' + e.chiave, { cache: 'no-store' });
                const dati = res.ok ? await res.json() : null;
                if (elaborazione !== e || e.finita) return;
                riceviTappe(e, dati);
            } catch (err) {}
            if (elaborazione === e && !e.finita) e.timer = setTimeout(leggi, INTERVALLO_AVANZAMENTO_MS);
        };
        e.timer = setTimeout(leggi, 150);
        return e.chiave;
    }
    function chiudiElaborazione() {
        if (!elaborazione) return;
        clearTimeout(elaborazione.timer);
        elaborazione = null;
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
        passaggio();
        delete document.body.dataset.accesso;
        $('accesso').hidden = true;
        $('tondo').inert = false;
        fermaAnimazioneAccesso();
        aggiornaVisibilita();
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
        if (provvedimento.aperto) return;       // mentre si legge il provvedimento il disco non è un pulsante
        if (fase === 'inizio') apriRegistrazione();
        else if ((fase === 'pronto' || fase === 'avviso') && puoParlare()) avviaAscolto();
        else if (fase === 'ascolto') fermaAscolto();
    }

    function avvisa(messaggio) {
        impostaFase('avviso');
        chiudiElaborazione();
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
        const detto = frase.testo;      // anche le parole ancora provvisorie restano in vista fino al testo definitivo
        durataAscolto = (performance.now() - inizioAscolto) / 1000;
        aggiornaIndicatoreRegistrazione(durataAscolto / DURATA_MAX_SECONDI);
        impostaFase('trascrizione');
        $('tondo').classList.add('anello-attivo');      // la persona ha finito di parlare: l'anello compare e gira
        $('anello').classList.add('gira');
        scriviAnello('TRASCRIVO', detto);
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
            case 'P1':
                animaGesto?.();
                apriRegistrazione();
                break;
            case 'P2':
                if (pulsanteRegistrazionePremuto) break;
                animaGesto?.();
                pulsanteRegistrazionePremuto = true;
                if ((fase === 'pronto' || fase === 'avviso' || fase === 'conferma') && puoParlare()) avviaAscolto(true);
                break;
            case 'R2':
                if (pulsanteRegistrazionePremuto) animaGesto?.();
                pulsanteRegistrazionePremuto = false;
                if (ascoltoDaArduino && fase === 'ascolto') fermaAscolto();
                break;
            case 'P3':
                animaGesto?.();
                azioneArduino()?.();
                break;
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
        const testo = testoDaConfermare;
        const mio = ++sequenza;
        attesa = { testo, celle: [] };
        const scena = avviaRagionamento();
        const chiave = avviaElaborazione(MESSAGGI_PASSI.concetti, scena);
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
                const scelta = elaborazione?.scelta;
                chiudiElaborazione();
                await rivelaContributo(scena, dati, mio, turnoPronto, scelta);
            } else if (res.status === 503) {
                chiudiElaborazione();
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
            // Un problema grafico dopo il salvataggio non deve suggerire un secondo invio.
            if (!testoDaConfermare) {
                console.error('Rivelazione del grafico interrotta', e);
                tornaInizio();
                controllaNuoviDati(true);
                return;
            }
            attesa = null;
            impostaFase('conferma');
            scriviAnello('IL SERVIZIO NON RISPONDE — RIPROVA', testo);
        }
    }

    const turnoValido = (dati) => turnoStato && turnoStato.stato === 'aperto'
        && !('numero_turno' in dati && dati.numero_turno !== turnoStato.numero);
    // dopo l'ingresso dell'opinione la panoramica diventa la schermata di riposo
    function chiudiConcetti() {
        rilasciaOpinioneInAttesa();
        impostaFase('inizio');
        controllaNuoviDati(true);
    }

    function avviaRagionamento() {
        ragionamento?.chiudi();
        panorama.mostra(false);
        const scena = creaRagionamento({
            tondo: $('tondo'), tessuto, riduci, parole: frase.nodi, panorama, pulsante: 'btnConferma', colore: panorama.coloreEta(1)
        });
        ragionamento = scena;
        impostaFase('analisi');
        scena.lettura = scena.inizia();
        return scena;
    }

    async function rivelaContributo(scena, dati, mio, turnoPronto, scelta, prova = false) {
        const vivo = () => mio === sequenza && scena === ragionamento;
        const assegnazioni = assegnazioniDi(dati);
        const codici = assegnazioni.map(a => codiceDi(a.articolo)).filter(Boolean);
        if (!scelta) {
            // Se manca l'ultima lettura di avanzamento, il risultato contiene comunque l'articolo.
            for (const a of assegnazioni) {
                const codice = codiceDi(a.articolo), titolo = a.titolo_articolo || articoli[codice]?.titolo;
                scena.aggiungi({ tipo: 'scelta', testo: a.articolo, articolo: codice, titolo });
            }
        }
        scena.completa();
        await Promise.all([scena.lettura, turnoPronto]);
        if (!vivo()) return;
        impostaFase('concetti');
        if (arduinoCollegato) {
            const continua = $('btnContinua');
            continua.textContent = 'Premi il tasto azione';
            continua.hidden = false;
            await new Promise(resolve => {
                proseguiDaiConcetti = resolve;
                aggiornaLedAzioneArduino();
            });
            proseguiDaiConcetti = null;
            aggiornaLedAzioneArduino();
        }
        if (!vivo()) return;
        await scena.sfumaLettura();
        if (!vivo()) return;
        $('btnContinua').hidden = true;
        if (!turnoValido(dati)) {
            tornaInizio();
            controllaNuoviDati(true);
            return;
        }
        // l'opinione appena archiviata ha già il suo posto nel turno; quelle di prova se lo prendono adesso
        let id = dati.id;
        if (prova || !(turnoStato.voci || []).some((v) => v.id === id)) id = aggiungiVoceProva(codici, dati, !prova);
        disegnaPanorama();
        const tondo = $('tondo');
        const lato = tondo.getBoundingClientRect().width;
        tondo.classList.add('diviso', 'grafico-grande');
        const scala = lato / tondo.getBoundingClientRect().width;
        tondo.style.transform = 'scale(' + scala + ')';
        await scena.diventa(id, scala);
        if (vivo()) chiudiConcetti();
    }
    // ---------------------------------------------------------------- la panoramica del turno (panorama.js)
    const SP_SUFFISSI = ['bis', 'ter', 'quater', 'quinquies', 'sexies', 'septies', 'octies', 'novies', 'decies'];
    const opinioniProva = new Map();       // articolo → quante opinioni di prova, per scegliere il vincitore
    let vociProva = [];                    // le stesse, una per una, per disegnarle
    let numeroTurnoProva = null, sorteggioProva = null;
    function conteggiGrafico() {
        if (numeroTurnoProva !== turnoStato?.numero) {
            opinioniProva.clear();
            vociProva = [];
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
    const panorama = creaPanorama({ tondo: $('tondo'), tessuto, riduci, gruppi: MACRO, titoloDi: (codice) => articoli[codice]?.titolo });
    // Le opinioni del turno una per una. Un server che non le manda dice solo quante sono per articolo.
    function vociGrafico() {
        const voci = turnoStato?.voci
            ?? (turnoStato?.articoli || []).flatMap((a) => Array.from({ length: a.n }, (_, i) => ({ id: a.codice + '-' + i, articoli: [String(a.codice)], temi: [] })));
        return [...voci.map((v) => ({ ...v, articoli: v.articoli.map(String) })), ...vociProva];
    }
    function disegnaPanorama(vincitore = '') {
        panorama.aggiorna({ gruppiConCodici: postiGrafico(conteggiGrafico()), voci: vociGrafico(), vincitore });
    }
    // un'opinione che il server non ha: quelle di prova contano anche per scegliere il vincitore dell'anteprima
    function aggiungiVoceProva(codici, dati, soloDisegno = false) {
        const id = 'prova-' + (vociProva.length + 1) + '-' + Date.now().toString(36);
        const temi = (dati.etichette || dati.concetti || []).map((tema) => ({ tema, articolo: codici[0] }));
        vociProva.push({ id, articoli: codici, temi });      // senza momento: è l'ultima arrivata
        if (soloDisegno) return id;
        for (const codice of codici) opinioniProva.set(codice, (opinioniProva.get(codice) || 0) + 1);
        const totale = vociProva.length;
        $('statoOpinioniProva').textContent = 'Anteprima · ' + totale + (totale === 1 ? ' opinione di prova' : ' opinioni di prova');
        return id;
    }

    // ---------------------------------------------------------------- il turno di 15 minuti
    let turnoStato = null, ffInCorso = false;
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
    // la schermata di riposo (e finale): il grafico del turno, oppure il provvedimento se il turno è concluso
    function mostraRiposo() {
        if (provvedimento.precedente) { disegnaPanorama(); return; }       // si sta rileggendo quello del turno prima
        if (turnoStato?.stato === 'concluso' && !esitoTurnoDaAprire) mostraDecisione();
        else {
            chiudiProvvedimento();
            $('tondo').classList.remove('deciso');
            disegnaPanorama(esitoTurnoDaAprire ? String(turnoStato.vincitore || '') : '');
            aggiornaVisibilita();
        }
    }
    function apriEsitoTurno() {
        if (fase !== 'inizio' || !esitoTurnoDaAprire || ffInCorso) return;
        chiudiAccesso();
        esitoTurnoDaAprire = false;
        mostraRiposo();
        aggiornaPulsanteTurno();
    }
    // L'opinione di prova di chi gestisce fa lo stesso ingresso di quelle vere, senza il ragionamento.
    async function aggiungiOpinioneProva() {
        if (fase !== 'inizio' || $('btnAddOpinion').disabled) return;
        const presenti = Array.from(conteggiGrafico().keys());
        const candidati = presenti.length && Math.random() < .5 ? presenti : Object.keys(articoli);
        const elenco = candidati.length ? candidati : presenti;
        const codice = elenco[Math.floor(Math.random() * elenco.length)];
        if (!codice) return;
        const mio = ++sequenza;
        chiudiAccesso();
        const scena = avviaRagionamento();
        const titolo = articoli[codice]?.titolo;
        await rivelaContributo(scena, { articolo: 'Art. ' + codice, titolo_articolo: titolo, concetti: [articoli[codice]?.argomento].filter(Boolean) },
            mio, leggiTurno(), false, true);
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
    // ---------------------------------------------------------------- il provvedimento (provvedimento.js)
    let giaLetto = '';        // il provvedimento già visto per intero: riaprirlo porta dritto al testo
    const provvedimento = creaProvvedimento({ tondo: $('tondo'), tessuto, panorama, riduci, alPanorama: lasciaProvvedimento });
    function chiudiProvvedimento(subito) {
        provvedimento.chiudi(subito);
        document.body.classList.remove('legge-provvedimento');
    }
    // dal provvedimento al disegno: a turno chiuso resta il pulsante per tornare a leggerlo
    function lasciaProvvedimento() {
        if (provvedimento.precedente) {
            chiudiProvvedimento();
            mostraRiposo();
        } else {
            giaLetto = chiaveDecisione();
            esitoTurnoDaAprire = true;
            mostraRiposo();
        }
        aggiornaPulsanteTurno();
    }
    const chiaveDecisione = () => turnoStato?.numero + '|' + Array.from(conteggiGrafico()).join(';');
    async function leggi(percorso, opzioni = {}) {
        const res = await fetch(percorso, { cache: 'no-store', ...opzioni });
        const dati = await res.json();
        if (!res.ok) throw new Error(dati?.errore || 'HTTP ' + res.status);
        return dati;
    }
    function mostraDecisione() {
        const t = turnoStato, conteggi = conteggiGrafico(), prova = opinioniProva.size > 0;
        const codice = prova ? scegliVincitoreProva(conteggi) : String(t.vincitore || '');
        const nProva = prova ? opinioniProva.get(codice) || 0 : 0;
        $('tondo').classList.add('deciso');
        if (!provvedimento.copre) disegnaPanorama(codice);
        const turno = '/turno/' + t.numero, articolo = encodeURIComponent(codice);
        document.body.classList.add('legge-provvedimento');
        provvedimento.apri({
            chiave: [t.numero, codice, nProva].join('|'), codice, titolo: articoli[codice]?.titolo || '', quante: conteggi.get(codice) || 0, prova,
            diretto: giaLetto === chiaveDecisione(),
            async opinioni() {
                const dati = await leggi(turno + '/opinioni/' + articolo + (nProva ? '?anteprima=1' : ''));
                const vere = (nProva ? dati.opinioni : dati).map((testo) => ({ testo }));
                const finte = dati.frasi_prova || [];
                return vere.concat(Array.from({ length: finte.length ? nProva : 0 }, (_, i) => ({ testo: finte[i % finte.length], prova: true })));
            },
            async proposta() {
                const p = prova
                    ? await leggi(turno + '/provvedimento-prova/' + articolo, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ opinioni_prova: nProva }) })
                    : await leggi('/provvedimento/' + articolo, { method: 'POST' });
                if (!p?.testo) throw new Error('Proposta senza testo');
                return p;
            }
        });
        aggiornaVisibilita();
    }
    // Il provvedimento del turno prima si rilegge in qualsiasi momento, senza toccare il turno in corso.
    async function apriPrecedente() {
        if (fase !== 'inizio' || ffInCorso || provvedimento.precedente) return;
        let p;
        try { p = await leggi('/provvedimento/precedente'); } catch (errore) { console.error('Provvedimento precedente non disponibile', errore); return; }
        if (fase !== 'inizio') return;
        chiudiAccesso();
        const codice = String(p.numero);
        document.body.classList.add('legge-provvedimento');
        provvedimento.apri({ chiave: 'precedente|' + codice + '|' + p.orario, codice, titolo: p.titolo_articolo || articoli[codice]?.titolo || '', quante: p.basato_su || p.opinioni.length,
            precedente: true, diretto: true, opinioni: () => p.opinioni.map((testo) => ({ testo })), proposta: () => p });
        aggiornaVisibilita();
        aggiornaPulsanteTurno();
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
        $('btnPrecedente').hidden = !turnoStato?.precedente || provvedimento.precedente;
        $('btnPrecedente').disabled = ffInCorso;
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
            applicaTurno(dati);
        } catch {
            await leggiTurno();
        } finally {
            ffInCorso = false;
            aggiornaPulsanteTurno();
        }
    }
    // FAST FORWARD: il turno si chiude subito e si va al provvedimento
    async function avantiVeloce() {
        if (ffInCorso || !turnoStato) return;
        chiudiAccesso();
        if (provvedimento.precedente) chiudiProvvedimento(true);
        if (turnoStato.stato === 'concluso') {
            await apriNuovoTurno();
            if (fase === 'inizio') mostraRiposo();
            return;
        }
        if (fase !== 'inizio') return;
        ffInCorso = true; aggiornaPulsanteTurno();
        try {
            const res = await fetch('/turno/avanti', { method: 'POST' });
            if (!res.ok) throw new Error('Fast Forward non disponibile');
            applicaTurno(await res.json());
        } catch {
            await leggiTurno();
        } finally {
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
        try {
            const risposta = await fetch('/test_td', { method: 'POST' });
            const dati = risposta.ok ? await risposta.json() : null;
            // se nel frattempo nessuno ha cominciato a parlare, entra come un'opinione vera
            if (dati?.articolo && fase === 'inizio' && !document.body.dataset.accesso) {
                const mio = ++sequenza;
                await rivelaContributo(avviaRagionamento(), dati, mio, leggiTurno(), false);
            }
        } catch (errore) {
            console.error('Simulazione interrotta', errore);
            if (ragionamento) tornaInizio();
        } finally {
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
    $('btnPrecedente').addEventListener('click', (e) => { e.currentTarget.blur(); apriPrecedente(); });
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
        else if (provvedimento.aperto) lasciaProvvedimento();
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
        animaGesto?.();
        indietro();
        mettiGuardia();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            if (!e.repeat) animaGesto?.();
            indietro();
            return;
        }
        // E: dall'inizio si apre la panoramica (come il link ESPLORA LA MATERIA)
        // N: chi gestisce l'installazione avvia un nuovo turno quando quello in vista è concluso
        if ((e.key === 'n' || e.key === 'N') && fase === 'inizio' && !e.repeat && turnoStato && turnoStato.stato === 'concluso') {
            animaGesto?.();
            avantiVeloce();
            return;
        }
        if (e.code !== 'Space' || e.repeat) return;
        if (e.target && e.target.closest && e.target.closest('button, input, textarea')) return;
        e.preventDefault();
        animaGesto?.();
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
        if (fase === 'inizio' && turnoStato) mostraRiposo();   // i titoli degli articoli, al centro della panoramica
    }).catch(() => {});
    controllaNuoviDati(true);
    setInterval(controllaNuoviDati, INTERVALLO_DATI_MS);
    leggiTurno();
    setInterval(leggiTurno, INTERVALLO_TURNO_MS);
    requestAnimationFrame(frame);

    // per le prove dalla console
    async function provaConcetti(dati) {
        const mio = ++sequenza;
        chiudiAccesso();
        pulisciTondo();
        impostaFase('conferma');
        focus = perChiave[chiaveDi(dati)] || null;
        scriviAnello('', dati.testo);
        const scena = avviaRagionamento();
        scena.aggiungi({ testo: MESSAGGI_PASSI.concetti });
        if (dati.concetti?.length) scena.aggiungi({ testo: 'Concetti chiave: ' + dati.concetti.join(' · ') });
        return rivelaContributo(scena, dati, mio, leggiTurno(), false, true);
    }
    window.Materia = { provaConcetti, panorama, get organismi() { return organismi; }, get gruppi() { return gruppi; }, apriGruppo: impostaGruppo, get fase() { return fase; }, renderer, apriDettaglio };
})();
