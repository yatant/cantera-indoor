// Juego gacha: guerra de recursos entre clubes (todos contra todos). Reglas puras: las usan el juego y el
// Worker (que es quien guarda el mapa y decide los ataques; pruebas en scripts/gacha-guerra.test.mjs).
//
//   - Un mapa de 100 posiciones, dividido en zonas (fortaleza, mina, banco, forja…). Cada posición produce
//     recursos CADA HORA para TODO el club que la tiene: cada miembro cobra lo producido por su club.
//   - Cada usuario manda hasta 2 equipos (su alineación A y su B) a ocupar posiciones. Si un equipo de tu club
//     ataca una posición de otro club, el más fuerte se queda con ella (empate: se queda el que defiende).
//     Las posiciones vacías las cuida una guarnición neutral que también hay que vencer.
//   - Estadísticas de guerra (asalto, muralla, botín, logística y fortaleza): se suben con insignias de
//     guerra y SOLO cuentan dentro de esta guerra (no cambian ningún otro partido).
//   - Temporada semanal: cada lunes el mapa se vacía y los 3 clubes con más puntos reciben premio.
import { poderJugador } from './reglas.js';

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
const LUNES_BASE = Date.UTC(2026, 0, 5);
const entero = (v) => (Number.isFinite(v) ? Math.floor(v) : 0);

export const GUERRA_RECURSOS = {
    posiciones: 100,
    horaMs: HORA,
    /** Ataques por día (más la estadística de logística). */
    ataquesDia: 6,
    /** Equipos por usuario en el mapa: alineación A y B. */
    equipos: ['A', 'B'],
    /** Minutos de escudo después de conquistar (más la estadística de fortaleza). */
    escudoMin: 20,
    /** Horas que se liquidan de golpe como máximo (si nadie entra en días). */
    horasMaxLiquidar: 7 * 24,
    /** Eventos que guarda el registro. */
    registroMax: 40,
    /** Insignias por conquistar y por aguantar un ataque. */
    insigniasCaptura: 20,
    insigniasDefensa: 10,
    /** Poder de la guarnición neutral (×factor de la zona). */
    guarnicionBase: 30000,
    /** Insignias extra la primera vez que conquistas una posición de cada zona en la temporada. */
    insigniasPrimeraZona: 30,
    /** Horas en que se avisa que te quitaron una posición. */
    horasAviso: 24,
};

/** Tienda de insignias: solo cosas de la guerra. `porDia` = compras máximas por día. */
export const TIENDA_GUERRA = {
    ataque: { nombre: 'Ataque extra', icono: 'fa-bolt', costo: 60, porDia: 2, texto: '+1 ataque hoy' },
    escudo: { nombre: 'Escudo extra', icono: 'fa-shield', costo: 40, porDia: 3, texto: '+30 min de escudo en una posición de tu equipo', minutos: 30 },
};

/** Zonas del mapa: de la 1 (la más rica y difícil) a la 100. `produce` es por hora; `insignias` por hora al que la ocupa. */
export const ZONAS = [
    { id: 'fortaleza', nombre: 'Fortaleza', icono: 'fa-chess-rook', desde: 1, hasta: 5, produce: { diamantes: 25, monedas: 3000 }, insignias: 6, puntos: 10, guarnicion: 4 },
    { id: 'mina', nombre: 'Mina de diamantes', icono: 'fa-gem', desde: 6, hasta: 20, produce: { diamantes: 8 }, insignias: 4, puntos: 6, guarnicion: 2.5 },
    { id: 'banco', nombre: 'Banco', icono: 'fa-building-columns', desde: 21, hasta: 40, produce: { monedas: 1500 }, insignias: 3, puntos: 4, guarnicion: 1.8 },
    { id: 'forja', nombre: 'Forja', icono: 'fa-hammer', desde: 41, hasta: 55, produce: { diamantesArtefacto: 6 }, insignias: 3, puntos: 4, guarnicion: 1.5 },
    { id: 'santuario', nombre: 'Santuario', icono: 'fa-dharmachakra', desde: 56, hasta: 70, produce: { materialPotencial: 5 }, insignias: 2, puntos: 3, guarnicion: 1.3 },
    { id: 'biblioteca', nombre: 'Biblioteca', icono: 'fa-book', desde: 71, hasta: 85, produce: { libroHabilidad: 2, materialAscenso: 2 }, insignias: 2, puntos: 2, guarnicion: 1.1 },
    { id: 'campamento', nombre: 'Campamento', icono: 'fa-campground', desde: 86, hasta: 100, produce: { tokensGuerra: 6, monedas: 600 }, insignias: 1, puntos: 1, guarnicion: 0.8 },
];
/** Zona de la posición k (1..100). */
export const zonaDe = (k) => ZONAS.find(z => k >= z.desde && k <= z.hasta) || ZONAS[ZONAS.length - 1];
/** Poder de la guarnición neutral de una posición vacía. */
export const poderGuarnicion = (k) => Math.round(GUERRA_RECURSOS.guarnicionBase * zonaDe(k).guarnicion * (1 + (zonaDe(k).hasta - k) * 0.02));

