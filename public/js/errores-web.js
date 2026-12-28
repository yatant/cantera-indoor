// Avisa de los errores de JavaScript de la web y del panel (en la app lo hace Crashlytics). El admin los ve en
// Cuenta → Errores de la web. Script normal con `defer`, antes que los demás: así atrapa también un archivo que no
// cargó. Mientras no haya errores no descarga nada más; al primero trae errores-web-enviar.js. Ver BEST_PRACTICES.md.
(() => {
    const enviar = (datos) => import('/js/errores-web-enviar.js').then(m => m.enviarError(datos)).catch(() => { /* sin conexión: se pierde */ });
    const deError = (e) => ({
        mensaje: e?.message ? `${e.name || 'Error'}: ${e.message}` : String(e ?? ''), nombre: String(e?.name || ''), codigo: String(e?.code || ''),
        origen: (/(?:https?|[a-z-]+-extension):\/\/[^\s)]+/.exec(e?.stack || '') || [''])[0],
    });
    /** Para los errores que Vue atrapa (app.config.errorHandler): los deja en la consola y los reporta. */
    window.reportarError = (e) => { console.error(e); enviar(deError(e)); };
    addEventListener('error', (e) => {
        const t = e.target;
        if (t && t !== window) {
            // Solo archivos de código propios o de Vue: una foto que no carga no es un error de la página
            if (t.tagName === 'SCRIPT') enviar({ mensaje: 'No cargó un archivo de la página', origen: t.src });
            return;
        }
        const d = deError(e.error || e.message);
        enviar({ ...d, origen: e.filename ? `${e.filename}:${e.lineno}` : d.origen });
    }, true);
    addEventListener('unhandledrejection', (e) => enviar(deError(e.reason)));
})();
