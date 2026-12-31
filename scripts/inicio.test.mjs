// Inicio del panel (admin/inicio-calc.js). Espejo de InicioTest.kt (app): mismos casos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    ATRASO_MIN, minutosDe, partidosDelDia, resumenDelDia, actividadTorneos, porcentaje, avisosInicio, accesosPara, suspendidosHoy,
    tiendaInicio, textoHora, MAX_MAS_VENDIDOS, estadoTorneos, figurasSemana, MAX_GOLEADORES, lunesDe,
} from '../public/js/admin/inicio-calc.js';

const PARTIDOS = {
    'Lunes-17:30': { local: 'Tigres', visitor: 'Lobos', nombreTorneo: 'Liga A', torneoId: 'a' },
    'Lunes-15:00': { local: { nombre: 'Pumas' }, visitor: { nombre: 'Halcones' }, nombreTorneo: 'Liga A', torneoId: 'a', status: 'finalizado' },
    'Lunes-15:50': { local: 'Rayos', visitor: 'Toros', nombreTorneo: 'Copa B', torneoId: 'b' },
    'Lunes-16:40': { local: 'Águilas', visitor: null, nombreTorneo: 'Copa B', torneoId: 'b' },
    'Lunes-18:20': { local: null, visitor: null },
    'Martes-15:30': { local: 'Tigres', visitor: 'Rayos', nombreTorneo: 'Liga A', torneoId: 'a', status: 'finalizado' },
};

test('minutos de una hora', () => {
    assert.equal(minutosDe('00:00'), 0);
    assert.equal(minutosDe('17:30'), 1050);
    assert.equal(minutosDe('9:05'), 545);
});

test('partidos del día: solo con local, en el orden del horario y con nombres de texto u objeto', () => {
    const l = partidosDelDia(PARTIDOS, 'Lunes');
    assert.deepEqual(l.map(p => p.hora), ['15:00', '15:50', '16:40', '17:30']);
    assert.equal(l[0].local, 'Pumas');
    assert.equal(l[0].finalizado, true);
    assert.equal(l[2].visitor, null);
    assert.deepEqual(partidosDelDia(PARTIDOS, 'Sábado'), []);
    assert.deepEqual(partidosDelDia(null, 'Lunes'), []);
});

test('resumen del día sin hora (otro día): nada atrasado, siguiente es el primero con rival', () => {
    const r = resumenDelDia(PARTIDOS, 'Lunes');
    assert.equal(r.total, 4);
    assert.equal(r.jugados, 1);
    assert.equal(r.pendientes, 3);
    assert.equal(r.sinRival, 1);
    assert.deepEqual(r.atrasados, []);
    assert.deepEqual(r.proximos.map(p => p.hora), ['15:50', '16:40', '17:30']);
    assert.equal(r.siguiente.hora, '15:50');
});

test('resumen de hoy: con rival y más de una hora sin resultado se avisa como atrasado', () => {
    // 15:50 + 60 min = 16:50; a las 16:51 ya está atrasado. 16:40 no tiene rival: nunca se atrasa.
    const r = resumenDelDia(PARTIDOS, 'Lunes', minutosDe('16:51'));
    assert.deepEqual(r.atrasados.map(p => p.hora), ['15:50']);
    assert.deepEqual(r.proximos.map(p => p.hora), ['16:40', '17:30']);
    assert.equal(r.siguiente.hora, '17:30');
    // Justo en el límite todavía no
    assert.deepEqual(resumenDelDia(PARTIDOS, 'Lunes', minutosDe('15:50') + ATRASO_MIN).atrasados, []);
});

test('el partido en vivo no se atrasa ni es el siguiente', () => {
    const r = resumenDelDia(PARTIDOS, 'Lunes', minutosDe('17:00'), 'Lunes-15:50');
    assert.deepEqual(r.atrasados, []);
    assert.equal(r.enJuego.hora, '15:50');
    assert.equal(r.proximos[0].enVivo, true);
    assert.equal(r.siguiente.hora, '17:30');
    // Una clave en vivo que ya está finalizada no cuenta
    assert.equal(resumenDelDia(PARTIDOS, 'Lunes', null, 'Lunes-15:00').enJuego, null);
});

test('resumen sin partidos', () => {
    const r = resumenDelDia({}, 'Lunes', 600);
    assert.equal(r.total, 0);
    assert.equal(r.siguiente, null);
});

