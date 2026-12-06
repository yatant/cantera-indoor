// Juego gacha: jugadores MVP de evento. El administrador (/juego/admin/) toma a un jugador existente y
// crea su versión MVP en categoría SP, SS o SSS con poderes especiales. Lo usan el juego (pantallas y
// motor) y el Worker (validar el /sync y armar el catálogo). Lógica pura (pruebas en scripts/gacha.test.mjs).
//
// Un MVP es otro jugador del catálogo con id `mvp-<evento>`: se consigue con fragmentos del evento (tienda
// de eventos y cartas leyenda de los sobres mientras dura), nace ya en su categoría y no asciende. Cuesta
// más entrenarlo, pero cada nivel le sube mucho más las estadísticas y su súper es un poder MVP.

/** Lo que cambia por categoría MVP. `porNivel`: cuánto suben sus estadísticas por nivel (normal 1 %). */
// Sus fragmentos son cada vez más difíciles y caros: `reclutar` (cuántos pide), `probLeyenda` (parte de las
// cartas leyenda que son suyas), `precioFrag` (× precio en la tienda del evento) y `fragTienda` (cuántos da).
export const MVP = {
    SP: { porNivel: 0.02, costoEntrenar: 3, reclutar: 40, probLeyenda: 0.4, precioFrag: 1, fragTienda: 10, furia: 1.4, nivelMaximo: 90, maxPoderes: 1, color: '#f59e0b' },
    SS: { porNivel: 0.03, costoEntrenar: 5, reclutar: 80, probLeyenda: 0.25, precioFrag: 2, fragTienda: 8, furia: 1.8, nivelMaximo: 100, maxPoderes: 2, color: '#ef4444' },
    SSS: { porNivel: 0.04, costoEntrenar: 8, reclutar: 150, probLeyenda: 0.12, precioFrag: 4, fragTienda: 5, furia: 2.3, nivelMaximo: 110, maxPoderes: 3, color: '#a855f7' },
};
export const CATEGORIAS_MVP = Object.keys(MVP);
export const PREFIJO_MVP = 'mvp-';
export const esIdMvp = (id) => typeof id === 'string' && id.startsWith(PREFIJO_MVP);
export const datosMvp = (categoria) => MVP[categoria] || null;

/**
 * Poderes MVP, de menos a más rotos (10 para SP, 10 más para SS y 10 más para SSS). `desde`: la categoría
 * mínima que lo puede llevar. `visual`: el súper del motor que se dibuja. `efectos`: bloques que el motor
 * (motor.js → poderMvp) hace en orden; solo usan cosas que el motor ya sabe hacer:
 *   { t: 'malo', estado, seg, a }       estado malo sin tirada (respeta escudo, inmune e invencible)
 *   { t: 'tumbar', seg, empuje, a }     tumba y suelta el balón
 *   { t: 'bueno', estado, seg, a }      estado bueno ('yo', 'equipo' o 'portero' propio)
 *   { t: 'super', poder, seg }          un súper con duración (turbo, coloso, tornado, escudo, humo, muralla)
 *   { t: 'robar' } · { t: 'arco' } · { t: 'meteoro', portero }   quedarse el balón, aparecer frente a la
 *                                       portería y tirar meteoro (si trae el balón; `portero` lo aturde antes)
 *   { t: 'energia', n } · { t: 'furia', n } · { t: 'quitarFuria' } · { t: 'quitarEnergia' } · { t: 'limpiar' } · { t: 'curar', n }
 * `a` (a quién, rivales): 'campo' (sin portero), 'todos', 'portero', 'cercano', 'dueno' (el que trae el balón) o un número (radio en m).
 */
