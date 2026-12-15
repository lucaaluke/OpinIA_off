import { Pane } from 'tweakpane';
import { PRESET, MOVIMENTO } from '../movimento.js';
import { GRUPPI, campo, trasferisci, valida } from './parametri.js';
import { riproduci } from './anteprima.js';

const $ = id => document.getElementById(id);
const pannello = new Pane({ container: $('pannello') });
const bozza = structuredClone(PRESET);
const dialogo = $('dialogo'), json = $('json');
const modo = $('modo');
const riduci = matchMedia('(prefers-reduced-motion: reduce)').matches;
let aggiorno = false;

function prova() {
    const errore = valida(bozza);
    $('avviso').textContent = errore;
    $('esporta').disabled = !!errore;
    if (errore) return;
    trasferisci(bozza.parametri, MOVIMENTO);
    riproduci();
}

// Una modifica conclusa riavvia la parte interessata. Durante il trascinamento
// la sequenza già in corso mantiene i propri tempi fino all'ultimo fotogramma.
for (const [titolo, campi] of Object.entries(GRUPPI)) {
    const cartella = pannello.addFolder({ title: titolo, expanded: ['Articolo e aura', 'Bozza', 'Tensione e risucchio'].includes(titolo) });
    for (const [percorso, label, min, max, step] of campi) {
        const [gruppo, chiave] = campo(bozza.parametri, percorso);
        cartella.addBinding(gruppo, chiave, { label, min, max, step }).on('change', ({ value, last }) => {
            if (aggiorno) return;
            gruppo[chiave] = Number(value.toFixed(5));
            if (!last) return;
            if (/^(voce|tocco|luce)\./.test(percorso)) modo.value = 'voce';
            // Dalla conferma si vedono anche l'articolo e la bozza: chi è già lì ci resta.
            else if (['Articolo e aura', 'Bozza'].includes(titolo)) { if (modo.value !== 'tutto') modo.value = 'articolo'; }
            else if (/^(crescita|passaggio)\.|^tempi\.(bevuta|respiro|lettura|numero)/.test(percorso)) modo.value = 'tutto';
            else if (modo.value === 'voce') modo.value = 'finale';
            prova();
        });
    }
}
function carica(preset) {
    aggiorno = true;
    trasferisci(preset.parametri, bozza.parametri);
    $('nome').value = bozza.nome = preset.nome;
    pannello.refresh();
    trasferisci(preset.parametri, bozza.parametri);
    aggiorno = false;
    prova();
}
$('ripeti').onclick = prova;
modo.onchange = prova;
$('ciclo').onchange = () => { if ($('ciclo').checked) prova(); };
$('reset').onclick = () => carica(PRESET);
$('nome').oninput = () => { bozza.nome = $('nome').value.trim() || 'Senza nome'; };

function apri(esporta) {
    $('titolo').textContent = esporta ? 'Esporta preset' : 'Importa preset';
    $('aiuto').textContent = esporta
        ? 'Copia il JSON per riutilizzarlo qui o per sostituire il valore di PRESET in interfaccia/movimento.js.'
        : 'Incolla il JSON esportato dal banco animazioni. Le modifiche restano in questa scheda.';
    $('copia').hidden = !esporta;
    $('applica').hidden = esporta;
    $('esito').textContent = '';
    json.readOnly = esporta;
    json.value = esporta ? JSON.stringify(bozza, null, 2) : '';
    dialogo.showModal();
    json.focus();
    if (esporta) json.select();
}
$('esporta').onclick = () => apri(true);
$('importa').onclick = () => apri(false);
$('chiudi').onclick = () => dialogo.close();
$('copia').onclick = async () => {
    try {
        await navigator.clipboard.writeText(json.value);
        $('esito').textContent = 'Copiato negli appunti.';
    } catch {
        json.select();
        $('esito').textContent = 'Testo selezionato. Usa ⌘C o Ctrl+C per copiarlo.';
    }
};
$('applica').onclick = () => {
    let preset;
    try { preset = JSON.parse(json.value); }
    catch { $('esito').textContent = 'Il JSON non è valido.'; return; }
    const errore = valida(preset);
    if (errore) { $('esito').textContent = errore; return; }
    carica(preset);
    dialogo.close();
};

if (riduci) {
    $('ciclo').checked = false;
    $('stato').textContent = 'Premi Riprova per avviare l’animazione';
} else prova();
