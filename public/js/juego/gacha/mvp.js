// Juego gacha: jugadores MVP de evento. El administrador (/juego/admin/) toma a un jugador existente y
// crea su versión MVP en categoría SP, SS o SSS con poderes especiales. Lo usan el juego (pantallas y
// motor) y el Worker (validar el /sync y armar el catálogo). Lógica pura (pruebas en scripts/gacha.test.mjs).
//
// Un MVP es otro jugador del catálogo con id `mvp-<evento>`: se consigue con fragmentos del evento (tienda
// de eventos y cartas leyenda de los sobres mientras dura), nace ya en su categoría y no asciende. Cuesta
// más entrenarlo, pero cada nivel le sube mucho más las estadísticas y su súper es un poder MVP.

/** Lo que cambia por categoría MVP. `porNivel`: cuánto suben sus estadísticas por nivel (normal 1 %). */
export const MVP = {
    SP: { porNivel: 0.02, costoEntrenar: 3, reclutar: 30, furia: 1.4, nivelMaximo: 90, maxPoderes: 1, color: '#f59e0b' },
    SS: { porNivel: 0.03, costoEntrenar: 5, reclutar: 60, furia: 1.8, nivelMaximo: 100, maxPoderes: 2, color: '#ef4444' },
    SSS: { porNivel: 0.04, costoEntrenar: 8, reclutar: 100, furia: 2.3, nivelMaximo: 110, maxPoderes: 3, color: '#a855f7' },
};
export const CATEGORIAS_MVP = Object.keys(MVP);
export const PREFIJO_MVP = 'mvp-';
export const esIdMvp = (id) => typeof id === 'string' && id.startsWith(PREFIJO_MVP);
export const datosMvp = (categoria) => MVP[categoria] || null;

/**
 * Poderes MVP, de menos a más rotos. `desde`: la categoría mínima que lo puede llevar. El motor
 * (motor.js → poderMvp) los arma juntando los súper que ya existen y los estados del gacha.
 */
export const PODERES_MVP = {
    remate_dorado: { nombre: 'Remate dorado', desde: 'SP', icono: 'fa-meteor', detalle: 'Con balón: meteoro con el portero aturdido. Sin balón: aparece junto al que lo trae y se lo roba.' },
    muro_mvp: { nombre: 'Muro MVP', desde: 'SP', icono: 'fa-dungeon', detalle: 'Muralla frente a tu portería y escudo a todo tu equipo.' },
    tormenta: { nombre: 'Tormenta', desde: 'SS', icono: 'fa-cloud-bolt', detalle: 'Tumba a todos los rivales de campo y los congela 2 s; se queda con el balón.' },
    relampago: { nombre: 'Relámpago', desde: 'SS', icono: 'fa-bolt-lightning', detalle: 'Roba el balón, aparece frente a la portería y tira un meteoro.' },
    modo_dios: { nombre: 'Modo dios', desde: 'SSS', icono: 'fa-crown', detalle: 'Congela 3 s a todo el rival (portero incluido), toma el balón, aparece frente a la portería, tira meteoro y queda invencible.' },
    agujero_negro: { nombre: 'Agujero negro', desde: 'SSS', icono: 'fa-circle-radiation', detalle: 'Tumba y silencia 5 s a todos los rivales, llena la energía de tu equipo y la furia de tus compañeros.' },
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

/** Mientras corre un evento MVP, esta parte de las cartas leyenda de los sobres son de su MVP. */
export const PROB_MVP_LEYENDA = 0.4;

/** Fragmentos para reclutar a un jugador (los MVP piden más). */
export const fragmentosParaReclutar = (base, normal = 10) => (base?.mvp ? MVP[base.mvp.categoria]?.reclutar || normal : normal);