/** Lo máximo que un miembro cobra por día de cada recurso (lo revisa el Worker: lo cobrado llega como regalo). */
export const TOPE_COBRO_DIA = {
    diamantes: 800, monedas: 120000, diamantesArtefacto: 300, materialPotencial: 200, libroHabilidad: 80, materialAscenso: 80, tokensGuerra: 300,
};

/** Premio de la temporada a cada miembro de los 3 mejores clubes (llega al buzón). */
export const PREMIO_TEMPORADA = [
    { diamantes: 3000, monedas: 200000 },
    { diamantes: 2000, monedas: 120000 },
    { diamantes: 1000, monedas: 60000 },
];

// ---------------------------------------------------------------- Estadísticas de guerra

/** Solo cuentan en la guerra de recursos. `por` es lo que da cada nivel. */
export const STATS_GUERRA = {
    asalto: { nombre: 'Asalto', icono: 'fa-burst', max: 20, por: 0.03, texto: (n) => `+${Math.round(n * 3)} % de poder al atacar` },
    muralla: { nombre: 'Muralla', icono: 'fa-shield-halved', max: 20, por: 0.03, texto: (n) => `+${Math.round(n * 3)} % de poder al defender` },
    botin: { nombre: 'Botín', icono: 'fa-sack-dollar', max: 10, por: 0.05, texto: (n) => `+${Math.round(n * 5)} % de lo que cobras` },
    logistica: { nombre: 'Logística', icono: 'fa-truck-fast', max: 5, por: 1, texto: (n) => `+${n} ${n === 1 ? 'ataque' : 'ataques'} al día` },
    fortaleza: { nombre: 'Fortaleza', icono: 'fa-hourglass-half', max: 10, por: 5, texto: (n) => `+${n * 5} min de escudo al conquistar` },
};
export const LISTA_STATS_GUERRA = Object.keys(STATS_GUERRA);
/** Insignias para pasar del nivel n al n+1. */
export const costoStatGuerra = (n) => Math.round(30 * 1.25 ** Math.max(0, entero(n)));
const statsVacias = () => Object.fromEntries(LISTA_STATS_GUERRA.map(k => [k, 0]));
export const nivelStat = (j, k) => Math.max(0, Math.min(STATS_GUERRA[k].max, entero(j?.stats?.[k])));
export const factorAtaque = (j) => 1 + nivelStat(j, 'asalto') * STATS_GUERRA.asalto.por;
export const factorDefensa = (j) => 1 + nivelStat(j, 'muralla') * STATS_GUERRA.muralla.por;
export const factorBotin = (j) => 1 + nivelStat(j, 'botin') * STATS_GUERRA.botin.por;
export const ataquesMax = (j) => GUERRA_RECURSOS.ataquesDia + nivelStat(j, 'logistica');
export const escudoMs = (j) => (GUERRA_RECURSOS.escudoMin + nivelStat(j, 'fortaleza') * STATS_GUERRA.fortaleza.por) * 60000;

// ---------------------------------------------------------------- Tiempo

export const temporadaDe = (ms) => Math.floor((ms - LUNES_BASE) / (7 * DIA));
export const horaDe = (ms) => Math.floor(ms / HORA);
export const diaDeGuerra = (ms) => new Date(ms).toISOString().slice(0, 10);
/** Milisegundos para la siguiente hora (cuando vuelve a producir). */
export const msParaHora = (ms) => HORA - (ms % HORA);
/** Milisegundos para que termine la temporada (lunes 00:00 UTC). */
export const msParaTemporada = (ms) => LUNES_BASE + (temporadaDe(ms) + 1) * 7 * DIA - ms;

