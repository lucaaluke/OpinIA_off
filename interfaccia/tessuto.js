/* OpinIA — il tessuto: punto d'ingresso dell'app (materia.js importa avviaTessuto da qui).
 * Il modulo sta in tessuto/: Tessuto.js compone a ogni fotogramma materiale, umore e voce; renderer.js disegna;
 * umori.js e voce.js tengono le tabelle; adattatore.js lo collega alle fasi e ai dischi di OpinIA.
 */
export { avviaTessuto } from './tessuto/adattatore.js';
export { creaTessuto } from './tessuto/Tessuto.js';
