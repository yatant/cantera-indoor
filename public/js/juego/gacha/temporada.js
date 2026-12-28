// Juego gacha: metas a mediano plazo.
// - Pase de temporada: 28 días, 40 niveles y 100 % gratis. Da puntos por jugar, por las misiones del día y por las
//   semanales. Se termina jugando unos 17 de los 28 días; lo que no se cobró a tiempo se entrega solo al cambiar.
// - Misiones semanales: 6 distintas cada lunes.
// - Logros: metas de toda la cuenta con varios niveles; muchas salen de lo que ya tenías (historia, torre, equipo).
// Lógica pura, compartida con el Worker (reglas.js → validarSync). Pruebas en scripts/gacha-temporada.test.mjs.
import { ganar, azarDe, cobrarMision, eventoDe, MISIONES, estadoMision } from './economia.js';
import { giraDe } from './gira.js';

const SEMANA_MS = 7 * 24 * 3600000;
const entero = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const esEntero = Number.isInteger;

export const PASE = Object.freeze({
    niveles: 40, puntosNivel: 150, semanas: 4,
    partido: 5, topePartidos: 100,        // por partido y lo más que dan los partidos en un día
    diaria: 20, todas: 40, semanal: 100,  // por misión cobrada
});
/** Lo más que se puede juntar en un día sin contar las semanales. */
export const PUNTOS_DIA = PASE.topePartidos + MISIONES.length * PASE.diaria + PASE.todas;
export const SEMANALES_POR_SEMANA = 6;

// ---------------------------------------------------------------- Contadores de la cuenta

/** Lo que se va contando de por vida y lo más que puede crecer por día (lo revisa el Worker). */
export const CONTADORES = Object.freeze({
    partidos: 600, victorias: 600, goles: 6000, perfectos: 4000, adivinadas: 4000, lecturas: 4000, jugadas: 6000, cero: 600, paradas: 400, sobres: 3000, mejoras: 20000,
});
export const contador = (u, k) => entero(u?.progreso?.contadores?.[k]);

// ---------------------------------------------------------------- Temporada y pase

const PRIMERA_SEMANA = 50;    // semana de eventoDe() en que empezó la temporada 1 (lunes 21 de diciembre de 2026)
const NOMBRES = ['Temporada de fuego', 'Temporada de acero', 'Temporada de rayo', 'Temporada de oro', 'Temporada de leyendas'];
/** { t, nombre, inicio, fin } de la temporada que corre. */
export function temporadaDe(ahora) {
    const e = eventoDe(ahora), t = Math.max(1, Math.floor((e.semana - PRIMERA_SEMANA) / PASE.semanas) + 1);
    const desde = PRIMERA_SEMANA + (t - 1) * PASE.semanas;
    const inicio = e.inicio + (desde - e.semana) * SEMANA_MS;
    return { t, nombre: NOMBRES[(t - 1) % NOMBRES.length], inicio, fin: inicio + PASE.semanas * SEMANA_MS };
}

/** Premio de cada nivel del pase (1 a 40). */
export function premioPase(n) {
    if (n === PASE.niveles) return { diamantes: 5000, alma: 3 };
    if (n % 10 === 0) return { diamantes: 1500, alma: 1 };
    if (n % 5 === 0) return { diamantes: 600 };
    return [{ monedas: 3000 + 100 * n }, { libroHabilidad: 3 }, { fragmentosAlma: 40 }, { materialAscenso: 2 }][n % 4];
}
const paseVacio = (t) => ({ t, puntos: 0, cobrado: 0, dia: null, hoy: 0 });
/** El pase de la cuenta en la temporada de ahora. */
export function paseDe(u, ahora) {
    const p = u?.progreso?.pase, { t } = temporadaDe(ahora);
    return p?.t === t ? { ...paseVacio(t), ...p } : paseVacio(t);
}
export const nivelPase = (puntos) => Math.min(PASE.niveles, Math.floor(entero(puntos) / PASE.puntosNivel));
/** Para pintar: nivel, avance al siguiente (0..1), puntos que faltan y niveles por cobrar. */
export function avancePase(u, ahora) {
    const p = paseDe(u, ahora), nivel = nivelPase(p.puntos), lleno = nivel >= PASE.niveles;
    const sobra = p.puntos - nivel * PASE.puntosNivel;
    return { ...p, nivel, lleno, avance: lleno ? 1 : sobra / PASE.puntosNivel, faltan: lleno ? 0 : PASE.puntosNivel - sobra, porCobrar: Math.max(0, nivel - p.cobrado) };
}
const conProgreso = (u, cambios) => ({ ...u, progreso: { ...u.progreso, ...cambios } });
export function sumarPuntosPase(u, puntos, ahora) {
    u = renovarPase(u, ahora);
    return conProgreso(u, { pase: { ...paseDe(u, ahora), puntos: paseDe(u, ahora).puntos + puntos } });
}

