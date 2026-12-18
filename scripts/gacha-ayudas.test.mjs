// Juego gacha: ayudas de la tanda 1 de mejoras (public/js/juego/gacha/ayudas.js), racha de ingreso
// (regalos.js) y su validación en validarSync (reglas.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    agregarHistorial, resumenHistorial, HISTORIAL_MAX, conFavoritos, alternarFavorito, filtrarJugadores, vistaPoder, subirAlMaximo,
    compararJugadores, recomendarFormacion, autoAcomodar, sugerenciasQuimica, fusionarTodas, equiparMejores, actualizarRecords, comprarLoQueAlcanza,
} from '../public/js/juego/gacha/ayudas.js';
import { nuevoUsuario, ponerEquipoInicial, validarSync, RACHA_INGRESO, REGALO_DIARIO, DIA_MS, poderJugador } from '../public/js/juego/gacha/reglas.js';
import { cobrarRegaloDiario, rachaIngreso } from '../public/js/juego/gacha/regalos.js';
import { agregarAlma } from '../public/js/juego/gacha/almas.js';
import { costoEntrenar } from '../public/js/juego/gacha/progreso.js';

const T0 = Date.UTC(2026, 11, 7, 18);
const IDS = ['a', 'b', 'c', 'd', 'e', 'f'];
const usuario = () => ponerEquipoInicial(nuevoUsuario('u1', 'ABCDE12345', T0), IDS);

test('historial de sobres: lo más nuevo primero, máximo 100 y resumen por rareza', () => {
    let h = agregarHistorial([], [{ id: 'a', rareza: 'normal', cantidad: 5 }, { id: 'b', rareza: 'leyenda', cantidad: 20 }], 'uno', T0);
    assert.equal(h[0].id, 'b');
    assert.equal(h[0].t, T0);
    for (let i = 0; i < 60; i++) h = agregarHistorial(h, [{ id: 'c', rareza: 'epico', cantidad: 10 }, { id: 'd', rareza: 'normal', cantidad: 5 }], 'diez', T0 + i);
    assert.equal(h.length, HISTORIAL_MAX);
    assert.equal(h[0].id, 'd');
    const r = resumenHistorial(h);
    assert.equal(r.normal + r.epico + r.leyenda, HISTORIAL_MAX);
    assert.equal(r.leyenda, 0);
});

test('favoritos y filtros de Equipo', () => {
    assert.deepEqual(conFavoritos(['a', 'b', 'c'], ['c']), ['c', 'a', 'b']);
    assert.deepEqual(alternarFavorito(['a'], 'a'), []);
    assert.deepEqual(alternarFavorito(['a'], 'b'), ['a', 'b']);
    const info = { a: { categoria: 'C', estilo: 'goleador', posicion: 'del', nivel: 5, estrellas: 1, poder: 100 },
        b: { categoria: 'S', estilo: 'muralla', posicion: 'def', nivel: 9, estrellas: 2, poder: 300 },
        c: { categoria: 'S', estilo: 'goleador', posicion: 'del', nivel: 2, estrellas: 5, poder: 200 } };
    assert.deepEqual(filtrarJugadores(['a', 'b', 'c'], id => info[id]), ['b', 'c', 'a']);
    assert.deepEqual(filtrarJugadores(['a', 'b', 'c'], id => info[id], { categoria: 'S' }), ['b', 'c']);
    assert.deepEqual(filtrarJugadores(['a', 'b', 'c'], id => info[id], { estilo: 'goleador' }, 'estrellas'), ['c', 'a']);
    assert.deepEqual(filtrarJugadores(['a', 'b', 'c'], id => info[id], {}, 'nivel'), ['b', 'a', 'c']);
});

test('vista previa del poder y subir al máximo con las monedas que hay', () => {
    let u = usuario();
    const j = u.jugadores.a;
    const v = vistaPoder(80, j, { nivel: j.nivel + 1 });
    assert.equal(v.despues, poderJugador(80, { ...j, nivel: j.nivel + 1 }));
    assert.ok(v.sube > 0);
    u = { ...u, recursos: { ...u.recursos, monedas: costoEntrenar(1) + costoEntrenar(2) + 10 } };
    const r = subirAlMaximo(u, 'a');
    assert.equal(r.niveles, 2);
    assert.equal(r.usuario.jugadores.a.nivel, 3);
    assert.equal(r.usuario.recursos.monedas, 10);
    assert.equal(subirAlMaximo({ ...u, recursos: { ...u.recursos, monedas: 0 } }, 'a').niveles, 0);
    // Con muchas monedas para en el nivel máximo de su categoría (C → 20)
    const lleno = subirAlMaximo({ ...u, recursos: { ...u.recursos, monedas: 1e9 } }, 'a');
    assert.equal(lleno.usuario.jugadores.a.nivel, 20);
});

test('comparar, recomendar formación y auto-acomodar', () => {
    const f = compararJugadores({ tiro: 80, pase: 50 }, { tiro: 70, pase: 60 }, ['tiro', 'pase']);
    assert.deepEqual(f.map(x => x.gana), ['a', 'b']);
    const goleadores = Array.from({ length: 6 }, (_, i) => ({ id: `g${i}`, estilo: 'goleador' }));
    assert.equal(recomendarFormacion(goleadores, '2-1-2'), '1-2-2');
    const murallas = Array.from({ length: 6 }, (_, i) => ({ id: `m${i}`, estilo: 'muralla' }));
    assert.equal(recomendarFormacion(murallas, '2-1-2'), '3-1-1');
    const datos = { a: { porteria: 40, poder: 900 }, b: { porteria: 90, poder: 100 }, c: { porteria: 10, poder: 500 } };
    assert.deepEqual(autoAcomodar(['a', 'b', 'c'], id => datos[id]), ['b', 'a', 'c']);
});

