/* OpinIA — banco di prova del tessuto (interfaccia/materiali.html, servito da Flask in /interfaccia/materiali.html)
 * Lo stesso disco dell'app, con una sua tela, gli stessi token e lo stesso renderer, e un pannello per regolare il
 * materiale dal vivo. Non avvia il flusso di OpinIA: niente microfono, Arduino o chiamate al server.
 * Il pannello cambia il tessuto solo con imposta(). Fase, livello simulato e sillabe sono della sessione: non entrano
 * nel preset esportato, che contiene solo i coefficienti del materiale.
 */
import { Pane } from 'tweakpane';
import * as Essenziali from '@tweakpane/plugin-essentials';
import { creaTessuto } from './tessuto/Tessuto.js';
import { PARAMETRI, MATERIALI, risolvi, valida, esporta } from './tessuto/materiali.js';
import { UMORI, SPAZIO_TESTO } from './tessuto/umori.js';
import { misuraSpazioTesto } from './tessuto/spazioTesto.js';

const $ = (id) => document.getElementById(id);
const SILLABE_AL_SECONDO = 4;

const richiesta = new URLSearchParams(location.search).get('materiale');
const anteprimaRaso = richiesta === 'raso';
const sessione = { nome: richiesta === 'seta' ? 'seta' : 'raso', fase: 'voce', livello: anteprimaRaso ? .6 : 0, sillabe: anteprimaRaso };
sessione.spazioTesto = SPAZIO_TESTO[sessione.fase];
const materiale = risolvi(sessione.nome);
const tessuto = creaTessuto($('tessuto'), { materiale, fase: sessione.fase, livello: sessione.livello });
document.querySelector('.tondo-disco').addEventListener('click', tessuto.reagisci);

// ---------------------------------------------------------------- pannello
const pannello = new Pane({ container: $('pannello'), title: 'Tessuto' });
pannello.registerPlugin(Essenziali);
const fps = pannello.addBlade({ view: 'fpsgraph', label: 'FPS', rows: 2 });
const messaggio = $('messaggio');
const esempi = ['Buongiorno', 'Ogni voce dà forma', 'Vorrei più spazi verdi nel mio quartiere e percorsi sicuri per raggiungere la scuola a piedi.', ''];
let esempio = 0;
pannello.addButton({ title: 'Carica raso' }).on('click', () => riallinea(risolvi('raso'), 'raso'));
pannello.addButton({ title: 'Ripristina seta' }).on('click', ripristinaSeta);
pannello.addBinding(sessione, 'fase', { label: 'Fase', options: Object.fromEntries(Object.keys(UMORI).map((k) => [k, k])) })
    .on('change', ({ value }) => {
        messaggio.textContent = '';
        esempio = 0;
        sessione.spazioTesto = SPAZIO_TESTO[value];
        spazioTesto.refresh();
        tessuto.imposta({ fase: value, spazioTesto: null });
    });
const spazioTesto = pannello.addBinding(sessione, 'spazioTesto', { label: 'Spazio testo', min: 0, max: 1, step: .01 })
    .on('change', ({ value }) => tessuto.imposta({ spazioTesto: value }));
function adattaMessaggio() {
    const apertura = misuraSpazioTesto($('tessuto'), [messaggio]);
    sessione.spazioTesto = apertura ?? SPAZIO_TESTO[sessione.fase];
    spazioTesto.refresh();
    tessuto.imposta({ spazioTesto: apertura });
}
pannello.addButton({ title: 'Simula cambio testo' }).on('click', () => {
    messaggio.textContent = esempi[esempio];
    esempio = (esempio + 1) % esempi.length;
    adattaMessaggio();
});
new ResizeObserver(() => {
    if (messaggio.textContent) adattaMessaggio();
}).observe(messaggio);
if (!tessuto.attivo) pannello.addBlade({ view: 'text', label: 'Avviso', parse: String, value: 'WebGL non disponibile' });

const cartelle = {
    pieghe: pannello.addFolder({ title: 'Pieghe' }),
    luce: pannello.addFolder({ title: 'Luce e superficie' }),
    movimento: pannello.addFolder({ title: 'Movimento' }),
    voce: pannello.addFolder({ title: 'Voce' })
};
// la voce simulata passa per gli stessi inseguitori e le stesse raffiche dell'app (imposta({ livello }) a ogni fotogramma)
cartelle.voce.addBinding(sessione, 'livello', { label: 'Livello simulato', min: 0, max: 1, step: .01 });
cartelle.voce.addBinding(sessione, 'sillabe', { label: 'Sillabe' });