export const PODERES_MVP = {
    // ---- SP
    chispa: { nombre: 'Chispa', desde: 'SP', icono: 'fa-wand-sparkles', visual: 'turbo', detalle: 'Tumba 1 s al rival más cercano y te da 2 de energía.',
        efectos: [{ t: 'tumbar', a: 'cercano', seg: 1 }, { t: 'energia', n: 2 }] },
    sprint_mvp: { nombre: 'Sprint MVP', desde: 'SP', icono: 'fa-person-running', visual: 'turbo', detalle: 'Turbo 5 s y acelerado.',
        efectos: [{ t: 'super', poder: 'turbo', seg: 5 }, { t: 'bueno', estado: 'acelerado', seg: 5, a: 'yo' }] },
    muro_mvp: { nombre: 'Muro MVP', desde: 'SP', icono: 'fa-dungeon', visual: 'muralla', detalle: 'Muralla frente a tu portería 8 s y escudo a todo tu equipo.',
        efectos: [{ t: 'super', poder: 'muralla', seg: 8 }, { t: 'bueno', estado: 'escudo', a: 'equipo' }] },
    remate_dorado: { nombre: 'Remate dorado', desde: 'SP', icono: 'fa-meteor', visual: 'meteoro', detalle: 'Con balón: meteoro con el portero aturdido. Sin balón: aparece junto al que lo trae y se lo roba.',
        efectos: [{ t: 'meteoro', portero: 1 }, { t: 'robar' }] },
    pared_hielo: { nombre: 'Pared de hielo', desde: 'SP', icono: 'fa-snowflake', visual: 'muralla', detalle: 'Congela 2 s a los rivales a menos de 5 m.',
        efectos: [{ t: 'malo', estado: 'congelado', seg: 2, a: 5 }] },
    gigante: { nombre: 'Gigante', desde: 'SP', icono: 'fa-dumbbell', visual: 'coloso', detalle: 'Coloso 7 s (más alcance, tiro y entradas) e inmune 3 s.',
        efectos: [{ t: 'super', poder: 'coloso', seg: 7 }, { t: 'bueno', estado: 'inmunidad', seg: 3, a: 'yo' }] },
    ladron: { nombre: 'Ladrón de balón', desde: 'SP', icono: 'fa-hand-holding', visual: 'teletransporte', detalle: 'Marea 2 s al que trae el balón y se lo roba.',
        efectos: [{ t: 'malo', estado: 'mareo', seg: 2, a: 'dueno' }, { t: 'robar' }] },
    grito: { nombre: 'Grito de guerra', desde: 'SP', icono: 'fa-bullhorn', visual: 'turbo', detalle: 'Todo tu equipo acelerado 4 s y +30 de furia a tus compañeros.',
        efectos: [{ t: 'bueno', estado: 'acelerado', seg: 4, a: 'equipo' }, { t: 'furia', n: 30 }] },
    niebla: { nombre: 'Niebla total', desde: 'SP', icono: 'fa-smog', visual: 'humo', detalle: 'Bomba de humo 6 s y los rivales a menos de 6 m quedan lentos 3 s.',
        efectos: [{ t: 'super', poder: 'humo', seg: 6 }, { t: 'malo', estado: 'lentitud', seg: 3, a: 6 }] },
    iman: { nombre: 'Imán', desde: 'SP', icono: 'fa-magnet', visual: 'escudo', detalle: 'El balón viene a ti y quedas con escudo 6 s (nadie te lo quita).',
        efectos: [{ t: 'robar' }, { t: 'super', poder: 'escudo', seg: 6 }] },
    // ---- SS
    tormenta: { nombre: 'Tormenta', desde: 'SS', icono: 'fa-cloud-bolt', visual: 'terremoto', detalle: 'Tumba a todos los rivales de campo y los congela 2 s; se queda con el balón.',
        efectos: [{ t: 'tumbar', a: 'campo', seg: 2, empuje: 4 }, { t: 'malo', estado: 'congelado', seg: 2, a: 'campo' }, { t: 'robar' }] },
    relampago: { nombre: 'Relámpago', desde: 'SS', icono: 'fa-bolt-lightning', visual: 'teletransporte', detalle: 'Roba el balón, aparece frente a la portería y tira un meteoro.',
        efectos: [{ t: 'robar' }, { t: 'arco' }, { t: 'meteoro' }] },
    huracan: { nombre: 'Huracán', desde: 'SS', icono: 'fa-tornado', visual: 'tornado', detalle: 'Tornado 4 s y tumba 2 s a los rivales a menos de 4 m.',
        efectos: [{ t: 'super', poder: 'tornado', seg: 4 }, { t: 'tumbar', a: 4, seg: 2, empuje: 10 }] },
    descarga: { nombre: 'Descarga', desde: 'SS', icono: 'fa-bolt', visual: 'terremoto', detalle: 'Paraliza 2.5 s a todos los rivales de campo.',
        efectos: [{ t: 'malo', estado: 'paralisis', seg: 2.5, a: 'campo' }] },
    silencio_absoluto: { nombre: 'Silencio absoluto', desde: 'SS', icono: 'fa-volume-xmark', visual: 'humo', detalle: 'Silencia 5 s a todo el rival y le quita la furia.',
        efectos: [{ t: 'malo', estado: 'silencio', seg: 5, a: 'todos' }, { t: 'quitarFuria' }] },
    fortaleza: { nombre: 'Fortaleza', desde: 'SS', icono: 'fa-chess-rook', visual: 'muralla', detalle: 'Muralla 8 s, todo tu equipo invencible 3 s y tu portero atento.',
        efectos: [{ t: 'super', poder: 'muralla', seg: 8 }, { t: 'bueno', estado: 'invencible', seg: 3, a: 'equipo' }, { t: 'bueno', estado: 'atento', seg: 8, a: 'portero' }] },
    contragolpe_letal: { nombre: 'Contragolpe letal', desde: 'SS', icono: 'fa-forward-fast', visual: 'turbo', detalle: 'Roba el balón, aparece frente a la portería y queda con turbo 3 s.',
        efectos: [{ t: 'robar' }, { t: 'arco' }, { t: 'super', poder: 'turbo', seg: 3 }] },
    lluvia_meteoros: { nombre: 'Lluvia de meteoros', desde: 'SS', icono: 'fa-meteor', visual: 'meteoro', detalle: 'Tumba 2.5 s a todos los rivales de campo y, si trae el balón, meteoro.',
        efectos: [{ t: 'tumbar', a: 'campo', seg: 2.5, empuje: 3 }, { t: 'meteoro' }] },
    bendicion: { nombre: 'Bendición', desde: 'SS', icono: 'fa-hand-sparkles', visual: 'escudo', detalle: 'Quita los estados malos a tu equipo, le cura aguante y lo deja inmune 4 s.',
        efectos: [{ t: 'limpiar' }, { t: 'curar', n: 40 }, { t: 'bueno', estado: 'inmunidad', seg: 4, a: 'equipo' }] },
    sobrecarga: { nombre: 'Sobrecarga', desde: 'SS', icono: 'fa-battery-full', visual: 'turbo', detalle: 'Energía al máximo, +60 de furia a tus compañeros y todos acelerados 4 s.',
        efectos: [{ t: 'energia', n: 99 }, { t: 'furia', n: 60 }, { t: 'bueno', estado: 'acelerado', seg: 4, a: 'equipo' }] },
    // ---- SSS
    modo_dios: { nombre: 'Modo dios', desde: 'SSS', icono: 'fa-crown', visual: 'meteoro', detalle: 'Congela 3 s a todo el rival (portero incluido), toma el balón, aparece frente a la portería, tira meteoro y queda invencible.',
        efectos: [{ t: 'malo', estado: 'congelado', seg: 3, a: 'todos' }, { t: 'robar' }, { t: 'arco' }, { t: 'bueno', estado: 'invencible', seg: 4, a: 'yo' }, { t: 'meteoro' }] },
    agujero_negro: { nombre: 'Agujero negro', desde: 'SSS', icono: 'fa-circle-radiation', visual: 'terremoto', detalle: 'Tumba y silencia 5 s a todos los rivales, llena la energía de tu equipo y la furia de tus compañeros.',
        efectos: [{ t: 'tumbar', a: 'campo', seg: 2.5, empuje: 9 }, { t: 'malo', estado: 'silencio', seg: 5, a: 'todos' }, { t: 'quitarFuria' }, { t: 'energia', n: 99 }, { t: 'furia', n: 100 }, { t: 'robar' }] },
    era_glacial: { nombre: 'Era glacial', desde: 'SSS', icono: 'fa-icicles', visual: 'muralla', detalle: 'Congela 4 s a todo el rival y después quedan lentos 4 s.',
        efectos: [{ t: 'malo', estado: 'congelado', seg: 4, a: 'todos' }, { t: 'malo', estado: 'lentitud', seg: 8, a: 'todos' }] },
    tsunami: { nombre: 'Tsunami', desde: 'SSS', icono: 'fa-water', visual: 'coloso', detalle: 'Arrastra y tumba 3 s a todos los rivales de campo, se queda el balón y es coloso 6 s.',
        efectos: [{ t: 'tumbar', a: 'campo', seg: 3, empuje: 13 }, { t: 'robar' }, { t: 'super', poder: 'coloso', seg: 6 }] },
    rey_cancha: { nombre: 'Rey de la cancha', desde: 'SSS', icono: 'fa-chess-king', visual: 'escudo', detalle: 'Todo tu equipo invencible y acelerado 5 s, y energía al máximo.',
        efectos: [{ t: 'bueno', estado: 'invencible', seg: 5, a: 'equipo' }, { t: 'bueno', estado: 'acelerado', seg: 5, a: 'equipo' }, { t: 'energia', n: 99 }] },
    tiro_imparable: { nombre: 'Tiro imparable', desde: 'SSS', icono: 'fa-bullseye', visual: 'meteoro', detalle: 'Congela 3 s al portero rival, toma el balón, aparece frente a la portería y tira meteoro.',
        efectos: [{ t: 'malo', estado: 'congelado', seg: 3, a: 'portero' }, { t: 'robar' }, { t: 'arco' }, { t: 'meteoro' }] },
    caos: { nombre: 'Caos', desde: 'SSS', icono: 'fa-hurricane', visual: 'tornado', detalle: 'Mareo, silencio y lentitud 4 s a todo el rival, y tornado 3 s.',
        efectos: [{ t: 'malo', estado: 'mareo', seg: 4, a: 'todos' }, { t: 'malo', estado: 'silencio', seg: 4, a: 'todos' }, { t: 'malo', estado: 'lentitud', seg: 4, a: 'todos' }, { t: 'super', poder: 'tornado', seg: 3 }] },
    apocalipsis: { nombre: 'Apocalipsis', desde: 'SSS', icono: 'fa-house-crack', visual: 'terremoto', detalle: 'Tumba 3 s y paraliza 3 s a todo el rival; le quita la furia y la energía.',
        efectos: [{ t: 'tumbar', a: 'campo', seg: 3, empuje: 7 }, { t: 'malo', estado: 'paralisis', seg: 3, a: 'todos' }, { t: 'quitarFuria' }, { t: 'quitarEnergia' }, { t: 'robar' }] },
    infinito: { nombre: 'Infinito', desde: 'SSS', icono: 'fa-infinity', visual: 'escudo', detalle: 'Furia llena a tus compañeros, energía al máximo, sin estados malos y todo tu equipo inmune 6 s con escudo.',
        efectos: [{ t: 'limpiar' }, { t: 'curar', n: 100 }, { t: 'furia', n: 100 }, { t: 'energia', n: 99 }, { t: 'bueno', estado: 'inmunidad', seg: 6, a: 'equipo' }, { t: 'bueno', estado: 'escudo', a: 'equipo' }] },
    dios_futbol: { nombre: 'Dios del fútbol', desde: 'SSS', icono: 'fa-sun', visual: 'meteoro', detalle: 'Lo más roto: congela 4 s a todo el rival, toma el balón, aparece frente a la portería, tira meteoro, queda invencible 6 s y llena energía y furia de su equipo.',
        efectos: [{ t: 'malo', estado: 'congelado', seg: 4, a: 'todos' }, { t: 'quitarFuria' }, { t: 'robar' }, { t: 'arco' }, { t: 'bueno', estado: 'invencible', seg: 6, a: 'yo' }, { t: 'energia', n: 99 }, { t: 'furia', n: 100 }, { t: 'meteoro' }] },
};
export const LISTA_PODERES_MVP = Object.keys(PODERES_MVP);
const ORDEN = { SP: 0, SS: 1, SSS: 2 };

