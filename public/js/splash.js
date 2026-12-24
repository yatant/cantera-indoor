/**
 * Splash animado de la portada (css/splash.css). Se carga justo después de su marcado, sin
 * defer, para quitarlo antes del primer pintado cuando no toca mostrarlo:
 * - solo la primera vez por sesión de pestaña;
 * - nunca con «reducir movimiento».
 * La cancha sale verde, azul o roja al azar. Un toque o cualquier tecla lo salta.
 */
(() => {
    const splash = document.getElementById('splash');
    if (!splash) return;
    const CLAVE = 'cantera-splash-visto';
    let visto = false;
    try { visto = sessionStorage.getItem(CLAVE) === '1'; sessionStorage.setItem(CLAVE, '1'); } catch { /* modo privado */ }
    if (visto || matchMedia('(prefers-reduced-motion: reduce)').matches) { splash.remove(); return; }

    const COLORES = ['cancha-verde', 'cancha-azul', 'cancha-roja'];
    splash.classList.add(COLORES[Math.floor(Math.random() * COLORES.length)]);

    let cerrado = false;
    const cerrar = () => {
        if (cerrado) return;
        cerrado = true;
        removeEventListener('keydown', cerrar);
        splash.classList.add('fuera');
        setTimeout(() => splash.remove(), 520);
    };
    const temporizador = setTimeout(cerrar, 2600);
    splash.addEventListener('click', () => { clearTimeout(temporizador); cerrar(); });
    addEventListener('keydown', () => { clearTimeout(temporizador); cerrar(); }, { once: true });
})();
