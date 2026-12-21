// Inicio del panel (admin/inicio-calc.js). Espejo de InicioTest.kt (app): mismos casos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    ATRASO_MIN, minutosDe, partidosDelDia, resumenDelDia, actividadTorneos, porcentaje, avisosInicio, accesosPara, suspendidosHoy,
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
