// Copa Cantera: controles táctiles (joystick que aparece donde tocas en la mitad izquierda y tres
// botones a la derecha: pase, tiro y correr) y de teclado (flechas/WASD, J = pase/cambiar,
// K = tiro/entrada, L o Shift = correr).
// Entrega al motor la dirección en metros de cancha: la pantalla muestra la cancha de lado, así que
// derecha en pantalla = hacia la portería rival (y baja) y abajo en pantalla = lado cercano (x sube).

const RADIO_JOYSTICK = 56;

export function crearControles({ zona, palanca, base, botonA, botonB, botonC }) {
    const estado = {
        jx: 0, jy: 0, toqueJoystick: null, origen: null,
        aPulsado: false, aSuelto: false, aSostenido: false, bPulsado: false, bSuelto: false, bSostenido: false,
        correr: false,
        teclas: new Set(), activo: true,
    };

    function moverPalanca(x, y) {
        const dx = x - estado.origen.x, dy = y - estado.origen.y;
        const m = Math.hypot(dx, dy);
        const f = m > RADIO_JOYSTICK ? RADIO_JOYSTICK / m : 1;
        estado.jx = (dx * f) / RADIO_JOYSTICK;
        estado.jy = (dy * f) / RADIO_JOYSTICK;
        palanca.style.transform = `translate(${dx * f}px, ${dy * f}px)`;
    }

    zona.addEventListener('pointerdown', (e) => {
        if (estado.toqueJoystick !== null) return;
        e.preventDefault();
        zona.setPointerCapture(e.pointerId);
        estado.toqueJoystick = e.pointerId;
        const r = zona.getBoundingClientRect();
        estado.origen = { x: e.clientX, y: e.clientY };
        base.style.left = `${e.clientX - r.left}px`;
        base.style.top = `${e.clientY - r.top}px`;
        base.classList.add('activo');
        moverPalanca(e.clientX, e.clientY);
    });
    zona.addEventListener('pointermove', (e) => {
        if (e.pointerId === estado.toqueJoystick) moverPalanca(e.clientX, e.clientY);
    });
    const soltarJoystick = (e) => {
        if (e.pointerId !== estado.toqueJoystick) return;
        estado.toqueJoystick = null;
        estado.jx = estado.jy = 0;
        palanca.style.transform = '';
        base.classList.remove('activo');
    };
    zona.addEventListener('pointerup', soltarJoystick);
    zona.addEventListener('pointercancel', soltarJoystick);

    function boton(el, alPresionar, alSoltar) {
        el.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            el.setPointerCapture(e.pointerId);
            el.classList.add('presionado');
            alPresionar();
        });
        const fin = (e) => { e.preventDefault(); el.classList.remove('presionado'); alSoltar(); };
        el.addEventListener('pointerup', fin);
        el.addEventListener('pointercancel', fin);
        el.addEventListener('contextmenu', (e) => e.preventDefault());
    }
    boton(botonA, () => { estado.aPulsado = true; estado.aSostenido = true; }, () => { estado.aSostenido = false; estado.aSuelto = true; });
    if (botonC) boton(botonC, () => { estado.correr = true; }, () => { estado.correr = false; });
    boton(botonB, () => { estado.bPulsado = true; estado.bSostenido = true; }, () => { estado.bSostenido = false; estado.bSuelto = true; });

    const TECLAS_A = ['j', 'z', ' '], TECLAS_B = ['k', 'x'], TECLAS_C = ['l', 'c', 'shift'];
    const alBajar = (e) => {
        const t = e.key.toLowerCase();
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(t)) e.preventDefault();
        if (e.repeat) return;
        estado.teclas.add(t);
        if (TECLAS_A.includes(t)) { estado.aPulsado = true; estado.aSostenido = true; }
        if (TECLAS_C.includes(t)) estado.correr = true;
        if (TECLAS_B.includes(t)) { estado.bPulsado = true; estado.bSostenido = true; }
    };
    const alSubir = (e) => {
        const t = e.key.toLowerCase();
        estado.teclas.delete(t);
        if (TECLAS_B.includes(t)) { estado.bSostenido = false; estado.bSuelto = true; }
        if (TECLAS_A.includes(t)) { estado.aSostenido = false; estado.aSuelto = true; }
        if (TECLAS_C.includes(t)) estado.correr = false;
    };
    window.addEventListener('keydown', alBajar);
    window.addEventListener('keyup', alSubir);

    function direccionTeclado() {
        const t = estado.teclas;
        const x = (t.has('arrowright') || t.has('d') ? 1 : 0) - (t.has('arrowleft') || t.has('a') ? 1 : 0);
        const y = (t.has('arrowdown') || t.has('s') ? 1 : 0) - (t.has('arrowup') || t.has('w') ? 1 : 0);
        const m = Math.hypot(x, y);
        return m ? { x: x / m, y: y / m } : null;
    }

    return {
        /** Lee los controles de este cuadro (los "recién presionados" se consumen). */
        leer() {
            const tec = direccionTeclado();
            const sx = tec ? tec.x : estado.jx;
            const sy = tec ? tec.y : estado.jy;
            const entrada = {
                mx: sy,          // abajo en pantalla = lado cercano (x de la cancha)
                my: -sx,         // derecha en pantalla = hacia la portería rival (y baja)
                a: estado.aPulsado, aSuelto: estado.aSuelto, aSostenido: estado.aSostenido,
                b: estado.bPulsado, bSuelto: estado.bSuelto, bSostenido: estado.bSostenido, correr: estado.correr,
            };
            estado.aPulsado = estado.aSuelto = estado.bPulsado = estado.bSuelto = false;
            return entrada;
        },
        reiniciar() {
            estado.aPulsado = estado.aSuelto = estado.aSostenido = estado.bPulsado = estado.bSuelto = estado.bSostenido = false;
            estado.correr = false;
            estado.jx = estado.jy = 0;
            estado.teclas.clear();
        },
        destruir() {
            window.removeEventListener('keydown', alBajar);
            window.removeEventListener('keyup', alSubir);
        },
    };
}
