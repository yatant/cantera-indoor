import test from 'node:test';
import assert from 'node:assert/strict';
import { nuevoLoco, pasoLoco, EVENTOS_LOCOS, LISTA_EVENTOS, LOCO, NORMAL } from '../public/js/juego/loco.js';
import { pideFinta, FINTA } from '../public/js/juego/motor.js';
import { azar } from '../public/js/juego/estadisticas.js';

const MEDIDAS = { ancho: 20, largo: 34 };
const partido = (semilla = 3) => ({ loco: nuevoLoco(), rnd: azar(semilla), balon: { dueno: null, x: 1, y: 1, z: 0, vx: 0, vy: 0, vz: 0 }, super: [{ carga: 0 }, { carga: 0 }], jugadores: [{ eq: 0, rol: 'delantero', x: -9, y: -9 }, { eq: 0, rol: 'medio', x: -9, y: -9 }, { eq: 1, rol: 'medio', x: -9, y: -9 }] });

test('Fútbol Loco: los eventos empiezan, terminan y no se repiten seguidos', () => {
    const p = partido(), vistos = [];
    let activo = false;
    for (let t = 0; t < 120; t += 0.05) for (const e of pasoLoco(p, 0.05, MEDIDAS)) {
        if (e.tipo === 'loco') { assert.ok(!activo); activo = true; assert.ok(LISTA_EVENTOS.includes(e.evento)); assert.notEqual(vistos.at(-1), e.evento); vistos.push(e.evento); for (const [k, v] of Object.entries(EVENTOS_LOCOS[e.evento].efectos)) assert.equal(p.loco.efectos[k], v); }
        if (e.tipo === 'locoFin') { activo = false; assert.equal(p.loco.efectos, NORMAL); }
    }
    assert.ok(vistos.length >= 5);
});

test('Fútbol Loco: nunca hay más cajas del tope y abrir una deja listo el súper del equipo', () => {
    const p = partido();
    for (let t = 0; t < 40; t += 0.05) { pasoLoco(p, 0.05, MEDIDAS); assert.ok(p.loco.cajas.length <= LOCO.maxCajas); }
    const c = p.loco.cajas[0]; Object.assign(p.jugadores[0], { x: c.x, y: c.y });
    const e = pasoLoco(p, 0.01, MEDIDAS).find(x => x.tipo === 'caja');
    assert.equal(e.eq, 0); assert.equal(p.super[0].carga, 100); assert.equal(p.super[1].carga, 0);
    assert.equal(p.jugadores[1].super, e.super); assert.deepEqual(p.loco.abiertas, [1, 0]);
});

test('finta: dos toques rápidos a Correr; mantenerlo o hacerlo lento no cuenta, y descansa', () => {
    const f = () => ({ corria: false, toque: 9, espera: 0 }), toca = (q, lista) => lista.map(([c, dt]) => pideFinta(q, c, dt));
    assert.deepEqual(toca(f(), [[true, 0.02], [false, 0.05], [true, 0.05]]), [false, false, true]);
    assert.deepEqual(toca(f(), [[true, 0.02], [true, 0.05], [true, 0.05]]), [false, false, false]);
    assert.deepEqual(toca(f(), [[true, 0.02], [false, 0.05], [true, FINTA.ventana + 0.1]]), [false, false, false]);
    const q = f(); toca(q, [[true, 0.02], [false, 0.05], [true, 0.05]]);
    assert.deepEqual(toca(q, [[false, 0.05], [true, 0.05], [false, 0.05], [true, 0.05]]), [false, false, false, false]);
});
