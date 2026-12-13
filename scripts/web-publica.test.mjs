// Pruebas de las funciones nuevas de la web pública: página de equipo, comparar jugadores, buscador,
// salón de la fama, quiniela y MVP de la afición. Solo existen en la web (no tienen espejo en la app).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { rutaEquipo, leerRutaEquipo, resumenEquipo } from '../public/js/public-index/equipo.js';
import { rutaComparar, leerRutaComparar, compararJugadores, marcadorComparacion, frenteAFrente } from '../public/js/public-index/comparar.js';
import { buscarTodo, partesResaltadas, agregarReciente, punterosDeTorneos } from '../public/js/public-index/buscador.js';
import { campeones, equiposMasGanadores, recordsHistoricos } from '../public/js/public-index/salon.js';
import { clavePronostico, signoDe, cerrado, calificar, limpiar, textoQuiniela, fichaPartido, limpiarFichas, historialQuiniela } from '../public/js/public-index/quiniela.js';
import {
    rutaVotos, nuevoVotante, candidatosDe, votacionAbierta, minutosRestantes, contarVotos,
    FORMATO_TORNEO, FORMATO_PARTIDO, FORMATO_VOTANTE,
} from '../public/js/public-index/votos-mvp.js';
import { resumenCaraACara, zonaDeEquipo, resumenDeSemana, serieDeGoles, puntajeQuiniela, fotoVivo, avisosDeVivo } from '../public/js/public-index/aficion.js';

const j = (nombre, goles = 0, extra = {}) => ({ nombre, goles, faltas: 0, ...extra });
const partido = (ts, local, jl, visitor, jv, extra = {}) => ({ timestamp: ts, local: { nombre: local, jugadores: jl }, visitor: { nombre: visitor, jugadores: jv }, ...extra });

const torneo = {
    id: 'liga1', nombre: 'Liga Libre', status: 'activo', cancha: 'rapido',
    equipos: [
        { nombre: 'Tigres', jugadores: [{ nombre: 'Ana Ruiz', jugadorId: 'a' }, 'BETO'] },
        { nombre: 'Pumas', jugadores: [{ nombre: 'Carlos', jugadorId: 'c' }] },
        { nombre: 'Leones', jugadores: [] },
    ],
    games: [
        partido('2026-11-02T20:00:00.000Z', 'Tigres', [j('Ana Ruiz', 3, { jugadorId: 'a' }), j('BETO', 1)], 'Pumas', [j('Carlos', 1, { jugadorId: 'c' })], { mvp: { nombre: 'Ana Ruiz', equipo: 'Tigres', jugadorId: 'a' } }),
        partido('2026-11-09T20:00:00.000Z', 'Leones', [j('X', 2)], 'Tigres', [j('Ana Ruiz', 1, { jugadorId: 'a' })]),
        partido('2026-11-16T20:00:00.000Z', 'Pumas', [j('Carlos', 2, { jugadorId: 'c' })], 'Leones', [j('X', 2)], { ganadorShootouts: 'Pumas' }),
    ],
};

// ---------- Página de equipo ----------

test('equipo: ruta ida y vuelta, con acentos y espacios', () => {
    const r = rutaEquipo('liga1', 'Águilas FC');
    assert.equal(r, '/equipo/liga1/%C3%81guilas%20FC');
    assert.deepEqual(leerRutaEquipo(r), { torneoId: 'liga1', equipo: 'Águilas FC' });
    assert.deepEqual(leerRutaEquipo(r + '/'), { torneoId: 'liga1', equipo: 'Águilas FC' });
    assert.equal(leerRutaEquipo('/jugador/a'), null);
    assert.equal(leerRutaEquipo('/equipo/solo'), null);
    assert.equal(leerRutaEquipo('/equipo/x/%E0%A4%A'), null, 'una dirección mal escrita no truena');
});

