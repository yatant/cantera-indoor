// Copa Cantera: tanda de penales cuando un partido termina empatado (después del gol de oro).
// Cinco tiros por equipo y luego muerte súbita; el participante tira primero. Lógica pura
// (pruebas en scripts/juego.test.mjs); la pantalla está en juego.js.

export const ZONAS = ['izquierda', 'centro', 'derecha'];

export function crearTanda() {
    return { mios: [], suyos: [], terminado: false, gano: null };
}

/** A quién le toca: 'mio' (tira el participante) o 'suyo' (ataja el participante). */
export const turno = (t) => (t.mios.length > t.suyos.length ? 'suyo' : 'mio');

/** La máquina elige zona: más a los lados que al centro. */
export function zonaMaquina(rnd) {
    const r = rnd();
    return r < 0.4 ? 'izquierda' : r < 0.6 ? 'centro' : 'derecha';
}

/**
 * Resultado de un penal: 'gol', 'atajado' o 'fuera'.
 * Si el portero adivina la zona, ataja según su portería y reflejos (al centro es más fácil).
 */
export function tirarPenal(rnd, tirador, portero, reflejos, zonaTiro, zonaPortero) {
    if (rnd() < 0.03 + (1 - tirador.tiro / 99) * 0.1) return 'fuera';
    if (zonaTiro !== zonaPortero) return 'gol';
    const prob = (zonaTiro === 'centro' ? 0.8 : 0.5) + portero.porteria / 450 + reflejos * 0.1 - tirador.tiro / 600;
    return rnd() < Math.min(0.92, prob) ? 'atajado' : 'gol';
}

const goles = (lista) => lista.filter(r => r === 'gol').length;

/** Anota un penal y revisa si la tanda ya se decidió. */
export function registrar(t, resultado) {
    if (t.terminado) return t;
    (turno(t) === 'mio' ? t.mios : t.suyos).push(resultado);
    const gm = goles(t.mios), gs = goles(t.suyos);
    const nm = t.mios.length, ns = t.suyos.length;
    if (nm <= 5 && ns <= 5) {
        if (gm + (5 - nm) < gs) return fin(t, false);
        if (gs + (5 - ns) < gm) return fin(t, true);
        if (nm === 5 && ns === 5 && gm !== gs) return fin(t, gm > gs);
    } else if (nm === ns && gm !== gs) {
        return fin(t, gm > gs);
    }
    return t;
}

function fin(t, gano) {
    t.terminado = true;
    t.gano = gano;
    return t;
}

export const marcadorTanda = (t) => [goles(t.mios), goles(t.suyos)];
