// Rentas de pádel (public/js/admin/cobros/padel-calc.js). Mismos casos que PadelTest.kt de la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    configPadelDe, errorHorarioPadel, diaPadelDe, horasDelDiaPadel, mesPadelDe, idApartadoPadel,
    errorApartadoPadel, campoApartadoPadel, apartadosPadelDe, tablaDelDiaPadel, horarioPorDefecto, minutosPadel,
    horaYCanchaPadel, pagadoPorApartado, faltaPadel, nuevaClavePadel,
} from '../public/js/admin/cobros/padel-calc.js';

test('sin documento usa el horario por defecto (8 a 22 todos los días) y precio 0', () => {
    const c = configPadelDe(null);
    assert.equal(c.configurado, false);
    assert.equal(c.precioHoraCent, 0);
    assert.deepEqual(c.horario.domingo, { abierto: true, abre: '08:00', cierra: '22:00' });
    assert.equal(horasDelDiaPadel(c, '2026-11-16').length, 14);
});

test('lee el horario guardado y repone los días inválidos', () => {
    const c = configPadelDe({ precioHoraCent: 35000, horario: { lunes: { abierto: false, abre: '07:00', cierra: '23:00' }, martes: { abre: '7', cierra: '23:00' } } });
    assert.equal(c.configurado, true);
    assert.equal(c.precioHoraCent, 35000);
    assert.equal(c.horario.lunes.abierto, false);
    assert.deepEqual(c.horario.martes, { abierto: true, abre: '08:00', cierra: '22:00' });
    assert.equal(configPadelDe({ precioHoraCent: -5 }).precioHoraCent, 0);
});

test('día de la semana de una fecha', () => {
    assert.equal(diaPadelDe('2026-11-16'), 'lunes');
    assert.equal(diaPadelDe('2026-11-14'), 'sabado');
    assert.equal(diaPadelDe('2026-11-15'), 'domingo');
});

test('horas del día: rentas de 1 hora que caben antes de cerrar', () => {
    const c = configPadelDe({ precioHoraCent: 0, horario: { ...horarioPorDefecto(), sabado: { abierto: true, abre: '07:30', cierra: '10:00' }, domingo: { abierto: true, abre: '22:00', cierra: '24:00' }, lunes: { abierto: false, abre: '08:00', cierra: '22:00' } } });
    assert.deepEqual(horasDelDiaPadel(c, '2026-11-14'), ['07:30', '08:30']);
    assert.deepEqual(horasDelDiaPadel(c, '2026-11-15'), ['22:00', '23:00']);
    assert.deepEqual(horasDelDiaPadel(c, '2026-11-16'), []);
});

test('valida el horario antes de guardar', () => {
    const h = horarioPorDefecto();
    assert.equal(errorHorarioPadel(h), null);
    assert.equal(errorHorarioPadel({ ...h, martes: { abierto: true, abre: '9:00', cierra: '22:00' } }), 'Martes: escribe las horas como 08:00.');
    assert.equal(errorHorarioPadel({ ...h, viernes: { abierto: true, abre: '21:30', cierra: '22:00' } }), 'Viernes: cierra al menos 1 hora después de abrir.');
    assert.equal(errorHorarioPadel({ ...h, viernes: { abierto: false, abre: '21:30', cierra: '22:00' } }), null);
    assert.equal(minutosPadel('24:00'), 1440);
    assert.equal(minutosPadel('25:00'), null);
});

test('un documento por mes y un id por cancha y hora', () => {
    assert.equal(mesPadelDe('2026-11-30'), '2026-11');
    assert.equal(idApartadoPadel('2026-11-14', '18:00', 'negra'), '2026-11-14_1800_negra');
});

test('valida nombre y teléfono de quien aparta', () => {
    assert.equal(errorApartadoPadel({ nombre: ' ', telefono: '5512345678' }), 'Escribe el nombre de quien aparta.');
    assert.equal(errorApartadoPadel({ nombre: 'Ana', telefono: '55 1234' }), 'Escribe un teléfono de 10 dígitos.');
    assert.equal(errorApartadoPadel({ nombre: 'Ana', telefono: '55 1234 5678' }), null);
    assert.equal(errorApartadoPadel({ nombre: 'Ana', telefono: '+52 55 1234 5678' }), null);
});

