// Juego gacha: Gira de leyendas. Un modo que sale distinto cada vez: 10 paradas con camino a elegir, cartas que
// cambian las reglas del partido por turnos (turnos.js → MODS_CERO), familias que se combinan y dos jefes. Empiezas
// con 3 de ánimo y cada derrota quita 1. Las cartas solo duran esa gira; al terminar se cobra un cofre.
// El rival se arma a la medida de tu equipo, así que sirve igual en el nivel 1 y en el 150: lo que cambia es la
// dificultad (0 a 10), que se abre al ganar la anterior.
// Lógica pura con azar fijo por semilla (pruebas en scripts/gacha-gira.test.mjs). Pantalla: giraPantallas.js.
import { sumarMods, azarTurnos } from './turnos.js';

export const GIRA = Object.freeze({
    paradas: 10, jefes: [5, 10], animo: 3, animoMax: 5, energia: 3, posesiones: 5, dificultadMax: 10,
    cofresDia: 2,                 // cofres completos por día; después solo monedas
    fichas: { partido: 15, elite: 35, jefe: 50, saltar: 12 },
    otras: 10,                    // cambiar las 3 cartas: 10 fichas y 10 más cada vez
    precio: { comun: 25, rara: 45, epica: 75, leyenda: 120 }, precioAnimo: 40,
});

export const FAMILIAS = Object.freeze({
    fuego: { nombre: 'Fuego', icono: 'fa-fire', bonos: [{ con: 3, mods: { tiro: 0.12 }, texto: 'Tiro +12 %' }, { con: 5, mods: { golazo: 1 }, texto: 'Un tiro perfecto con racha de 3 vale 2 goles' }] },
    muro: { nombre: 'Muro', icono: 'fa-shield-halved', bonos: [{ con: 3, mods: { porteria: 0.12 }, texto: 'Portería +12 %' }, { con: 5, mods: { muro: 0.08, contra: 1 }, texto: 'Más bloqueos y contragolpe con +1 de racha' }] },
    toque: { nombre: 'Toque', icono: 'fa-arrows-spin', bonos: [{ con: 3, mods: { combo: 0.03 }, texto: 'Cada pase suma +3 % más al tiro' }, { con: 5, mods: { pases: 1 }, texto: 'Un pase más por posesión' }] },
    mente: { nombre: 'Mente', icono: 'fa-brain', bonos: [{ con: 3, mods: { energiaTurno: 1 }, texto: '+1 de energía por posesión' }, { con: 5, mods: { pulso: 0.6 }, texto: 'La zona perfecta es 60 % más ancha' }] },
    garra: { nombre: 'Garra', icono: 'fa-hand-fist', bonos: [{ con: 3, mods: { furia: 0.5 }, texto: 'La furia se llena 50 % más rápido' }, { con: 5, mods: { rebote: 0.3 }, texto: '30 % de quedarte con el rebote si te atajan' }] },
});
export const RAREZAS = Object.freeze({
    comun: { nombre: 'Común', peso: 60 }, rara: { nombre: 'Rara', peso: 28 }, epica: { nombre: 'Épica', peso: 10 }, leyenda: { nombre: 'Leyenda', peso: 2 },
});