test('actividad por torneo en la semana: programados y jugados, de más a menos', () => {
    assert.deepEqual(actividadTorneos(PARTIDOS), [
        { id: 'a', nombre: 'Liga A', programados: 3, jugados: 2 },
        { id: 'b', nombre: 'Copa B', programados: 2, jugados: 0 },
    ]);
    assert.deepEqual(actividadTorneos(undefined), []);
    // De un torneo corto, el nombre va sin la ronda
    assert.equal(actividadTorneos({ 'Lunes-15:00': { local: 'A', visitor: 'B', nombreTorneo: 'Copa - Final', torneoId: 'c', corto: 'F' } })[0].nombre, 'Copa');
});

test('porcentaje entero', () => {
    assert.equal(porcentaje(2, 3), 67);
    assert.equal(porcentaje(0, 0), 0);
});

test('avisos: cada rol ve solo lo suyo, primero las alertas', () => {
    const dia = resumenDelDia(PARTIDOS, 'Lunes', minutosDe('16:51'));
    const turnos = [{ cajeroNombre: 'Ana' }, { cajeroNombre: 'Luis' }];
    const cuentas = { vencidoCent: 0, semanaCent: 150000 };

    const admin = avisosInicio({ rol: 'admin', dia, turnosAbiertos: turnos, cuentas });
    assert.deepEqual(admin.map(a => a.texto), [
        '1 partido de hoy sin resultado',
        '1 partido de hoy sin rival',
        '$1,500.00 por pagar esta semana',
        '2 turnos de caja abiertos: Ana, Luis',
    ]);
    assert.deepEqual(admin.map(a => a.tono), ['alerta', 'alerta', 'info', 'info']);

    const vencidas = avisosInicio({ rol: 'admin', cuentas: { vencidoCent: 5000, semanaCent: 100 } });
    assert.deepEqual(vencidas.map(a => a.texto), ['Compras vencidas por $50.00']);

    const arbitro = avisosInicio({ rol: 'arbitro', dia, turnosAbiertos: turnos, cuentas });
    assert.deepEqual(arbitro.map(a => a.texto), ['1 partido de hoy sin resultado']);

    assert.deepEqual(avisosInicio({ rol: 'cajero', dia, turnosAbiertos: turnos, cuentas, miTurno: null }).map(a => a.url), ['/admin/tienda/caja']);
    // Con turno, o mientras no se sabe, el cajero no tiene avisos
    assert.deepEqual(avisosInicio({ rol: 'cajero', miTurno: { id: 't' } }), []);
    assert.deepEqual(avisosInicio({ rol: 'cajero' }), []);
    assert.deepEqual(avisosInicio({ rol: 'admin', turnosAbiertos: [{ cajeroNombre: 'Ana' }] }).map(a => a.texto), ['1 turno de caja abierto: Ana']);
});

test('accesos directos: solo los que el usuario puede abrir', () => {
    const cajero = [
        { id: 'inicio', url: '/admin/', permitidas: [] },
        { id: 'tienda', url: '/admin/tienda/caja', permitidas: [{ id: 'caja', url: '/admin/tienda/caja' }] },
        { id: 'cobros', url: '/admin/cobros/equipos', permitidas: [{ id: 'equipos', url: '/admin/cobros/equipos' }, { id: 'rentas', url: '/admin/cobros/rentas' }, { id: 'historial', url: '/admin/cobros/historial' }] },
        { id: 'cuenta', url: '/admin/cuenta', permitidas: [{ id: 'index', url: '/admin/cuenta' }] },
    ];
    assert.deepEqual(accesosPara(cajero).map(a => a.nombre), ['Caja', 'Cuotas de equipos', 'Rentas', 'Historial de cobros', 'Mi cuenta']);
    assert.equal(accesosPara(cajero)[0].url, '/admin/tienda/caja');

    const arbitro = [
        { id: 'partidos', url: '/admin/partidos', permitidas: [{ id: 'index', url: '/admin/partidos' }, { id: 'marcador', url: '/admin/partidos/marcador' }] },
        { id: 'cuenta', url: '/admin/cuenta', permitidas: [{ id: 'index', url: '/admin/cuenta' }] },
    ];
    assert.deepEqual(accesosPara(arbitro).map(a => a.url), ['/admin/partidos', '/admin/cuenta']);

    const admin = [
        ...arbitro, ...cajero.slice(1, 3),
        { id: 'jornada', url: '/admin/jornada', permitidas: [] },
        { id: 'torneos', url: '/admin/torneos', permitidas: [] },
    ];
    assert.deepEqual(accesosPara(admin, 4).map(a => a.nombre), ['Llevar marcador', 'Caja', 'Cuotas de equipos', 'Rentas']);
    assert.deepEqual(accesosPara([]), []);
});

