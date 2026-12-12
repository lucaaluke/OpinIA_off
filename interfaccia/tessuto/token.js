// I colori del tessuto sono solo i token di materia.css (:root).
export const TOKEN = {
    uBlu: '--color-blue-500', uPervinca: '--color-pervinca', uLavanda: '--color-lavanda',
    uRosa: '--color-rosa', uChiaro: '--color-neutral-100', uNotte: '--color-neutral-b'
};

// un colore CSS qualsiasi in [r, g, b] da 0 a 1 (il canvas 2D lo riscrive come #rrggbb)
let pennello = null;
export function rgb(valore) {
    pennello ??= document.createElement('canvas').getContext('2d');
    pennello.fillStyle = '#000';
    pennello.fillStyle = valore.trim();
    const n = Number.parseInt(String(pennello.fillStyle).slice(1), 16) || 0;
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

// i colori dei token come uniform: { uBlu: [r, g, b], … }
export function leggiColori(radice = document.documentElement) {
    const stile = getComputedStyle(radice);
    return Object.fromEntries(Object.entries(TOKEN).map(([nome, token]) => [nome, rgb(stile.getPropertyValue(token))]));
}