/** Las cartas: [id, nombre, familia, rareza, icono, efectos, texto]. Cada una sale una sola vez por gira. */
const LISTA = [
    ['botines', 'Botines nuevos', 'fuego', 'comun', 'fa-shoe-prints', { tiro: 0.08 }, 'Tiro +8 %'],
    ['primera', 'De primera', 'fuego', 'comun', 'fa-bolt', { primero: 0.35 }, 'Tu primer tiro del partido pega 35 % más'],
    ['canon', 'Pierna de cañón', 'fuego', 'rara', 'fa-bomb', { tiro: 0.15 }, 'Tiro +15 %'],
    ['certero', 'Ojo de goleador', 'fuego', 'rara', 'fa-crosshairs', { critico: 0.12 }, '12 % más de tiros críticos'],
    ['volcan', 'Volcán', 'fuego', 'epica', 'fa-volcano', { tiro: 0.15, critico: 0.1 }, 'Tiro +15 % y 10 % más de críticos'],
    ['adelante', 'Gol de vestidor', 'fuego', 'epica', 'fa-futbol', { golInicial: 1 }, 'Empiezas cada partido ganando 1–0'],
    ['cometa', 'Cometa', 'fuego', 'leyenda', 'fa-meteor', { tiro: 0.2, perfecto: 0.25 }, 'Tiro +20 % y tus tiros perfectos pegan 25 % más'],
    ['guantes', 'Guantes pegajosos', 'muro', 'comun', 'fa-mitten', { porteria: 0.08 }, 'Portería +8 %'],
    ['espinilleras', 'Espinilleras de acero', 'muro', 'comun', 'fa-shield', { defensa: 0.18 }, 'Defensa +18 %'],
    ['muralla', 'Muralla', 'muro', 'rara', 'fa-chess-rook', { muro: 0.07 }, '7 % más de bloquear cada tiro'],
    ['arana', 'La araña', 'muro', 'rara', 'fa-spider', { porteria: 0.14 }, 'Portería +14 %'],
    ['contra', 'Contra letal', 'muro', 'rara', 'fa-person-running', { contra: 1 }, 'Si robas el balón, sales con +1 de racha'],
    ['cerrojo', 'Cerrojo', 'muro', 'epica', 'fa-lock', { porteria: 0.12, muro: 0.06 }, 'Portería +12 % y 6 % más de bloqueos'],
    ['titan', 'Titán del arco', 'muro', 'leyenda', 'fa-hand', { porteria: 0.25, contra: 1 }, 'Portería +25 % y contragolpe con +1 de racha'],
    ['pared', 'Pared', 'toque', 'comun', 'fa-right-left', { pase: 0.15 }, 'Pase +15 %: te cortan menos'],
    ['rondo', 'Rondo', 'toque', 'comun', 'fa-circle-nodes', { combo: 0.02 }, 'Cada pase suma +2 % más al tiro'],
    ['tikitaka', 'Tiki-taka', 'toque', 'rara', 'fa-arrows-spin', { combo: 0.04 }, 'Cada pase suma +4 % más al tiro'],
    ['director', 'Director de orquesta', 'toque', 'rara', 'fa-music', { pase: 0.2, energia: 1 }, 'Pase +20 % y empiezas con +1 de energía'],
    ['cuarto', 'El pase de más', 'toque', 'epica', 'fa-share-nodes', { pases: 1 }, 'Puedes dar un pase más por posesión'],
    ['sinfonia', 'Sinfonía', 'toque', 'leyenda', 'fa-star', { pases: 1, combo: 0.05 }, 'Un pase más y cada pase suma +5 % más'],
    ['calma', 'Sangre fría', 'mente', 'comun', 'fa-snowflake', { pulso: 0.3 }, 'La zona perfecta es 30 % más ancha'],
    ['banca', 'Agua fresca', 'mente', 'comun', 'fa-bottle-water', { energia: 2 }, 'Empiezas con +2 de energía'],
    ['espia', 'Espía', 'mente', 'rara', 'fa-user-secret', { ojo: 0.15 }, 'Las pistas de los tiros fallan 15 % menos'],
    ['pizarra', 'Pizarra', 'mente', 'rara', 'fa-chalkboard', { barata: 1 }, 'Las jugadas de 2 y 3 cuestan 1 menos'],
    ['dinamo', 'Dínamo', 'mente', 'epica', 'fa-battery-full', { energiaTurno: 1 }, '+1 de energía en cada posesión'],
    ['zen', 'Zen', 'mente', 'epica', 'fa-spa', { pulso: 0.5, perfecto: 0.1 }, 'Zona perfecta 50 % más ancha y perfectos +10 %'],
    ['vidente', 'Vidente', 'mente', 'leyenda', 'fa-eye', { ojo: 0.3, pulso: 0.4 }, 'Las pistas casi nunca mienten y zona perfecta 40 % más ancha'],
    ['coraje', 'Coraje', 'garra', 'comun', 'fa-heart', { remontada: 0.18 }, 'Si vas perdiendo, tiras 18 % más fuerte'],
    ['silbatazo', 'Al silbatazo', 'garra', 'comun', 'fa-stopwatch', { ultimo: 0.35 }, 'En tu última posesión tiras 35 % más fuerte'],
    ['hinchada', 'La hinchada', 'garra', 'rara', 'fa-bullhorn', { furiaInicial: 45 }, 'Todos empiezan con la furia casi a la mitad'],
    ['rebote', 'Hambre de gol', 'garra', 'rara', 'fa-rotate', { rebote: 0.25 }, '25 % de quedarte con el rebote si te atajan'],
    ['fiesta', 'Fiesta de gol', 'garra', 'rara', 'fa-champagne-glasses', { energiaGol: 2 }, 'Cada gol da +2 de energía'],
    ['furia', 'Furia roja', 'garra', 'epica', 'fa-fire-flame-curved', { furia: 0.6, furiaInicial: 25 }, 'La furia se llena 60 % más rápido y empieza a un cuarto'],
    ['inmortal', 'Nunca se rinde', 'garra', 'leyenda', 'fa-skull', { remontada: 0.4, rebote: 0.35 }, 'Perdiendo tiras 40 % más fuerte y 35 % de rebote'],
];
export const CARTAS = Object.freeze(Object.fromEntries(LISTA.map(([id, nombre, familia, rareza, icono, mods, texto]) => [id, Object.freeze({ id, nombre, familia, rareza, icono, mods, texto })])));
export const LISTA_CARTAS = Object.keys(CARTAS);