const juntar = (total, premio) => { for (const [k, v] of Object.entries(premio)) total[k] = (total[k] || 0) + v; return total; };
const premiosEntre = (desde, hasta) => { const t = {}; for (let n = desde + 1; n <= hasta; n++) juntar(t, premioPase(n)); return t; };
/** Cobra todos los niveles listos del pase. Regresa { usuario, dado } o null. */
export function cobrarPase(u, ahora) {
    const a = avancePase(u, ahora);
    if (!a.porCobrar) return null;
    const g = ganar(u, premiosEntre(a.cobrado, a.nivel));
    return { usuario: conProgreso(g.usuario, { pase: { ...paseDe(u, ahora), cobrado: a.nivel } }), dado: g.dado };
}
/**
 * Al abrir la cuenta: si ya cambió la temporada, entrega lo que faltó cobrar del pase anterior (se guarda en
 * `pase.previa` para que el Worker lo pueda comprobar) y empieza el nuevo.
 */
export function renovarPase(u, ahora) {
    const p = u?.progreso?.pase, { t } = temporadaDe(ahora);
    if (!p || p.t >= t) return u;
    const nivel = nivelPase(p.puntos), cobrado = entero(p.cobrado);
    const g = nivel > cobrado ? ganar(u, premiosEntre(cobrado, nivel)) : { usuario: u };
    return conProgreso(g.usuario, { pase: { ...paseVacio(t), previa: { t: p.t, puntos: entero(p.puntos), cobrado: Math.max(nivel, cobrado) } } });
}

// ---------------------------------------------------------------- Misiones semanales

const SEMANALES = [
    { id: 'partidos', nombre: 'Juega 20 partidos', meta: 20, icono: 'fa-futbol' },
    { id: 'victorias', nombre: 'Gana 12 partidos', meta: 12, icono: 'fa-trophy' },
    { id: 'goles', nombre: 'Mete 35 goles', meta: 35, icono: 'fa-bullseye' },
    { id: 'perfectos', nombre: 'Logra 15 tiros perfectos', meta: 15, icono: 'fa-crosshairs' },
    { id: 'adivinadas', nombre: 'Adivina el lado en 8 atajadas', meta: 8, icono: 'fa-hand' },
    { id: 'lecturas', nombre: 'Léele 15 jugadas al rival', meta: 15, icono: 'fa-brain' },
    { id: 'jugadas', nombre: 'Usa 40 jugadas', meta: 40, icono: 'fa-bolt' },
    { id: 'cero', nombre: 'Gana 5 partidos sin recibir gol', meta: 5, icono: 'fa-shield-halved' },
    { id: 'paradas', nombre: 'Supera 12 paradas de la Gira', meta: 12, icono: 'fa-bus' },
    { id: 'mejoras', nombre: 'Haz 10 mejoras en tu equipo', meta: 10, icono: 'fa-arrow-up' },
].map(m => Object.freeze({ ...m, premio: Object.freeze({ monedas: 2000 }) }));
/** Las 6 misiones de esta semana (las mismas para todos). */
export function semanalesDe(ahora) {
    const rnd = azarDe(`semanales-${eventoDe(ahora).semana}`), pool = [...SEMANALES], lista = [];
    while (lista.length < SEMANALES_POR_SEMANA) lista.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    return lista;
}
export function semanaDe(u, ahora) {
    const s = eventoDe(ahora).semana, x = u?.progreso?.semanal;
    return x?.s === s ? { s, avance: x.avance || {}, cobradas: x.cobradas || {} } : { s, avance: {}, cobradas: {} };
}
export function estadoSemanal(u, m, ahora) {
    const x = semanaDe(u, ahora), valor = Math.min(m.meta, entero(x.avance[m.id]));
    return { valor, meta: m.meta, pct: Math.round(valor / m.meta * 100), estado: x.cobradas[m.id] ? 'cobrada' : valor >= m.meta ? 'lista' : 'pendiente' };
}
export function cobrarSemanal(u, id, ahora) {
    const m = semanalesDe(ahora).find(x => x.id === id);
    if (!m || estadoSemanal(u, m, ahora).estado !== 'lista') return null;
    const x = semanaDe(u, ahora), g = ganar(u, m.premio);
    return { usuario: sumarPuntosPase(conProgreso(g.usuario, { semanal: { ...x, cobradas: { ...x.cobradas, [id]: true } } }), PASE.semanal, ahora), dado: g.dado };
}

