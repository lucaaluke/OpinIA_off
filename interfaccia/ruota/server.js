// L'archivio e la versione della proposta appartengono al server. Una sola lettura per apertura.
export async function leggiArticolo(numero, turno, signal) {
    const res = await fetch('/articolo/' + numero, { cache: 'no-store', signal });
    if (!res.ok) throw new Error('Articolo non disponibile');
    const dati = await res.json();
    if (dati.turno !== turno || dati.numero !== numero) throw new Error('Turno o articolo cambiato');
    return dati;
}
