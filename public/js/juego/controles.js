// Copa Cantera: controles táctiles (joystick que aparece donde tocas en la mitad izquierda y cuatro
// botones a la derecha: pase, tiro, correr y súper) y de teclado (flechas/WASD, J = pase/cambiar,
// K = tiro/entrada, L o Shift = correr, I o V = súper).
// Entrega al motor la dirección en metros de cancha: la pantalla muestra la cancha de lado, así que
// derecha en pantalla = hacia la portería rival (y baja) y abajo en pantalla = lado cercano (x sube).

const RADIO_JOYSTICK = 56;

/** Teclas de un jugador: dirección y los tres botones. */
export const TECLAS_UNO = {
    arriba: ['arrowup', 'w'], abajo: ['arrowdown', 's'], izq: ['arrowleft', 'a'], der: ['arrowright', 'd'],
    a: ['j', 'z', ' '], b: ['k', 'x'], c: ['l', 'c', 'shift'], d: ['i', 'v'],
};
/** Modo 2 jugadores en el mismo teclado: el 1 con WASD + J K L I y el 2 con flechas + 1 2 3 4 (o , . - m). */
export const TECLAS_J1 = { arriba: ['w'], abajo: ['s'], izq: ['a'], der: ['d'], a: ['j'], b: ['k'], c: ['l'], d: ['i'] };
export const TECLAS_J2 = {
    arriba: ['arrowup'], abajo: ['arrowdown'], izq: ['arrowleft'], der: ['arrowright'],
    a: ['1', ','], b: ['2', '.'], c: ['3', '-'], d: ['4', 'm'],
};

export function crearControles({ zona = null, palanca = null, base = null, botonA = null, botonB = null, botonC = null, botonD = null, teclas = TECLAS_UNO } = {}) {
    const estado = {
        jx: 0, jy: 0, toqueJoystick: null, origen: null,
        aPulsado: false, aSuelto: false, aSostenido: false, bPulsado: false, bSuelto: false, bSostenido: false,
        correr: false, dPulsado: false,
        teclas: new Set(), activo: true, teclado: true,
    };

    function moverPalanca(x, y) {
        const dx = x - estado.origen.x, dy = y - estado.origen.y;
        const m = Math.hypot(dx, dy);
        const f = m > RADIO_JOYSTICK ? RADIO_JOYSTICK / m : 1;
        estado.jx = (dx * f) / RADIO_JOYSTICK;
        estado.jy = (dy * f) / RADIO_JOYSTICK;
        palanca.style.transform = `translate(${dx * f}px, ${dy * f}px)`;
    }

    if (zona) zona.addEventListener('pointerdown', (e) => {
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
    if (zona) zona.addEventListener('pointermove', (e) => {
        if (e.pointerId === estado.toqueJoystick) moverPalanca(e.clientX, e.clientY);
    });
    const soltarJoystick = (e) => {
        if (e.pointerId !== estado.toqueJoystick) return;
        estado.toqueJoystick = null;
        estado.jx = estado.jy = 0;
        palanca.style.transform = '';
        base.classList.remove('activo');
    };
    if (zona) {
        zona.addEventListener('pointerup', soltarJoystick);
        zona.addEventListener('pointercancel', soltarJoystick);
    }

    function boton(el, alPresionar, alSoltar) {
        if (!el) return;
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
    boton(botonD, () => { estado.dPulsado = true; }, () => {});

    const TECLAS_A = teclas.a, TECLAS_B = teclas.b, TECLAS_C = teclas.c, TECLAS_D = teclas.d || [];
    const NUESTRAS = new Set([...teclas.arriba, ...teclas.abajo, ...teclas.izq, ...teclas.der, ...TECLAS_A, ...TECLAS_B, ...TECLAS_C, ...TECLAS_D]);
    const alBajar = (e) => {
        if (!estado.teclado) return;
        const t = e.key.toLowerCase();
        if (!NUESTRAS.has(t)) return;
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(t)) e.preventDefault();
        if (e.repeat) return;
        estado.teclas.add(t);
        if (TECLAS_A.includes(t)) { estado.aPulsado = true; estado.aSostenido = true; }
        if (TECLAS_C.includes(t)) estado.correr = true;
        if (TECLAS_B.includes(t)) { estado.bPulsado = true; estado.bSostenido = true; }
        if (TECLAS_D.includes(t)) estado.dPulsado = true;
    };
    const alSubir = (e) => {
        const t = e.key.toLowerCase();
        if (!NUESTRAS.has(t)) return;
        estado.teclas.delete(t);
        if (TECLAS_B.includes(t)) { estado.bSostenido = false; estado.bSuelto = true; }
        if (TECLAS_A.includes(t)) { estado.aSostenido = false; estado.aSuelto = true; }
        if (TECLAS_C.includes(t)) estado.correr = false;
    };
    window.addEventListener('keydown', alBajar);
    window.addEventListener('keyup', alSubir);

    function direccionTeclado() {
        const t = estado.teclas;
        const alguna = (lista) => lista.some(k => t.has(k));
        const x = (alguna(teclas.der) ? 1 : 0) - (alguna(teclas.izq) ? 1 : 0);
        const y = (alguna(teclas.abajo) ? 1 : 0) - (alguna(teclas.arriba) ? 1 : 0);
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
                d: estado.dPulsado,
            };
            estado.aPulsado = estado.aSuelto = estado.bPulsado = estado.bSuelto = estado.dPulsado = false;
            return entrada;
        },
        reiniciar() {
            estado.aPulsado = estado.aSuelto = estado.aSostenido = estado.bPulsado = estado.bSuelto = estado.bSostenido = false;
            estado.correr = false; estado.dPulsado = false;
            estado.jx = estado.jy = 0;
            estado.teclas.clear();
        },
        /** Prende o apaga el teclado de este control (en 2 jugadores se usan otros). */
        teclado(activo) { estado.teclado = activo; estado.teclas.clear(); },
        destruir() {
            window.removeEventListener('keydown', alBajar);
            window.removeEventListener('keyup', alSubir);
        },
    };
}