/** Cobra una misión del día (economia.js) y suma sus puntos al pase. */
export function cobrarDiaria(u, id, ahora) {
    const n = cobrarMision(u, id);
    return n && sumarPuntosPase(n, id === 'todas' ? PASE.todas : PASE.diaria, ahora);
}

/**
 * Anota lo que pasó (`avance` = { partidos: 1, goles: 3, … }, claves de CONTADORES): cuenta de por vida, misiones de
 * la semana y, por cada partido, puntos del pase (`dia` = diaDe(ahora), para el tope del día).
 */
export function registrarAvance(u, avance, ahora, dia) {
    u = renovarPase(u, ahora);
    const contadores = { ...(u.progreso?.contadores || {}) }, x = semanaDe(u, ahora), semana = { ...x.avance };
    for (const [k, v] of Object.entries(avance)) {
        if (!(k in CONTADORES) || !entero(v)) continue;
        contadores[k] = entero(contadores[k]) + entero(v);
        semana[k] = entero(semana[k]) + entero(v);
    }
    let n = conProgreso(u, { contadores, semanal: { ...x, avance: semana } });
    if (avance.partidos) {
        const p = paseDe(n, ahora), hoy = p.dia === dia ? p.hoy : 0;
        const mas = Math.min(PASE.partido * entero(avance.partidos), PASE.topePartidos - hoy);
        n = conProgreso(n, { pase: { ...p, dia, hoy: hoy + mas, puntos: p.puntos + mas } });
    }
    return n;
}

// ---------------------------------------------------------------- Logros

