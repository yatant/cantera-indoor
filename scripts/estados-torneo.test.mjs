// Estados que se pueden elegir al editar un torneo (torneos/dominio.js). Mismos casos que LiguillaTest.kt de la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadosDisponibles } from '../public/js/admin/torneos/dominio.js';

test('liguilla no se puede elegir a mano; solo aparece si ya se inició', () => {
    const sin = ['activo', 'inactivo'], con = ['activo', 'liguilla', 'inactivo'];
    const config = { rondaActual: 'Final', rondas: {}, campeon: null };
    assert.deepEqual(estadosDisponibles(null, 'activo'), sin); // torneo nuevo
    assert.deepEqual(estadosDisponibles({ status: 'activo' }, 'activo'), sin);
    assert.deepEqual(estadosDisponibles({ status: 'liguilla', configLiguilla: config }, 'liguilla'), con);
    // Al elegir otro antes de guardar, o pausado con la liguilla a medias, se puede regresar
    assert.deepEqual(estadosDisponibles({ status: 'liguilla', configLiguilla: config }, 'inactivo'), con);
    assert.deepEqual(estadosDisponibles({ status: 'inactivo', configLiguilla: config }, 'inactivo'), con);
    // Archivado con campeón
    assert.deepEqual(estadosDisponibles({ status: 'inactivo', configLiguilla: { ...config, campeon: 'A' } }, 'inactivo'), sin);
});
