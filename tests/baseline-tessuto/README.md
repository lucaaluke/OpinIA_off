# Baseline del tessuto

Riferimento per il refactoring di `interfaccia/tessuto.js`: come appare e come si comporta la seta **prima** di qualsiasi modifica. È stata catturata l'11 dicembre 2026 dal commit `303c8a5` ("nuovo gradiente materico"), con `tessuto.js` invariato.

> **Da rigenerare.** Dal 12 dicembre 2026 l'app usa il materiale `raso`, la luce segue le righe del testo, i pulsanti sono gocce e la panoramica è disegnata anche dal tessuto (i programmi sono due). Le immagini qui sotto mostrano la versione precedente: `confronta.mjs` segnala differenze in tutti i casi finché non si rifanno le catture. Anche i passi 8-10 del flusso visivo hanno nomi nuovi (`08-lettura`, `09-associata`, `09-bozza`, `10-distanza`, `10-posa`).

Contiene due tipi di confronto, da non mescolare:

| | Deterministico | Visivo |
|---|---|---|
| Cosa | Solo la tela del tessuto, pixel per pixel | L'app intera, come la vede il visitatore |
| Dove | `deterministico/` (PNG + `risultati.json`) | `visivo/` (JPEG + `flusso-foto.json`) |
| Come | Banco con orologio virtuale: stessi ingressi, stesso istante, stessa fase di partenza | Flusso reale a tempo reale, con server di prova e microfono finto |
| Confronto | Impronta SHA-256 e differenza pixel per pixel (`confronta.mjs`) | A occhio: le animazioni GSAP e i tempi di rete non sono ripetibili al millisecondo |

Le misure di fluidità e di tempo GPU stanno in `misure/` e in `deterministico/risultati.json`.

## Ambiente