// ---------------------------------------------------------------- Poder de un equipo

/**
 * Poder de la alineación A o B de un perfil público: la suma del poder de cada jugador (como en su carta)
 * con la media del catálogo. `mediaDe(id)` → media o null si no está en el catálogo.
 */
export function poderEquipo(perfil, cual, mediaDe) {
    const lista = cual === 'B' ? perfil?.alineacionB : perfil?.alineacion;
    return (lista || []).reduce((t, j) => {
        const m = j?.id ? mediaDe(j.id) : null;
        return m == null ? t : t + poderJugador(m, { categoria: j.categoria || 'C', nivel: Math.max(1, entero(j.nivel) || 1), estrellas: j.estrellas || 1, mvp: j.mvp });
    }, 0);
}

// ---------------------------------------------------------------- Estado

/** Estado vacío de una temporada. */
export function guerraNueva(ahora) {
    return { temporada: temporadaDe(ahora), hora: horaDe(ahora), posiciones: Array(GUERRA_RECURSOS.posiciones).fill(null), clubes: {}, jugadores: {}, registro: [] };
}

/**
 * Estado listo para usar en `ahora`: si la temporada cambió, regresa uno nuevo y `cierre` con los clubes
 * ordenados por puntos de la temporada que terminó (para repartir premios). Las estadísticas de guerra y las
 * insignias de cada jugador se conservan entre temporadas.
 */
export function guerraVigente(guardado, ahora) {
    if (!guardado || !Array.isArray(guardado.posiciones)) return { estado: guerraNueva(ahora), cierre: null };
    if (guardado.temporada === temporadaDe(ahora)) return { estado: guardado, cierre: null };
    const cerrado = liquidar(guardado, LUNES_BASE + (guardado.temporada + 1) * 7 * DIA);
    const cierre = rankingClubes(cerrado);
    const nueva = guerraNueva(ahora);
    for (const [uid, j] of Object.entries(cerrado.jugadores || {})) {
        nueva.jugadores[uid] = { club: null, stats: { ...statsVacias(), ...j.stats }, insignias: entero(j.insignias), totales: j.totales || {} };
    }
    return { estado: nueva, cierre: { temporada: guardado.temporada, clubes: cierre } };
}

/**
 * Suma la producción de las horas completas desde la última liquidación: cada posición ocupada da su
 * producción a su club (en `clubes[id].acum`, para todos los miembros), puntos al club e insignias a quien
 * la ocupa. Se llama antes de cualquier cambio, así quien tenía la posición en cada hora es quien cobra.
 */
export function liquidar(estado, ahora) {
    const h = horaDe(ahora);
    const horas = Math.max(0, Math.min(GUERRA_RECURSOS.horasMaxLiquidar, h - entero(estado.hora)));
    if (!horas) return { ...estado, hora: Math.max(entero(estado.hora), h) };
    const clubes = { ...estado.clubes }, jugadores = { ...estado.jugadores };
    estado.posiciones.forEach((p, i) => {
        if (!p) return;
        const z = zonaDe(i + 1);
        const c = { ...(clubes[p.club] || { nombre: p.nombreClub, acum: {}, puntos: 0 }) };
        c.acum = { ...c.acum };
        for (const [r, v] of Object.entries(z.produce)) c.acum[r] = (c.acum[r] || 0) + v * horas;
        c.puntos = (c.puntos || 0) + z.puntos * horas;
        clubes[p.club] = c;
        const j = { ...(jugadores[p.uid] || jugadorNuevo(p.club, {})) };
        j.insignias = entero(j.insignias) + z.insignias * horas;
        j.totales = { ...j.totales, horas: entero(j.totales?.horas) + horas };
        jugadores[p.uid] = j;
    });
    return { ...estado, hora: h, clubes, jugadores };
}

function jugadorNuevo(club, acum) {
    return { club, visto: { ...acum }, stats: statsVacias(), insignias: 0, ataques: { dia: null, n: 0 }, cobroDia: { dia: null }, totales: {} };
}