const sumaEstrellas = (u) => Object.values(u?.jugadores || {}).reduce((t, j) => t + entero(j?.estrellas), 0);
/** `valor(u)`: lo que llevas; `metas`: una por nivel. */
export const LOGROS = Object.freeze([
    { id: 'partidos', nombre: 'Trotamundos', texto: 'Juega partidos', icono: 'fa-futbol', metas: [10, 50, 200, 600, 1500], valor: (u) => contador(u, 'partidos') },
    { id: 'victorias', nombre: 'Ganador nato', texto: 'Gana partidos', icono: 'fa-trophy', metas: [5, 30, 120, 400, 1000], valor: (u) => contador(u, 'victorias') },
    { id: 'goles', nombre: 'Romperredes', texto: 'Mete goles', icono: 'fa-bullseye', metas: [20, 100, 400, 1200, 3000], valor: (u) => contador(u, 'goles') },
    { id: 'perfectos', nombre: 'Pulso de oro', texto: 'Tiros perfectos', icono: 'fa-crosshairs', metas: [10, 50, 200, 600, 2000], valor: (u) => contador(u, 'perfectos') },
    { id: 'adivinadas', nombre: 'Manos mágicas', texto: 'Atajadas adivinando el lado', icono: 'fa-hand', metas: [5, 25, 100, 300, 1000], valor: (u) => contador(u, 'adivinadas') },
    { id: 'lecturas', nombre: 'Lee mentes', texto: 'Planes del rival leídos', icono: 'fa-brain', metas: [10, 50, 200, 600, 2000], valor: (u) => contador(u, 'lecturas') },
    { id: 'cero', nombre: 'Candado', texto: 'Gana sin recibir gol', icono: 'fa-lock', metas: [3, 15, 60, 200, 500], valor: (u) => contador(u, 'cero') },
    { id: 'paradas', nombre: 'Gira sin fin', texto: 'Paradas de la Gira superadas', icono: 'fa-bus', metas: [10, 50, 150, 400, 1000], valor: (u) => contador(u, 'paradas') },
    { id: 'giras', nombre: 'Rey de la gira', texto: 'Gana giras completas', icono: 'fa-crown', metas: [1, 3, 10, 25, 60], valor: (u) => giraDe(u).completas },
    { id: 'dificultad', nombre: 'Sin miedo', texto: 'Dificultad de la Gira abierta', icono: 'fa-skull', metas: [1, 3, 5, 8, 10], valor: (u) => giraDe(u).abierta },
    { id: 'historia', nombre: 'Cuentacuentos', texto: 'Niveles de la historia', icono: 'fa-book-open', metas: [5, 15, 30, 60, 100], valor: (u) => entero(u?.progreso?.historiaCapitulo) },
    { id: 'torre', nombre: 'En las nubes', texto: 'Pisos de la torre', icono: 'fa-chess-rook', metas: [5, 10, 20, 40, 80], valor: (u) => entero(u?.progreso?.torrePiso) },
    { id: 'plantel', nombre: 'Cazatalentos', texto: 'Jugadores en tu plantel', icono: 'fa-users', metas: [8, 12, 20, 35, 60], valor: (u) => Object.keys(u?.jugadores || {}).length },
    { id: 'estrellas', nombre: 'Constelación', texto: 'Estrellas de todos tus jugadores', icono: 'fa-star', metas: [12, 25, 50, 100, 200], valor: sumaEstrellas },
    { id: 'cuenta', nombre: 'Veterano', texto: 'Nivel de cuenta', icono: 'fa-arrow-up-right-dots', metas: [5, 10, 20, 40, 80], valor: (u) => entero(u?.nivelCuenta) },
    { id: 'sobres', nombre: 'Abresobres', texto: 'Aperturas de sobres', icono: 'fa-envelope-open', metas: [5, 30, 100, 300, 800], valor: (u) => contador(u, 'sobres') },
].map(Object.freeze));
/** Premio del nivel `n` (1 a 5) de cualquier logro. */
export const premioLogro = (n) => ({ diamantes: [100, 200, 400, 700, 1500][n - 1], ...(n >= 3 ? { fragmentosGlobales: 5 * (n - 2) } : {}), ...(n === 5 ? { alma: 1 } : {}) });
/** { valor, nivel (cumplidos), cobrados, meta del siguiente o null, pct, porCobrar }. */
export function estadoLogro(u, l) {
    const valor = l.valor(u), nivel = l.metas.filter(m => valor >= m).length, cobrados = Math.min(l.metas.length, entero(u?.progreso?.logros?.[l.id]));
    // Se enseña el nivel que toca cobrar; si ya no hay, el que sigue
    const meta = l.metas[Math.min(cobrados, l.metas.length - 1)];
    return { valor, nivel, cobrados, meta, completo: cobrados >= l.metas.length, pct: Math.min(100, Math.round(valor / meta * 100)), porCobrar: Math.max(0, nivel - cobrados) };
}
/** Cobra los niveles listos de un logro (o de todos, sin `id`). Regresa { usuario, dado } o null. */
export function cobrarLogros(u, id = null) {
    const total = {}, logros = { ...(u.progreso?.logros || {}) };
    for (const l of LOGROS) {
        if (id && l.id !== id) continue;
        const e = estadoLogro(u, l);
        for (let n = e.cobrados + 1; n <= e.nivel; n++) juntar(total, premioLogro(n));
        if (e.porCobrar) logros[l.id] = e.nivel;
    }
    if (!Object.keys(total).length) return null;
    const g = ganar(u, total);
    return { usuario: conProgreso(g.usuario, { logros }), dado: g.dado };
}