- **Computer:** MacBook Pro con Apple M3 Pro, macOS 26.6.2, schermo Liquid Retina XDR. È il Mac di sviluppo, **non** quello dell'installazione.
- **Alimentazione:** a batteria (81 %, in scarica).
- **Browser:** Chrome 159 headless (`HeadlessChrome/159.0.0.0`). Renderer WebGL: `ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Pro)`. Avvio con `strumenti/avvia_chrome.sh`: GPU vera, microfono finto (un tono), autoplay senza gesto.
- **Dati:** il server di prova `strumenti/server_prova.py` risponde con dati finti in memoria. Non legge né scrive `contributi.jsonl`, `turno.json` o `provvedimenti.json`, e non usa Whisper né Ollama. Trascrizione e analisi rispondono dopo 2 s e 3 s (il secondo si cambia con `ATTESA_ANALISI`; `POCHE=1` dà un turno appena iniziato, `TOCCATI=34,4,18` un'opinione su più articoli, `ATTESA_STESURA` i secondi per scrivere il provvedimento), con le stesse tappe di avanzamento di `macchina.py`, sempre con la stessa opinione (Art. 34).

## 1. Confronto deterministico

`strumenti/banco.html` ricrea i due dischi dell'app, cioè l'accesso con `.accesso-superficie` e il tondo con `.pano-sfondo` e `#tessuto`, e carica `materia.css` solo per i token. Importa `/interfaccia/tessuto.js` e chiama `avviaTessuto(tela, tondo, accesso, riduci)` come fa `materia.js`.

- **Orologio virtuale:** `requestAnimationFrame` e `performance.now` sono sostituiti dal banco. Ogni fotogramma vale esattamente 1/60 s e l'orologio parte da 1000 ms.
- **Stato iniziale:** ogni caso apre una pagina nuova con lo stato già scritto sul body prima dell'avvio, come nell'app. Il tessuto quindi parte già agganciato all'umore iniziale.
- **Cattura:** i pixel si leggono con `readPixels` subito dopo l'ultimo disegno, nello stesso compito. I PNG contengono i valori grezzi della tela, con **alfa premoltiplicato**. In un visualizzatore il bordo semitrasparente appare più scuro: è normale.
- **Voce di prova:** `--livello` segue una funzione fissa del fotogramma, con un'onda e una sillaba ogni 19 fotogrammi.
- **Strumentazione:** il banco conta contesti WebGL, programmi, compilazioni e disegni avvolgendo i prototipi WebGL. Il sorgente non viene toccato.
- **Ripetibilità:** due esecuzioni complete sono risultate identiche bit per bit in tutti i 27 casi.

Misura della tela: lato 512 px CSS a DPR 1, cioè 512×512. Gli stati che hanno lo stesso umore danno la stessa immagine, e il file è uno solo.

| Caso | Stato di partenza → finale | Umore finale | Tela (px) | DPR | Livello finale | Istante | Disegni / programmi / contesti | Impronta SHA-256 (16) | File |
|---|---|---|---|---|---|---|---|---|---|
| 01-accesso-attesa | accesso=attesa fase=inizio | quiete | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `a61e06aa85cbc4fd` | 01-accesso-attesa.png |
| 02-accesso-saluto | accesso=saluto fase=inizio | benvenuto | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `4416acaa3cbb98c0` | 02-accesso-saluto.png |
| 03-accesso-cerchi | accesso=cerchi fase=inizio | benvenuto | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `4416acaa3cbb98c0` | 02-accesso-saluto.png |
| 04-pronto | fase=pronto | invito | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `ab5a41d9c3211801` | 04-pronto.png |
| 05-ascolto-voce | fase=ascolto rec | voce | 512×512 | 1 | 0.136 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `355d5a2427e4afc6` | 05-ascolto-voce.png |
| 05b-ascolto-silenzio | fase=ascolto rec | voce | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `a682dd0e0989d0dd` | 05b-ascolto-silenzio.png |
| 06-trascrizione | fase=trascrizione | sospeso | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `163002ac73660114` | 06-trascrizione.png |
| 07-conferma | fase=conferma | sospeso | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `163002ac73660114` | 06-trascrizione.png |
| 08-analisi | fase=analisi | lettura | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `ec7caf878bec35b5` | 08-analisi.png |
| 09-concetti | fase=concetti ruota-visibile | coro | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `f843cd727df6f71c` | 09-concetti.png |
| 10-assegnazione | fase=analisi ruota-visibile | giro | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `d2a9f5d0ca000ed0` | 10-assegnazione.png |
| 11-inizio | fase=inizio | coro | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `f843cd727df6f71c` | 09-concetti.png |
| 12-avviso | fase=avviso | sospeso | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `163002ac73660114` | 06-trascrizione.png |
| 13-panoramica | fase=panoramica | altro | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `33eb2174221db17b` | 13-panoramica.png |
| t1-attesa-saluto | accesso=attesa → saluto | benvenuto | 512×512 | 1 | 0.000 | 168 fot. · 3800.0 ms | 169 / 1 / 1 | `f8a373011a1e70d1` | t1-attesa-saluto.png |
| t2-cerchi-pronto | accesso=cerchi fase=inizio → fase=pronto | invito | 512×512 | 1 | 0.000 | 168 fot. · 3800.0 ms | 169 / 1 / 1 | `48dffe137ef1c5a0` | t2-cerchi-pronto.png |
| t3-pronto-ascolto | fase=pronto → fase=ascolto rec | voce | 512×512 | 1 | 0.366 | 168 fot. · 3800.0 ms | 169 / 1 / 1 | `0f7299a046c2488c` | t3-pronto-ascolto.png |
| t4-ascolto-trascrizione | fase=ascolto rec → fase=trascrizione | sospeso | 512×512 | 1 | 0.000 | 168 fot. · 3800.0 ms | 169 / 1 / 1 | `3cfd2823dc7fb95a` | t4-ascolto-trascrizione.png |
| t5-analisi-ruota | fase=analisi → + ruota-visibile | giro | 512×512 | 1 | 0.000 | 168 fot. · 3800.0 ms | 169 / 1 / 1 | `8c1107d680ee8a9f` | t5-analisi-ruota.png |
| t6-ruota-concetti | fase=analisi ruota-visibile → fase=concetti | coro | 512×512 | 1 | 0.000 | 168 fot. · 3800.0 ms | 169 / 1 / 1 | `d7f183c35e388760` | t6-ruota-concetti.png |
| t7-concetti-inizio | fase=concetti ruota-visibile → fase=inizio | coro | 512×512 | 1 | 0.000 | 168 fot. · 3800.0 ms | 169 / 1 / 1 | `a950c3eb43e23cf8` | t7-concetti-inizio.png |
| r1-pronto-ridotto | fase=pronto (movimento ridotto) | invito | 512×512 | 1 | 0.000 | 300 fot. · 6000.0 ms | 288 / 1 / 1 | `253bc49918c9c2ce` | r1-pronto-ridotto.png |
| r2-ascolto-ridotto | fase=ascolto rec (movimento ridotto) | voce | 512×512 | 1 | 0.136 | 300 fot. · 6000.0 ms | 301 / 1 / 1 | `ceaefa17522a3721` | r2-ascolto-ridotto.png |
| r3-ridotto-fermo | fase=pronto → fase=analisi (movimento ridotto) | lettura | 512×512 | 1 | 0.000 | 468 fot. · 8800.0 ms | 336 / 1 / 1 | `06f03f4088c2905e` | r3-ridotto-fermo.png |
| c1-contesto | fase=pronto, contesto perso e ritrovato | invito | 512×512 | 1 | 0.000 | 210 fot. · 4500.0 ms | 181 / 2 / 1 | `44677072dda81238` | c1-contesto.png |
| d1-ridimensiona | fase=pronto, lato 512 → 384 | invito | 384×384 | 1 | 0.000 | 120 fot. · 3000.0 ms | 122 / 1 / 1 | `68d48cd69794084e` | d1-ridimensiona.png |
| d2-tetto | fase=ascolto rec, lato 1600 (2,56 Mpx) | voce | 1549×1549 | 1 | 0.359 | 120 fot. · 3000.0 ms | 121 / 1 / 1 | `7f8dbca55a22f30e` | — (solo impronta) |

Le transizioni passano 2 s nello stato di partenza e poi 0,8 s dopo il cambio, cioè a metà del passaggio (τ 1,6 s). Il conteggio dei disegni include quello iniziale del ResizeObserver.

**Comportamenti verificati sull'originale:**
- **Movimento ridotto (r1, r3):** quando tutti i valori sono agganciati i disegni si fermano. Restano 288 disegni dal fotogramma 300 al 420, poi ripartono al cambio di umore e arrivano a 336.
- **Perdita del contesto (c1):** nessun disegno mentre manca, il contatore resta a 121. Al ripristino viene creato un secondo programma sullo stesso contesto (programmi 2, contesti 1) e la seta ricompare da presenza 0.
- **Ridimensionamento (d1):** il ResizeObserver ridisegna subito, senza aspettare un fotogramma. L'immagine catturata è proprio quel disegno.
- **Tetto (d2):** 1600×1600 px CSS darebbero 2,56 Mpx; la tela si ferma a 1549×1549, cioè 2,40 Mpx.
- **Spostamento (t2):** la tela passa dal disco dell'accesso al tondo. È lo stesso nodo, lo stesso contesto e il tempo continua.

**Assegnazione:** il tessuto la riconosce da `data-fase="analisi"` più la classe `ruota-visibile` su `#tondo`, e la mostra con l'umore `giro`. Il flusso reale lo conferma (cattura 9 qui sotto). Quando la ruota si allontana l'app passa a `concetti` e il tessuto va in `coro`, anche se `ruota-visibile` resta.

### Casi aggiunti dopo la baseline

Questi casi non hanno un'immagine di riferimento in `deterministico/`: si confrontano tra loro e con 04-pronto.

| Caso | Cosa verifica | Atteso |
|---|---|---|
| m0-diretto | `creaTessuto` usato senza l'adattatore (umore `invito`) | stessa impronta di 04-pronto |
| m1-va-e-torna | materiale cambiato per un fotogramma, poi di nuovo `seta` | stessa impronta di m0; 1 programma, 2 compilazioni |
| m2-modificato | un materiale diverso in tutto tranne la velocità | impronta diversa; 1 programma |
| m3-ridotto | movimento ridotto, tessuto fermo, poi cambio di materiale | un solo disegno in più, poi di nuovo fermo |
| m4-invalido | un preset con un valore fuori intervallo e un campo sconosciuto | errore con la spiegazione; stessa impronta di m0 |
| m5-oggetto, m6-json | lo stesso materiale di m2, passato all'avvio come oggetto o come preset esportato e riletto dal JSON | stessa impronta di m2 (il materiale non tocca il tempo) |
| m7-seta-json | la seta esportata e riletta dal JSON | stessa impronta di 04-pronto |
| g3-gpu-voce-uniform | tempo GPU con gli uniform al posto dei numeri della seta | come g1 |
| a1-andata-ritorno / a2-senza-spostamento | la tela va accesso → tondo → accesso (adattatore) / gli stessi umori con la tela ferma (API) | stessa impronta; 1 contesto, 1 programma |
| p1a-livello-body / p1b-livello-opzione | la voce di prova letta da `--livello` / passata con `imposta({ livello })` | stessa impronta, uguale a 05-ascolto-voce |
| p2-livello-zero | `livello: 0` come opzione con il body a 0,8 | stessa impronta di 05b-ascolto-silenzio |
| p3a-tinta-uguale, p3b-tinta-zero | `tinta` uguale a quella dell'umore / `tinta: 0` | p3a come 04-pronto; p3b diversa |
| p3d-pieno-tolto / p3e-coro-600 | `pieno: true` tolto subito con `null` / umore coro senza override, 600 fotogrammi | stessa impronta |
| p5-ridotto-dinamico | `ridotto` acceso e spento mentre gira | i disegni si fermano e ripartono |
| p6-risoluzione | `risoluzioneMax` 65 536, poi `null` | 256×256, poi 512×512 con un disegno immediato |
| p7-distruggi | `distruggi()`, poi un tessuto nuovo sulla stessa tela | tela trasparente e nessun disegno; poi 1 contesto, 2 programmi |
| p8-doppio | un secondo tessuto sulla stessa tela | errore con la spiegazione |
| w1-fasi-sconosciute | fasi `nuova`, `panoramica`, `nuova`, `esito`, `dettaglio`, `altra`, `nuova` (servito da 127.0.0.1) | due avvisi in console, uno per `nuova` e uno per `altra` |
| p9-errori | sei `imposta()` non valide, una con una proprietà valida e una no | errori; nessun cambiamento, stessa impronta di 04-pronto |

Dal passo 4 `flusso.mjs` controlla anche, a ogni cattura dell'app vera, che la tela sia lo stesso nodo e conta contesti WebGL e programmi creati sulla tela del tessuto. Con `RIDUCI=1` il browser chiede movimento ridotto.

## 2. Confronto visivo

`strumenti/flusso.mjs` con `FOTO=1` percorre l'app vera, con viewport di 1206×844 a DPR 1:

1. accesso: tessera, saluto, cerchi;
2. tocco sul disco dell'accesso: pronto;
3. tocco sul disco: ascolto con il microfono finto;
4. tocco sull'anello: trascrizione, poi conferma;
5. «Invia»: analisi, poi assegnazione sulla ruota, concetti e inizio.

Ogni cattura è fatta dopo che lo stato è stato raggiunto, più un'attesa fissa.

| # | Cattura | ms dall'inizio | Stato (body, tondo) | Tela (px) / CSS | DPR | --livello | File |
|---|---|---|---|---|---|---|---|
| 1 | 01-accesso-attesa | 2504 | fase=inizio accesso=attesa | 844×844 / 844 in `accesso-disco` | 1 | — | 01-accesso-attesa.jpg |
| 2 | 02-accesso-saluto | 5213 | fase=inizio accesso=saluto | 844×844 / 844 in `accesso-disco` | 1 | — | 02-accesso-saluto.jpg |
| 3 | 03-accesso-cerchi | 11525 | fase=inizio accesso=cerchi | 844×844 / 844 in `accesso-disco` | 1 | — | 03-accesso-cerchi.jpg |
| 4 | 04-pronto | 14130 | fase=pronto rec | 844×844 / 844 in `tondoDisco` | 1 | — | 04-pronto.jpg |
| 5 | 05-ascolto | 17292 | fase=ascolto rec | 844×844 / 844 in `tondoDisco` | 1 | 0.021 | 05-ascolto.jpg |
| 6 | 06-trascrizione | 23205 | fase=trascrizione rec | 844×844 / 844 in `tondoDisco` | 1 | 0 | 06-trascrizione.jpg |
| 7 | 07-conferma | 25919 | fase=conferma rec | 844×844 / 844 in `tondoDisco` | 1 | 0 | 07-conferma.jpg |
| 8 | 08-analisi | 27526 | fase=analisi | 844×844 / 844 in `tondoDisco` | 1 | 0 | 08-analisi.jpg |
| 9 | 10-assegnazione | 34749 | fase=analisi ruota-visibile | 844×844 / 844 in `tondoDisco` | 1 | 0 | 10-assegnazione.jpg |
| 10 | 09-concetti | 39969 | fase=concetti | 812×812 / 822 in `tondoDisco` | 1 | 0 | 09-concetti.jpg |
| 11 | 11-inizio | 43894 | fase=inizio | 812×812 / 812 in `tondoDisco` | 1 | 0 | 11-inizio.jpg |

Durante l'ascolto il microfono finto è un tono debole: `--livello` arriva al massimo a 0,28. Per i confronti successivi si rilancia lo stesso comando e si guardano le catture una accanto all'altra.

## 3. Misure

### Fluidità

Comando: `flusso.mjs` senza screenshot, che fermerebbero il compositore. Vengono registrati solo i timestamp di `requestAnimationFrame` su tutto il flusso (circa 43 s) e, a parte, sugli 8 s dell'ascolto.

| Prova | Flusso: fotogrammi / s / fps | Peggiori (ms) | > 25 ms | Voce: fps | Voce: peggiori | --livello in ascolto |
|---|---|---|---|---|---|---|
| Con tessuto, microfono finto (`misure/flusso.json`) | 2604 / 43,4 / 60 | 33, poi 17 | 1 | 60 | 17 | max 0,23, medio 0,07 |
| Con tessuto, voce sintetica forte (`flusso-voceforte.json`) | 2600 / 43,3 / 60 | 17 | 0 | 60 | 17 | max 0,52, medio 0,26 |
| Senza tessuto, per riferimento (`flusso-senza.json`) | 2599 / 43,3 / 60 | 17 | 0 | 60 | 17 | max 0,28, medio 0,09 |

In tutte e tre le prove la mediana è 16,7 ms e il p99 16,8 ms. In 43 s c'è stato un solo fotogramma da 33 ms, nella prova con il microfono finto. La "voce sintetica forte" sostituisce solo la lettura di `AnalyserNode`; il resto del percorso, cioè `materia.js` che scrive `--livello` e il tessuto che lo legge, è quello vero.

### Tempo GPU

Casi `g1-gpu-voce` (seta piena) e `g2-gpu-coro` (seta sul bordo, con l'uscita anticipata al centro), alla risoluzione massima di 1549×1549 (2,4 Mpx).

| Metodo | Voce (piena) | Coro (bordo) | Note |
|---|---|---|---|
| **`readPixels` di 1 px dopo ogni disegno** (principale) | **0,593 ms netti** (0,975 lordi − 0,382 shader banale) | **0,531 ms netti** (0,892 − 0,361) | Mediana di 5 giri da 120 disegni. È lo stesso metodo delle misure precedenti; la sincronizzazione serve perché i chip Apple scartano i disegni coperti dal successivo. |
| `EXT_disjoint_timer_query`, un disegno per campione | 1,323 ms (banale 0,275) | 1,374 ms (banale 0,297) | Tra un campione e l'altro la GPU è ferma e probabilmente rallenta: nelle esecuzioni di prova il valore è andato da 1,3 a 2,3 ms. È un limite superiore per un fotogramma isolato e **non** va confrontato con il primo metodo. |

Per i confronti dopo il refactoring si usa il primo metodo, con lo stesso caso e la stessa risoluzione.

## Limiti e prove ancora da fare

- **Mac dell'installazione:** tutte le misure vengono dal Mac di sviluppo (M3 Pro, a batteria). Sul Mac dell'installazione vanno rifatte le misure di fluidità e di tempo GPU, con lo stesso metodo.
- **Chrome headless:** produce i fotogrammi a 60 Hz con un suo orologio, non con il refresh di uno schermo vero. La misura dice se pagina e GPU stanno nel tempo di un fotogramma, ma non sostituisce una prova in Chrome a schermo intero alla risoluzione reale. Con lo schermo dell'installazione e DPR 2 la tela arriva al tetto di 2,4 Mpx.
- **Microfono:** il microfono finto è un tono. La voce vera è stata simulata solo a livello di `AnalyserNode`.
- **Non provati qui:** l'anteprima vocale di Chrome (SpeechRecognition non funziona in headless) e Arduino (Web Serial), che non riguardano il tessuto.
- **Movimento ridotto nell'app intera:** verificato solo nel banco. `materia.js` legge `prefers-reduced-motion` una volta sola all'avvio e lo passa al tessuto.

## Come ripetere

Dalla cartella del repository:

```sh
PORTA=8767 python3 -I tests/baseline-tessuto/strumenti/server_prova.py "$PWD" &
sh tests/baseline-tessuto/strumenti/avvia_chrome.sh 9335 /tmp/profilo-tessuto &
cd tests/baseline-tessuto
node strumenti/deterministico.mjs 9335 http://127.0.0.1:8767 /tmp/dopo        # catture deterministiche + tempo GPU
node strumenti/confronta.mjs deterministico /tmp/dopo                           # confronto con la baseline
FOTO=1 node strumenti/flusso.mjs 9335 http://127.0.0.1:8767 /tmp/dopo-visivo    # screenshot del flusso
node strumenti/flusso.mjs 9335 http://127.0.0.1:8767 /tmp/dopo-misure           # fluidità (anche VOCE_FORTE=1, SENZA=1)
```

Serve Node 22 o più recente, per il WebSocket integrato e `zlib.crc32`. Non ci sono dipendenze npm.