const decimali = (passo) => Math.max(0, -Math.floor(Math.log10(passo)));
for (const [nome, p] of Object.entries(PARAMETRI)) {
    const unita = p.unita === '°' || p.unita === '×' ? p.unita : '';
    cartelle[p.gruppo].addBinding(materiale, nome, {
        label: p.etichetta, min: p.min, max: p.max, step: p.passo,
        format: (v) => v.toFixed(decimali(p.passo)) + unita
    }).on('change', ({ value }) => {
        materiale[nome] = Number(value.toFixed(decimali(p.passo)));   // 1.39, non 1.3900000000000001
        tessuto.imposta({ materiale });
    });
}

const preset = pannello.addFolder({ title: 'Preset' });
preset.addBinding(sessione, 'nome', { label: 'Nome' });
preset.addButton({ title: 'Esporta preset' }).on('click', esportaPreset);
preset.addButton({ title: 'Importa preset' }).on('click', importaPreset);

// i valori del materiale tornano nel pannello senza passare dagli slider (che li arrotonderebbero al passo)
function riallinea(parametri, nome) {
    Object.assign(materiale, parametri);
    sessione.nome = nome;
    pannello.refresh();
    Object.assign(materiale, parametri);
    tessuto.imposta({ materiale });
}

function ripristinaSeta() { riallinea(MATERIALI.seta, 'seta'); }

// ---------------------------------------------------------------- preset
const dialogo = $('dialogo'), testo = $('dialogoTesto'), esito = $('dialogoEsito');
function apriDialogo(modo) {
    const esporta = modo === 'esporta';
    $('dialogoTitolo').textContent = esporta ? 'Esporta preset' : 'Importa preset';
    $('dialogoAiuto').textContent = esporta
        ? 'Il JSON contiene versione, nome e parametri del materiale. Si applica qui con «Importa preset», nell’API con creaTessuto() o imposta(), nell’app aggiungendolo a MATERIALI in tessuto/materiali.js.'
        : 'Incolla un preset esportato. Viene controllato prima di applicarlo: versione, tipi, valori finiti e intervalli. Se non è valido il materiale resta com’è.';
    testo.readOnly = esporta;
    $('btnCopia').hidden = !esporta;
    $('btnApplica').hidden = esporta;
    esito.replaceChildren();
    dialogo.showModal();
    if (esporta) testo.select(); else testo.focus();
}
function esportaPreset() {
    testo.value = JSON.stringify(esporta(materiale, sessione.nome.trim() || 'senza nome'), null, 2);
    apriDialogo('esporta');
}
function importaPreset() {
    testo.value = '';
    apriDialogo('importa');
}
function mostraEsito(titolo, voci = []) {
    const p = document.createElement('p');
    p.textContent = titolo;
    const lista = document.createElement('ul');
    for (const v of voci) { const li = document.createElement('li'); li.textContent = v; lista.append(li); }
    esito.replaceChildren(p, ...(voci.length ? [lista] : []));
}
function applicaImport() {
    let dati;
    try { dati = JSON.parse(testo.value); } catch (e) { mostraEsito('Il testo non è un JSON valido.', [e.message]); return; }
    if (dati === null || typeof dati !== 'object' || Array.isArray(dati) || !('versione' in dati)) {
        mostraEsito('Non è un preset esportato: manca il campo "versione".');
        return;
    }
    const controllo = valida(dati);
    if (!controllo.valido) { mostraEsito('Il preset non è valido; il materiale corrente resta com’è.', controllo.errori); return; }
    riallinea(controllo.parametri, controllo.nome ?? 'importato');
    dialogo.close();
}
async function copia() {
    try { await navigator.clipboard.writeText(testo.value); mostraEsito('Copiato negli appunti.'); }
    catch { testo.select(); mostraEsito('Testo selezionato: copialo con ⌘C.'); }
}
$('btnCopia').addEventListener('click', copia);
$('btnApplica').addEventListener('click', applicaImport);
$('btnChiudi').addEventListener('click', () => dialogo.close());

// ---------------------------------------------------------------- voce simulata e FPS
requestAnimationFrame(function giro(t) {
    fps.begin();
    let livello = sessione.livello;
    if (sessione.sillabe) livello *= .35 + .65 * Math.max(0, Math.sin(t / 1000 * 2 * Math.PI * SILLABE_AL_SECONDO)) ** 2;
    tessuto.imposta({ livello: Number(livello.toFixed(3)) });   // tre decimali, come --livello in materia.js
    fps.end();
    requestAnimationFrame(giro);
});

// per le prove dalla console
window.Banco = { tessuto, materiale, sessione, pannello };
