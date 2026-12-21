// Imprime un documento HTML con el cuadro de impresión del navegador, desde un iframe oculto (sin salir de la
// pantalla). Lo usa la cédula arbitral del marcador; el ticket tiene el suyo en tienda/ticket-imprimir.js.
export function imprimirHtml(html) {
    const f = document.createElement('iframe');
    f.setAttribute('aria-hidden', 'true');
    f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
    document.body.appendChild(f);
    const d = f.contentDocument;
    d.open(); d.write(html); d.close();
    setTimeout(() => {
        try { f.contentWindow.focus(); f.contentWindow.print(); }
        finally { setTimeout(() => f.remove(), 1000); }
    }, 50);
}
