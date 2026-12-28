// Copa Cantera: La Cantera Sports Complex como mapa del juego. Todo el juego sale de aquí: cada instalación
// es un lugar con sus modos, minijuegos y secciones de tu cuenta (equipo, sobres, liga…). Lógica pura (pruebas en scripts/complejo.test.mjs); el 3D está en complejo3d.js y la pantalla
// en pantalla.js.

/**
 * Plano del juego: el mismo acomodo del complejo real (visto desde la calle), solo que con más espacio entre lugares para
 * que todo se vea y se pueda tocar. Atrás la Roja, el pasillo y la Azul; a la izquierda, hacia la calle, la caja de bateo
 * y los dos pádel verticales, la Negra arriba y la Azul abajo; entre el pádel y la Verde, infantil, comidas, vestidores y oficinas. `medio` = medias medidas, lo que se toca.
 */
export const PLANO = Object.freeze({
    roja: { x: -300, z: -160, medio: [80, 112] }, azul: { x: 112, z: -150, medio: [137, 101] }, verde: { x: 164, z: 74, medio: [120, 80] },
    bateo: { x: -300, z: -16, medio: [54, 27] }, padelNegra: { x: -300, z: 64, medio: [36, 48] }, padelAzul: { x: -300, z: 167, medio: [36, 48] },
    comidas: { x: -172, z: 62, medio: [38, 34] }, infantil: { x: -172, z: 160, medio: [38, 34] },
    vestidores: { x: -54, z: 62, medio: [40, 28] }, oficinas: { x: -54, z: 156, medio: [40, 28] }, autobus: { x: 170, z: 188, medio: [46, 16] },
});

/**
 * Todo lo que se puede abrir en el complejo. `seccion` = pantalla de tu cuenta (gacha/secciones.js); `clave` = lo que
 * la desbloquea (gacha/progreso.js), null si está abierta desde el nivel 1. `arcade` = minijuego (arcade/reglas.js).
 * `libre` = se puede ver sin cuenta. Lo demás lo conectan juego.js y gacha/pantallas.js.
 */
const seccion = (nombre, texto, fa, clave = null, extra = {}) => ({ nombre, texto, fa, clave, seccion: true, ...extra });
export const MODOS = Object.freeze({
    copa: { nombre: 'Copa Cantera', texto: '5 partidos, premios ×3. En la final esperan las Leyendas', fa: 'fa-trophy', energia: 3 },
    loco: { nombre: 'Fútbol Loco', texto: 'Cajas sorpresa y reglas que cambian a media jugada', fa: 'fa-question', energia: 1 },
    amigo: { nombre: 'Contra un amigo', texto: 'Tu equipo contra el suyo, cada quien en su teléfono', fa: 'fa-people-arrows' },
    dos: { nombre: '2 jugadores', texto: 'Los dos en el mismo teclado', fa: 'fa-people-group', teclado: true },
    practica: { nombre: 'Práctica', texto: 'Aprende los controles paso a paso', fa: 'fa-flag-checkered' },
    ayuda: { nombre: 'Cómo se juega', texto: 'Controles, poderes y puntos', fa: 'fa-book-open', libre: true },
    top: { nombre: 'Mejores 10', texto: 'Las puntuaciones más altas y los goleadores de la Copa', fa: 'fa-ranking-star' },
    estadisticas: { nombre: 'Estadísticas', texto: 'Los números de tus partidos', fa: 'fa-list-check' },
    logros: { nombre: 'Medallas', texto: 'Hazañas en la cancha', fa: 'fa-medal' },
    menu: { nombre: 'Menú del día', texto: '3 misiones de minijuegos cada día', fa: 'fa-gift' },
    vestidor: { nombre: 'Uniformes y balones', texto: 'Cambia de playera y de balón', fa: 'fa-shirt' },

    gira: seccion('Gira de leyendas', 'Súbete al autobús: cada viaje es distinto', 'fa-bus'),
    historia: seccion('Modo historia', '', 'fa-book-open'),
    torre: seccion('Torre', 'Sube piso por piso', 'fa-chess-rook', 'torre'),
    arena: seccion('Arena', 'Reta a los equipos de otros', 'fa-ranking-star', 'arena'),
    liga: seccion('Liga de gamers', 'Una jornada cada día', 'fa-table-list', 'liga'),
    copaGamers: seccion('Copa de gamers', 'Eliminatoria entre gamers', 'fa-sitemap', 'copaGamers', { objeto: 'trofeo' }),
    rey: seccion('Rey de la cancha', 'Quítale la corona al rey', 'fa-crown', 'rey'),
    guerraRecursos: seccion('Guerra de recursos', 'Conquista el mapa con tu club', 'fa-chess-board', 'guerraRecursos'),
    duelo: seccion('Duelo 1 vs 1', 'Penales mano a mano', 'fa-person-running', 'duelo'),
    doble: seccion('Partido doble', 'Dos partidos con dos equipos', 'fa-people-arrows', 'partidoDoble'),
    reto: seccion('Reto diario', 'Béisbol: gana fragmentos de la estrella del día', 'fa-baseball-bat-ball', 'reto'),
    evento: seccion('Evento', 'El evento de la semana', 'fa-calendar-days', 'eventos'),
    ranking: seccion('Ranking', 'Los mejores gamers', 'fa-list-ol', 'ranking'),
    amigos: seccion('Amigos', 'Pide un jugador prestado', 'fa-handshake', 'ayuda'),
    club: seccion('Club', 'Juega en equipo con otros', 'fa-shield-heart', 'club'),
    equipo: seccion('Equipo', 'Mejora a tus jugadores', 'fa-people-group'),
    formacion: seccion('Formación', 'Quién juega y dónde', 'fa-chess-board', null, { objeto: 'pizarra' }),
    almas: seccion('Almas', 'Las almas de las leyendas', 'fa-ghost', 'almas'),
    sobres: seccion('Sobres', 'Jugadores nuevos y fragmentos', 'fa-envelope-open-text', 'sobres'),
    tiendas: seccion('Tiendas', 'Gasta tus monedas y fichas', 'fa-store'),
    misiones: seccion('Misiones', 'Premios del día, la semana y el pase', 'fa-list-check'),
    taller: seccion('Taller', 'Mejora el equipo que traen puesto', 'fa-hammer', 'equipo'),

    guantes: { nombre: 'Guantes de acero', texto: 'Ataja todo menos las bombas', arcade: 'guantes' },
    tiro: { nombre: 'Tiro maestro', texto: 'Desliza, dale efecto y rompe los blancos', arcade: 'tiro' },
    corcholatas: { nombre: 'Corcholatas', texto: 'Jala, apunta y suelta. Gana quien meta 3', arcade: 'corcholatas' },
    padel: { nombre: 'Pádel', texto: 'Un partido a 7 puntos, con paredes', arcade: 'padel' },
    muro: { nombre: 'Muro de cristal', texto: 'Rompe los bloques a raquetazos', arcade: 'muro' },
    tochito: { nombre: 'Tochito', texto: 'Corre, esquiva y que no te quiten la bandera', arcade: 'tochito' },
    bateo: { nombre: 'Jonrón', texto: 'Batea en el momento justo y mándala lejos', arcade: 'bateo' },
});
/** Atajos de la barra de abajo del complejo (lo que más se abre). */
export const ATAJOS = Object.freeze(['equipo', 'sobres', 'tiendas', 'misiones']);

