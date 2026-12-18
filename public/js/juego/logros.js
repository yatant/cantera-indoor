// Copa Cantera: logros (medallas) que se guardan en el teléfono. Sin Firestore. Lógica pura
// (pruebas en scripts/juego.test.mjs): juego.js junta lo que pasa en cada partido con
// `registrarEvento` y al final pregunta qué logros nuevos se ganaron con `logrosNuevos`.

export const CLAVE_LOGROS = 'copaCanteraLogros';

/** Lista de logros: id, nombre, cómo se gana e ícono (Font Awesome). */
export const LOGROS = [
    { id: 'primerGol', nombre: 'Primer gol', texto: 'Mete tu primer gol.', icono: 'fa-futbol' },
    { id: 'hatTrick', nombre: 'Triplete', texto: 'Mete 3 goles en un partido.', icono: 'fa-hat-wizard' },
    { id: 'goleada', nombre: 'Goleada', texto: 'Gana un partido por 5 o más goles.', icono: 'fa-fire' },
    { id: 'porteriaCero', nombre: 'Muralla', texto: 'Gana sin recibir goles.', icono: 'fa-shield-halved' },
    { id: 'vaselina', nombre: 'Globito', texto: 'Mete un gol de vaselina.', icono: 'fa-feather' },
    { id: 'cabeza', nombre: 'Testarazo', texto: 'Mete un gol de cabeza.', icono: 'fa-user' },
    { id: 'libre', nombre: 'Especialista', texto: 'Mete un gol de tiro libre.', icono: 'fa-bullseye' },
    { id: 'poder', nombre: 'Superpoder', texto: 'Mete un gol con el poder de un jugador.', icono: 'fa-bolt' },
    { id: 'electricista', nombre: 'Electricista', texto: 'Electrocuta a 3 rivales en un partido.', icono: 'fa-plug' },
    { id: 'pared', nombre: 'Uno-dos', texto: 'Haz una pared.', icono: 'fa-arrows-left-right' },
    { id: 'remontada', nombre: 'Remontada', texto: 'Gana un partido que ibas perdiendo por 2.', icono: 'fa-arrow-trend-up' },
    { id: 'penales', nombre: 'Sangre fría', texto: 'Gana una tanda de penales.', icono: 'fa-hand' },
    { id: 'campeon', nombre: 'Campeón', texto: 'Gana la Copa Cantera.', icono: 'fa-trophy' },
    { id: 'humilde', nombre: 'David contra Goliat', texto: 'Gana la Copa con un equipo de media menor a 65.', icono: 'fa-seedling' },
    { id: 'reto', nombre: 'Retador', texto: 'Juega el reto del día.', icono: 'fa-calendar-day' },
    { id: 'practica', nombre: 'Aprendiz', texto: 'Termina el partido de práctica.', icono: 'fa-graduation-cap' },
];

/** Resumen vacío de un partido (lo que cuenta para los logros). */
export function nuevoResumen() {
    return { goles: 0, formas: {}, electrocutados: 0, paredes: 0, peorDiferencia: 0 };
}

/** Suma un evento del motor al resumen del partido. */
export function registrarEvento(r, e, partido) {
    if (e.tipo === 'gol') {
        const dif = e.goles ? e.goles[0] - e.goles[1] : 0;
        r.peorDiferencia = Math.min(r.peorDiferencia, dif);
        if (e.eq === 0 && !e.autogol) {
            r.goles++;
            if (e.forma) r.formas[e.forma] = (r.formas[e.forma] || 0) + 1;
        }
    } else if (e.tipo === 'efecto' && e.efecto === 'electrocutar' && partido?.jugadores[e.i]?.eq === 1) {
        r.electrocutados++;
    } else if (e.tipo === 'jugada' && e.clave === 'pared' && e.eq === 0) {
        r.paredes++;
    }
    return r;
}

const PODERES_GOL = ['fuego', 'chanfle', 'rayo', 'fantasma', 'canon', 'hielo', 'gigante'];

/**
 * Logros que se ganan con un partido (`resultado` = { golesFavor, golesContra, ganoPenales }) y,
 * si terminó el torneo, `torneo` = { campeon, mediaEquipo }. `extra` = { reto, practica }.
 * Solo regresa los que no estaban en `tenidos` ({ id: fecha }).
 */
export function logrosNuevos(tenidos, resumen, resultado, torneo = null, extra = {}) {
    const g = new Set();
    if (resumen) {
        if (resumen.goles >= 1) g.add('primerGol');
        if (resumen.goles >= 3) g.add('hatTrick');
        if (resumen.formas.vaselina) g.add('vaselina');
        if (resumen.formas.cabeza) g.add('cabeza');
        if (resumen.formas.libre) g.add('libre');
        if (PODERES_GOL.some(p => resumen.formas[p])) g.add('poder');
        if (resumen.electrocutados >= 3) g.add('electricista');
        if (resumen.paredes >= 1) g.add('pared');
    }
    if (resultado) {
        const { golesFavor: gf, golesContra: gc, ganoPenales } = resultado;
        if (gf > gc && gf - gc >= 5) g.add('goleada');
        if (gf > gc && gc === 0) g.add('porteriaCero');
        if (gf > gc && resumen && resumen.peorDiferencia <= -2) g.add('remontada');
        if (gf === gc && ganoPenales) g.add('penales');
    }
    if (torneo?.campeon) {
        g.add('campeon');
        if (torneo.mediaEquipo < 65) g.add('humilde');
    }
    if (extra.reto) g.add('reto');
    if (extra.practica) g.add('practica');
    return [...g].filter(id => !tenidos[id]);
}