/** Poderes que puede llevar una categoría. */
export const poderesDe = (categoria) => LISTA_PODERES_MVP.filter(p => ORDEN[PODERES_MVP[p].desde] <= (ORDEN[categoria] ?? -1));

/** Poder que toca en el súper número `usados` (si tiene varios, los va turnando). */
export const poderEnTurno = (mvp, usados = 0) => (mvp?.poderes?.length ? mvp.poderes[usados % mvp.poderes.length] : null);

const ID_EVENTO = /^[a-z0-9]{3,24}$/;
export const DURACION_MAXIMA_EVENTO = 60 * 24 * 3600e3;

/**
 * Revisa un evento MVP del administrador: { id, nombre, jugador (id del catálogo), categoria, poderes,
 * inicio, fin }. Regresa { ok, evento } limpio o { ok: false, motivo }.
 */
export function validarEventoMvp(e, catalogoIds) {
    const mal = (motivo) => ({ ok: false, motivo });
    if (!e || typeof e !== 'object') return mal('Evento inválido');
    const id = String(e.id || '').toLowerCase();
    if (!ID_EVENTO.test(id)) return mal('El código del evento: 3 a 24 letras minúsculas o números');
    const nombre = String(e.nombre || '').trim().slice(0, 40);
    if (!nombre) return mal('Falta el nombre del evento');
    if (!catalogoIds.has(e.jugador)) return mal('Ese jugador no está en el catálogo de Cloudflare');
    if (!MVP[e.categoria]) return mal('Categoría MVP: SP, SS o SSS');
    const poderes = [...new Set(Array.isArray(e.poderes) ? e.poderes : [])];
    if (!poderes.length) return mal('Elige al menos un poder');
    if (poderes.length > MVP[e.categoria].maxPoderes) return mal(`${e.categoria} lleva máximo ${MVP[e.categoria].maxPoderes} poder(es)`);
    const permitidos = new Set(poderesDe(e.categoria));
    if (poderes.some(p => !permitidos.has(p))) return mal(`Algún poder no es para ${e.categoria}`);
    const inicio = Number(e.inicio), fin = Number(e.fin);
    if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin <= inicio) return mal('Las fechas no cuadran');
    if (fin - inicio > DURACION_MAXIMA_EVENTO) return mal('Un evento dura máximo 60 días');
    return { ok: true, evento: { id, nombre, jugador: e.jugador, categoria: e.categoria, poderes, inicio, fin } };
}

