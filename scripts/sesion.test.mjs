// Reintento al leer el perfil (public/js/admin/comun/sesion.js). Espejo de ReintentoPerfilTest.kt en la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REINTENTOS_PERFIL, debeReintentarPerfil, esperaReintentoPerfil } from '../public/js/admin/comun/sesion.js';

test('un rechazo pasajero se reintenta hasta REINTENTOS_PERFIL veces seguidas', () => {
    assert.equal(REINTENTOS_PERFIL, 2);
    for (const codigo of ['permission-denied', 'unauthenticated', 'unavailable']) {
        assert.equal(debeReintentarPerfil(codigo, 0), true, codigo);
        assert.equal(debeReintentarPerfil(codigo, 1), true, codigo);
        assert.equal(debeReintentarPerfil(codigo, 2), false, codigo);
    }
});

test('otros errores no se reintentan', () => {
    for (const codigo of ['not-found', 'invalid-argument', 'deadline-exceeded', undefined]) {
        assert.equal(debeReintentarPerfil(codigo, 0), false, String(codigo));
    }
});

test('la espera crece con cada intento: 1.5 s y luego 3 s', () => {
    assert.equal(esperaReintentoPerfil(0), 1500);
    assert.equal(esperaReintentoPerfil(1), 3000);
});