/**
 * Asegura el registro del jugador en su club. Si es nuevo en el club (o cambió de club), lo que el club
 * produjo antes no le toca: `visto` arranca en lo acumulado ahora. Guarda el nombre del club.
 */
export function conJugador(estado, uid, club, nombreClub) {
    const clubes = { ...estado.clubes };
    clubes[club] = { acum: {}, puntos: 0, ...clubes[club], nombre: nombreClub || clubes[club]?.nombre || club };
    const previo = estado.jugadores[uid];
    const j = previo && previo.club === club ? previo
        : { ...jugadorNuevo(club, clubes[club].acum), stats: { ...statsVacias(), ...previo?.stats }, insignias: entero(previo?.insignias), totales: previo?.totales || {} };
    return { ...estado, clubes, jugadores: { ...estado.jugadores, [uid]: j } };
}

/** Quita del mapa los equipos de un usuario (al salir de su club). */
export function quitarJugador(estado, uid) {
    const posiciones = estado.posiciones.map(p => (p?.uid === uid ? null : p));
    const j = estado.jugadores[uid];
    return { ...estado, posiciones, jugadores: j ? { ...estado.jugadores, [uid]: { ...j, club: null } } : estado.jugadores };
}

/** Posición (1..100) que ocupa el equipo `cual` de un usuario, o 0. */
export const posicionDeEquipo = (estado, uid, cual) => estado.posiciones.findIndex(p => p?.uid === uid && p.cual === cual) + 1;

/** Ataques que le quedan hoy. */
export function ataquesQuedan(estado, uid, ahora) {
    const j = estado.jugadores[uid];
    const usados = j?.ataques?.dia === diaDeGuerra(ahora) ? entero(j.ataques.n) : 0;
    return Math.max(0, ataquesHoy(j, ahora) - usados);
}
/** Ataques del día: los de siempre, la logística y los comprados hoy en la tienda de insignias. */
export const ataquesHoy = (j, ahora) => ataquesMax(j) + comprasHoy(j, 'ataque', ahora);
/** Compras de un artículo de la tienda de insignias hoy. */
export const comprasHoy = (j, art, ahora) => (j?.tienda?.dia === diaDeGuerra(ahora) ? entero(j.tienda[art]) : 0);

/** Poder con el que defiende la posición k (su equipo × muralla del dueño, o la guarnición). */
export function defensaDe(estado, k) {
    const p = estado.posiciones[k - 1];
    return p ? Math.round(p.poder * factorDefensa(estado.jugadores[p.uid])) : poderGuarnicion(k);
}

/**
 * Ataque: el equipo `cual` del usuario (con poder `poder`, ya calculado por el Worker con su perfil y el
 * catálogo) ataca la posición k. Gana el más fuerte (con asalto y muralla); en empate se queda el que defiende.
 * Regresa { ok, motivo } o { ok: true, estado, gano, ataque, defensa, antes }.
 */
