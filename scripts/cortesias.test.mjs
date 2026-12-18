// Pruebas de las cortesías con PIN de admin (public/js/admin/tienda/cortesias-calc.js y deltasVenta).
// Mismos casos que CortesiasTest.kt en la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    pinValido, errorPinNuevo, hashPin, verificarPin, datosPin, registrarFallo, intentosIniciales, segundosBloqueo,
    autorizadores, cortesiasDelTurno, detalleCortesia, INTENTOS_MAX, BLOQUEO_MS, ITERACIONES_PIN,
} from '../public/js/admin/tienda/cortesias-calc.js';
import { deltasVenta, deltasCancelacion, etiquetaMetodo, dinero } from '../public/js/admin/tienda/resumen.js';
import { resumenesEsperados } from './resumenes.mjs';

test('el PIN son de 4 a 6 números', () => {
    for (const p of ['1357', '48291', '482915']) assert.ok(pinValido(p), p);
    for (const p of ['', '123', '1234567', '12a4', ' 1234', null]) assert.ok(!pinValido(p), String(p));
});

test('al crear el PIN se piden dos iguales y no obvios', () => {
    assert.equal(errorPinNuevo('4829', '4829'), '');
    assert.match(errorPinNuevo('12', '12'), /de 4 a 6/);
    assert.match(errorPinNuevo('4829', '4828'), /no coinciden/);
    for (const p of ['0000', '1111', '1234', '123456', '4321', '9876']) assert.match(errorPinNuevo(p, p), /obvio/, p);
});

test('hash PBKDF2-SHA256 igual que la app (mismo vector que CortesiasTest.kt)', async () => {
    assert.equal(await hashPin('482915', '000102030405060708090a0b0c0d0e0f'), '425e3f1ae4338cad106b7b593120db89007e43e5a0e3dd8843e56b4cf4f6b1ae');
    assert.equal(await hashPin('1357', 'ffeeddccbbaa99887766554433221100', 1000), '274bd7e6ff971568c01506d72215e6925404a014f0ab8da65fd9d589ec3a0f05');
});

test('verifica el PIN guardado y rechaza otro', async () => {
    const g = await datosPin('482915', 'Antonio');
    assert.equal(g.nombre, 'Antonio');
    assert.equal(g.iteraciones, ITERACIONES_PIN);
    assert.equal(g.sal.length, 32);
    assert.equal(g.hash.length, 64);
    assert.ok(await verificarPin('482915', g));
    assert.ok(!(await verificarPin('482916', g)));
    assert.ok(!(await verificarPin('48', g)));
    assert.ok(!(await verificarPin('482915', null)));
    assert.notEqual((await datosPin('482915', 'Antonio')).sal, g.sal, 'cada PIN lleva su propia sal');
});

test('tras 5 fallos seguidos el PIN se bloquea 1 minuto', () => {
    let e = intentosIniciales();
    for (let i = 1; i < INTENTOS_MAX; i++) { e = registrarFallo(e, 1000); assert.equal(e.fallos, i); assert.equal(segundosBloqueo(e, 1000), 0); }
    e = registrarFallo(e, 1000);
    assert.equal(e.fallos, 0);
    assert.equal(e.bloqueadoHasta, 1000 + BLOQUEO_MS);
    assert.equal(segundosBloqueo(e, 1000), 60);
    assert.equal(segundosBloqueo(e, 1000 + 59_001), 1);
    assert.equal(segundosBloqueo(e, 1000 + BLOQUEO_MS), 0);
});

test('autorizan los admins con PIN, por nombre', () => {
    const l = autorizadores([{ id: 'b', nombre: 'Beto', sal: 'x', hash: 'y' }, { id: 'a', nombre: 'Ana', sal: 'x', hash: 'y' }, { id: 'c', nombre: 'Caro' }]);
    assert.deepEqual(l.map(p => p.id), ['a', 'b']);
});

const cortesia = (extra = {}) => ({
    dia: '2026-11-06', mes: '2026-11', hora: 18, diaSemana: 5, metodo: 'cortesia',
    cajeroId: 'caja1', cajeroNombre: 'Caja', estado: 'ok', totalCent: 0, costoCent: 2400, unidades: 2,
    autorizoId: 'jefe', autorizoNombre: 'Antonio', motivo: 'Consumo del jefe',
    items: [{ productoId: 'coca', nombre: 'Coca 600', categoria: 'Bebidas', cantidad: 2, precioCent: 2000, costoCent: 1200 }],
    ...extra,
});

test('una cortesía no suma ventas ni tickets: cuenta aparte a costo y por quién autorizó', () => {
    const d = deltasVenta(cortesia(), 1, true);
    assert.deepEqual(d, {
        cortesias: { tickets: 1, unidades: 2, costoCent: 2400, valorCent: 4000 },
        cortesiasPor: { jefe: { nombre: 'Antonio', tickets: 1, unidades: 2, cent: 2400 } },
    });
    assert.deepEqual(deltasVenta(cortesia(), -1, false).cortesias, { tickets: -1, unidades: -2, costoCent: -2400, valorCent: -4000 });
});

test('cancelar una cortesía no cuenta en cancelaciones; una venta sí', () => {
    assert.deepEqual(deltasCancelacion(cortesia()), {});
    assert.deepEqual(deltasCancelacion({ metodo: 'efectivo', totalCent: 5000 }), { cancelaciones: { tickets: 1, cent: 5000 } });
    const r = resumenesEsperados([cortesia({ estado: 'cancelada' })], false).get('2026-11-06');
    assert.equal(r.cortesias.tickets, 0);
    assert.equal(r.cancelaciones, undefined);
    assert.equal(r.numTickets, undefined);
});

test('el corte informa las cortesías del turno sin tocar el efectivo', () => {
    const c = cortesiasDelTurno([cortesia(), cortesia({ unidades: 1, costoCent: 900 }), cortesia({ estado: 'cancelada' }), { metodo: 'efectivo', estado: 'ok', unidades: 3, costoCent: 500 }]);
    assert.deepEqual(c, { cortesias: 2, cortesiasUnidades: 3, cortesiasCostoCent: 3300 });
    assert.deepEqual(cortesiasDelTurno([]), { cortesias: 0, cortesiasUnidades: 0, cortesiasCostoCent: 0 });
});

test('etiqueta y texto de la bitácora', () => {
    assert.equal(etiquetaMetodo('cortesia'), 'Cortesía');
    assert.equal(etiquetaMetodo('tarjeta'), 'Tarjeta');
    const items = [{ cantidad: 2, nombre: 'Coca 600' }, { cantidad: 1, nombre: 'Papas' }];
    const txt = detalleCortesia(items, 3600, 'Antonio', ' Consumo del jefe ', dinero).replace(/ /g, ' ');
    assert.equal(txt, '2 Coca 600, 1 Papas · costo $36.00 · autorizó Antonio · Motivo: Consumo del jefe');
    assert.equal(detalleCortesia(items, 3600, 'Antonio', '', dinero).replace(/ /g, ' '), '2 Coca 600, 1 Papas · costo $36.00 · autorizó Antonio');
});