test('suspendidos por roja que juegan hoy, solo de partidos pendientes con rival', () => {
    const lado = (nombre, ...js) => ({ nombre, jugadores: js });
    const torneos = [{
        id: 'a', nombre: 'Liga A', games: [
            // Tigres: Ana fue expulsada pero ya jugaron otro después → cumplió
            { local: lado('Tigres', { nombre: 'Ana', faltas: 6 }), visitor: lado('Pumas') },
            { local: lado('Halcones'), visitor: lado('Tigres', { nombre: 'Juan', faltas: 6 }, { nombre: 'Luis', faltas: 2 }) },
            { local: lado('Lobos', { nombre: 'Leo', faltas: 1, rojas: 1 }), visitor: lado('Pumas') },
        ],
    }];
    const dia = resumenDelDia(PARTIDOS, 'Lunes');
    assert.deepEqual(suspendidosHoy(dia, torneos), [
        { hora: '17:30', torneo: 'Liga A', equipo: 'Tigres', nombre: 'Juan', rival: 'Halcones' },
        { hora: '17:30', torneo: 'Liga A', equipo: 'Lobos', nombre: 'Leo', rival: 'Pumas' },
    ]);
    assert.deepEqual(suspendidosHoy(null, torneos), []);
    assert.deepEqual(suspendidosHoy(dia, []), []);
    const avisos = avisosInicio({ rol: 'arbitro', suspendidos: suspendidosHoy(dia, torneos) });
    assert.deepEqual(avisos.map(a => a.texto), [
        'Juan (Tigres) no puede jugar a las 17:30: roja contra Halcones',
        'Leo (Lobos) no puede jugar a las 17:30: roja contra Pumas',
    ]);
    assert.equal(avisos[0].tono, 'alerta');
    assert.deepEqual(avisosInicio({ rol: 'cajero', suspendidos: suspendidosHoy(dia, torneos) }), []);
});

// ---------- Tienda (tiendaInicio) ----------

const DIARIO = {
    ventasCent: 100000, costoCent: 60000, numTickets: 20,
    productos: {
        a: { nombre: 'Agua', unidades: 10, cent: 15000 },
        r: { nombre: 'Refresco', unidades: 10, cent: 25000 },
        p: { nombre: 'Papas', unidades: 4, cent: 8000 },
        x: { nombre: 'Chicle', unidades: 2, cent: 1000 },
        z: { nombre: 'Cero', unidades: 0, cent: 0 },
    },
    metodos: { efectivo: { cent: 70000, tickets: 15 }, tarjeta: { cent: 30000, tickets: 5 }, transferencia: { cent: 0, tickets: 0 } },
    horas: { 17: { cent: 30000, tickets: 6 }, 19: { cent: 40000, tickets: 6 }, 15: { cent: 30000, tickets: 8 } },
    cancelaciones: { tickets: 2, cent: 4500 },
    cortesias: { tickets: 1, costoCent: 1200 },
};
const MENSUAL = { ventasCent: 500000, costoCent: 300000, dias: { '01': { cent: 100000 }, '03': { cent: 150000 }, '05': { cent: 250000 } } };
const ANTERIOR = { ventasCent: 900000, dias: { '01': { cent: 200000 }, '04': { cent: 200000 }, '06': { cent: 500000 } } };

test('tienda: ganancia y margen de hoy y del mes', () => {
    const t = tiendaInicio({ diario: DIARIO, mensual: MENSUAL, anterior: ANTERIOR, hoy: '2026-12-05' });
    assert.equal(t.hoyCent, 100000);
    assert.equal(t.hoyTickets, 20);
    assert.equal(t.hoyGananciaCent, 40000);
    assert.equal(t.hoyMargenPct, 40);
    assert.equal(t.mesGananciaCent, 200000);
    assert.equal(t.mesMargenPct, 40);
});