test('equipo: tabla, partidos, goleadores, MVP y mayor victoria', () => {
    const r = resumenEquipo(torneo, 'tigres');
    assert.equal(r.equipo, 'Tigres');
    assert.equal(r.posicion, 2, 'Leones suma 4 puntos y Tigres 3');
    assert.equal(r.total, 3);
    assert.equal(r.fila.pj, 2);
    assert.deepEqual(r.partidos.map(p => [p.rival, p.pro, p.contra, p.resultado]), [['Leones', 1, 2, 'P'], ['Pumas', 4, 1, 'G']]);
    // BETO no tiene ficha: se agrupa por nombre; Ana por su id
    assert.deepEqual(r.goleadores.map(g => [g.nombre, g.goles, g.jugadorId]), [['Ana Ruiz', 4, 'a'], ['BETO', 1, null]]);
    assert.deepEqual(r.mvps.map(m => [m.nombre, m.veces]), [['Ana Ruiz', 1]]);
    assert.equal(r.mayorVictoria.rival, 'Pumas');
    assert.equal(r.campeon, false);
    assert.equal(r.plantilla.length, 2);
    assert.equal(resumenEquipo(torneo, 'No existe'), null);
    assert.equal(resumenEquipo(null, 'Tigres'), null);
});

test('equipo: campeón y desempate', () => {
    const r = resumenEquipo({ ...torneo, configLiguilla: { campeon: 'Pumas' } }, 'Pumas');
    assert.equal(r.campeon, true);
    assert.equal(r.partidos[0].resultado, 'GS');
});

// ---------- Comparar jugadores ----------

test('comparar: ruta', () => {
    const r = rutaComparar('a b', 'c');
    assert.equal(r, '/jugador/a%20b/vs/c');
    assert.deepEqual(leerRutaComparar(r), { a: 'a b', b: 'c' });
    assert.equal(leerRutaComparar('/jugador/a'), null);
});

test('comparar: quién gana cada renglón; faltas, gana el de menos', () => {
    const a = { partidos: 10, goles: 20, torneos: 2, campeonatos: 1, campeonGoleador: 0, mvp: 3, faltas: 10 };
    const b = { partidos: 5, goles: 5, torneos: 2, campeonatos: 0, campeonGoleador: 1, mvp: 3, faltas: 2 };
    const filas = compararJugadores(a, b);
    const por = Object.fromEntries(filas.map(f => [f.clave, f]));
    assert.equal(por.goles.gana, 'a');
    assert.equal(por.golesPorPartido.a, '2.00');
    assert.equal(por.golesPorPartido.b, '1.00');
    assert.equal(por.torneos.gana, null);
    assert.equal(por.campeonGoleador.gana, 'b');
    assert.equal(por.faltasPorPartido.gana, 'b', '0.40 contra 1.00 faltas por partido');
    assert.equal(por.goles.pa, 1);
    assert.equal(por.goles.pb, 0.25);
    assert.deepEqual(marcadorComparacion(filas), { a: 4, b: 2 });
    // Sin partidos no se premia tener 0 faltas
    assert.equal(Object.fromEntries(compararJugadores({ partidos: 0 }, b).map(f => [f.clave, f])).faltasPorPartido.gana, null);
});

test('comparar: frente a frente solo cuenta equipos contrarios (por id o por nombre en la plantilla)', () => {
    const f = frenteAFrente('a', 'c', [torneo]);
    assert.equal(f.partidos.length, 1);
    assert.equal(f.partidos[0].golesA, 3);
    assert.equal(f.ganaA, 1);
    assert.equal(f.ganaB, 0);
    // Compañeros de equipo nunca se enfrentan
    const t2 = { ...torneo, games: [partido('2026-11-01T00:00:00Z', 'Tigres', [j('Ana Ruiz', 1, { jugadorId: 'a' }), j('BETO')], 'Pumas', [])] };
    assert.equal(frenteAFrente('a', 'b', [t2]).partidos.length, 0);
    // Partido viejo sin jugadorId: se reconoce por la plantilla
    const t3 = { ...torneo, games: [partido('2026-10-01T00:00:00Z', 'Tigres', [j('ANA RUIZ', 1)], 'Pumas', [j('carlos', 1)], { ganadorShootouts: 'Pumas' })] };
    const v = frenteAFrente('a', 'c', [t3]);
    assert.equal(v.partidos.length, 1);
    assert.equal(v.ganaB, 1, 'ganó Pumas en el desempate');
});

