import test from 'node:test';
import assert from 'node:assert/strict';
import { JUEGOS, IDS, estrellasDe, premioDe, PARTIDAS_PREMIADAS, PREMIO_MISION, nuevoArcade, leerArcade, misionesDe, registrarPartida, sorpresa } from '../public/js/juego/arcade/reglas.js';
import { leerTrazo, resortera, golpePadel, tiempoSobreRed, PADEL, nivelMuro, filaTochito, rapidezTochito, batazo, multiplo, tocaBloque } from '../public/js/juego/arcade/fisica.js';
import { LIMITES_DIA } from '../public/js/juego/gacha/reglas.js';

const DIA = 20261227;

test('estrellas: cada meta sube una', () => {
    for (const id of IDS) {
        const [a, b, c] = JUEGOS[id].metas;
        assert.deepEqual([0, a, b, c].map(p => estrellasDe(id, p)), [0, 1, 2, 3]);
    }
});

test('un minijuego paga XP de cuenta, monedas y XP a los titulares; nunca diamantes', () => {
    const r = registrarPartida(nuevoArcade(), 'tiro', JUEGOS.tiro.metas[1], {}, DIA);
    assert.deepEqual([r.xp, r.monedas, r.xpJugador], [45, 300, 30]);
    assert.equal(r.estrellas, 2); assert.equal(r.record, true); assert.equal(r.arcade.records.tiro, JUEGOS.tiro.metas[1]);
    assert.ok(!('diamantes' in r));
});

test('después de las primeras partidas del día paga la quinta parte, y al otro día vuelve a pagar completo', () => {
    assert.ok(premioDe('tiro', 99999, PARTIDAS_PREMIADAS).monedas === premioDe('tiro', 99999).monedas / 5);
    let a = nuevoArcade();
    for (let i = 0; i < PARTIDAS_PREMIADAS; i++) a = registrarPartida(a, 'muro', 0, {}, DIA).arcade;
    assert.equal(registrarPartida(a, 'muro', 0, {}, DIA).monedas, 12);
    assert.equal(registrarPartida(a, 'muro', 0, {}, DIA + 1).monedas, 60);
});

test('un día entero de minijuegos cabe en los topes que revisa el servidor', () => {
    const dia = PARTIDAS_PREMIADAS * premioDe('tiro', 1e9).monedas + 3 * PREMIO_MISION.monedas;
    assert.ok(dia < LIMITES_DIA.monedas * 0.1, String(dia));
});

test('misiones del día: 3, de minijuegos distintos, iguales para todos y se cobran una vez', () => {
    for (let d = DIA; d < DIA + 5; d++) {
        const m = misionesDe(d);
        assert.equal(new Set(m.map(x => x.juego)).size, 3); assert.deepEqual(m, misionesDe(d));
    }
    const m = misionesDe(DIA)[0], uno = registrarPartida(nuevoArcade(), m.juego, 0, { [m.hecho]: m.meta }, DIA);
    assert.deepEqual(uno.cumplidas.map(x => x.id), [m.id]); assert.equal(uno.monedas, 60 + PREMIO_MISION.monedas);
    assert.equal(registrarPartida(uno.arcade, m.juego, 0, { [m.hecho]: m.meta }, DIA).cumplidas.length, 0);
});

test('lo guardado dañado empieza de cero y lo bueno se conserva', () => {
    for (const malo of [null, undefined, 'x', 7, [], { v: 9 }]) assert.deepEqual(leerArcade(malo), nuevoArcade());
    const { arcade } = registrarPartida(nuevoArcade(), 'padel', 900, {}, DIA);
    assert.deepEqual(leerArcade(JSON.parse(JSON.stringify(arcade))), arcade);
});

test('sorpresa: no repite el último y prefiere el de menos estrellas', () => {
    const a = nuevoArcade(); IDS.forEach(id => { a.estrellas[id] = 3; }); a.estrellas.bateo = 0;
    assert.equal(sorpresa(a, 'tiro'), 'bateo'); assert.notEqual(sorpresa(a, 'bateo'), 'bateo');
});

test('física: el globo de pádel cae donde se pide y se sabe si libra la red', () => {
    const de = { x: 1, y: 1, z: 8 }, g = golpePadel(de, -2, -6, 1.2);
    assert.ok(Math.abs(de.x + g.vx * 1.2 + 2) < 1e-9 && Math.abs(de.y + g.vy * 1.2 - PADEL.g * 1.44 / 2 - PADEL.r) < 1e-9);
    assert.ok(tiempoSobreRed(de, -2, -6, 1.2) !== undefined);
});

test('física: siempre queda un camino en Tochito y cada vez va más rápido', () => {
    for (let y = 0; y < 2000; y += 7) assert.ok(filaTochito(y).some(q => q !== 'rival'), `yarda ${y}`);
    assert.ok(rapidezTochito(500) > rapidezTochito(0) && rapidezTochito(1e6) === 24);
});

test('física: bloques, racha, resortera y batazo', () => {
    for (let n = 1; n < 12; n++) assert.ok(nivelMuro(n).length > 4);
    assert.equal(multiplo(0), 1); assert.equal(multiplo(999), 5);
    assert.ok(resortera(0, 0) === null || resortera(0, 0).vz === 0 || Math.abs(resortera(0, 0).fuerza || 0) < 0.01);
    assert.ok(batazo(0, () => 0.5)); assert.equal(typeof leerTrazo, 'function'); assert.equal(typeof tocaBloque, 'function');
});
