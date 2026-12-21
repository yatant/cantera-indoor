// Faltantes y sobrantes de los cortes (public/js/admin/tienda/cortes-calc.js). Mismos casos que CortesCajerosTest.kt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totalesCortes, cortesPorCajero } from '../public/js/admin/tienda/cortes-calc.js';

const t = (cajeroId, cajeroNombre, diferenciaCent, estado = 'cerrado') => ({ cajeroId, cajeroNombre, diferenciaCent, estado });
const turnos = [
    t('u1', 'Ana', 0), t('u1', 'Ana', -5000), t('u1', 'Ana', 2000),
    t('u2', 'Beto', -500), t('u2', 'Beto', 0),
    t('u3', 'Ciro', 0), t('u3', 'Ciro', -99999, 'abierto'),
];

test('totales solo de los cortes cerrados', () => {
    assert.deepEqual(totalesCortes(turnos), { cerrados: 6, faltanteCent: 5500, sobranteCent: 2000 });
    assert.deepEqual(totalesCortes([]), { cerrados: 0, faltanteCent: 0, sobranteCent: 0 });
});

test('por cajero: primero a quien más le faltó, luego por nombre', () => {
    assert.deepEqual(cortesPorCajero(turnos), [
        { cajeroId: 'u1', nombre: 'Ana', cortes: 3, cuadraron: 1, faltanteCent: 5000, sobranteCent: 2000, netoCent: -3000 },
        { cajeroId: 'u2', nombre: 'Beto', cortes: 2, cuadraron: 1, faltanteCent: 500, sobranteCent: 0, netoCent: -500 },
        { cajeroId: 'u3', nombre: 'Ciro', cortes: 1, cuadraron: 1, faltanteCent: 0, sobranteCent: 0, netoCent: 0 },
    ]);
});
