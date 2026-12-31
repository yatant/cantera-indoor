/**
 * Piezas visuales de la web pública (portada, tarjetas de partido, tabla y ficha): funciones puras
 * sin Firestore ni DOM. Solo existen en la web pública: no tienen espejo en la app Android.
 * Pruebas: scripts/portada.test.mjs.
 */
import { DIAS, normalizar } from './utils.js';
import { esCorto, tipoDe } from './torneo-corto.js';
import { procesarEstadisticas } from './stats-engine.js';

/** Colores para los equipos (no hay escudos guardados: cada equipo toma uno fijo de su nombre). */
export const PALETA_EQUIPOS = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2', '#db2777', '#65a30d',
    '#ea580c', '#4f46e5', '#0d9488', '#c026d3', '#ca8a04', '#dc2626', '#0284c7', '#9333ea'];

/** Color fijo de un equipo, sale de su nombre (sin importar acentos ni mayúsculas). */
export function colorEquipo(nombre) {
    const n = normalizar(nombre);
    if (!n) return '#737373';
    let h = 2166136261;
    for (const c of n) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return PALETA_EQUIPOS[(h >>> 0) % PALETA_EQUIPOS.length];
}

/** Fecha y hora de un partido de la jornada (`dia` de DIAS, `hora` "HH:MM") en la semana de [fechas]. */
export function fechaDePartido(p, fechas) {
    const f = fechas?.[p?.dia];
    const [h, m] = String(p?.hora || '').split(':').map(Number);
    if (!f || !Number.isFinite(h) || !Number.isFinite(m)) return null;
    return new Date(f.getFullYear(), f.getMonth(), f.getDate(), h, m);
}

/**
 * Siguiente partido de la semana que todavía no empieza (sin terminar y con hora después de [ahora]),
 * con su fecha. null si ya no queda ninguno.
 */
export function proximoPartido(partidos, fechas, ahora) {
    const t = new Date(ahora).getTime();
    return (partidos || [])
        .filter(p => !p.finalizado && p.visitor)
        .map(p => ({ ...p, fecha: fechaDePartido(p, fechas) }))
        .filter(p => p.fecha && p.fecha.getTime() > t)
        .sort((a, b) => a.fecha - b.fecha)[0] || null;
}

/** Días, horas, minutos y segundos que faltan para [destino]; todo en 0 si ya pasó. */
export function partesCuenta(destino, ahora) {
    let s = Math.max(0, Math.floor((new Date(destino) - new Date(ahora)) / 1000));
    const dias = Math.floor(s / 86400); s -= dias * 86400;
    const horas = Math.floor(s / 3600); s -= horas * 3600;
    const min = Math.floor(s / 60);
    return { dias, horas, min, seg: s - min * 60 };
}

const diaDe = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

/**
 * Cuántos lugares subió (> 0) o bajó (< 0) cada equipo con la última fecha jugada del torneo: se
 * compara la tabla de hoy contra la de antes de ese día. { [nombre normalizado]: cambio }.
 * Sin partidos, o si todos son del mismo día (no hay tabla de antes), no hay movimiento.
 */
export function movimientoTabla(games, equipos) {
    const conFecha = (games || []).filter(g => g?.timestamp && g.local?.nombre && g.visitor?.nombre);
    if (!conFecha.length) return {};
    const ultimo = conFecha.reduce((m, g) => (new Date(g.timestamp) > new Date(m.timestamp) ? g : m));
    const dia = diaDe(ultimo.timestamp);
    const antes = conFecha.filter(g => diaDe(g.timestamp) !== dia);
    if (!antes.length) return {};
    const pos = (lista) => Object.fromEntries(procesarEstadisticas(lista, equipos || []).tabla.map((f, i) => [normalizar(f.nombre), i + 1]));
    const hoy = pos(games), previa = pos(antes);
    return Object.fromEntries(Object.entries(hoy).map(([k, p]) => [k, previa[k] ? previa[k] - p : 0]));
}

/**
 * Cuántos equipos pinta la tabla en la zona de liguilla: los clasificados si la liguilla ya empezó
 * (`configLiguilla.equiposClasificados`) o, si no, 4 (la misma marca que ya tenía la tabla).
 */
export function lugaresLiguilla(torneo) {
    const n = torneo?.configLiguilla?.equiposClasificados?.length;
    return Number.isInteger(n) && n > 1 ? n : 4;
}