test('apartados ordenados y tabla del día con las dos canchas', () => {
    const datos = { mes: '2026-11', apartados: {
        '2026-11-14_0900_azul': { cancha: 'azul', fecha: '2026-11-14', inicio: '09:00', minutos: 60, nombre: 'Beto', telefono: '5511111111', precioCent: 30000 },
        '2026-11-14_0900_negra': { cancha: 'negra', fecha: '2026-11-14', inicio: '09:00', minutos: 60, nombre: 'Ana', telefono: '5522222222', precioCent: 30000 },
        '2026-11-14_0600_negra': { cancha: 'negra', fecha: '2026-11-14', inicio: '06:00', minutos: 60, nombre: 'Temprano', telefono: '5533333333', precioCent: 0 },
        '2026-11-15_1000_negra': { cancha: 'negra', fecha: '2026-11-15', inicio: '10:00', minutos: 60, nombre: 'Otro día', telefono: '5544444444', precioCent: 0 },
    } };
    const lista = apartadosPadelDe(datos);
    assert.deepEqual(lista.map(a => a.nombre), ['Temprano', 'Ana', 'Beto', 'Otro día']);
    const c = configPadelDe({ precioHoraCent: 30000, horario: { ...horarioPorDefecto(), sabado: { abierto: true, abre: '08:00', cierra: '11:00' } } });
    const t = tablaDelDiaPadel(c, lista, '2026-11-14');
    assert.deepEqual(t.map(r => r.hora), ['06:00', '08:00', '09:00', '10:00']);
    assert.equal(t[0].fuera, true);
    assert.equal(t[1].fuera, false);
    assert.deepEqual(t[2].celdas.map(x => x.apartado?.nombre), ['Ana', 'Beto']);
    assert.deepEqual(t[1].celdas.map(x => x.apartado), [null, null]);
    assert.equal(apartadosPadelDe(null).length, 0);
});

test('hora y cancha a partir del id del apartado', () => {
    assert.equal(horaYCanchaPadel('2026-11-14_1800_negra'), '18:00 cancha Negra');
    assert.equal(horaYCanchaPadel('2026-11-14_0900_azul'), '09:00 cancha Azul');
    assert.equal(horaYCanchaPadel('raro'), '');
    assert.equal(horaYCanchaPadel(null), '');
});

test('pagado por apartado: sin cancelados y solo de la misma clave', () => {
    const apartados = apartadosPadelDe({ apartados: {
        '2026-11-14_1800_negra': { cancha: 'negra', fecha: '2026-11-14', inicio: '18:00', nombre: 'Ana', precioCent: 30000, clave: 'nueva' },
        '2026-11-14_1900_azul': { cancha: 'azul', fecha: '2026-11-14', inicio: '19:00', nombre: 'Beto', precioCent: 30000 },
    } });
    const c = (padelId, montoCent, extra = {}) => ({ tipo: 'padel', estado: 'ok', padelId, montoCent, ...extra });
    const cobros = [
        c('2026-11-14_1800_negra', 10000, { padelClave: 'nueva' }),
        c('2026-11-14_1800_negra', 5000, { padelClave: 'nueva', estado: 'cancelado' }),
        c('2026-11-14_1800_negra', 30000, { padelClave: 'vieja' }), // de un apartado anterior ya liberado
        c('2026-11-14_1900_azul', 30000),
        { tipo: 'renta', estado: 'ok', padelId: '2026-11-14_1900_azul', montoCent: 999 },
    ];
    const p = pagadoPorApartado(apartados, cobros);
    assert.deepEqual(p, { '2026-11-14_1800_negra': 10000, '2026-11-14_1900_azul': 30000 });
    assert.equal(faltaPadel(apartados[0], p[apartados[0].id]), 20000);
    assert.equal(faltaPadel(apartados[1], p[apartados[1].id]), 0);
    assert.equal(faltaPadel({ precioCent: 0 }, 0), 0);
    assert.equal(apartados[0].clave, 'nueva');
    assert.equal(apartados[1].clave, '');
});

test('la clave nueva tiene 8 caracteres y cambia cada vez', () => {
    const a = nuevaClavePadel(), b = nuevaClavePadel();
    assert.equal(a.length, 8);
    assert.notEqual(a, b);
});

test('el error de apartar pádel va junto a su campo', () => {
    assert.equal(campoApartadoPadel({ nombre: ' ', telefono: '5512345678' }), 'nombre');
    assert.equal(campoApartadoPadel({ nombre: 'Ana', telefono: '55 1234' }), 'telefono');
    assert.equal(campoApartadoPadel({ nombre: 'Ana', telefono: '55 1234 5678' }), null);
});
