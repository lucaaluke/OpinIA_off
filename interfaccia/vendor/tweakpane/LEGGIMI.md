# Tweakpane (solo per il banco di prova del tessuto)

Usato soltanto da `interfaccia/materiali.html`; `materia.html` non lo carica.

| File | Pacchetto npm | Licenza |
|---|---|---|
| `tweakpane.min.js` | `tweakpane@4.0.5`, `dist/tweakpane.min.js` | MIT, `LICENSE-tweakpane.txt` (dal repository cocopon/tweakpane al tag 4.0.5: il pacchetto npm non contiene il file) |
| `tweakpane-plugin-essentials.min.js` | `@tweakpane/plugin-essentials@0.2.1`, `dist/tweakpane-plugin-essentials.min.js` | MIT, `LICENSE-plugin-essentials.txt` |

Scaricati una volta con `npm pack` in una cartella temporanea, l'11 dicembre 2026; nel progetto non ci sono `node_modules` né tarball.
SHA-256 dei tarball: `tweakpane-4.0.5.tgz` 8cf819860e51128ea6031528c2ec6a92413785928d49c16170562d3f9f39134d, `tweakpane-plugin-essentials-0.2.1.tgz` 1d5dc940db7fdd286747a5813a411a08833ca7a6206773b490a63d66a475e35a.
Sono bundle ESM autosufficienti: l'importmap di `materiali.html` li chiama `tweakpane` e `@tweakpane/plugin-essentials`.
