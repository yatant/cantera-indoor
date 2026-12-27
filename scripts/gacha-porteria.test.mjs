// Duelo con portero 3D: el vuelo del balón y la pose del lance (la parte sin WebGL de porteria3d.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { destinoBalon, vueloBalon, posePortero, X_LADO } from '../public/js/juego/gacha/porteria3d.js';

test('el balón llega a la zona elegida', () => {
    for (const z of [0, 1, 2]) {
        const f = vueloBalon(1, z), d = destinoBalon(z);
        for (const e of ['x', 'y', 'z']) assert.ok(Math.abs(f[e] - d[e]) < 1e-9);
        assert.equal(Math.abs(vueloBalon(0, z).x), 0);
    }
});
test('el portero se carga hacia la pista y al lanzarse llega a ese lado', () => {
    for (const lado of [-1, 1]) {
        assert.equal(Math.sign(posePortero(0, lado).x), lado);
        const p = posePortero(0.3, lado, 1);
        assert.ok(p.x * lado > 1.4 && Math.abs(p.x) < Math.abs(X_LADO[0]));
        assert.ok(p.ladeo * lado < -1, 'queda acostado');
    }
    assert.ok(Object.values(posePortero(0.3, 0, 0.5)).every(Number.isFinite));
});
