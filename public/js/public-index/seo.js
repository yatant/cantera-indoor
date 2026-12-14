// SEO de la web pública: título, descripción y dirección canónica según lo que se ve.
// Google ejecuta el JavaScript de la página, así que cada sección y cada ficha de jugador
// queda con su propio título y su propia dirección canónica.
// Solo existe en la web: no tiene espejo en la app Android (no cambia nada visible).

export const SITIO = 'https://cantera-indoor.web.app';
export const NOMBRE = 'Cantera Indoor';

const DESCRIPCION = 'Partidos de la semana, resultados, tablas, goleadores y estadísticas de los torneos de fútbol de Cantera Indoor en Hidalgo del Parral, Chihuahua.';

/**
 * Título, descripción y URL canónica de la vista actual.
 * @param {object} v
 * @param {'partidos'|'torneos'|'jugadores'|'salon'|'actividad'|'renta'} v.seccion
 * @param {{ nombre?: string } | null} [v.torneo]  torneo elegido en Torneos
 * @param {{ id: string, nombre?: string, goles?: number, partidos?: number } | null} [v.jugador]  ficha abierta
 * @param {{ local?: string, visitor?: string } | null} [v.partido]  partido abierto
 * @param {{ torneoId: string, equipo: string, torneo?: string, posicion?: number, total?: number } | null} [v.equipo]  página de un equipo
 * @param {{ a: { id: string, nombre?: string }, b: { id: string, nombre?: string } } | null} [v.comparacion]  dos jugadores lado a lado
 * @param {{ torneoId: string, nombre?: string, campeon?: string | null } | null} [v.torneoPagina]  página de un torneo (/torneo/{id})
 */
export function metaDeVista({ seccion = 'partidos', torneo = null, jugador = null, partido = null, equipo = null, comparacion = null, torneoPagina = null } = {}) {
    if (comparacion?.a?.id && comparacion?.b?.id) {
        const a = (comparacion.a.nombre || '').trim() || 'Jugador', b = (comparacion.b.nombre || '').trim() || 'Jugador';
        return {
            titulo: `${a} vs ${b} · Jugadores · ${NOMBRE}`,
            descripcion: `Compara a ${a} y ${b}: goles, partidos, títulos, MVP y sus partidos frente a frente en Cantera Indoor.`,
            canonica: `${SITIO}/jugador/${encodeURIComponent(comparacion.a.id)}/vs/${encodeURIComponent(comparacion.b.id)}`,
        };
    }
    if (equipo?.torneoId && equipo?.equipo) {
        const lugar = equipo.posicion ? `, ${equipo.posicion}º de ${equipo.total} en la tabla` : '';
        return {
            titulo: `${equipo.equipo} · ${equipo.torneo || 'Torneos'} · ${NOMBRE}`,
            descripcion: `${equipo.equipo} en ${equipo.torneo || 'Cantera Indoor'}${lugar}: plantilla, goleadores, resultados y próximos partidos.`,
            canonica: `${SITIO}/equipo/${encodeURIComponent(equipo.torneoId)}/${encodeURIComponent(equipo.equipo)}`,
        };
    }
    if (torneoPagina?.torneoId) {
        const nombre = (torneoPagina.nombre || '').trim() || 'Torneo';
        return {
            titulo: `${nombre} · Torneos · ${NOMBRE}`,
            descripcion: `${torneoPagina.campeon ? `${torneoPagina.campeon}, campeón de ${nombre}. ` : ''}Tabla final, goleadores y cifras del torneo ${nombre} en Cantera Indoor.`,
            canonica: `${SITIO}/torneo/${encodeURIComponent(torneoPagina.torneoId)}`,
        };
    }
    if (jugador?.id) {
        const nombre = (jugador.nombre || '').trim() || 'Jugador';
        const partes = [];
        if (jugador.partidos) partes.push(`${jugador.partidos} ${jugador.partidos === 1 ? 'partido' : 'partidos'}`);
        if (jugador.goles) partes.push(`${jugador.goles} ${jugador.goles === 1 ? 'gol' : 'goles'}`);
        return {
            titulo: `${nombre} · Jugadores · ${NOMBRE}`,
            descripcion: `Estadísticas de ${nombre} en Cantera Indoor${partes.length ? ': ' + partes.join(', ') : ''}, historial por torneo y partidos jugados.`,
            canonica: `${SITIO}/jugador/${encodeURIComponent(jugador.id)}`,
        };
    }
    if (partido?.local && partido?.visitor) {
        return {
            titulo: `${partido.local} vs ${partido.visitor} · ${NOMBRE}`,
            descripcion: `Resultado, goles y plantillas de ${partido.local} contra ${partido.visitor} en Cantera Indoor.`,
            canonica: `${SITIO}/`,
        };
    }
    if (seccion === 'torneos') {
        return {
            titulo: torneo?.nombre ? `${torneo.nombre} · Torneos · ${NOMBRE}` : `Torneos: tablas y goleadores · ${NOMBRE}`,
            descripcion: torneo?.nombre
                ? `Tabla de posiciones, goleadores, liguilla y resultados del torneo ${torneo.nombre} en Cantera Indoor.`
                : 'Tablas de posiciones, goleadores, liguillas y últimos resultados de los torneos de fútbol de Cantera Indoor.',
            canonica: `${SITIO}/torneos`,
        };
    }
    if (seccion === 'salon') {
        return {
            titulo: `Salón de la fama: campeones y récords · ${NOMBRE}`,
            descripcion: 'Campeones de cada torneo, equipos con más títulos y récords de todos los tiempos de los torneos de fútbol de Cantera Indoor.',
            canonica: `${SITIO}/salon`,
        };
    }
    if (seccion === 'actividad') {
        return {
            titulo: `Actividad: resultados y novedades · ${NOMBRE}`,
            descripcion: 'Últimos resultados de todas las canchas, partidos destacados, hat-tricks, rachas y novedades de los torneos de Cantera Indoor.',
            canonica: `${SITIO}/actividad`,
        };
    }
    if (seccion === 'renta') {
        return {
            titulo: `Renta tu cancha · ${NOMBRE}`,
            descripcion: 'Horarios de la semana para rentar cancha de fútbol rápido, minifútbol 6 vs 6 o fútbol 7 en Cantera Indoor, Hidalgo del Parral.',
            canonica: `${SITIO}/renta`,
        };
    }
    if (seccion === 'jugadores') {
        return {
            titulo: `Jugadores: líderes y estadísticas · ${NOMBRE}`,
            descripcion: 'Goleadores, líderes y estadísticas de todos los jugadores de los torneos de Cantera Indoor.',
            canonica: `${SITIO}/jugadores`,
        };
    }
    return {
        titulo: `${NOMBRE} · Partidos, resultados y tablas de fútbol`,
        descripcion: DESCRIPCION,
        canonica: `${SITIO}/`,
    };
}

/** Escribe en el <head> lo que da metaDeVista (title, description, canonical y Open Graph). */
export function aplicarMeta(doc, { titulo, descripcion, canonica }) {
    doc.title = titulo;
    const poner = (selector, atributo, valor) => {
        const el = doc.head.querySelector(selector);
        if (el) el.setAttribute(atributo, valor);
    };
    poner('meta[name="description"]', 'content', descripcion);
    poner('link[rel="canonical"]', 'href', canonica);
    poner('meta[property="og:title"]', 'content', titulo);
    poner('meta[property="og:description"]', 'content', descripcion);
    poner('meta[property="og:url"]', 'content', canonica);
    poner('meta[name="twitter:title"]', 'content', titulo);
    poner('meta[name="twitter:description"]', 'content', descripcion);
}