// ---------- Buscador ----------

test('buscador: jugadores, equipos y torneos; nada con una letra', () => {
    const jugadores = [{ id: 'a', nombre: 'Ana Ruiz' }, { id: 'c', nombre: 'Carlos' }];
    const viejo = { id: 'v', nombre: 'Liga Vieja', status: 'inactivo', equipos: [{ nombre: 'Tigres' }] };
    assert.equal(buscarTodo('t', { jugadores, torneos: [torneo] }).total, 0);
    const r = buscarTodo('tigres', { jugadores, torneos: [viejo, torneo] });
    assert.equal(r.equipos.length, 2);
    assert.equal(r.equipos[0].torneoId, 'liga1', 'primero el del torneo activo');
    assert.deepEqual(buscarTodo('ana', { jugadores, torneos: [] }).jugadores.map(x => x.id), ['a']);
    assert.deepEqual(buscarTodo('liga', { jugadores, torneos: [viejo, torneo] }).torneos.map(x => x.id), ['liga1', 'v']);
    assert.equal(buscarTodo('carlso', { jugadores, torneos: [] }).jugadores[0]?.id, 'c', 'aguanta una letra cambiada');
});

test('buscador: resalta lo que coincide sin importar acentos', () => {
    assert.deepEqual(partesResaltadas('Atlético Centro', 'atle'), [{ t: 'Atlé', m: true }, { t: 'tico Centro', m: false }]);
    assert.deepEqual(partesResaltadas('José Pérez', 'jose perez').filter(p => p.m).map(p => p.t), ['José', 'Pérez']);
    assert.deepEqual(partesResaltadas('Tigres', ''), [{ t: 'Tigres', m: false }]);
    assert.deepEqual(partesResaltadas('Tigres', 'xyz'), [{ t: 'Tigres', m: false }]);
});

test('buscador: búsquedas recientes sin repetir y con tope', () => {
    assert.deepEqual(agregarReciente(['tigres', 'Ana'], 'ana'), ['ana', 'tigres']);
    assert.deepEqual(agregarReciente([], 'a'), [], 'una letra no se guarda');
    assert.equal(agregarReciente(['a1', 'a2', 'a3'], 'nuevo', 3).length, 3);
    assert.deepEqual(agregarReciente(null, '  Liga   Libre '), ['Liga Libre']);
});

test('buscador: líderes de cada torneo con partidos jugados', () => {
    const torneos = [{ id: 'a', nombre: 'Libre' }, { id: 'b', nombre: 'Primera' }, { id: 'c', nombre: 'Nuevo' }];
    const stats = { a: { tabla: [{ nombre: 'Tigres', pts: 9, pj: 3 }] }, b: { tabla: [{ nombre: 'Pumas', pts: 0, pj: 0 }] } };
    assert.deepEqual(punterosDeTorneos(torneos, stats), [{ equipo: 'Tigres', pts: 9, pj: 3, torneoId: 'a', torneo: 'Libre' }]);
});

test('quiniela: ficha del partido y limpieza', () => {
    const f = fichaPartido({ local: 'Tigres', visitor: 'Pumas', torneoId: 't1', torneo: 'Libre', dia: 'Lunes', hora: '19:00' }, new Date(2026, 11, 6));
    assert.deepEqual(f, { l: 'Tigres', v: 'Pumas', t: 't1', n: 'Libre', d: 'Lunes', h: '19:00', s: '2026-12-06' });
    assert.deepEqual(Object.keys(limpiarFichas({ a: f, b: f, c: { l: '' } }, { a: 'L', c: 'E' })), ['a'], 'sin pronóstico o sin equipos se quita');
});

