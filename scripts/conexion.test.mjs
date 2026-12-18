// Trabajo sin conexión (public/js/admin/comun/conexion.js). La app espera igual (withTimeoutOrNull en
// PosRepository y CobrosRepository) y clasifica los errores con Conexion.esSinConexion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conConfirmacion, esSinConexion } from '../public/js/admin/comun/conexion.js';

const tarda = (ms, valor, error) => new Promise((ok, mal) => setTimeout(() => (error ? mal(error) : ok(valor)), ms));

test('si el servidor confirma a tiempo regresa true', async () => {
    assert.equal(await conConfirmacion(tarda(5), { ms: 50 }), true);
});

test('si el servidor no responde a tiempo queda guardada sin conexión (false)', async () => {
    assert.equal(await conConfirmacion(tarda(80), { ms: 10 }), false);
});

test('un rechazo a tiempo se lanza como error', async () => {
    await assert.rejects(conConfirmacion(tarda(5, null, new Error('sin permiso')), { ms: 50 }), /sin permiso/);
});

test('un rechazo tardío avisa por alRechazar y no lanza', async () => {
    let tardio = null;
    const r = await conConfirmacion(tarda(30, null, new Error('rechazada')), { ms: 5, alRechazar: (e) => (tardio = e) });
    assert.equal(r, false);
    await tarda(40);
    assert.equal(tardio?.message, 'rechazada');
});

test('reconoce los errores de falta de conexión', () => {
    assert.equal(esSinConexion({ code: 'unavailable' }), true);
    assert.equal(esSinConexion({ code: 'deadline-exceeded' }), true);
    assert.equal(esSinConexion({ message: 'Failed to get document because the client is offline.' }), true);
    assert.equal(esSinConexion({ code: 'permission-denied', message: 'Missing or insufficient permissions.' }), false);
    assert.equal(esSinConexion(null), false);
});
