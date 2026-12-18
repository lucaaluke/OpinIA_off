# Il tessuto

La seta in WebGL dentro il cerchio di OpinIA. È disegnata da un solo shader su un triangolo che copre la tela, nei colori dei token di `materia.css`. Cambia umore con le fasi dell'esperienza e risponde alla voce e ai gesti.

L'app la avvia da `interfaccia/tessuto.js` (`avviaTessuto`, chiamato da `materia.js`). Lo stesso modulo si può usare da solo con `creaTessuto`, come fa il banco di prova.

| File | Cosa fa |
|---|---|
| `Tessuto.js` | API pubblica (`creaTessuto`) e composizione a ogni fotogramma: materiale → umore → voce → uniform. |
| `renderer.js` | Contesto e programma WebGL 1, uniform, misura della tela con tetto di pixel, perdita e ripristino del contesto, disegno. |
| `ottimizzazione.js` | Tetti di pixel, cadenza del disegno, limite di tempo delle molle e sfocatura dei messaggi. |
| `shader/vertice.js`, `shader/frammento.js` | Il GLSL della seta, dei corpi fluidi e del velo, esportato come stringa. |
| `shader/perle.js` | Il GLSL delle palline della panoramica, con la stessa stoffa. |
| `token.js` | Legge i cinque colori dai token CSS e li normalizza in `#rrggbb` con un canvas 2D. |
| `materiali.js` | I parametri del materiale (valore predefinito, intervallo, unità, effetto), i preset `seta` e `raso`, la validazione e l'esportazione dei preset. |
| `umori.js` | La tabella `UMORI`, l'avvicinamento morbido ai valori e la mappa fase di OpinIA → umore. |
| `voce.js` | `VOCE`, `RAFFICA`, `PIEGHE_MAX` e gli inseguitori del volume. |
| `spazioTesto.js` | Misura dove sta il testo nel disco: riga per riga (`misuraRighe`) o come luce tonda per le viste piene (`misuraSpazioTesto`). |
| `adattatore.js` | Il collegamento con OpinIA: legge `data-fase`, `data-accesso` e la classe `ruota-visibile` e sposta la tela tra il disco dell'accesso e il tondo. |

Il banco di prova sta fuori da questa cartella: `interfaccia/materiali.html` e `interfaccia/materiali.js`.

## Il banco delle animazioni