test('tienda: contra el mes anterior al mismo día', () => {
    const t = tiendaInicio({ diario: DIARIO, mensual: MENSUAL, anterior: ANTERIOR, hoy: '2026-12-05' });
    assert.equal(t.mismoDiaCent, 500000);
    assert.equal(t.anteriorMismoDiaCent, 400000);
    assert.equal(t.variacionPct, 25);
    // Sin ventas el mes anterior no hay comparación
    assert.equal(tiendaInicio({ mensual: MENSUAL, anterior: null, hoy: '2026-12-05' }).variacionPct, null);
    // Marzo 31 contra febrero: se corta en el último día de febrero
    const feb = { dias: { 28: { cent: 1000 } } };
    assert.equal(tiendaInicio({ mensual: { dias: { 31: { cent: 2000 } } }, anterior: feb, hoy: '2027-03-31' }).variacionPct, 100);
});

test('tienda: lo más vendido de hoy por piezas, empate por dinero', () => {
    const t = tiendaInicio({ diario: DIARIO, hoy: '2026-12-05' });
    assert.deepEqual(t.masVendidos.map(p => p.nombre), ['Refresco', 'Agua', 'Papas']);
    assert.equal(t.masVendidos.length, MAX_MAS_VENDIDOS);
});

test('tienda: métodos, hora pico y ventas por hora', () => {
    const t = tiendaInicio({ diario: DIARIO, hoy: '2026-12-05' });
    assert.deepEqual(t.metodos.map(m => [m.nombre, m.pct]), [['Efectivo', 70], ['Tarjeta', 30]]);
    assert.deepEqual(t.horaPico, { hora: 15, cent: 30000, tickets: 8 });
    assert.deepEqual(t.porHora.map(h => [h.hora, h.tickets]), [[15, 8], [16, 0], [17, 6], [18, 0], [19, 6]]);
    assert.equal(textoHora(9), '09:00');
    // Empate de tickets: gana la de más dinero
    const e = tiendaInicio({ diario: { horas: { 12: { cent: 10, tickets: 2 }, 13: { cent: 20, tickets: 2 } } }, hoy: '2026-12-05' });
    assert.equal(e.horaPico.hora, 13);
});

test('tienda: ventas por día del mes hasta hoy', () => {
    const t = tiendaInicio({ mensual: MENSUAL, hoy: '2026-12-05' });
    assert.deepEqual(t.porDia.map(d => d.cent), [100000, 0, 150000, 0, 250000]);
});

test('tienda: sin resúmenes todo en cero', () => {
    const t = tiendaInicio({ hoy: '2026-12-02' });
    assert.equal(t.hoyCent, 0);
    assert.equal(t.hoyMargenPct, null);
    assert.equal(t.horaPico, null);
    assert.deepEqual(t.masVendidos, []);
    assert.deepEqual(t.porHora, []);
    assert.deepEqual(t.porDia.map(d => d.cent), [0, 0]);
    assert.deepEqual(t.cancelaciones, { tickets: 0, cent: 0 });
});

test('avisos: cancelaciones y cortesías de hoy, solo para admin', () => {
    const tienda = tiendaInicio({ diario: DIARIO, hoy: '2026-12-05' });
    const textos = avisosInicio({ rol: 'admin', tienda }).map(a => a.texto);
    assert.ok(textos.includes('2 ventas canceladas hoy por $45.00'), textos.join(' | '));
    assert.ok(textos.some(t => t.startsWith('1 cortesía hoy (costo')));
    assert.deepEqual(avisosInicio({ rol: 'arbitro', tienda }), []);
});

// ---------- Liga (estadoTorneos, figurasSemana) ----------

const jug = (nombre, goles = 0, extra = {}) => ({ nombre, goles, ...extra });
const juego = (ts, local, visitor) => ({ timestamp: ts, local, visitor });
const EQ4 = ['A', 'B', 'C', 'D'].map(nombre => ({ nombre }));

