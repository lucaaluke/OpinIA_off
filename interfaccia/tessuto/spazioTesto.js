// Nel frammento GLSL il bianco pieno arriva al 60% del raggio a spazioTesto = 1.
const RAGGIO_BIANCO = .60;
const MARGINE = .065;    // frazione del raggio del disco

// Quanto deve aprirsi il centro perché il testo rientri nel bianco?
// Il Range misura le righe, anche quando il contenitore ha una larghezza fissa.
export function misuraSpazioTesto(tela, elementi) {
    const disco = tela.getBoundingClientRect();
    const raggio = Math.min(disco.width, disco.height) / 2;
    if (!raggio) return null;
    const x = disco.left + disco.width / 2, y = disco.top + disco.height / 2;
    const testo = document.createRange();
    let distanza = 0;
    for (const elemento of elementi) {
        if (!elemento.textContent.trim() || elemento.closest('[hidden], [inert]')) continue;
        const area = elemento.getBoundingClientRect();
        if (!area.width || !area.height || getComputedStyle(elemento).visibility === 'hidden') continue;
        testo.selectNodeContents(elemento);
        // Quando si scorre una trascrizione l'area da proteggere resta la stessa.
        const righe = elemento.scrollHeight > elemento.clientHeight + 1 ? [area] : testo.getClientRects();
        for (const r of righe) {
            if (!r.width || !r.height) continue;
            const dx = Math.max(x - r.left, r.right - x);
            const dy = Math.max(y - r.top, r.bottom - y);
            distanza = Math.max(distanza, Math.hypot(dx, dy));
        }
    }
    return distanza ? Math.min(1, (distanza / raggio + MARGINE) / RAGGIO_BIANCO) : null;
}