Con la macchina avviata apri [Animazioni](http://127.0.0.1:8080/interfaccia/animazioni.html). Il banco usa il raso, una voce simulata e una panoramica di esempio. Le prove restano nella scheda e si perdono ricaricando la pagina.

- **Articolo e aura**, la sequenza iniziale, parte dall’ingresso degli articoli con titolo e motivazione. L’opinione di esempio ne tocca due, il 34 e il 9, che compaiono insieme, mentre nasce l’aura. Seguono il titolo «La tua voce modifica gli articoli 34 e 9», la bozza (l’effetto parola per parola, poi la regola intera), la chiusura e la panoramica. Con **In ciclo** riparte sempre dall’articolo.
- **Solo implosione** termina con l’articolo 34 a ore 12 e il titolo «Diritto allo studio» al centro. La prova riparte dal bagliore pieno con la bozza già visibile, mostra la comparsa dell’aura e passa subito al collasso. Sotto il disco la scritta nomina il tratto in corso: **Chiusura dell’aura**, **Zoom indietro**, **Panoramica**.
- **Dalla voce** parte dalle parole appena dette, che si dissolvono senza conferma, e riproduce la lettura delle parole chiave e la scelta dell’articolo. **Ritardo titolo** separa la comparsa del messaggio da quella del risultato. Le parole dette si dissolvono sul posto come gli altri testi, nel tempo di **Uscita generale**. **Comparsa luce** regola la dissolvenza con cui compare la luce della lettura. **Pausa iniziale** regola quanto aspetta poi il primo messaggio. I tempi di lettura partono quando si conclude l’ingresso. **Per parola** aggiunge tempo per le parole chiave, il titolo e la motivazione, fino al **Limite lettura**.
- **Voce e tocco** simula le sillabe e la pausa successiva. Tocca il disco per provare le pieghe.

La scritta sotto il disco nomina la tappa in corso, per esempio **Abbinamento dell’articolo**, **Articolo e comparsa dell’aura** o **Prima bozza del cambiamento**.

Nel gruppo **Bozza**, **Parola dopo parola · ms** è il ritardo tra l’ingresso di una parola dell’effetto e della successiva; la regola entra dopo l’ultima, con il **Ritardo titolo**. **Lettura bozza · ms** è la sosta a ingresso concluso, a cui **Per parola** aggiunge tempo per effetto e regola fino a **Limite bozza · ms**, più largo del **Limite lettura** degli altri passi. I preset esportati prima della bozza restano validi e usano i tempi dell’app.

Il gruppo **Articolo e aura** raccoglie i tempi dei testi e del colore. **Articolo scelto** regola la lettura. La ricerca e il volo del numero si vedono da **Dalla voce**, con **Articoli vicini** e **Numero articolo** negli altri gruppi. **Ritardo titolo** e **Comparsa testi** valgono anche per le parole chiave. **Comparsa testi** regola insieme l’ingresso delle frasi e l’apertura del bagliore (1450 ms). **Ritardo aura · ms** è a zero per far nascere il gradiente insieme all’articolo. **Comparsa aura · ms** regola il tempo in cui il colore si forma sul bordo. **Centro chiaro** stabilisce dove si posa. L’aura resta attorno al testo per tutta la lettura, anche con più articoli. **Collasso e zoom** regola il movimento finale, che è uno solo, dalla fine della lettura alla pallina posata nella panoramica (`creaCollasso` in [ragionamento.js](../ragionamento.js)): l’aura si chiude, la pallina si stacca dal bordo, si rimpicciolisce come in uno zoom e va al suo posto, tutto con la stessa quota. **Durata · ms** è il tempo totale. **Accelerazione** dice quanto la velocità cresce in modo esponenziale: parte da ferma e non ha soste. **Atterraggio** è la quota finale in cui rallenta fino a posarsi. **Colore pieno** è la quota in cui il colore ha riempito la pallina. **Testo via** è quanto si è chiusa l’aura quando il testo è sparito.

**Sfuma articolo · ms** regola la dissolvenza di numero, titolo e motivazione. Il testo resta fermo e nitido, cambia solo l’opacità. La dissolvenza termina quando l’aura si è chiusa per **Testo via** e dura al massimo il tempo fino a quel momento. Aumenta il valore per anticiparne l’inizio o riducilo per lasciare il testo leggibile più a lungo. Il banco recupera la durata dei vecchi preset da `assorbimentoArticolo`, se presente.

Regola i valori, assegna un nome e premi **Esporta preset** e poi **Copia**. Per riprendere la prova usa **Importa** e **Applica**. **Ripristina** ricarica i valori dell’app. I preset del gradiente e delle animazioni sono distinti.

Per usare la configurazione in OpinIA sostituisci l’oggetto a destra di `export const PRESET =` in [movimento.js](../movimento.js) con il JSON copiato e ricarica la pagina dell’app.

## Il banco di prova

Con la macchina avviata (task "OpinIA: avvia la macchina" in VS Code) apri:

**http://127.0.0.1:8080/interfaccia/materiali.html**

Se `macchina.py` gira in HTTPS con un certificato, usa `https://` e l'indirizzo con cui la apri di solito. La pagina non è collegata da `materia.html`.

Mostra lo stesso disco dell'app: stesse classi di `materia.css`, stessi token e lo stesso renderer, con il fondo della panoramica (`--color-neutral-100`) dietro la seta. Ha una sua tela e non avvia il flusso di OpinIA: niente microfono, Arduino o chiamate al server.

L'app e il banco partono da `raso`. Per provare `seta` aggiungi `?materiale=seta` all'indirizzo. Tocca il disco in due punti diversi a breve distanza per vedere le pieghe sovrapporsi. Puoi provare lo stesso gesto durante il parlato attivando *Sillabe*.

Nel pannello in alto a destra trovi questi controlli.

- **FPS:** grafico del ritmo dei fotogrammi. È un'indicazione, non una misura del tempo GPU (vedi *Verifiche*).
- **Fase:** la chiave di `UMORI` verso cui va la seta. Il passaggio è morbido come nell'app (τ 1,6 s).
- **Luce tonda** apre una luce al centro da 0 a 1. Cambiando fase si ripristina il valore previsto per quell'umore. La regolazione resta nella sessione e il preset del materiale rimane invariato.
- **Simula cambio testo** alterna un saluto, una frase e un paragrafo. La luce si apre attorno alle righe di ciascun testo e passa da una forma all'altra. Al quarto clic il testo scompare e la seta si richiude.
- **Pieghe**, **Luce e superficie**, **Movimento:** i parametri del materiale (tabella sotto).
- **Voce:**
  - *Livello simulato* da 0 a 1;
  - *Sillabe*, che modula il livello quattro volte al secondo per far nascere le raffiche;
  - i moltiplicatori di *Cupola* e *Increspature*.

  Il livello passa per `imposta({ livello })` e quindi per gli stessi inseguitori e la stessa logica di raffica dell'app.
- **Preset:**
  - *Nome*;
  - *Esporta preset*: mostra il JSON da copiare;
  - *Importa preset*: incolli un JSON, che viene controllato prima di applicarlo. Se non è valido, la finestra dice perché e il materiale resta com'è;
  - *Ripristina seta*.

Il preset contiene solo il materiale:

```json
{
  "versione": 1,
  "nome": "seta più fitta",
  "parametri": { "inclinazione": 30.173520029644337, "ampiezza": 1.2, "frequenza": 8, "…": "…" }
}
```

Fase, livello simulato e sillabe appartengono alla sessione e non finiscono nel preset. Gli slider cambiano il tessuto con `imposta()`: niente si ricrea, né tela, né contesto, né programma.

Tweakpane (versione 4.0.5, più il plugin essentials 0.2.1) sta in `interfaccia/vendor/tweakpane/` con le licenze e lo carica solo questa pagina. Il pannello usa il tema predefinito di Tweakpane. Per adattarlo ai token servirebbe una mappatura nuova tra i token e le sue variabili `--tp-*`.

## L'API

```js
import { creaTessuto } from './tessuto/Tessuto.js';   // oppure da './tessuto.js'

const tessuto = creaTessuto(document.querySelector('canvas'), { fase: 'voce' });
tessuto.imposta({ livello: 0.4 });                  // il volume, da 0 a 1
tessuto.imposta({ materiale: presetEsportato });    // un preset del banco di prova
tessuto.imposta({ livello: null });                 // di nuovo da --livello sul body
tessuto.distruggi();
```

Importare il modulo non fa niente. L'istanza nasce quando chiami `creaTessuto`.

`creaTessuto(tela, opzioni)` restituisce `{ imposta(props), reagisci(evento), guidaLuce(luce), prendi(id), collega(funzione), perle(elenco), densita(valori), posa(), apertura, distruggi(), attivo }`.

`reagisci(evento)` prende un evento `click` e fa partire una piega dal punto toccato, oppure dal bordo più vicino per i pulsanti esterni. `reagisci()` e le attivazioni da tastiera partono dal centro. La piega dura circa 1,5 s e può sovrapporsi alla precedente anche a fase invariata. Con movimento ridotto il gesto non avvia animazioni.

Direzione e durata variano a ogni gesto, anche toccando lo stesso punto. La presa segue una curva quadratica. La trama raggiunge la massima trazione dopo circa 160 ms e l'orlo dopo circa 320 ms. Nel rilascio la forza decade in modo esponenziale mentre la piega rallenta, si allarga e scende. Durante il parlato la tensione segue il volume con una salita più rapida della discesa.

### La luce che fa posto al testo

Il testo non sta su un cerchio bianco: ogni riga è una sorgente di luce dentro la seta. La luce porta il colore su per la rampa (blu, pervinca, lavanda, rosa, chiaro) e si allarga sulle creste delle pieghe, quindi il suo margine è fatto di stoffa. Righe vicine si fondono in una forma sola, che cresce con le parole. Senza testo la seta resta intera.

Per una nuova schermata di OpinIA aggiungi in `TESTI` di `adattatore.js` i selettori dei testi visibili nella fase. Il numero accanto è quanta luce ricevono (1 se manca). L'adattatore rimisura quando cambiano il contenuto o le dimensioni, al massimo una volta per fotogramma. Nei testi che scorrono conta la parte visibile. Le viste con molto testo stanno in `VISTE_PIENE` e hanno una luce sola, tonda.

In un componente autonomo si misura dopo ogni modifica al testo o alle dimensioni.

```js
import { misuraRighe } from './tessuto/spazioTesto.js';

tessuto.imposta({ righe: misuraRighe(tela, [titolo, paragrafo]) });   // null le spegne
```

Ogni riga misurata prende la luce accesa più vicina, che ci scivola sopra; se non ce n'è una libera ne nasce un'altra dentro la riga accanto. Il movimento è una molla senza rimbalzo, che riparte dalla velocità che ha già se il testo cambia a metà. In cima a `Tessuto.js` si regolano:

| Costante | Cosa regola |
|---|---|
| `LUCE_ALONE` | Quanto la luce si allarga oltre le righe, in raggi del disco. Più alto, margini più larghi e morbidi. |
| `LUCE_VOCE` | Quanto l'alone respira con il volume. |
| `LUCE_SPOSTA`, `LUCE_ACCENDE`, `LUCE_SPEGNE` | Rapidità con cui la luce segue le righe, si apre e si richiude. |

Per forzare una luce tonda in una schermata c'è un attributo sul body, da 0 a 1.

```js
document.body.dataset.spazioTesto = '0.85';
// Alla chiusura del messaggio, anche se il flusso viene interrotto
delete document.body.dataset.spazioTesto;
```

### I corpi fluidi: pulsanti e opinione

Sopra la seta possono stare dei corpi: gocce della stessa stoffa, tinte di un colore, con il bordo che ondeggia. Lo shader li disegna da una catena di cerchi (`uGocce`) uniti da colli continui.

- **I pulsanti.** Un pulsante del tondo con `data-goccia="pieno"` o `"lieve"` prende la forma di una goccia. L'adattatore ne misura l'ingombro e il tocco; gli stili sono in `STILI`, in cima a `Tessuto.js`. Il pulsante HTML resta per la scritta, la tastiera e l'area da toccare. Senza WebGL ha un fondo normale.
- **L'opinione.** È la luce che compare al centro appena finisce l'ascolto, senza conferma: [ragionamento.js](../ragionamento.js) la guida fino alla panoramica.

| Passaggio (`data-ragionamento`) | Cosa succede |
|---|---|
| `bevuta` | Le parole dette si dissolvono sul posto e la luce compare al centro per dissolvenza. |
| `lettura` | Si apre in luce, senza bordo né pieghe. Prima della scelta ha due misure standard, `crescita.raccolta` e `crescita.aperta`, entrambe dentro il disco: la parte chiara è solo quella del testo. Il testo in scena più `crescita.margine` allarga l'aperta solo se non ci starebbe, e la raccolta la segue con la stessa ampiezza (`minimoLuce`, `aperturaLuce` in `ragionamento.js`). A ogni frase di lavoro respira: si raccoglie mentre la frase esce e si apre mentre la nuova entra, con i tempi di `componi` (`USCITA` e `tempi.ingresso`) e le curve `CURVE_TESTO` di [transizioni.js](../transizioni.js). Il colore del testo resta fisso. I punti del font compaiono uno alla volta ogni 400 ms. Con movimento ridotto i tre punti restano visibili. I risultati non respirano: prendono la loro misura quando cominciano a entrare, dopo l'espirazione, e la prima frase di un lavoro parte sempre dalla misura raccolta. Alla scelta riempie il disco (`crescita.scelta`). Il messaggio grigio sale e rimane sopra la risposta. Alla scelta compaiono numero, titolo e motivazione, se disponibile. Ogni passo resta il tempo di leggerlo (`TEMPI.lettura`) e sfuma prima del successivo. |
| `accumulo` | Comincia il collasso: l’aura già formata si stringe, piano, e il testo sfuma sul posto. |
| `distanza` | Il testo è già scomparso. Lo stesso movimento continua: il gradiente si raccoglie nella pallina e lo zoom rivela la panoramica. |
| `posa` | La pallina passa alla panoramica e si scoprono il centro e i fili. |

Chi guida la sequenza passa a `guidaLuce` un oggetto: `corpo` (`gocce` `[x, y, raggio, legame]`, `tinte` `[r, g, b, quanto]`, `forma` `[morbidezza, ondulazione, volume, luce interna]`, `velo` da 0, materia, a 1, un gradiente senza pieghe), `fuori` (`[quanta seta attorno, quanta ombra]`), `apertura`, `stoffa`, `moto` e `passo`, la funzione chiamata a ogni fotogramma. Una tinta oltre 1 è di un corpo opaco, che sta sopra gli altri. `guidaLuce(null)` restituisce il controllo agli umori. I tre aspetti che usa l'app, `materia`, `perla` e `luce`, sono in `ASPETTO`, in [regia.js](../regia.js).

### La panoramica

[panorama.js](../panorama.js) si collega con `collega(funzione)`, chiamata a ogni fotogramma prima del disegno: restituisce la camera e quanto alzare il velo. Le palline si passano con `perle(elenco)`, la densità con `densita(valori)`, 64 direzioni dall'alto in senso orario. Le palline hanno un programma loro (`shader/perle.js`) ma la stessa stoffa (`COMUNE` in `shader/frammento.js`).

I testi che entrano ed escono tra una fase e l'altra, le parole del parlato e il cambio di misura del disco sono in [transizioni.js](../transizioni.js).

### Opzioni del tessuto

Le opzioni e le proprietà di `imposta` sono le stesse.

| Proprietà | Valori | Senza valore, o con `null` |
|---|---|---|
| `materiale` | Il nome di un materiale di `materiali.js`, un oggetto di parametri o un preset esportato. I parametri mancanti prendono il valore della seta. | `'seta'` |
| `fase` | Una chiave di `UMORI`: `quiete`, `benvenuto`, `invito`, `voce`, `sospeso`, `lettura`, `giro`, `coro`, `altro`. | `'quiete'`, come all'avvio dell'app |
| `livello` | Numero da 0 a 1. `0` è un valore valido. | Si legge `--livello` dallo stile inline del body a ogni fotogramma (lo scrive `materia.js` durante l'ascolto). |
| `righe` | Le righe di testo a cui la luce fa posto, da `misuraRighe`: `[x, y, metà larghezza, metà altezza, luce]` in raggi del disco, al più 8. | Nessuna |
| `pulsanti` | Le gocce dei pulsanti: `{ id, riga, stile, tocco }`, con `tocco` 1 sotto il mouse e -1 premuto. | Nessuna |
| `spazioTesto` | Apertura di una luce tonda al centro, da 0 a 1. | Il valore di `SPAZIO_TESTO` per l'umore attivo |
| `tinta` | Numero da 0 a 1 al posto della tinta dell'umore. `0` è valido. | La tinta dell'umore |
| `pieno` | `true` o `false` al posto del valore "pieno" dell'umore. `false` è valido. | Il valore dell'umore, interpolato |
| `ridotto` | `true` o `false`: movimento ridotto. | `prefers-reduced-motion`, letto quando il tessuto nasce e quando passi `null`. Come faceva l'app, i cambi non vengono seguiti in diretta. |
| `ragionamento` | Attiva il disegno adattivo durante la lettura guidata. | `false` |
| `risoluzioneMax` | Tetto fisso di pixel della tela. Con `null` torna automatico. | Automatico |

- **Aggiornamenti parziali.** `imposta(props)` cambia solo le proprietà che passi; quelle omesse (o `undefined`) restano come sono.
- **Togliere un override.** Si passa `null`: la proprietà torna alla sua sorgente predefinita.
- **Transizioni.** `fase`, `tinta` e `pieno` cambiano con la stessa transizione morbida delle fasi. Materiale e tetto di pixel cambiano subito.
- **Tempo e programma.** Cambiare fase o materiale non azzera il tempo e non ricompila lo shader.
- **Errori.** Tutto viene controllato prima di applicare: proprietà sconosciute, tipi, intervalli, valori finiti, versione del preset. Se qualcosa non va, `imposta` e `creaTessuto` lanciano un `TypeError` con tutte le spiegazioni e non cambiano niente, nemmeno in parte.
- **Una tela, un tessuto.** Su una tela può esserci un solo tessuto: crearne un secondo è un errore. Prima va chiamato `distruggi()`.
- **`distruggi()`** ferma il ciclo di disegno, scollega ResizeObserver e ascoltatori, libera programma, shader e buffer e lascia la tela trasparente. Il contesto WebGL resta alla tela, perché un canvas ne ha uno solo, e un nuovo tessuto lo riusa.
- **`attivo`** vale `false` se la tela non può disegnare (niente WebGL o shader non compilati) e dopo `distruggi()`. In quel caso `imposta` accetta i valori ma non si vede niente.

**Cosa succede a ogni fotogramma, in quest'ordine:**
1. **Materiale.** I coefficienti di base del preset.
2. **Umore.** Ogni valore va verso quello dell'umore con `x += (meta − x)·(1 − e^(−dt/1,6))` e si aggancia quando la differenza scende sotto 0,005.
3. **Voce.** Il volume è seguito da due inseguitori: sale in 0,06 s e scende in 0,35 s, mentre una media lenta (0,45 s) serve a riconoscere le sillabe. Ogni sillaba è una raffica che accelera e alza le pieghe, con il tetto `PIEGHE_MAX` 1,6.
4. **Disegno.** Se il fotogramma va disegnato, si compongono gli uniform e si inviano al renderer.

Il tempo della seta si integra (`tempo += dt · velocità`): cambiare velocità cambia il passo, non la posizione.

**Movimento ridotto.** Il tempo è fermo e non ci sono raffiche, cupola, increspature né torsione. Si ridisegna solo quando cambia qualcosa di visibile (umore, voce, materiale), poi la tela resta ferma.

**Tela e contesto.**
- La tela segue il contenitore (ResizeObserver) fino a 2,4 milioni di pixel e si ridisegna subito dopo ogni cambio di misura. Al primo disegno una perla trasparente prepara anche il programma della panoramica.
- Da `bevuta` a fine `lettura` la simulazione prosegue a ogni rAF, con disegno a 30 fps e tetto di 700.000 pixel. Se l'intervallo medio tra rAF supera 22 ms in una finestra di 500 ms, il tetto scende a 500.000. Resta così fino ad `accumulo` o all'uscita anticipata. Con movimento ridotto resta la modalità ordinaria. La grana si attenua in proporzione alla scala effettiva rispetto alla tela ordinaria.
- I valori si regolano in `OTTIMIZZAZIONE`. Per confrontare le risoluzioni, `?pixelMax=700000` fissa il tetto per tutte le fasi dell'app e lascia invariata la cadenza. Senza il parametro torna il comportamento automatico.
- Se il contesto si perde, la tela resta trasparente. Al ripristino programma e risorse si ricreano sulla stessa tela e la seta ricompare.

## I parametri del materiale

| Gruppo | Parametro | Etichetta nel pannello | Unità | Intervallo | Seta | Effetto |
|---|---|---|---|---|---|---|
| Pieghe | `drappeggio` | Drappeggio | | 0–1 | 0 | Allunga i riflessi lungo i fili e tende la stoffa con la voce, i gesti e i cambi di umore. |
|  | `inclinazione` | Direzione | ° | 0–180 | 30,1735 | Direzione delle pieghe lunghe: 0° orizzontali, 90° verticali. |
|  | `ampiezza` | Ampiezza | × | 0–2 | 1 | Quanto sono alte le pieghe, in ogni umore e con la voce (moltiplica il valore finale, tetto compreso). |
|  | `frequenza` | Frequenza | rad per raggio | 2–12 | 6 | Quante pieghe principali attraversano il disco: più alta, pieghe più fitte e sottili. |
| Luce e superficie | `direzioneLuce` | Direzione luce | ° | 0–360 | 137,4896 | Da dove arriva la luce: 0° da destra, 90° dall’alto, 180° da sinistra. |
|  | `altezzaLuce` | Altezza luce | ° | 5–85 | 35,473 | Quanto è alta la luce sulla seta: bassa, ombre e riflessi lunghi; alta, seta più piatta e uniforme. |
|  | `larghezzaRaso` | Riflesso largo | × | 0,25–4 | 1 | Larghezza del riflesso morbido del raso (esponente 8 diviso per il valore). |
|  | `larghezzaLucido` | Riflesso stretto | × | 0,25–4 | 1 | Larghezza del filo di luce sul colmo delle pieghe (esponente 60 diviso per il valore). |
|  | `grana` | Grana | ampiezza | 0–0,15 | 0,045 | La grana ferma del tessuto, legata al pixel: 0 liscia, più alta più polverosa. |
|  | `orloDentro` | Orlo verso il centro | raggi | 0,02–0,6 | 0,22 | Quanto la seta sfuma verso il centro, dove si ritira dal bordo. |
|  | `orloFuori` | Orlo verso il bordo | raggi | 0,02–0,6 | 0,22 | Quanto ci mette la seta a diventare piena andando verso il bordo. |
| Movimento | `velocita` | Velocità | × | 0–3 | 1 | Quanto scorre il tempo della seta e delle increspature; la posizione corrente si conserva. |
|  | `ventoLargo` | Vento largo | raggi | 0–0,6 | 0,24 | Ampiezza dello strato di vento più ampio: curva le pieghe su tutto il disco. |
|  | `ventoMedio` | Vento medio | raggi | 0–0,4 | 0,12 | Ampiezza dello strato di vento intermedio. |
|  | `ventoFine` | Vento fine | raggi | 0–0,2 | 0,05 | Ampiezza dello strato di vento più fine: piccole ondulazioni. |
|  | `torsione` | Torsione al bordo | × | 0–3 | 1 | Quanto la seta si torce verso il bordo nell’assegnazione sulla ruota (umore giro). |
| Voce | `cupola` | Cupola | × | 0–2 | 1 | Quanto il volume gonfia la seta dal centro. |
|  | `increspature` | Increspature | × | 0–3 | 1 | Ampiezza delle increspature che partono dal centro (voce, lettura, giro). |

"Raggi" è una frazione del raggio del disco; "×" è un moltiplicatore.

- **Moltiplicatori.** Sono i parametri che agiscono su un valore già pilotato da umori e voce. Scalano il valore finale; a ×1 il risultato è identico all'originale.
- **Angoli.** Valgono come nello shader originale, che aveva componenti arrotondate: altezza della luce 35,47°, non 35°. Un angolo diverso ruota quei vettori della differenza, quindi ai valori predefiniti i vettori sono esattamente quelli di prima.
- **Numeri della seta nello shader.** Finché gli uniform valgono i numeri della seta, lo shader usa i numeri scritti nel codice (`uSeta`, costante `SHADER` in `materiali.js`) e il disegno resta identico bit per bit a quello di prima del modulo. Con gli uniform il compilatore arrotonda in modo diverso, fino a 1/255 su pochi pixel. Se cambi un numero in `SHADER`, cambialo anche in `main` dello shader.
- **Coefficienti non esposti.** Hanno un effetto visivo ma restano interni a `frammento.js`:
  - intensità dei due riflessi (`0.12`, `0.32`);
  - contrasto della luce (`1.15`);
  - profondità del rilievo (`0.1` nella normale);
  - zone lente di colore (`0.12`, `0.06`);
  - scurimento al bordo (`0.1`);
  - raggio del centro chiaro (`0.08–0.62`);
  - quanto le pieghe muovono l'orlo (`0.1`);
  - frequenza (`12`) e ampiezza (`0.3`) delle increspature;
  - larghezza della cupola (`2.5`);
  - pieghe secondarie (`9.5`, `15`).

## Aggiungere un materiale e applicare un preset

1. Nel banco di prova regola la seta, dai un nome al preset e premi *Esporta preset*. Copia il JSON.
2. Il JSON si può usare in tre modi:
   - **Nel banco**, con *Importa preset*.
   - **Con l'API**: `creaTessuto(tela, { materiale: JSON.parse(testo) })` oppure `tessuto.imposta({ materiale: JSON.parse(testo) })`. È la stessa validazione del banco.
   - **Nell'app** aggiungi a `MATERIALI` in `materiali.js` una voce con l'oggetto `parametri` del preset, per esempio `fitta: { … }`. Apri l'app con `?materiale=fitta`. Per renderlo predefinito cambia `?? 'raso'` in `?? 'fitta'` in `adattatore.js`. Se il nome non esiste o un parametro è fuori intervallo, l'app usa la seta e scrive in console quale valore correggere.

La baseline in `tests/baseline-tessuto/` è quella della seta. Con un altro materiale nell'app i confronti deterministici risulteranno diversi, com'è giusto.

## Aggiungere una fase

Il tessuto legge tre segnali scritti da `materia.js`, senza mai ricalcolare stili o layout:
- `data-accesso` sul body, che ha la precedenza: `attesa` → `quiete`, ogni altro valore → `benvenuto`;
- `data-fase` sul body;
- la classe `ruota-visibile` su `#tondo`: con `data-fase="analisi"` vale `giro`, l'assegnazione sulla ruota.

Per una fase nuova di `materia.js`:

1. **Scegli l'umore.** Se uno di quelli che ci sono va bene, aggiungi la fase al `switch` di `umorePer` in `umori.js`. Altrimenti aggiungi una riga a `UMORI`, con tutti e dodici i valori (`centro`, `pieno`, `chiarore`, `intensita`, `luce`, `tinta`, `pieghe`, `onde`, `verso`, `giro`, `velocita`, `respiro`; il significato è in cima al file), e collegala nel `switch`.
2. **Fasi che vanno su `altro`.** Se la fase deve andare su `altro` di proposito, come `panoramica`, `dettaglio` ed `esito`, aggiungila a `FASI_ALTRO`.
3. **Un segnale nuovo.** Se l'umore dipende da qualcosa che oggi il tessuto non legge, per esempio un'altra classe:
   - aggiungilo al `MutationObserver` di `adattatore.js` (`attributeFilter`);
   - passalo a `umorePer`;
   - leggi solo attributi e classi.
4. **Prova.** Prova l'umore nel banco di prova scegliendolo in *Fase*.

Se dimentichi il punto 1, la fase va comunque su `altro`. Aprendo l'app da `localhost` o `127.0.0.1`, la console lo segnala una volta: `Tessuto: fase sconosciuta "…"`.

## Verifiche

`tests/baseline-tessuto/` contiene la baseline catturata prima del refactoring, gli strumenti per ripeterla e il resoconto delle misure:
- **Banco deterministico:** orologio virtuale e impronte SHA-256 dei pixel. Lì ci sono i comandi.
- **Screenshot del flusso reale.**
- **Fluidità e tempo GPU.**

Dopo ogni modifica al tessuto:

```sh
node strumenti/deterministico.mjs 9335 http://127.0.0.1:8767 /tmp/dopo
node strumenti/confronta.mjs deterministico /tmp/dopo
```

Con la seta, tutti i casi della baseline devono risultare identici bit per bit.

Misure sul Mac di sviluppo (M3 Pro, Chrome headless):
- 60 fps nel flusso completo e durante la voce;
- 0,52–0,59 ms netti per fotogramma di GPU a 2,4 Mpx, metodo `readPixels`.

Sul Mac dell'installazione vanno rifatte con lo stesso metodo.

## Target nativi

Questa sezione dice cosa si riporta così com'è e cosa va riscritto per un renderer nativo: SkSL con Skia, SwiftUI con `colorEffect` (Metal), Android con AGSL (`RuntimeShader`). Qui non c'è codice nativo.

**Si riporta così com'è (dati e formule, indipendenti dal renderer):**
- **`UMORI`** (12 valori per 9 umori) e la mappa `umorePer` dagli stati dell'esperienza agli umori. Su un'altra piattaforma cambiano i segnali di partenza, non la tabella.
- **`VOCE`, `RAFFICA`, `PIEGHE_MAX`** e le costanti di tempo: 1,6 s per l'umore, 0,9 s per la comparsa, 0,06 / 0,35 / 0,45 s per la voce, 0,55 s per la raffica, aggancio 0,005.
- **L'avvicinamento** `x += (meta − x)·(1 − e^(−dt/τ))` con aggancio, il tempo integrato, la fase delle increspature (2,2 rad/s × (1 + voce)) e il respiro (periodo 7 s).
- **Il volume.** In `materia.js` è l'RMS del segnale × 5, limitato a 1 e smussato al 25 % per fotogramma. Va ricalcolato dalla sorgente audio della piattaforma con la stessa formula.
- **I materiali e i preset JSON**, con la stessa validazione. Le rotazioni degli angoli a partire dai vettori originali, la luce normalizzata e la direzione del riflesso (`normalize(luce + (0, 0, 1))`) si calcolano sulla CPU come in `Tessuto.js`.
- **La matematica dello shader:** trama a tre strati di vento, altezza delle pieghe, normale per differenze finite (passo 1,5 pixel), luce diffusa più due riflessi, rampe calda e fredda, grana da hash senza `sin`, orlo e alfa. Sono funzioni pure su `float`/`vec`, quindi si traducono riga per riga in SkSL/AGSL (`half4 main(float2 coord)`) e in Metal per SwiftUI.

**Richiede un'implementazione del renderer:**
- **Ciclo dei fotogrammi e tempo.** Si usano `TimelineView` o `CADisplayLink` su iOS, `Choreographer` o l'animazione di Compose su Android, il ciclo dell'app su Skia, con lo stesso `dt` limitato a 50 ms. Con il movimento ridotto si smette di ridisegnare.
- **Coordinate.** Lo shader WebGL usa `gl_FragCoord` con l'origine in basso. SkSL, AGSL e `colorEffect` danno la posizione in pixel con l'origine in alto. Va capovolta `y` (luce e pieghe sono orientate), oppure va cambiato il segno delle componenti `y` di luce e asse.
- **Colori.**
  - I token diventano risorse colore della piattaforma e arrivano come uniform `float3`.
  - In AGSL conviene `layout(color) uniform half4` per la conversione dello spazio colore.
  - In SwiftUI i colori vanno risolti nell'ambiente prima di passarli allo shader.
- **Alfa premoltiplicato.** WebGL qui scrive `vec4(c·a, a)`. Skia e AGSL lavorano già premoltiplicati. Per `colorEffect` va verificato come la vista compone il risultato.
- **Ritaglio del disco e tetto di pixel.** Il ritaglio è del contenitore (cerchio o clip), come `overflow: clip` qui. Il tetto di 2,4 Mpx si ottiene disegnando in una superficie più piccola e scalandola, perché `colorEffect` e `RuntimeShader` lavorano alla risoluzione della vista.
- **Contesto e ricompilazione.** Perdita del contesto e ResizeObserver sono cose del browser. Sulle piattaforme native si gestiscono la ricreazione della superficie e il cambio di misura della vista. Lo shader si compila una volta e i materiali cambiano solo gli uniform.
- **Identità bit per bit.** Il percorso con i numeri della seta (`uSeta`) serve a restare identici al WebGL di prima. Su un altro compilatore la seta sarà uguale all'occhio, non bit per bit: per i confronti servono soglie visive, non impronte.
- **Precisione.** Lo shader chiede `highp` quando c'è. Su GPU mobili con `mediump` la grana e le pieghe fitte vanno ricontrollate a vista.