test('estado de torneos: fase regular con líder y avance de la vuelta', () => {
    const games = [
        juego('2026-12-14T20:00:00Z', { nombre: 'A', jugadores: [jug('Ana', 2)] }, { nombre: 'B', jugadores: [jug('Beto', 0)] }),
        juego('2026-12-15T20:00:00Z', { nombre: 'C', jugadores: [jug('Caro', 1)] }, { nombre: 'D', jugadores: [] }),
        juego('2026-12-16T20:00:00Z', { nombre: 'A', jugadores: [jug('Ana', 1)] }, { nombre: 'C', jugadores: [] }),
        juego('2026-12-17T20:00:00Z', { nombre: 'B', jugadores: [jug('Beto', 1)] }, { nombre: 'D', jugadores: [] }),
        juego('2026-12-18T20:00:00Z', { nombre: 'A', jugadores: [] }, { nombre: 'D', jugadores: [jug('Dani', 1)] }),
    ];
    const [t] = estadoTorneos([{ id: 't', nombre: 'Liga', status: 'activo', equipos: EQ4, games }]);
    assert.equal(t.fase, 'regular');
    assert.equal(t.vuelta, 6);
    assert.equal(t.jugados, 5);
    assert.equal(t.pct, 83);
    assert.equal(t.aviso, 'Vuelta por cerrar');
    assert.equal(t.lider, 'A');
    assert.equal(t.liderPts, 6);
    const [vacio] = estadoTorneos([{ id: 'v', nombre: 'Nuevo', status: 'activo', equipos: EQ4, games: [] }]);
    assert.equal(vacio.lider, null);
    assert.equal(vacio.aviso, null);
});

test('estado de torneos: liguilla y campeón van primero', () => {
    const lig = { id: 'l', nombre: 'Copa', status: 'liguilla', equipos: EQ4, games: [],
        configLiguilla: { rondaActual: 'Semifinales', rondas: { Semifinales: [{ local: 'A', visitante: 'D' }, { local: 'B', visitante: 'C' }] }, equiposClasificados: ['A', 'B', 'C', 'D'] } };
    const camp = { id: 'c', nombre: 'Clausura', status: 'liguilla', equipos: EQ4, games: [], configLiguilla: { rondaActual: 'Final', rondas: {}, campeon: 'B' } };
    const reg = { id: 'r', nombre: 'Apertura', status: 'activo', equipos: EQ4, games: [] };
    const l = estadoTorneos([reg, camp, lig]);
    assert.deepEqual(l.map(t => t.fase), ['liguilla', 'campeon', 'regular']);
    assert.equal(l[0].ronda, 'Semifinales');
    assert.equal(l[0].pendientes, 2);
    assert.equal(l[1].campeon, 'B');
});

test('figuras de la semana: goleadores y expulsados desde el lunes', () => {
    const desde = Date.parse('2026-12-14T06:00:00Z');
    const torneos = [{ id: 't', nombre: 'Liga', games: [
        juego('2026-12-10T20:00:00Z', { nombre: 'A', jugadores: [jug('Viejo', 9)] }, { nombre: 'B', jugadores: [] }),
        juego('2026-12-15T20:00:00Z', { nombre: 'A', jugadores: [jug('Ana', 2), jug('Bruno', 1)] }, { nombre: 'B', jugadores: [jug('Beto', 1, { rojas: 1 })] }),
        juego('2026-12-16T20:00:00Z', { nombre: 'a ', jugadores: [jug('ana', 1)] }, { nombre: 'C', jugadores: [jug('Caro', 3), jug('Ciro', 0, { faltas: 6 })] }),
        juego('sin fecha', { nombre: 'A', jugadores: [jug('Ana', 5)] }, { nombre: 'C', jugadores: [] }),
    ] }];
    const f = figurasSemana(torneos, desde);
    assert.equal(f.partidos, 2);
    assert.equal(f.goles, 8);
    assert.deepEqual(f.goleadores.map(g => [g.nombre, g.goles]), [['Ana', 3], ['Caro', 3], ['Beto', 1]]);
    assert.equal(f.goleadores.length, MAX_GOLEADORES);
    assert.deepEqual(f.expulsados.map(e => [e.nombre, e.rival]), [['Beto', 'A'], ['Ciro', 'a ']]);
});

test('lunes de la semana: el domingo cuenta en la que termina', () => {
    const l = lunesDe(new Date(2026, 11, 20, 18, 30)); // domingo 20
    assert.deepEqual([l.getDate(), l.getHours(), l.getDay()], [14, 0, 1]);
    assert.equal(lunesDe(new Date(2026, 11, 21, 9)).getDate(), 21);
});