export function atacar(estado, { uid, nombre, club, nombreClub, cual, poder, posicion: k, ahora }) {
    const no = (motivo) => ({ ok: false, motivo });
    if (!club) return no('Necesitas estar en un club');
    if (!Number.isInteger(k) || k < 1 || k > GUERRA_RECURSOS.posiciones) return no('Posición inválida');
    if (!GUERRA_RECURSOS.equipos.includes(cual)) return no('Equipo inválido');
    if (!(poder > 0)) return no(`Tu equipo ${cual} no está en la nube: arma tu alineación y guarda en la nube`);
    let e = conJugador(liquidar(estado, ahora), uid, club, nombreClub);
    const p = e.posiciones[k - 1];
    if (p && p.club === club) return no('Esa posición ya es de tu club');
    if (p && p.escudo > ahora) return no(`Tiene escudo ${Math.ceil((p.escudo - ahora) / 60000)} min más`);
    if (ataquesQuedan(e, uid, ahora) <= 0) return no('Ya usaste tus ataques de hoy');
    const yo = e.jugadores[uid];
    const ataque = Math.round(poder * factorAtaque(yo));
    const defensa = defensaDe(e, k);
    const gano = ataque > defensa;
    const dia = diaDeGuerra(ahora);
    const n = (yo.ataques?.dia === dia ? entero(yo.ataques.n) : 0) + 1;
    const jugadores = { ...e.jugadores };
    const tot = (j, campo) => ({ ...j.totales, [campo]: entero(j.totales?.[campo]) + 1 });
    jugadores[uid] = { ...yo, ataques: { dia, n } };
    const posiciones = [...e.posiciones];
    if (gano) {
        // El equipo deja la posición que tenía antes (solo puede estar en una)
        const vieja = posicionDeEquipo(e, uid, cual);
        if (vieja) posiciones[vieja - 1] = null;
        posiciones[k - 1] = { club, nombreClub: e.clubes[club].nombre, uid, nombre: String(nombre || 'Jugador').slice(0, 20), cual, poder: Math.round(poder), desde: ahora, escudo: ahora + escudoMs(yo) };
        // Primera conquista de esta zona en la temporada: insignias extra
        const zona = zonaDe(k).id, primera = !(yo.zonas || []).includes(zona);
        jugadores[uid] = { ...jugadores[uid], insignias: entero(yo.insignias) + GUERRA_RECURSOS.insigniasCaptura + (primera ? GUERRA_RECURSOS.insigniasPrimeraZona : 0), totales: tot(yo, 'capturas'), zonas: primera ? [...(yo.zonas || []), zona] : yo.zonas || [] };
        if (p) jugadores[p.uid] = { ...jugadores[p.uid], totales: tot(jugadores[p.uid] || {}, 'perdidas') };
    } else {
        jugadores[uid] = { ...jugadores[uid], totales: tot(yo, 'derrotas') };
        if (p) jugadores[p.uid] = { ...jugadores[p.uid], insignias: entero(jugadores[p.uid]?.insignias) + GUERRA_RECURSOS.insigniasDefensa, totales: tot(jugadores[p.uid] || {}, 'defensas') };
    }
    const evento = { t: ahora, k, gano, atacante: { uid, nombre: String(nombre || 'Jugador').slice(0, 20), club: e.clubes[club].nombre }, defensor: p ? { uid: p.uid, nombre: p.nombre, club: p.nombreClub } : null, ataque, defensa };
    e = { ...e, posiciones, jugadores, registro: [evento, ...(e.registro || [])].slice(0, GUERRA_RECURSOS.registroMax) };
    const primeraZona = gano && !(yo.zonas || []).includes(zonaDe(k).id);
    return { ok: true, estado: e, gano, ataque, defensa, primeraZona, antes: p ? { nombre: p.nombre, club: p.nombreClub } : null };
}

/**
 * Reforzar: mueve tu equipo `cual` a una posición de tu club que defiende un equipo más débil que el tuyo
 * (el de tu compañero sale del mapa y la posición conserva su escudo). No gasta ataques.
 */
export function reforzar(estado, { uid, nombre, club, nombreClub, cual, poder, posicion: k, ahora }) {
    const no = (motivo) => ({ ok: false, motivo });
    if (!club) return no('Necesitas estar en un club');
    if (!Number.isInteger(k) || k < 1 || k > GUERRA_RECURSOS.posiciones) return no('Posición inválida');
    if (!GUERRA_RECURSOS.equipos.includes(cual)) return no('Equipo inválido');
    if (!(poder > 0)) return no(`Tu equipo ${cual} no está en la nube`);
    let e = conJugador(liquidar(estado, ahora), uid, club, nombreClub);
    const p = e.posiciones[k - 1];
    if (!p || p.club !== club) return no('Solo puedes reforzar posiciones de tu club');
    if (p.uid === uid && p.cual === cual) return no('Tu equipo ya está ahí');
    if (Math.round(poder) <= p.poder) return no('Tu equipo no es más fuerte que el que la defiende');
    const posiciones = [...e.posiciones];
    const vieja = posicionDeEquipo(e, uid, cual);
    if (vieja) posiciones[vieja - 1] = null;
    posiciones[k - 1] = { ...p, uid, nombre: String(nombre || 'Jugador').slice(0, 20), cual, poder: Math.round(poder), desde: ahora };
    return { ok: true, estado: { ...e, posiciones }, dejo: vieja || 0 };
}

