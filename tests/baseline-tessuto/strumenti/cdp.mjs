// Client minimo del Chrome DevTools Protocol: usa il WebSocket di Node (v22+), nessuna dipendenza.
export const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

export async function collega(porta) {
    const pagine = await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json();
    const ws = new WebSocket(pagine.find((p) => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((r, e) => { ws.addEventListener('open', r, { once: true }); ws.addEventListener('error', e, { once: true }); });
    let id = 0;
    const attese = new Map(), errori = [];
    ws.addEventListener('message', (e) => {
        const m = JSON.parse(e.data);
        if (m.method === 'Runtime.exceptionThrown') errori.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
        if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning'))
            errori.push(m.params.type + ': ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
        if (m.id && attese.has(m.id)) { attese.get(m.id)(m); attese.delete(m.id); }
    });
    const invia = (method, params = {}) => new Promise((r) => { const n = ++id; attese.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    async function valuta(expression) {
        const r = await invia('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.error) throw new Error(r.error.message);
        if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
        return r.result.result.value;
    }
    async function vai(url, { larghezza = 1206, altezza = 844, dpr = 1, riduci = false, attesa = 0 } = {}) {
        await invia('Emulation.setDeviceMetricsOverride', { width: larghezza, height: altezza, deviceScaleFactor: dpr, mobile: false });
        await invia('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: riduci ? 'reduce' : 'no-preference' }] });
        await invia('Page.enable');
        await invia('Runtime.enable');
        await invia('Page.navigate', { url });
        await pausa(attesa);
    }
    return { invia, valuta, vai, errori, chiudi: () => ws.close() };
}
