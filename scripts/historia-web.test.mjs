// Pruebas de public-index/historia-web.js: temporadas, récords, página de un torneo, centro de actividad,
// tarjetas para compartir, quiniela por temporada e insignias, y comparar equipos.
// Solo web pública (no tiene espejo en la app).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    salonDeTemporada, recordsDeJugadores, masFinales, rachasDeTorneo, mayorRacha,
    rutaTorneo, leerRutaTorneo, resumenTorneo, actividadReciente,
    tarjetaCampeon, tarjetaTabla, tarjetaGoleadores, tarjetaSemana, tarjetaQuiniela,
    quinielaPorTemporada, insigniasQuiniela, compararEquipos,
} from '../public/js/public-index/historia-web.js';
import { entradaSalon } from '../public/js/public-index/resumenes-torneo.js';

const j = (nombre, goles = 0, extra = {}) => ({ nombre, goles, faltas: 0, ...extra });
const partido = (ts, local, jl, visitor, jv, extra = {}) => ({ timestamp: ts, local: { nombre: local, jugadores: jl }, visitor: { nombre: visitor, jugadores: jv }, ...extra });
const equipos = (...ns) => ns.map(nombre => ({ nombre, jugadores: [] }));

// Tigres gana 3 seguidos; Pumas gana el último por desempate
const liga = {
    id: 'liga', nombre: 'Liga Libre', status: 'activo', cancha: 'rapido',
    equipos: equipos('Tigres', 'Pumas', 'Leones'),
    games: [
        partido('2026-11-02T20:00:00.000Z', 'Tigres', [j('Ana', 3, { jugadorId: 'a' })], 'Pumas', [j('Carlos', 1)]),
        partido('2026-11-09T20:00:00.000Z', 'Leones', [j('X', 0)], 'Tigres', [j('Ana', 4, { jugadorId: 'a' })]),
        partido('2026-11-16T20:00:00.000Z', 'Tigres', [j('Ana', 1, { jugadorId: 'a' })], 'Leones', [j('X', 0)]),
        partido('2026-11-23T20:00:00.000Z', 'Pumas', [j('Carlos', 2)], 'Leones', [j('X', 2)], { ganadorShootouts: 'Pumas' }),
    ],
};

test('temporadas: el salón solo con los torneos del año y su resumen', () => {
    const viejo = { id: 'v', nombre: 'Copa 2025', cancha: 'f7', equipos: equipos('Halcones', 'Tigres'), configLiguilla: { campeon: 'Halcones' },
        games: [partido('2025-06-01T20:00:00.000Z', 'Halcones', [j('Beto', 5)], 'Tigres', [j('Ana', 0)])] };
    const resumen = { torneos: { v: entradaSalon(viejo) } };
    const activo = { ...liga, configLiguilla: { campeon: 'Tigres' } };

    const todas = salonDeTemporada(resumen, [activo], null);
    assert.equal(todas.campeones.length, 2);
    assert.equal(todas.temporada, undefined);

    const s2025 = salonDeTemporada(resumen, [activo], 2025);
    assert.deepEqual(s2025.campeones.map(c => c.campeon), ['Halcones']);
    assert.deepEqual(s2025.temporada, { anio: 2025, torneos: 1, equipos: 2 });
    assert.equal(s2025.records.mayorGoleada.marcador[0], 5);

    const s2026 = salonDeTemporada(resumen, [activo], 2026);
    assert.deepEqual(s2026.campeones.map(c => c.campeon), ['Tigres']);
    assert.deepEqual(s2026.temporada, { anio: 2026, torneos: 1, equipos: 3 });
    assert.equal(s2026.records.masGolesJugador.goles, 4);
});

test('récords de jugadores: el primero de cada lista, con unidad y empatados', () => {
    const listas = {
        goles: [{ id: 'a', nombre: 'Ana', goles: 40 }, { id: 'b', nombre: 'Beto', goles: 40 }, { id: 'c', nombre: 'Caro', goles: 30 }],
        partidos: [{ id: 'b', nombre: 'Beto', partidos: 1 }],
        campeonatos: [],
        mvp: [{ id: 'a', nombre: 'Ana', mvp: 0 }],
    };
    const r = recordsDeJugadores(listas);
    assert.deepEqual(r.map(x => x.campo), ['goles', 'partidos']);
    assert.equal(r[0].titulo, 'Máximo goleador histórico');
    assert.equal(r[0].texto, '40 goles');
    assert.equal(r[0].empatados, 1);
    assert.equal(r[1].texto, '1 partido');
    assert.deepEqual(recordsDeJugadores(null), []);
});

test('más finales: el equipo que más finales jugó (2 o más)', () => {
    assert.equal(masFinales([{ equipo: 'A', titulos: 2, finales: 2 }, { equipo: 'B', titulos: 1, finales: 3 }]).equipo, 'B');
    assert.equal(masFinales([{ equipo: 'A', titulos: 1, finales: 1 }]), null);
    assert.equal(masFinales([]), null);
});