/** Compra en la tienda de insignias (`posicion` para el escudo: una posición de tu equipo). */
export function comprarGuerra(estado, uid, articulo, { posicion: k, ahora }) {
    const a = TIENDA_GUERRA[articulo];
    if (!a) return { ok: false, motivo: 'Artículo inválido' };
    const j = estado.jugadores[uid];
    if (!j?.club) return { ok: false, motivo: 'Necesitas estar en un club' };
    if (comprasHoy(j, articulo, ahora) >= a.porDia) return { ok: false, motivo: `Máximo ${a.porDia} al día` };
    if (entero(j.insignias) < a.costo) return { ok: false, motivo: `Te faltan ${a.costo - entero(j.insignias)} insignias` };
    const posiciones = [...estado.posiciones];
    if (articulo === 'escudo') {
        const p = posiciones[(k || 0) - 1];
        if (!p || p.uid !== uid) return { ok: false, motivo: 'Elige una posición que defienda tu equipo' };
        posiciones[k - 1] = { ...p, escudo: Math.max(p.escudo, ahora) + a.minutos * 60000 };
    }
    const dia = diaDeGuerra(ahora);
    const tienda = j.tienda?.dia === dia ? { ...j.tienda } : { dia };
    tienda[articulo] = entero(tienda[articulo]) + 1;
    return { ok: true, estado: { ...estado, posiciones, jugadores: { ...estado.jugadores, [uid]: { ...j, insignias: entero(j.insignias) - a.costo, tienda } } } };
}

/** Posiciones que te quitaron en las últimas horas (y siguen siendo de otro club): [{ k, por, club, t }]. */
export function quitadasRecientes(estado, uid, ahora) {
    const vistas = new Set();
    return (estado.registro || [])
        .filter(e => e.gano && e.defensor?.uid === uid && ahora - e.t < GUERRA_RECURSOS.horasAviso * 3600000)
        .filter(e => { if (vistas.has(e.k)) return false; vistas.add(e.k); return estado.posiciones[e.k - 1]?.uid !== uid; })
        .map(e => ({ k: e.k, por: e.atacante.nombre, club: e.atacante.club, t: e.t }));
}

/** Lo que el club produjo para el usuario y no ha cobrado (sin botín ni topes): { recurso: cantidad }. */
export function pendienteCrudo(estado, uid) {
    const j = estado.jugadores[uid];
    const c = j?.club ? estado.clubes[j.club] : null;
    if (!c) return {};
    const r = {};
    for (const [k, v] of Object.entries(c.acum || {})) { const d = entero(v - entero(j.visto?.[k])); if (d > 0) r[k] = d; }
    return r;
}

/**
 * Cobro: lo pendiente × botín, sin pasar del tope por día de cada recurso. Lo que no cabe hoy se queda
 * pendiente para mañana. Regresa { estado, recursos } (recursos vacío si no hay nada que cobrar).
 */
export function cobrar(estado, uid, ahora) {
    const e = liquidar(estado, ahora);
    const j = e.jugadores[uid];
    if (!j?.club) return { estado: e, recursos: {} };
    const dia = diaDeGuerra(ahora);
    const hoy = j.cobroDia?.dia === dia ? j.cobroDia : { dia };
    const f = factorBotin(j);
    const crudo = pendienteCrudo(e, uid);
    const recursos = {}, visto = { ...j.visto }, cobroDia = { ...hoy }, totales = { ...j.totales };
    for (const [k, v] of Object.entries(crudo)) {
        const cabe = Math.max(0, (TOPE_COBRO_DIA[k] ?? 0) - entero(hoy[k]));
        const dar = Math.min(cabe, Math.floor(v * f));
        if (dar <= 0) continue;
        const usado = Math.min(v, Math.ceil(dar / f));
        recursos[k] = dar;
        visto[k] = entero(visto[k]) + usado;
        cobroDia[k] = entero(cobroDia[k]) + dar;
        totales[`cobrado_${k}`] = entero(totales[`cobrado_${k}`]) + dar;
    }
    return { estado: { ...e, jugadores: { ...e.jugadores, [uid]: { ...j, visto, cobroDia, totales } } }, recursos };
}