test('quiniela: historial de semanas pasadas, calificado con lo cargado', () => {
    const f = (l, v, h) => ({ l, v, t: 't1', n: 'Libre', d: 'Lunes', h, s: '2026-12-06' });
    const pron = {
        '2026-W50|rapido|Lunes-20:00': 'L', '2026-W50|rapido|Lunes-19:00': 'V',
        '2026-W50|rapido|Lunes-21:00': 'E', '2026-W49|rapido|Lunes-19:00': 'L', '2026-W51|rapido|Lunes-19:00': 'L',
    };
    const fichas = { '2026-W50|rapido|Lunes-20:00': f('A', 'B', '20:00'), '2026-W50|rapido|Lunes-19:00': f('C', 'D', '19:00'), '2026-W50|rapido|Lunes-21:00': f('E', 'F', '21:00') };
    const res = { A: [3, 1], C: [2, 2] };
    const h = historialQuiniela(pron, fichas, fi => res[fi.l] || null, '2026-W51');
    assert.deepEqual(h.map(s => s.semana), ['2026-W50', '2026-W49'], 'sin la semana actual, de la más reciente a la más vieja');
    assert.deepEqual(h[0].partidos.map(p => [p.key, p.estado]), [['Lunes-19:00', 'mal'], ['Lunes-20:00', 'ok'], ['Lunes-21:00', 'pendiente']]);
    assert.equal(h[0].aciertos, 1); assert.equal(h[0].calificados, 2); assert.equal(h[0].total, 3);
    assert.equal(h[0].inicio.getDate(), 6);
    assert.equal(h[1].partidos[0].estado, 'sinDatos', 'pronóstico de antes del historial');
});

// ---------- Salón de la fama ----------

test('salón: campeones, subcampeón, goleadores y equipos más ganadores', () => {
    const t1 = { ...torneo, configLiguilla: { campeon: 'Tigres', rondas: { Final: [{ local: 'Pumas', visitante: 'Tigres' }] } } };
    const t2 = { id: 'liga2', nombre: 'Liga 2', equipos: [{ nombre: 'TIGRES' }], games: [partido('2026-12-01T00:00:00Z', 'TIGRES', [j('Z', 1)], 'Osos', [])], configLiguilla: { campeon: 'TIGRES' } };
    const sin = { id: 'liga3', nombre: 'Sin campeón', games: [] };
    const c = campeones([t1, sin, t2]);
    assert.deepEqual(c.map(x => x.torneoId), ['liga2', 'liga1'], 'el más reciente primero');
    assert.equal(c[1].subcampeon, 'Pumas');
    assert.deepEqual(c[1].goleadores.map(g => [g.nombre, g.goles]), [['Ana Ruiz', 4], ['X', 4]], 'empatados, los dos');
    const e = equiposMasGanadores(c);
    assert.equal(e[0].titulos, 2, 'Tigres y TIGRES cuentan juntos');
    assert.equal(e.length, 1, 'el subcampeón sin títulos no sale');
});

test('salón: récords', () => {
    const r = recordsHistoricos([torneo]);
    assert.deepEqual(r.mayorGoleada.marcador, [4, 1]);
    assert.equal(r.masGoles.total, 5);
    assert.equal(r.masGolesJugador.nombre, 'Ana Ruiz');
    assert.equal(r.masGolesJugador.goles, 3);
    assert.deepEqual(r.hatTricks.map(h => [h.jugadorId, h.veces]), [['a', 1]]);
    assert.deepEqual(recordsHistoricos([]), { mayorGoleada: null, masGoles: null, masGolesJugador: null, hatTricks: [] });
});

// ---------- Quiniela ----------

