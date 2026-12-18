// Imprime el ticket de la caja web con la impresora del sistema (la térmica conectada por USB con su driver).
// Los renglones salen de ticket-calc.js, igual que en la app (que los manda en ESC/POS por Bluetooth:
// CanteraAndroid/…/ui/caja/ImpresoraTicket.kt). Los ajustes son de este navegador, no se suben a Firestore.

const CLAVE = 'impresoraTicket';
const AJUSTES = { anchoMm: 80, alCobrar: true };

export function leerAjustes() {
    try { return { ...AJUSTES, ...JSON.parse(localStorage.getItem(CLAVE) || '{}') }; } catch { return { ...AJUSTES }; }
}

export function guardarAjustes(a) {
    try { localStorage.setItem(CLAVE, JSON.stringify({ anchoMm: a.anchoMm, alCobrar: !!a.alCobrar })); } catch { /* sin almacenamiento */ }
}

const escapar = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** HTML del ticket: letra monoespaciada con el ancho exacto del papel (72 mm útiles en 80 mm, 48 mm en 58 mm). */
export function htmlTicket(lineas, anchoMm) {
    const util = anchoMm <= 58 ? 48 : 72;
    const filas = lineas.map((l) => {
        const clases = [l.centrado && 'c', l.negrita && 'b', l.grande && 'g'].filter(Boolean).join(' ');
        return `<div class="${clases}">${escapar(l.centrado ? l.texto.trim() : l.texto) || '&nbsp;'}</div>`;
    }).join('');
    // 2.5 mm de letra ≈ 48 columnas en 72 mm y 32 en 48 mm (Courier mide 0.6 de ancho por carácter)
    return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Ticket</title><style>
@page { margin: 0; size: ${anchoMm}mm auto; }
html, body { margin: 0; padding: 0; background: #fff; color: #000; }
body { width: ${util}mm; padding: 2mm ${(anchoMm - util) / 2}mm 6mm; }
div { font: 2.5mm/1.3 "Courier New", Courier, monospace; white-space: pre; overflow: hidden; }
.c { text-align: center; } .b { font-weight: bold; } .g { font-size: 5mm; line-height: 1.2; }
</style></head><body>${filas}</body></html>`;
}

/** Abre el cuadro de impresión del navegador con el ticket (en un iframe oculto, sin salir de la caja). */
export function imprimirLineas(lineas, anchoMm) {
    const f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(f);
    const d = f.contentDocument;
    d.open(); d.write(htmlTicket(lineas, anchoMm)); d.close();
    setTimeout(() => {
        try { f.contentWindow.focus(); f.contentWindow.print(); }
        finally { setTimeout(() => f.remove(), 1000); }
    }, 50);
}