/** Cuántas cosas hay por cobrar de cada pestaña de Misiones. */
export function porCobrar(u, ahora) {
    const diarias = [...MISIONES, 'todas'].filter(m => estadoMision(u, m).estado === 'lista').length;
    const semanales = semanalesDe(ahora).filter(m => estadoSemanal(u, m, ahora).estado === 'lista').length;
    const pase = avancePase(u, ahora).porCobrar, logros = LOGROS.reduce((t, l) => t + estadoLogro(u, l).porCobrar, 0);
    return { diarias, semanales, pase, logros, total: diarias + semanales + pase + logros };
}

// ---------------------------------------------------------------- Validación del Worker

/**
 * Compara el pase, las semanales, los contadores y los logros con lo guardado. Regresa { motivo, extra }: `extra` son
 * los recursos que esos premios pudieron dar (no cuentan para los topes por día).
 */
export function revisarTemporadaSync(previo, nuevo, dias, ahora) {
    const mal = (motivo) => ({ motivo, extra: {} }), extra = {};
    const a = previo?.progreso || {}, b = nuevo?.progreso || {};
    for (const [k, tope] of Object.entries(CONTADORES)) {
        const x = b.contadores?.[k] ?? 0, antes = entero(a.contadores?.[k]);
        if (!esEntero(x) || x < antes) return mal(`Contador inválido: ${k}`);
        if (x - antes > tope * dias) return mal(`Contador demasiado alto: ${k}`);
    }
    for (const l of LOGROS) {
        const x = b.logros?.[l.id] ?? 0, antes = entero(a.logros?.[l.id]);
        if (!esEntero(x) || x < antes) return mal(`Logro inválido: ${l.id}`);
        if (x > l.metas.filter(m => l.valor(nuevo) >= m).length) return mal(`Logro sin cumplir: ${l.id}`);
        for (let n = antes + 1; n <= x; n++) juntar(extra, premioLogro(n));
    }
    const p = b.pase, q = a.pase;
    if (!p) return q ? mal('El pase no se puede borrar') : { motivo: '', extra };
    // El teléfono puede ir unas horas adelante en el cambio de temporada
    const actual = temporadaDe(ahora + 14 * 3600000).t;
    const revisar = (x) => {
        if (!x || !esEntero(x.t) || x.t < 1 || x.t > actual || !esEntero(x.puntos) || x.puntos < 0 || !esEntero(x.cobrado) || x.cobrado < 0) return 'Pase inválido';
        if (x.cobrado > nivelPase(x.puntos)) return 'Pase cobrado de más';
        const base = [q, q?.previa].find(y => y?.t === x.t);
        const antes = entero(base?.puntos), cobrado = entero(base?.cobrado);
        if (x.puntos < antes || x.cobrado < cobrado) return 'El pase no puede bajar';
        const nDias = Math.min(dias, PASE.semanas * 7 + 1), nSemanas = Math.min(PASE.semanas + 1, Math.ceil(nDias / 7) + 1);
        if (x.puntos - antes > PUNTOS_DIA * nDias + PASE.semanal * SEMANALES_POR_SEMANA * nSemanas) return 'Demasiados puntos del pase';
        juntar(extra, premiosEntre(cobrado, x.cobrado));
        return '';
    };
    if (q && p.t < q.t) return mal('El pase no puede regresar de temporada');
    // Solo se revisa la temporada anterior si es nueva para el servidor (si no, sus premios ya se contaron)
    const malPase = revisar(p) || (p.previa && (p.previa.t >= p.t || (q?.previa?.t === p.previa.t && q.t === p.t ? p.previa.cobrado !== q.previa.cobrado : false)) ? 'Pase anterior inválido' : '')
        || (p.previa && !(q?.previa?.t === p.previa.t && q.t === p.t) ? revisar(p.previa) : '');
    if (malPase) return mal(malPase);
    if (q && q.t === p.t && !!p.previa !== !!q.previa) return mal('Pase anterior inválido');
    delete extra.alma; delete extra.monedas;
    return { motivo: '', extra };
}