/** Sube una estadística de guerra con insignias. { ok, motivo } o { ok: true, estado }. */
export function mejorarStatGuerra(estado, uid, stat) {
    const s = STATS_GUERRA[stat];
    if (!s) return { ok: false, motivo: 'Estadística inválida' };
    const j = estado.jugadores[uid];
    if (!j) return { ok: false, motivo: 'Todavía no juegas la guerra' };
    const n = nivelStat(j, stat);
    if (n >= s.max) return { ok: false, motivo: 'Ya está al máximo' };
    const costo = costoStatGuerra(n);
    if (entero(j.insignias) < costo) return { ok: false, motivo: `Te faltan ${costo - entero(j.insignias)} insignias` };
    return { ok: true, estado: { ...estado, jugadores: { ...estado.jugadores, [uid]: { ...j, insignias: entero(j.insignias) - costo, stats: { ...statsVacias(), ...j.stats, [stat]: n + 1 } } } } };
}

/** Producción por hora de un club con las posiciones que tiene ahora: { recurso: por hora }. */
export function produccionClub(estado, club) {
    const r = {};
    estado.posiciones.forEach((p, i) => {
        if (p?.club !== club) return;
        for (const [k, v] of Object.entries(zonaDe(i + 1).produce)) r[k] = (r[k] || 0) + v;
    });
    return r;
}

/** Clubes de la temporada por puntos (y posiciones): [{ id, nombre, puntos, posiciones }]. */
export function rankingClubes(estado) {
    const cuenta = {};
    for (const p of estado.posiciones) if (p) cuenta[p.club] = (cuenta[p.club] || 0) + 1;
    return Object.entries(estado.clubes || {})
        .map(([id, c]) => ({ id, nombre: c.nombre || id, puntos: entero(c.puntos), posiciones: cuenta[id] || 0 }))
        .filter(c => c.puntos > 0 || c.posiciones > 0)
        .sort((a, b) => b.puntos - a.puntos || b.posiciones - a.posiciones || a.id.localeCompare(b.id));
}

/**
 * Lo que ve un usuario (respuesta de GET /guerra-recursos): el mapa, su club, sus estadísticas, lo que
 * puede cobrar y el ranking. `misPoderes` = { A, B } con el poder de sus dos equipos.
 */
export function vistaGuerra(estado, uid, ahora, misPoderes = {}) {
    const j = estado.jugadores[uid] || null;
    const club = j?.club || null;
    return {
        temporada: estado.temporada, msHora: msParaHora(ahora), msTemporada: msParaTemporada(ahora),
        posiciones: estado.posiciones.map((p, i) => (p
            ? { k: i + 1, club: p.club, nombreClub: p.nombreClub, nombre: p.nombre, cual: p.cual, defensa: defensaDe(estado, i + 1), escudo: Math.max(0, p.escudo - ahora), mia: p.uid === uid, miClub: !!club && p.club === club }
            : { k: i + 1, club: null, defensa: poderGuarnicion(i + 1) })),
        club: club ? { id: club, nombre: estado.clubes[club]?.nombre || club, produccion: produccionClub(estado, club) } : null,
        yo: j ? {
            stats: { ...statsVacias(), ...j.stats }, insignias: entero(j.insignias), ataques: ataquesQuedan(estado, uid, ahora), ataquesMax: ataquesHoy(j, ahora),
            quitadas: quitadasRecientes(estado, uid, ahora), zonas: j.zonas || [], tienda: Object.fromEntries(Object.keys(TIENDA_GUERRA).map(k => [k, comprasHoy(j, k, ahora)])),
            pendiente: pendienteCrudo(estado, uid), botin: factorBotin(j), totales: j.totales || {},
            equipos: Object.fromEntries(GUERRA_RECURSOS.equipos.map(c => [c, { poder: Math.round(misPoderes[c] || 0), ataque: Math.round((misPoderes[c] || 0) * factorAtaque(j)), posicion: posicionDeEquipo(estado, uid, c) }])),
        } : { stats: statsVacias(), insignias: 0, ataques: GUERRA_RECURSOS.ataquesDia, ataquesMax: GUERRA_RECURSOS.ataquesDia, pendiente: {}, botin: 1, totales: {}, quitadas: [], zonas: [], tienda: {},
            equipos: Object.fromEntries(GUERRA_RECURSOS.equipos.map(c => [c, { poder: Math.round(misPoderes[c] || 0), ataque: Math.round(misPoderes[c] || 0), posicion: 0 }])) },
        ranking: rankingClubes(estado).slice(0, 20),
        registro: (estado.registro || []).slice(0, 20),
    };
}