/** Jugador MVP del catálogo a partir del jugador original y su evento. */
export function jugadorMvp(base, evento) {
    return {
        ...base,
        id: `${PREFIJO_MVP}${evento.id}`,
        nombre: `${base.nombre} MVP`,
        baseId: base.id,
        mvp: { categoria: evento.categoria, poderes: evento.poderes, evento: evento.id, nombreEvento: evento.nombre, inicio: evento.inicio, fin: evento.fin },
    };
}

/** El MVP cuyo evento está corriendo ahora (el que empezó más recientemente), o null. */
export function mvpActivo(mvps = [], ahora) {
    return mvps.filter(m => m.mvp && m.mvp.inicio <= ahora && ahora < m.mvp.fin).sort((a, b) => b.mvp.inicio - a.mvp.inicio)[0] || null;
}

/** Mientras corre un evento MVP, esta parte de las cartas leyenda de los sobres son de su MVP (SP 40 %, SS 25 %, SSS 12 %). */
export const probMvpLeyenda = (categoria) => MVP[categoria]?.probLeyenda || 0;

/** Fragmentos para reclutar a un jugador (los MVP piden más). */
export const fragmentosParaReclutar = (base, normal = 10) => (base?.mvp ? MVP[base.mvp.categoria]?.reclutar || normal : normal);