/** Lo que traen los rivales de élite y los jefes. */
export const RASGOS = Object.freeze({
    furioso: { nombre: 'Furioso', icono: 'fa-fire', texto: 'Llega con la furia a la mitad', mods: { furiaInicial: 50, furia: 0.3 } },
    muralla: { nombre: 'Muralla', icono: 'fa-shield-halved', texto: 'Bloquea más tiros', mods: { muro: 0.08, defensa: 0.1 } },
    gigante: { nombre: 'Portero gigante', icono: 'fa-hand', texto: 'Su portero es enorme y ataja más', mods: {}, gigante: true },
    relampago: { nombre: 'Relámpago', icono: 'fa-bolt', texto: 'Su primer tiro es un cañonazo', mods: { primero: 0.4 } },
    maestro: { nombre: 'Maestros del toque', icono: 'fa-arrows-spin', texto: 'Cada pase los hace más peligrosos', mods: { combo: 0.03, pase: 0.15 } },
    incansable: { nombre: 'Incansables', icono: 'fa-battery-full', texto: 'Ganan más energía por posesión', mods: { energiaTurno: 1 } },
});
const JEFES = Object.freeze({
    5: [{ nombre: 'Los Invictos', rasgos: ['maestro'] }, { nombre: 'La Muralla de Piedra', rasgos: ['muralla'] }, { nombre: 'Rayo Negro', rasgos: ['relampago'] }],
    10: [{ nombre: 'Leyendas de la Cantera', rasgos: ['gigante', 'furioso'] }, { nombre: 'Titanes Eternos', rasgos: ['gigante', 'muralla'] }, { nombre: 'El Once Fantasma', rasgos: ['maestro', 'incansable'] }],
});
const CIUDADES = ['Puerto Balón', 'Villa Gol', 'San Tiro', 'Río Rápido', 'Cerro Alto', 'La Bombonera Chica', 'Costa Brava', 'Los Pinos', 'Valle Seco', 'Mina Vieja', 'Punta Norte', 'El Mirador'];

/** Tipos de parada. */
export const NODOS = Object.freeze({
    partido: { nombre: 'Partido', icono: 'fa-futbol', detalle: 'Gana y elige 1 de 3 cartas' },
    elite: { nombre: 'Rival de élite', icono: 'fa-skull', detalle: 'Más difícil: cartas raras o mejores y más fichas' },
    vestidor: { nombre: 'Vestidor', icono: 'fa-couch', detalle: 'Recupera ánimo o entrena' },
    mercado: { nombre: 'Mercado', icono: 'fa-store', detalle: 'Gasta tus fichas en cartas' },
    evento: { nombre: '¿?', icono: 'fa-question', detalle: 'Puede salir bien… o no' },
    jefe: { nombre: 'Jefe', icono: 'fa-crown', detalle: 'Gana y elige una carta épica o leyenda' },
});