test('quiniela: signo, cierre y calificación', () => {
    assert.equal(signoDe([2, 1]), 'L');
    assert.equal(signoDe([1, 1]), 'E');
    assert.equal(signoDe([0, 3]), 'V');
    assert.equal(signoDe(null), null);
    const fecha = new Date(2026, 11, 14, 12);
    const antes = new Date(2026, 11, 14, 18, 59).getTime(), despues = new Date(2026, 11, 14, 19, 0).getTime();
    assert.equal(cerrado({ fecha, hora: '19:00' }, antes), false);
    assert.equal(cerrado({ fecha, hora: '19:00' }, despues), true);
    assert.equal(cerrado({ fecha, hora: '19:00', enVivo: true }, antes), true);
    assert.equal(cerrado({ fecha, hora: 'x' }, antes), true, 'sin hora válida no se pronostica');

    const k = (key) => clavePronostico('2026-W50', 'rapido', key);
    const pron = { [k('Lunes-19:00')]: 'L', [k('Lunes-20:00')]: 'E', [k('Martes-19:00')]: 'V' };
    const r = calificar(pron, [
        { clave: k('Lunes-19:00'), marcador: [3, 1], finalizado: true },
        { clave: k('Lunes-20:00'), marcador: [2, 1], finalizado: true },
        { clave: k('Martes-19:00'), marcador: null, finalizado: false },
        { clave: k('Martes-20:00'), marcador: [1, 1], finalizado: true },
    ]);
    assert.deepEqual({ a: r.aciertos, c: r.calificados, p: r.pronosticados, t: r.total }, { a: 1, c: 2, p: 3, t: 4 });
    assert.equal(r.detalle[k('Lunes-20:00')], 'mal');
    assert.equal(r.detalle[k('Martes-20:00')], null, 'sin pronóstico no se califica');
});

test('quiniela: limpia semanas viejas y valores raros', () => {
    const p = {};
    for (let w = 1; w <= 10; w++) p[`2026-W${w}|rapido|Lunes-19:00`] = 'L';
    p['2026-W10|rapido|Lunes-20:00'] = 'X';
    p['basura'] = 'L';
    const l = limpiar(p, 3);
    assert.deepEqual(Object.keys(l).sort(), ['2026-W10|rapido|Lunes-19:00', '2026-W8|rapido|Lunes-19:00', '2026-W9|rapido|Lunes-19:00']);
    assert.match(textoQuiniela({ semana: '2026-W50', cancha: 'Fútbol rápido', aciertos: 5, calificados: 7, url: 'https://x' }), /semana 50 en Fútbol rápido: 5 de 7 aciertos/);
    assert.match(textoQuiniela({ semana: '2026-W50', cancha: 'F7', aciertos: 0, calificados: 0 }), /ya hice mis pronósticos/);
});

// ---------- MVP de la afición ----------

test('votos: ruta solo con formatos válidos y votante nuevo', () => {
    const g = torneo.games[0];
    const r = rutaVotos('liga1', g);
    assert.match(r, /^votos_mvp\/liga1\/[a-z0-9]{6,12}$/);
    assert.equal(rutaVotos('liga/1', g), null);
    assert.equal(rutaVotos('liga1', { timestamp: null }), null);
    let n = 0;
    const v = nuevoVotante(() => (n++ % 36) / 36);
    assert.match(v, FORMATO_VOTANTE);
    assert.match(nuevoVotante(), FORMATO_VOTANTE);
    assert.ok(FORMATO_TORNEO.test('AbC_12-x') && FORMATO_PARTIDO.test('mi0z8a00'));
});

test('votos: candidatos, ventana y conteo', () => {
    const g = torneo.games[0];
    const c = candidatosDe(g);
    assert.deepEqual(c.map(x => x.clave), ['id:a', 'n:tigres|beto', 'id:c']);
    const t0 = new Date(g.timestamp).getTime();
    assert.equal(votacionAbierta(g, t0 + 60_000), true);
    assert.equal(votacionAbierta(g, t0 + 2 * 3600_000), false);
    assert.equal(votacionAbierta({ timestamp: null }, t0), false);
    assert.equal(minutosRestantes(g, t0 + 60 * 60_000), 60);
    assert.equal(minutosRestantes(g, t0 + 3 * 3600_000), 0);

    const votos = {
        v1: { j: 'id:a', t: t0 + 1000 },
        v2: { j: 'id:a', t: t0 + 2000 },
        v3: { j: 'id:c', t: t0 + 3000 },
        v4: { j: 'id:intruso', t: t0 + 3000 },       // no jugó
        v5: { j: 'id:c', t: t0 + 3 * 3600_000 },     // fuera de tiempo
        v6: null,
    };
    const r = contarVotos(votos, g);
    assert.equal(r.total, 3);
    assert.deepEqual(r.lista.map(x => [x.clave, x.votos, x.pct]), [['id:a', 2, 67], ['id:c', 1, 33], ['n:tigres|beto', 0, 0]]);
    assert.deepEqual(r.ganadores, ['id:a']);
    assert.deepEqual(contarVotos({}, g).ganadores, []);
});