/** Lugares del complejo. `alto` = a qué altura salen su nombre y su punto rojo; `cerca` = distancia de la cámara al visitarlo. */
export const LUGARES = Object.freeze([
    { id: 'verde', nombre: 'Cancha Verde', detalle: 'La casa de tu equipo', color: '#2fd65b', alto: 40, cerca: 300, modos: ['copa', 'historia', 'doble', 'guantes'] },
    { id: 'roja', nombre: 'Cancha Roja', detalle: 'Retos y locuras', color: '#ff4757', alto: 40, cerca: 300, modos: ['loco', 'torre', 'rey', 'guerraRecursos', 'tiro'] },
    { id: 'azul', nombre: 'Cancha Azul', detalle: 'Fútbol 7 y tochito', color: '#2f8bff', alto: 40, cerca: 320, modos: ['liga', 'copaGamers', 'tochito', 'corcholatas', 'amigo', 'dos'] },
    { id: 'padelAzul', nombre: 'Pádel Azul', detalle: 'Mano a mano', color: '#38bdf8', alto: 26, cerca: 150, modos: ['duelo', 'padel'] },
    { id: 'padelNegra', nombre: 'Pádel Negra', detalle: 'La arena', color: '#d9f24b', alto: 26, cerca: 150, modos: ['arena', 'muro'] },
    { id: 'bateo', nombre: 'Caja de bateo', detalle: 'El reto de hoy', color: '#ff5a3f', alto: 30, cerca: 170, modos: ['reto', 'bateo'] },
    { id: 'infantil', nombre: 'Área infantil', detalle: 'Aprende a jugar', color: '#2ee6c0', alto: 34, cerca: 140, modos: ['practica', 'ayuda'] },
    { id: 'comidas', nombre: 'Comidas y bebidas', detalle: 'Sobres, tiendas y premios', color: '#ffd92e', alto: 24, cerca: 140, modos: ['sobres', 'tiendas', 'misiones', 'evento', 'menu'] },
    { id: 'vestidores', nombre: 'Vestidores', detalle: 'Arma y mejora a tu equipo', color: '#ff6a70', alto: 24, cerca: 160, modos: ['equipo', 'formacion', 'almas', 'taller', 'vestidor'] },
    { id: 'autobus', nombre: 'Autobús', detalle: 'Gira de leyendas', color: '#ffbf1f', alto: 34, cerca: 170, modos: ['gira'] },
    { id: 'oficinas', nombre: 'Oficinas', detalle: 'Tu club y tus números', color: '#5aa2ff', alto: 26, cerca: 170, modos: ['club', 'amigos', 'ranking', 'top', 'estadisticas', 'logros'] },
].map(l => Object.freeze({ ...l, ...PLANO[l.id] })));
export const lugarDe = (id) => LUGARES.find(l => l.id === id) || null;
/** El lugar donde está un modo o una sección. */
export const lugarDeModo = (modo) => LUGARES.find(l => l.modos.includes(modo)) || null;
/** Secciones de la cuenta, con su id. */
export const SECCIONES = Object.freeze(Object.entries(MODOS).filter(([, m]) => m.seccion).map(([id, m]) => ({ id, ...m })));

/** Modos que se pueden abrir aquí: sin teclado no hay «2 jugadores». */
export const modosDe = (lugar, { teclado = true } = {}) => lugar.modos.filter(m => teclado || !MODOS[m].teclado);

/** Luz del complejo según la hora del teléfono: 'dia', 'tarde' o 'noche' (de noche se prenden las lámparas). */
export function momentoDe(hora) {
    if (hora >= 6 && hora < 17) return 'dia';
    if (hora >= 17 && hora < 20) return 'tarde';
    return 'noche';
}
