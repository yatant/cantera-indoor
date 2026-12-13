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

// ---------------------------------------------------------------- Penales apuntados (en la cancha)
// El participante apunta a cualquier punto de la portería (x de -1 a 1 entre postes, y de 0 a 1 del
// piso al travesaño) y carga la potencia; para atajar elige hacia dónde se lanza (x de -1 a 1).

const gaussP = (rnd) => (rnd() + rnd() + rnd() - 1.5) * 2;

/**
 * Resultado de un penal apuntado: { resultado: 'gol' | 'atajado' | 'fuera', x, y } con el punto final.
 * - Más potencia = más difícil de atajar pero más error (y más si el tirador tira mal).
 * - Fuera de los postes o arriba del travesaño es 'fuera'.
 * - El portero ataja si el balón le queda cerca de donde se lanzó; las esquinas altas cuestan más.
 */
export function tirarPenalApuntado(rnd, tirador, portero, reflejos, apunte, potencia, lanzamiento) {
    const error = (0.05 + 0.16 * potencia) * (1.35 - tirador.tiro / 99);
    const x = apunte.x + gaussP(rnd) * error;
    const y = apunte.y + gaussP(rnd) * error * 0.8;
    if (Math.abs(x) > 1 || y > 1 || y < -0.05) return { resultado: 'fuera', x, y };
    let alcance = 0.32 + portero.porteria / 99 * 0.22 + reflejos * 0.14 + (1 - potencia) * 0.3;
    if (Math.abs(x) > 0.7 && y > 0.6) alcance *= 0.7;           // al ángulo
    if (Math.abs(x) < 0.25 && y < 0.5 && Math.abs(lanzamiento) > 0.5) alcance *= 0.4; // al centro con el portero lanzado
    return { resultado: Math.abs(x - lanzamiento) < alcance ? 'atajado' : 'gol', x, y };
}

/** A dónde tira la máquina: casi siempre a un lado, a veces al centro o arriba. */
export function apunteMaquina(rnd) {
    const r = rnd();
    const x = r < 0.15 ? (rnd() - 0.5) * 0.4 : (rnd() < 0.5 ? -1 : 1) * (0.45 + rnd() * 0.45);
    return { x, y: 0.1 + rnd() * 0.75, potencia: 0.55 + rnd() * 0.4 };
}

/** Hacia dónde se lanza el portero de la máquina: a veces lee el tiro (más con buenos reflejos). */
export function lanzamientoMaquina(rnd, reflejos, apunte) {
    if (rnd() < 0.18 + reflejos * 0.3) return Math.max(-1, Math.min(1, apunte.x + (rnd() - 0.5) * 0.4));
    const r = rnd();
    return r < 0.4 ? -0.7 : r < 0.55 ? 0 : 0.7;
}
