/**
 * Splash animado de la portada (css/splash.css). Se carga justo después de su marcado, sin
 * defer, para quitarlo antes del primer pintado cuando no toca mostrarlo:
 * - solo la primera vez por sesión de pestaña;
 * - nunca con «reducir movimiento».
 * La cancha sale verde, azul o roja al azar. Un toque o cualquier tecla lo salta.
 * El logo sale en 3D dando una vuelta (public-index/escudo3d.js) si alcanza a cargar; si no, sale plano. El
 * splash no espera al 3D; solo si el escudo entró tarde dura hasta 0.8 s más para terminar su vuelta.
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

    let cerrado = false, escudo = null;
    const cerrar = () => {
        if (cerrado) return;
        cerrado = true;
        removeEventListener('keydown', cerrar);
        splash.classList.add('fuera');
        setTimeout(() => { splash.remove(); escudo?.destruir(); }, 520);
    };
    let temporizador = setTimeout(cerrar, 2600);

    // Escudo 3D: entra cuando el balón se convierte en logo (1.3 s) o, si llega después, en cuanto está listo.
    // Pasado ese límite se queda el logo plano.
    const LOGO_MS = 1300, LIMITE_MS = 2100, inicio = performance.now();
    const caja = splash.querySelector('.splash-escudo');
    Promise.all([import('/js/public-index/visor3d.js'), import('/js/public-index/escudo3d.js')])
        .then(([v, m]) => (v.conviene3D() ? m.montarEscudo(caja) : null))
        .then((e) => {
            if (!e) return;
            const van = performance.now() - inicio;
            if (cerrado || van > LIMITE_MS) { e.destruir(); return; }
            escudo = e;
            setTimeout(() => { if (cerrado) return; splash.classList.add('con-escudo'); e.girar(); clearTimeout(temporizador); temporizador = setTimeout(cerrar, Math.max(LOGO_MS, 2600 - (performance.now() - inicio))); }, Math.max(0, LOGO_MS - van));
        })
        .catch(() => { /* se queda el logo plano */ });
    splash.addEventListener('click', () => { clearTimeout(temporizador); cerrar(); });
    addEventListener('keydown', () => { clearTimeout(temporizador); cerrar(); }, { once: true });
})();