/** Eventos: cada uno con dos opciones. `hace(g, rnd)` regresa la gira nueva y `texto` lo que pasó. */
export const EVENTOS_GIRA = Object.freeze([
    { id: 'apuesta', titulo: 'Reta en la calle', texto: 'Unos vecinos te retan a dominadas y ponen sus fichas en la banqueta.', opciones: [
        { texto: 'Aceptar: 60 % de ganar 45 fichas, si no pierdes 1 de ánimo', hace: (g, x) => (x < 0.6 ? [{ ...g, fichas: g.fichas + 45 }, '¡Ganaste la reta! +45 fichas'] : [conAnimo(g, -1), 'Perdiste la reta: −1 de ánimo']) },
        { texto: 'Solo saludar: +12 fichas', hace: (g) => [{ ...g, fichas: g.fichas + 12 }, 'Te regalan unas fichas: +12'] }] },
    { id: 'viejo', titulo: 'El viejo entrenador', texto: 'Un entrenador retirado te mira jugar y ofrece enseñarte su secreto.', opciones: [
        { texto: 'Aprender: una carta épica a cambio de 1 de ánimo', hace: (g, x) => { const r = darCarta(conAnimo(g, -1), ['epica'], x); return [r.g, `Aprendiste «${r.nombre}» (−1 de ánimo)`]; } },
        { texto: 'Escucharlo un rato: una carta común', hace: (g, x) => { const r = darCarta(g, ['comun'], x); return [r.g, `Aprendiste «${r.nombre}»`]; } }] },
    { id: 'aficion', titulo: 'La afición te espera', texto: 'Hay gente afuera del camión con mantas y tambores.', opciones: [
        { texto: 'Firmar autógrafos: +1 de ánimo', hace: (g) => [conAnimo(g, 1), 'El equipo sale motivado: +1 de ánimo'] },
        { texto: 'Vender playeras: +35 fichas', hace: (g) => [{ ...g, fichas: g.fichas + 35 }, 'Se vendieron todas: +35 fichas'] }] },
    { id: 'cofre', titulo: 'Un casillero abierto', texto: 'En el vestidor viejo hay un casillero con algo brillante… y el piso cruje.', opciones: [
        { texto: 'Meter la mano: 50 % carta rara, 50 % pierdes 20 fichas', hace: (g, x) => { if (x >= 0.5) return [{ ...g, fichas: Math.max(0, g.fichas - 20) }, 'Era una trampa: −20 fichas']; const r = darCarta(g, ['rara'], x * 2); return [r.g, `¡Encontraste «${r.nombre}»!`]; } },
        { texto: 'Dejarlo en paz: +15 fichas en el piso', hace: (g) => [{ ...g, fichas: g.fichas + 15 }, 'Encontraste fichas tiradas: +15'] }] },
    { id: 'cambio', titulo: 'El coleccionista', texto: 'Quiere una de tus cartas y da otra mejor a cambio. No puedes escoger cuál se lleva.', opciones: [
        { texto: 'Cambiar una carta al azar por una épica', hace: (g, x) => { if (!g.cartas.length) return [{ ...g, fichas: g.fichas + 20 }, 'No traías cartas: te regala 20 fichas']; const sale = g.cartas[Math.floor(x * g.cartas.length)]; const r = darCarta({ ...g, cartas: g.cartas.filter(c => c !== sale) }, ['epica'], x, [sale]); return [r.g, `Se llevó «${CARTAS[sale].nombre}» y te dio «${r.nombre}»`]; } },
        { texto: 'No, gracias', hace: (g) => [g, 'Sigues tu camino'] }] },
]);

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const entero = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const conAnimo = (g, n) => ({ ...g, animo: limitar(g.animo + n, 0, GIRA.animoMax) });
/** Azar fijo de cada momento de la gira: misma semilla, misma parada y mismo intento = lo mismo (no se puede repetir cerrando). */
const azarGira = (g, que) => {
    let h = g.semilla >>> 0;
    for (const c of `${que}|${g.parada}|${g.intento}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    return azarTurnos(h);
};

/** Gira nueva. */
export const nuevaGira = (semilla, dificultad = 0) => ({
    v: 1, semilla: semilla >>> 0, dificultad: limitar(Math.floor(dificultad) || 0, 0, GIRA.dificultadMax),
    parada: 1, intento: 0, animo: GIRA.animo, fichas: 20, cartas: [], fase: 'camino', nodo: null, otras: 0, comprado: [], aviso: '',
    ganados: 0, elites: 0, goles: 0, perfectos: 0, puntos: 0, victoria: false,
});

/** Las 2 o 3 paradas entre las que se elige (los jefes son obligatorios). */
export function opcionesParada(g) {
    const n = g.parada, rnd = azarGira({ ...g, intento: 0 }, 'camino');
    const ciudad = () => CIUDADES[Math.floor(rnd() * CIUDADES.length)];
    if (GIRA.jefes.includes(n)) {
        const j = JEFES[n][Math.floor(rnd() * JEFES[n].length)];
        return [{ tipo: 'jefe', nombre: j.nombre, rasgos: j.rasgos }];
    }
    const elite = () => ({ tipo: 'elite', nombre: `Élite de ${ciudad()}`, rasgos: [Object.keys(RASGOS)[Math.floor(rnd() * Object.keys(RASGOS).length)]] });
    const partido = () => ({ tipo: 'partido', nombre: `Selección de ${ciudad()}`, rasgos: [] });
    if (n === 1) return [partido(), elite()];
    // Antes de cada jefe siempre hay dónde respirar
    if (GIRA.jefes.includes(n + 1)) return [partido(), { tipo: 'vestidor' }, { tipo: 'mercado' }];
    const especiales = [elite(), { tipo: 'evento' }, { tipo: 'mercado' }, { tipo: 'vestidor' }, { tipo: 'evento' }, elite()];
    const uno = especiales.splice(Math.floor(rnd() * especiales.length), 1)[0];
    const quedan = especiales.filter(x => x.tipo !== uno.tipo);
    return [partido(), uno, quedan[Math.floor(rnd() * quedan.length)]];
}

/** Entra a la parada `k`. */
export function elegirParada(g, k) {
    if (g.fase !== 'camino') return g;
    const nodo = opcionesParada(g)[k];
    if (!nodo) return g;
    const fase = ['partido', 'elite', 'jefe'].includes(nodo.tipo) ? 'partido' : nodo.tipo;
    return { ...g, nodo, fase, aviso: '', otras: 0, comprado: [] };
}

/** Fuerza del rival contra tu equipo (1 = parejo): sube con la parada y la dificultad. */
export function fuerzaRival(g, nodo = g.nodo) {
    const extra = { elite: 0.08, jefe: g.parada === GIRA.paradas ? 0.14 : 0.08 }[nodo?.tipo] || 0;
    return Math.round((0.84 + 0.032 * (g.parada - 1) + extra + 0.07 * g.dificultad) * 1000) / 1000;
}
/** Inteligencia (1..5) del rival. */
export const inteligenciaRival = (g) => limitar(1 + Math.floor(g.parada / 4) + Math.floor(g.dificultad / 3), 1, 5);
/** Efectos y rasgos del rival. */
export const modsRival = (nodo) => sumarMods(...(nodo?.rasgos || []).map(r => RASGOS[r]?.mods));
export const rivalGigante = (nodo) => (nodo?.rasgos || []).some(r => RASGOS[r]?.gigante);

/** Cuántas cartas llevas de cada familia y qué bonos tienes: [{ id, n, bonos: [{ con, texto, activo }] }]. */
export function familiasDe(g) {
    return Object.entries(FAMILIAS).map(([id, f]) => {
        const n = g.cartas.filter(c => CARTAS[c]?.familia === id).length;
        return { id, n, bonos: f.bonos.map(b => ({ ...b, activo: n >= b.con })) };
    });
}
/** Todos tus efectos: cartas más bonos de familia. */
export const modsGira = (g) => sumarMods(...g.cartas.map(c => CARTAS[c]?.mods), ...familiasDe(g).flatMap(f => f.bonos.filter(b => b.activo).map(b => b.mods)));

/** Carta al azar de esas rarezas que no tengas (si no queda, de cualquiera). */
function darCarta(g, rarezas, x, fuera = []) {
    const libres = LISTA_CARTAS.filter(c => !g.cartas.includes(c) && !fuera.includes(c));
    const pool = libres.filter(c => rarezas.includes(CARTAS[c].rareza));
    const lista = pool.length ? pool : libres;
    const id = lista[Math.min(lista.length - 1, Math.floor(x * lista.length))];
    return { g: { ...g, cartas: [...g.cartas, id] }, nombre: CARTAS[id].nombre, id };
}

/** Rarezas que pueden salir según de dónde vienen las cartas. */
const rarezasDe = (g) => (g.nodo?.tipo === 'jefe' ? { epica: 78, leyenda: 22 } : g.nodo?.tipo === 'elite' ? { rara: 68, epica: 26, leyenda: 6 }
    : g.nodo?.tipo === 'vestidor' ? { rara: 80, epica: 20 } : Object.fromEntries(Object.entries(RAREZAS).map(([k, r]) => [k, r.peso])));

/**
 * Las 3 cartas para elegir. Una de las tres viene (si se puede) de la familia que más llevas, para que valga la pena
 * apostarle a una combinación.
 */
export function ofertaCartas(g, cuantas = 3) {
    const rnd = azarGira(g, `cartas${g.otras}`), pesos = rarezasDe(g);
    const salen = [];
    const favorita = familiasDe(g).filter(f => f.n > 0).sort((a, b) => b.n - a.n)[0]?.id;
    for (let i = 0; i < cuantas; i++) {
        const libres = LISTA_CARTAS.filter(c => !g.cartas.includes(c) && !salen.includes(c));
        const total = Object.values(pesos).reduce((a, b) => a + b, 0);
        let x = rnd() * total, rareza = Object.keys(pesos)[0];
        for (const [k, p] of Object.entries(pesos)) { if (x < p) { rareza = k; break; } x -= p; }
        let pool = libres.filter(c => CARTAS[c].rareza === rareza);
        if (!pool.length) pool = libres.filter(c => pesos[CARTAS[c].rareza]);
        if (!pool.length) pool = libres;
        const mias = i === 0 && favorita ? pool.filter(c => CARTAS[c].familia === favorita) : [];
        const lista = mias.length ? mias : pool;
        if (lista.length) salen.push(lista[Math.floor(rnd() * lista.length)]);
    }
    return salen;
}
export const costoOtras = (g) => GIRA.otras * (g.otras + 1);
/** Cambia las cartas que salieron por otras (cuesta fichas). */
export const pedirOtras = (g) => (g.fichas < costoOtras(g) || !['cartas', 'mercado'].includes(g.fase) ? g : { ...g, fichas: g.fichas - costoOtras(g), otras: g.otras + 1, comprado: [] });

/** Pasa a la siguiente parada (o termina si era la última). */
function avanzar(g) {
    if (g.parada >= GIRA.paradas) return { ...g, fase: 'fin', victoria: true, nodo: null };
    return { ...g, parada: g.parada + 1, intento: 0, fase: 'camino', nodo: null, otras: 0, comprado: [] };
}

/** Puntos de un partido ganado: parada, goles, porterías en cero y tiros perfectos, por la dificultad. */
export function puntosPartido(g, { golesFavor = 0, golesContra = 0, perfectos = 0 }) {
    const base = 100 + 20 * g.parada + ({ elite: 120, jefe: 250 }[g.nodo?.tipo] || 0);
    return Math.round((base + 15 * Math.min(10, golesFavor) + (golesContra === 0 ? 60 : 0) + 10 * Math.min(10, perfectos)) * (1 + 0.2 * g.dificultad));
}

/** Resultado del partido de la parada: ganar da fichas y cartas; perder quita 1 de ánimo y se repite la parada. */
export function resultadoParada(g, r) {
    if (g.fase !== 'partido') return g;
    const tipo = g.nodo.tipo, perfectos = entero(r.perfectos);
    const suma = { ...g, goles: g.goles + entero(r.golesFavor), perfectos: g.perfectos + perfectos };
    if (!r.gano) {
        const n = conAnimo(suma, -1);
        if (n.animo <= 0) return { ...n, fase: 'fin', nodo: null, aviso: '' };
        return { ...n, intento: g.intento + 1, fase: 'camino', nodo: null, aviso: `Perdiste: te queda${n.animo === 1 ? '' : 'n'} ${n.animo} de ánimo` };
    }
    const n = { ...suma, ganados: g.ganados + 1, elites: g.elites + (tipo === 'elite' ? 1 : 0), fichas: g.fichas + GIRA.fichas[tipo], puntos: g.puntos + puntosPartido(g, { ...r, perfectos }) };
    // Al jefe final ya no le siguen cartas: se acabó la gira
    if (g.parada >= GIRA.paradas) return avanzar(n);
    return { ...n, fase: 'cartas', otras: 0 };
}

/** Elige una de las cartas ofrecidas, o `null` para dejarlas y quedarse con fichas. */
export function tomarCarta(g, id) {
    if (g.fase !== 'cartas') return g;
    if (id === null) return avanzar({ ...g, fichas: g.fichas + GIRA.fichas.saltar });
    if (!ofertaCartas(g).includes(id)) return g;
    return avanzar({ ...g, cartas: [...g.cartas, id] });
}

/** Mercado: 4 cartas a la venta y 1 de ánimo. */
export const ofertaMercado = (g) => ofertaCartas({ ...g, cartas: g.cartas.filter(c => !g.comprado.includes(c)) }, 4);
export function comprarEnMercado(g, id) {
    if (g.fase !== 'mercado') return g;
    if (id === 'animo') {
        if (g.fichas < GIRA.precioAnimo || g.animo >= GIRA.animoMax || g.comprado.includes('animo')) return g;
        return { ...conAnimo(g, 1), fichas: g.fichas - GIRA.precioAnimo, comprado: [...g.comprado, 'animo'] };
    }
    const precio = GIRA.precio[CARTAS[id]?.rareza];
    if (!precio || g.fichas < precio || g.cartas.includes(id) || !ofertaMercado(g).includes(id)) return g;
    return { ...g, fichas: g.fichas - precio, cartas: [...g.cartas, id], comprado: [...g.comprado, id] };
}
export const salirMercado = (g) => (g.fase === 'mercado' ? avanzar(g) : g);

/** Vestidor: 'descansar' (+1 de ánimo) o 'entrenar' (elige 1 de 3 cartas raras o mejores). */
export function usarVestidor(g, que) {
    if (g.fase !== 'vestidor') return g;
    if (que === 'descansar') return avanzar({ ...conAnimo(g, 1), aviso: 'Descansaron bien: +1 de ánimo' });
    return { ...g, fase: 'cartas', otras: 0 };
}

export const eventoDeParada = (g) => EVENTOS_GIRA[Math.floor(azarGira(g, 'evento')() * EVENTOS_GIRA.length)];
/** Resuelve la opción `k` (0 o 1) del evento. */
export function resolverEvento(g, k) {
    if (g.fase !== 'evento') return g;
    const op = eventoDeParada(g).opciones[k];
    if (!op) return g;
    const [n, aviso] = op.hace(g, azarGira(g, 'suerte')());
    if (n.animo <= 0) return { ...n, fase: 'fin', nodo: null, aviso };
    return { ...avanzar(n), aviso };
}
export const abandonarGira = (g) => ({ ...g, fase: 'fin', nodo: null, aviso: '' });

/** Paradas superadas. */
export const paradasHechas = (g) => (g.victoria ? GIRA.paradas : g.parada - 1);

// ---------------------------------------------------------------- Cofre y cuenta

/** Cofre al terminar: crece con las paradas y la dificultad; ganarla da un alma y diamantes. */
export function cofreGira({ paradas, dificultad = 0, victoria = false }, completo = true) {
    const p = limitar(entero(paradas), 0, GIRA.paradas), f = 1 + 0.25 * dificultad;
    const premio = { monedas: Math.round(400 * p * f) };
    if (!completo || !p) return premio;
    premio.fragmentosAlma = Math.round(8 * p * f);
    if (p >= 2) premio.libroHabilidad = Math.floor(p / 2);
    if (p >= 4) premio.materialAscenso = Math.floor(p / 4) + Math.floor(dificultad / 3);
    if (p >= 5) premio.diamantes = 50;
    if (victoria) Object.assign(premio, { diamantes: 200 + 30 * dificultad, fragmentosGlobales: 5 + dificultad, alma: 1 });
    return premio;
}

/** Estado de la gira en la cuenta: la que va corriendo, dificultad abierta, récord y cofres. */
export const giraDe = (u, dia) => {
    const g = u?.progreso?.gira || {};
    return { actual: g.actual || null, abierta: limitar(entero(g.abierta), 0, GIRA.dificultadMax), record: entero(g.record), completas: entero(g.completas), cofres: entero(g.cofres), dia: g.dia || null, hoy: g.dia === dia ? entero(g.hoy) : 0 };
};
export const guardarGira = (u, cambios) => ({ ...u, progreso: { ...u.progreso, gira: { ...(u.progreso?.gira || {}), ...cambios } } });

/** Cierra la gira: récord, dificultad nueva y cofre. Regresa { usuario, premio, completo, record, abrio }. */
export function cerrarGira(u, dia) {
    const e = giraDe(u, dia), g = e.actual;
    if (!g || g.fase !== 'fin') return null;
    const paradas = paradasHechas(g), completo = e.hoy < GIRA.cofresDia && paradas > 0;
    const premio = cofreGira({ paradas, dificultad: g.dificultad, victoria: g.victoria }, completo);
    const abrio = g.victoria && g.dificultad === e.abierta && e.abierta < GIRA.dificultadMax;
    return {
        premio, completo, abrio, record: g.puntos > e.record,
        usuario: guardarGira(u, {
            actual: null, abierta: e.abierta + (abrio ? 1 : 0), record: Math.max(e.record, g.puntos), completas: e.completas + (g.victoria ? 1 : 0),
            cofres: e.cofres + (completo ? 1 : 0), dia, hoy: e.hoy + (completo ? 1 : 0),
        }),
    };
}

/**
 * Validación del Worker: la gira no puede bajar, a lo más `cofresDia` cofres por día y una dificultad por cofre.
 * Regresa { motivo, extra: { recurso: n } }: lo más que pudieron dar los cofres nuevos.
 */
export function revisarGiraSync(previo, nuevo, dias) {
    const a = giraDe(previo), b = giraDe(nuevo), crudo = nuevo?.progreso?.gira;
    if (crudo === undefined && !previo?.progreso?.gira) return { motivo: '', extra: {} };
    if (!crudo || typeof crudo !== 'object') return { motivo: 'Gira inválida', extra: {} };
    if (b.cofres < a.cofres || b.completas < a.completas || b.record < a.record || b.abierta < a.abierta) return { motivo: 'La gira no puede bajar', extra: {} };
    const cofres = b.cofres - a.cofres;
    if (![crudo.abierta, crudo.record, crudo.completas, crudo.cofres].every(v => v === undefined || (Number.isInteger(v) && v >= 0))) return { motivo: 'Gira inválida', extra: {} };
    if (b.completas - a.completas > 60 * dias) return { motivo: 'Demasiadas giras completas', extra: {} };
    if (cofres > GIRA.cofresDia * dias) return { motivo: 'Demasiados cofres de la gira', extra: {} };
    if (b.abierta > b.completas) return { motivo: 'Dificultad de la gira inválida', extra: {} };
    const extra = {};
    for (const [k, v] of Object.entries(cofreGira({ paradas: GIRA.paradas, dificultad: b.abierta, victoria: true }))) if (k !== 'alma' && k !== 'monedas') extra[k] = v * cofres;
    return { motivo: '', extra };
}