test('rachas de victorias: actual, mejor y la mayor de varios torneos', () => {
    const r = Object.fromEntries(rachasDeTorneo(liga).map(x => [x.equipo, x]));
    assert.equal(r.Tigres.mejor, 3);
    assert.equal(r.Tigres.actual, 3);
    assert.equal(r.Pumas.actual, 1); // ganó en desempate
    assert.equal(r.Leones.mejor, 0);
    const m = mayorRacha([liga]);
    assert.equal(m.equipo, 'Tigres');
    assert.equal(m.mejor, 3);
    assert.equal(m.viva, true);
    assert.equal(mayorRacha([{ id: 'x', equipos: [], games: [] }]), null);
});

test('página de un torneo: ruta, tabla, goleadores, campeón y promedio', () => {
    assert.equal(rutaTorneo('a b'), '/torneo/a%20b');
    assert.equal(leerRutaTorneo('/torneo/a%20b'), 'a b');
    assert.equal(leerRutaTorneo('/torneos/f7'), null);
    const rt = resumenTorneo({ ...liga, configLiguilla: { campeon: 'Tigres' } });
    assert.equal(rt.tabla[0].nombre, 'Tigres');
    assert.equal(rt.goleadores[0].nombre, 'Ana');
    assert.equal(rt.goleadores[0].goles, 8);
    assert.equal(rt.campeon, 'Tigres');
    assert.equal(rt.jugados, 4);
    assert.equal(rt.goles, 13);
    assert.equal(rt.promedio, '3.3');
    assert.equal(resumenTorneo(null), null);
});

test('centro de actividad: recientes, destacados, hat-tricks y novedades', () => {
    const ahora = new Date('2026-11-24T12:00:00.000Z').getTime();
    const a = actividadReciente([liga, { id: 'z', status: 'inactivo', games: [partido('2026-11-23T21:00:00.000Z', 'Q', [j('q', 9)], 'R', [])] }], { ahora, n: 3, dias: 15 });
    assert.equal(a.recientes.length, 3);
    assert.equal(a.recientes[0].local, 'Pumas'); // el inactivo no cuenta
    assert.equal(a.recientes[0].ganador, 'Pumas');
    // En 15 días: los partidos del 9, 16 y 23 de noviembre; la goleada es el 0-4
    assert.deepEqual(a.destacados.goleada.marcador, [0, 4]);
    assert.deepEqual(a.destacados.masGoles.marcador, [2, 2]);
    assert.equal(a.destacados.empate, null); // el empate ya salió como el de más goles
    assert.equal(a.hatTricks.length, 1);
    assert.equal(a.hatTricks[0].goles, 4);
    assert.equal(a.hatTricks[0].rival, 'Leones');
    assert.ok(a.novedades.some(x => x.tipo === 'racha' && x.equipo === 'Tigres' && /3 victorias/.test(x.texto)));

    const conCampeon = actividadReciente([{ ...liga, status: 'liguilla', configLiguilla: { campeon: 'Tigres' } }], { ahora });
    assert.equal(conCampeon.novedades[0].tipo, 'campeon');
    assert.ok(!conCampeon.novedades.some(x => x.tipo === 'liguilla'));
    const enLiguilla = actividadReciente([{ ...liga, status: 'liguilla' }], { ahora });
    assert.ok(enLiguilla.novedades.some(x => x.tipo === 'liguilla'));

    // Sin partidos en la ventana: usa los últimos 20
    const tarde = actividadReciente([liga], { ahora: new Date('2027-03-01').getTime() });
    assert.ok(tarde.destacados.goleada);
});

test('nuevo líder: cuando el primero subió con la última fecha', () => {
    const t = { id: 't', nombre: 'Copa', status: 'activo', equipos: equipos('A', 'B'), games: [
        partido('2026-11-01T20:00:00.000Z', 'B', [j('b', 1)], 'A', [j('a', 0)]),
        partido('2026-11-08T20:00:00.000Z', 'A', [j('a', 3)], 'B', [j('b', 0)]),
    ] };
    const n = actividadReciente([t], { ahora: new Date('2026-11-09').getTime() }).novedades;
    assert.ok(n.some(x => x.tipo === 'lider' && x.equipo === 'A'));
});