/** Puntos "x,y x,y …" de un polígono de radar con [valores] de 0 a 100, empezando arriba y en sentido horario. */
export function puntosRadar(valores, radio = 80, cx = 100, cy = 100) {
    const n = valores.length;
    return valores.map((v, i) => {
        const a = -Math.PI / 2 + (2 * Math.PI * i) / n;
        const r = radio * Math.max(0, Math.min(100, Number(v) || 0)) / 100;
        return `${+(cx + r * Math.cos(a)).toFixed(1)},${+(cy + r * Math.sin(a)).toFixed(1)}`;
    }).join(' ');
}

/** Podio de goleadores: los 3 primeros en orden de pantalla (2.º, 1.º, 3.º) y el resto en lista. */
export function podio(goleadores) {
    const l = goleadores || [];
    const top = [l[1], l[0], l[2]].map((g, i) => (g ? { ...g, lugar: [2, 1, 3][i] } : null)).filter(Boolean);
    return { top, resto: l.slice(3) };
}

/**
 * Torneo que resume la portada (tabla corta y goleador): el de Mi equipo si juega en esta cancha;
 * si no, el primero en temporada regular y, al final, el primero en liguilla.
 * Sale de los torneos que ya están cargados: no lee nada nuevo.
 */
export function torneoDePortada(torneos, miTorneoId) {
    const l = (torneos || []).filter(t => !esCorto(t)); // los cortos no tienen tabla general
    return l.find(t => t.id === miTorneoId) || l.find(t => t.status === 'activo') || l[0] || null;
}

/** Cifras de la semana para la portada: partidos programados, ya jugados y goles de los que tienen marcador. */
export function cifrasSemana(partidos, marcadorDe) {
    let jugados = 0, goles = 0;
    (partidos || []).forEach(p => {
        const m = marcadorDe(p);
        if (p.finalizado) jugados++;
        if (m) goles += (Number(m[0]) || 0) + (Number(m[1]) || 0);
    });
    return { partidos: (partidos || []).length, jugados, goles };
}

/** Índice del día de hoy dentro de DIAS (domingo cuenta como -1: ya no queda nada de la semana pasada). */
export const indiceHoy = (ahora) => new Date(ahora).getDay() - 1;
export { DIAS };

// ---------- Portada «Hoy en La Cantera» y lista agrupada por estado ----------

/** Orden y nombre de los grupos de una lista de partidos. Estado: 'vivo' | 'programado' | 'final'. */
export const GRUPOS_ESTADO = [
    { id: 'vivo', titulo: 'En vivo' },
    { id: 'programado', titulo: 'Por jugar' },
    { id: 'final', titulo: 'Finalizados' },
];

/**
 * Parte [lista] (ya ordenada por hora) en grupos por estado, en el orden de GRUPOS_ESTADO, sin grupos vacíos.
 * [estadoDe](p) da el estado de cada partido. Cada grupo conserva el orden de la lista.
 */
export function agruparPorEstado(lista, estadoDe) {
    return GRUPOS_ESTADO
        .map(g => ({ ...g, partidos: (lista || []).filter(p => estadoDe(p) === g.id) }))
        .filter(g => g.partidos.length);
}

/**
 * Lo que muestra la franja de la portada: los partidos de [hoy] (nombre de DIAS) con en vivo primero, luego por
 * hora y al final los terminados; y los últimos [cuantos] resultados de la semana que no son de hoy (más reciente
 * primero). Solo usa lo que ya está cargado: no lee nada.
 */
export function franjaPortada(partidos, hoy, estadoDe, cuantos = 3) {
    const peso = { vivo: 0, programado: 1, final: 2 };
    const lista = partidos || [];
    const deHoy = lista.filter(p => p.dia === hoy)
        .sort((a, b) => peso[estadoDe(a)] - peso[estadoDe(b)] || a.hora.localeCompare(b.hora));
    const iHoy = DIAS.indexOf(hoy);
    const recientes = lista.filter(p => p.finalizado && p.dia !== hoy && (iHoy === -1 || DIAS.indexOf(p.dia) < iHoy))
        .sort((a, b) => DIAS.indexOf(b.dia) - DIAS.indexOf(a.dia) || b.hora.localeCompare(a.hora))
        .slice(0, cuantos);
    return { hoy: deHoy, recientes };
}