test('química que falta: estilo y vínculo con quién de la banca lo da', () => {
    const tit = [{ id: '1', estilo: 'goleador', vinculo: 'G1' }, { id: '2', estilo: 'goleador' }, { id: '3', estilo: 'muralla' }];
    const banca = [{ id: '9', estilo: 'goleador' }, { id: '8', estilo: 'tecnico', vinculo: 'G1' }];
    const s = sugerenciasQuimica(tit, banca, 99);
    assert.ok(s.some(x => /goleador/.test(x.texto) && x.id === '9'));
    assert.ok(s.some(x => /G1/.test(x.texto) && x.id === '8'));
    assert.equal(sugerenciasQuimica(tit, banca, 1).length, 0);   // sin desbloquear todavía
});

test('almas en lote: fusionar todas y equipar las mejores', () => {
    let u = usuario();
    u = { ...u, nivelCuenta: 60 };
    for (let i = 0; i < 4; i++) u = agregarAlma(u, 'pele', 1, 1);
    const r = fusionarTodas(u);
    assert.ok(r.fusiones.length >= 2, `fusiones ${r.fusiones.length}`);
    assert.ok(r.fusiones.some(f => f.estrellas === 3));
    const e = equiparMejores(r.usuario, 'a');
    assert.ok(e.puestas >= 1);
    assert.ok((e.usuario.jugadores.a.almas || []).some(Boolean));
});

test('récords: máximo, mínimo (lugares) y suma (copas)', () => {
    let r = actualizarRecords({}, { reyRacha: 4, ligaLugar: 3, copasGamers: 1 });
    assert.deepEqual(r.records, { reyRacha: 4, ligaLugar: 3, copasGamers: 1 });
    r = actualizarRecords(r.records, { reyRacha: 2, ligaLugar: 1, copasGamers: 1, nada: 5 });
    assert.deepEqual(r.records, { reyRacha: 4, ligaLugar: 1, copasGamers: 2 });
    assert.deepEqual(r.nuevos, ['ligaLugar']);
    assert.equal(actualizarRecords({ ligaLugar: 2 }, { ligaLugar: 0 }).records.ligaLugar, 2);
});

test('tienda: comprar todo lo que alcanza, del más barato al más caro', () => {
    let u = usuario();
    u = { ...u, nivelCuenta: 60, recursos: { ...u.recursos, monedas: 5000 } };
    const r = comprarLoQueAlcanza(u, 'general', T0, { elegir: () => 'a' });
    assert.ok(r.compras > 0);
    assert.equal(u.recursos.monedas - r.usuario.recursos.monedas, r.gasto);
    assert.ok(r.usuario.recursos.monedas >= 0);
    // Es pura: no cambia al usuario original
    assert.equal(u.recursos.monedas, 5000);
    assert.equal(comprarLoQueAlcanza({ ...u, recursos: { ...u.recursos, monedas: 0 } }, 'general', T0, { elegir: () => 'a' }).compras, 0);
});

test('racha de ingreso: el 7.º día seguido da premio y el Worker lo deja pasar; no se puede inventar', () => {
    let u = { ...usuario(), nivelCuenta: 5 };
    u.xpCuenta = 0; u.nivelCuenta = 1;
    let previo = u;
    for (let d = 0; d < RACHA_INGRESO.dias; d++) {
        const ahora = T0 + d * DIA_MS;
        const r = rachaIngreso(u, ahora);
        assert.equal(r.dia, d + 1);
        assert.equal(r.premio, d === RACHA_INGRESO.dias - 1);
        const antes = u;
        u = cobrarRegaloDiario(u, ahora);
        const ganado = u.recursos.diamantes - antes.recursos.diamantes;
        assert.equal(ganado, REGALO_DIARIO.diamantes + (r.premio ? RACHA_INGRESO.premio.diamantes : 0));
        const v = validarSync(previo, u, { ahora, referencia: ahora });
        assert.ok(v.ok, v.motivo);
        previo = u;
    }
    assert.equal(u.progreso.rachasIngreso, 1);
    assert.equal(rachaIngreso(u, T0 + RACHA_INGRESO.dias * DIA_MS).dia, 1);   // vuelve a empezar
    // Faltar un día reinicia la racha
    const salto = cobrarRegaloDiario(usuario(), T0);
    assert.equal(rachaIngreso(salto, T0 + 2 * DIA_MS).dia, 1);
    // Inventar una racha sin 7 regalos: rechazado
    const base = usuario();
    const tramposo = { ...base, progreso: { ...base.progreso, rachasIngreso: 1, regalosDiarios: 1 }, recursos: { ...base.recursos, diamantes: base.recursos.diamantes + REGALO_DIARIO.diamantes + RACHA_INGRESO.premio.diamantes } };
    assert.match(validarSync(base, tramposo, { ahora: T0, referencia: T0 }).motivo, /rachas de ingreso/);
});