test('tarjetas: campeón, tabla, goleadores, semana y quiniela', () => {
    const rt = resumenTorneo({ ...liga, configLiguilla: { campeon: 'Tigres' } });
    const c = tarjetaCampeon(rt, '#123456');
    assert.equal(c.etiqueta, 'Campeón');
    assert.equal(c.destacado.nombre, 'Tigres');
    assert.equal(c.filas.lista[0].nombre, 'Ana');
    assert.equal(c.subtitulo, '2026');
    assert.equal(tarjetaCampeon({ ...rt, campeon: null }), null);

    const t = tarjetaTabla('Liga Libre', rt.tabla, '#123456', 2);
    assert.equal(t.filas.lista.length, 2);
    assert.equal(t.filas.lista[0].valor, rt.tabla[0].pts);
    assert.match(t.filas.lista[0].detalle, /PJ · DG \+/);
    assert.equal(tarjetaTabla('x', [], '#000'), null);

    const g = tarjetaGoleadores('Liga Libre', rt.goleadores, '#123456');
    assert.equal(g.filas.lista[0].valor, 8);
    assert.ok(!/[/:]/.test(g.archivo.replace('.jpg', '')));

    const semana = { jugados: 4, goles: 13, promedio: 3.3, masGoles: { p: { local: 'A', visitor: 'B' }, m: [2, 2], goles: 4 }, goleada: { p: { local: 'C', visitor: 'D' }, m: [0, 4], diferencia: 4 }, figura: { nombre: 'Ana', goles: 7, equipo: 'Tigres' } };
    const s = tarjetaSemana(semana, { cancha: 'Fútbol rápido', rango: '16–22 nov', color: '#0a0' });
    assert.equal(s.filas.lista.length, 2);
    assert.match(s.destacado.sub, /7 goles/);
    assert.equal(tarjetaSemana(null, {}), null);

    const q = tarjetaQuiniela({ semana: '2026-W48', cancha: 'Fútbol rápido', actual: { aciertos: 3, calificados: 4 }, puntaje: { porcentaje: 70, racha: 3, semanas: 5 }, color: '#000' });
    assert.equal(q.subtitulo, 'Semana 48');
    assert.deepEqual(q.cifras.map(x => x.valor), ['3/4', '70%', 3]);
    assert.equal(tarjetaQuiniela({ semana: '2026-W48', cancha: 'x', actual: null, puntaje: null }), null);
});

test('quiniela por temporada e insignias', () => {
    const historial = [
        { semana: '2026-W47', aciertos: 3, calificados: 3 },
        { semana: '2026-W46', aciertos: 2, calificados: 4 },
        { semana: '2025-W50', aciertos: 1, calificados: 4 },
        { semana: '2025-W49', aciertos: 0, calificados: 0 },
    ];
    const t = quinielaPorTemporada(historial, { semana: '2026-W48', aciertos: 1, calificados: 2 });
    assert.deepEqual(t, [
        { anio: 2026, semanas: 3, aciertos: 6, calificados: 9, porcentaje: 67 },
        { anio: 2025, semanas: 1, aciertos: 1, calificados: 4, porcentaje: 25 },
    ]);
    const ins = insigniasQuiniela(historial, { semana: '2026-W48', aciertos: 1, calificados: 2 });
    const logradas = ins.filter(i => i.logrado).map(i => i.id);
    assert.deepEqual(logradas, ['debut', 'perfecta', 'racha']);
    assert.equal(ins[0].logrado, true);
    assert.ok(insigniasQuiniela([], null).every(i => !i.logrado));
});

test('comparar equipos: filas con ganador y cara a cara', () => {
    const c = compararEquipos(liga, 'Tigres', 'leones');
    const fila = (e) => c.filas.find(f => f.etiqueta === e);
    assert.equal(fila('Lugar').gana, 'a');
    assert.equal(fila('Puntos').gana, 'a');
    assert.equal(fila('Goles en contra').gana, 'a'); // Tigres 0 en contra vs 7 de Leones: menos gana
    assert.equal(c.caraACara.partidos, 2);
    assert.equal(c.caraACara.ganaA, 2);
    assert.equal(c.partidos[0].timestamp, '2026-11-16T20:00:00.000Z');
    assert.equal(compararEquipos(liga, 'Tigres', 'Tigres'), null);
    assert.equal(compararEquipos(liga, 'Tigres', 'Nadie'), null);
});

test('actividad: una racha por torneo y 5 a lo más', () => {
    const torneoConRachas = (id) => ({
        id, nombre: 'T' + id, status: 'activo', equipos: equipos('A', 'B', 'C', 'D'),
        games: [1, 2, 3].flatMap(k => [
            partido(`2026-11-0${k}T20:00:00.000Z`, 'A', [j('a', 2)], 'B', [j('b', 0)]),
            partido(`2026-11-0${k}T21:00:00.000Z`, 'C', [j('c', 2)], 'D', [j('d', 0)]),
        ]),
    });
    const n = actividadReciente([1, 2, 3, 4, 5, 6, 7].map(k => torneoConRachas('t' + k)), { ahora: new Date('2026-11-04').getTime() }).novedades;
    const rachas = n.filter(x => x.tipo === 'racha');
    assert.equal(rachas.length, 5);
    assert.equal(new Set(rachas.map(x => x.torneoId)).size, 5);
    assert.ok(rachas.every(x => !('n' in x)));
});