// ---------- Compartir por WhatsApp (texto armado con lo que ya se ve; sin datos nuevos) ----------

/** Enlace de WhatsApp para elegir a quién mandar [texto] (sin número: lo elige quien comparte). */
export function enlaceCompartirWhatsApp(texto) {
    return 'https://wa.me/?text=' + encodeURIComponent(String(texto || ''));
}

/**
 * Texto de un partido: «LA PEOPLE 3-2 TIGRES · Final · Libre» si ya tiene marcador, o
 * «LA PEOPLE vs TIGRES · Sábado 16:50 · Libre» si no. [m] es [goles local, goles visitante] o null.
 */
export function textoCompartirPartido(p, m, url) {
    const cuerpo = m ? `${p.local} ${m[0]}-${m[1]} ${p.visitor} · ${p.finalizado ? 'Final' : 'En juego'}` : `${p.local} vs ${p.visitor} · ${p.dia} ${p.hora}`;
    return [cuerpo + (p.torneo ? ` · ${p.torneo}` : ''), url].filter(Boolean).join('\n');
}

/** Texto de un jugador: «JUAN PÉREZ · 12 goles en 20 partidos · 3 veces jugador del partido · 1 campeonato». */
export function textoCompartirJugador(j, url) {
    const n = (v) => Number(v) || 0;
    const partes = [j.nombre, `${n(j.goles)} ${n(j.goles) === 1 ? 'gol' : 'goles'} en ${n(j.partidos)} ${n(j.partidos) === 1 ? 'partido' : 'partidos'}`];
    if (n(j.mvp)) partes.push(`${n(j.mvp)} ${n(j.mvp) === 1 ? 'vez' : 'veces'} jugador del partido`);
    if (n(j.campeonatos)) partes.push(`${n(j.campeonatos)} ${n(j.campeonatos) === 1 ? 'campeonato' : 'campeonatos'}`);
    return [partes.join(' · ') + ' · Cantera Indoor', url].filter(Boolean).join('\n');
}

// ---------- Torneos: fases y temporadas del salón ----------

/**
 * Pasos de un torneo para el indicador de fases: Fase regular → Liguilla → Campeón. Cada paso trae
 * estado 'hecha' | 'actual' | 'pendiente' (se muestra con icono y palabra, no solo color).
 * Un torneo sin liguilla configurada solo tiene la fase regular.
 */
export function fasesTorneo(t) {
    if (!t) return [];
    const campeon = t.configLiguilla?.campeon || '';
    const enLiguilla = t.status === 'liguilla';
    if (esCorto(t)) return [
        ...(tipoDe(t) === 'mundial' ? [{ id: 'regular', titulo: 'Grupos', estado: t.configLiguilla ? 'hecha' : 'actual' }] : []),
        { id: 'liguilla', titulo: 'Eliminatorias', estado: campeon ? 'hecha' : t.configLiguilla ? 'actual' : 'pendiente' },
        { id: 'campeon', titulo: 'Campeón', estado: campeon ? 'hecha' : 'pendiente' },
    ];
    if (!enLiguilla && !t.configLiguilla) return [{ id: 'regular', titulo: 'Fase regular', estado: 'actual' }];
    return [
        { id: 'regular', titulo: 'Fase regular', estado: enLiguilla || campeon ? 'hecha' : 'actual' },
        { id: 'liguilla', titulo: 'Liguilla', estado: campeon ? 'hecha' : enLiguilla ? 'actual' : 'pendiente' },
        { id: 'campeon', titulo: 'Campeón', estado: campeon ? 'hecha' : 'pendiente' },
    ];
}

/** Años (temporadas) de los campeones del salón, del más reciente al más viejo, sin repetir. Sin fecha no cuenta. */
export function temporadasSalon(campeones) {
    const anios = new Set();
    for (const c of campeones || []) {
        const a = c?.fecha ? new Date(c.fecha).getFullYear() : NaN;
        if (Number.isFinite(a)) anios.add(a);
    }
    return [...anios].sort((a, b) => b - a);
}

/** Campeones de la temporada [anio] (null = todos). */
export function campeonesDeTemporada(campeones, anio) {
    const lista = campeones || [];
    return anio == null ? lista : lista.filter(c => c?.fecha && new Date(c.fecha).getFullYear() === anio);
}