test('votos: las reglas de Realtime Database piden los mismos formatos', () => {
    const reglas = JSON.parse(readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8')).rules.votos_mvp;
    const escribir = reglas.$torneo.$partido.$votante['.write'];
    for (const pedazo of ['/^[A-Za-z0-9_-]+$/', '$torneo.length <= 60', '/^[a-z0-9]+$/', '$partido.length >= 6', '$partido.length <= 12', '$votante.length >= 16', '$votante.length <= 24', '!data.exists()']) {
        assert.ok(escribir.includes(pedazo), pedazo);
    }
    assert.equal(reglas.$torneo.$partido.$votante.t['.validate'], 'newData.val() === now');
    // Mismos límites que los formatos de votos-mvp.js
    assert.equal(FORMATO_TORNEO.source, '^[A-Za-z0-9_-]{1,60}$');
    assert.equal(FORMATO_PARTIDO.source, '^[a-z0-9]{6,12}$');
    assert.equal(FORMATO_VOTANTE.source, '^[a-z0-9]{16,24}$');
});

// ---------- Afición: cara a cara, zona, semana, goles, quiniela y avisos ----------

test('cara a cara: cuenta victorias, empates y goles desde el punto de vista del primero', () => {
    const h = [
        partido('2026-11-01', 'Tigres', [j('A', 3)], 'Pumas', [j('B', 1)]),
        partido('2026-11-08', 'Pumas', [j('B', 2)], 'Tigres', [j('A', 2)], { ganadorShootouts: 'Pumas' }),
        partido('2026-11-15', 'Pumas', [j('B', 0)], 'Tigres', [j('A', 0)], { empateDesempate: true }),
    ];
    const r = resumenCaraACara(h, 'tigres');
    assert.equal(r.partidos, 3);
    assert.equal(r.ganaA, 1);
    assert.equal(r.ganaB, 1);
    assert.equal(r.empates, 1);
    assert.equal(r.golesA, 5);
    assert.equal(r.golesB, 3);
    assert.deepEqual(resumenCaraACara([], 'x'), { partidos: 0, ganaA: 0, ganaB: 0, empates: 0, golesA: 0, golesB: 0 });
});

test('zona de liguilla: ventaja dentro y puntos que faltan fuera', () => {
    const tabla = [['A', 12], ['B', 10], ['C', 9], ['D', 7], ['E', 5], ['F', 7]].map(([nombre, pts]) => ({ nombre, pts, pj: 4 }));
    assert.deepEqual(zonaDeEquipo(tabla, 4, 'b'), { posicion: 2, dentro: true, ventaja: 5, texto: 'En zona de liguilla · 5 pts sobre el 5º' });
    assert.equal(zonaDeEquipo(tabla, 4, 'D').texto, 'En zona de liguilla · 2 pts sobre el 5º');
    assert.deepEqual(zonaDeEquipo(tabla, 4, 'E'), { posicion: 5, dentro: false, faltan: 2, texto: 'A 2 pts de la zona de liguilla' });
    assert.equal(zonaDeEquipo(tabla, 4, 'F').texto, 'Empatado en puntos con el último lugar de la zona');
    assert.equal(zonaDeEquipo(tabla, 4, 'Z'), null);
    assert.equal(zonaDeEquipo(tabla.map(f => ({ ...f, pj: 0 })), 4, 'A'), null);
    assert.equal(zonaDeEquipo(tabla.slice(0, 4), 4, 'A'), null, 'si todos clasifican no hay zona que pelear');
});

test('resumen de la semana: más goles, goleada y figura', () => {
    const ps = [
        { key: 'a', finalizado: true, m: [5, 4], g: [{ nombre: 'Ana', jugadorId: 'j1', goles: 3, equipo: 'X' }] },
        { key: 'b', finalizado: true, m: [6, 0], g: [{ nombre: 'Ana', jugadorId: 'j1', goles: 1, equipo: 'X' }, { nombre: 'Beto', goles: 2, equipo: 'Y' }] },
        { key: 'c', finalizado: false, m: null, g: [] },
    ];
    const r = resumenDeSemana(ps, p => p.m, p => p.g);
    assert.equal(r.jugados, 2);
    assert.equal(r.goles, 15);
    assert.equal(r.promedio, 7.5);
    assert.equal(r.masGoles.p.key, 'a');
    assert.equal(r.goleada.p.key, 'b');
    assert.equal(r.goleada.diferencia, 6);
    assert.equal(r.figura.nombre, 'Ana');
    assert.equal(r.figura.goles, 4);
    assert.equal(resumenDeSemana([ps[2]], p => p.m, p => p.g), null);
    // La goleada no repite el partido con más goles
    assert.equal(resumenDeSemana([ps[1]], p => p.m, p => p.g).goleada, null);
});

test('serie de goles del jugador: del más viejo al más reciente', () => {
    const ps = [{ goles: 0, rival: 'C' }, { goles: 3, rival: 'B', mvp: true }, { goles: 1, rival: 'A' }];
    const s = serieDeGoles(ps);
    assert.deepEqual(s.barras.map(b => b.rival), ['A', 'B', 'C']);
    assert.deepEqual(s.barras.map(b => b.alto), [33, 100, 0]);
    assert.equal(s.conGol, 2);
    assert.equal(s.mejor.rival, 'B');
    assert.equal(serieDeGoles([]).mejor, null);
});

test('puntaje de la quiniela: total, porcentaje, mejor semana y racha', () => {
    const hist = [
        { semana: 'W50', aciertos: 4, calificados: 8 },
        { semana: 'W49', aciertos: 1, calificados: 6 },
        { semana: 'W48', aciertos: 5, calificados: 6 },
        { semana: 'W47', aciertos: 0, calificados: 0 },
    ];
    const r = puntajeQuiniela(hist, { aciertos: 2, calificados: 3 });
    assert.equal(r.semanas, 4);
    assert.equal(r.aciertos, 12);
    assert.equal(r.calificados, 23);
    assert.equal(r.porcentaje, 52);
    assert.equal(r.mejor.semana, 'W48');
    assert.equal(r.racha, 2, 'esta semana y la W50; la W49 la corta');
    assert.equal(puntajeQuiniela([], null), null);
});

test('avisos de Mi equipo: empezó, gol a favor, gol en contra y terminó', () => {
    const v = (lg, vg, status = 'live') => fotoVivo({ partidoKey: 'Lunes-19:00', status, local: { nombre: 'Tigres', goles: lg }, visitor: { nombre: 'Pumas', goles: vg } });
    assert.deepEqual(avisosDeVivo(null, v(0, 0), 'Tigres').map(a => a.tipo), ['inicio']);
    assert.deepEqual(avisosDeVivo(v(0, 0), v(1, 0), 'tigres').map(a => a.tipo), ['gol']);
    assert.equal(avisosDeVivo(v(0, 0), v(1, 0), 'Tigres')[0].texto, '¡Gol de Tigres! Tigres 1–0 Pumas');
    assert.deepEqual(avisosDeVivo(v(1, 0), v(1, 1), 'Tigres').map(a => a.tipo), ['golContra']);
    assert.deepEqual(avisosDeVivo(v(1, 0), v(1, 1), 'Pumas').map(a => a.tipo), ['gol']);
    assert.deepEqual(avisosDeVivo(v(2, 1), v(2, 1, 'finished'), 'Tigres').map(a => a.tipo), ['final']);
    assert.deepEqual(avisosDeVivo(v(2, 1), null, 'Tigres').map(a => a.tipo), ['final']);
    assert.deepEqual(avisosDeVivo(v(0, 0), v(1, 0), 'Rayados'), [], 'otro equipo no avisa');
    assert.deepEqual(avisosDeVivo(v(1, 0), v(1, 0), 'Tigres'), []);
});
