// Plantilla de 30 jugadores: despedir con devolución del 90 %, sobres con el equipo lleno y la validación del Worker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nuevoUsuario, normalizarUsuario, ponerEquipoInicial, nuevoJugador, validarSync, XP_CUENTA } from '../public/js/juego/gacha/reglas.js';
import {
    MAX_JUGADORES, DEVOLUCION, plantillaLlena, estimarInvertido, invertidoEn, anotarInversion, devolucionDe, motivoDespedir, despedirJugador, motivoReclutar, motivoInvertido, revisarDespidos,
} from '../public/js/juego/gacha/plantilla.js';
import { ascender, costoEntrenar, mejorarHabilidad, repartibles, subirEstrella, usarGlobales, usarPotencial, subirNivelDiamante } from '../public/js/juego/gacha/progreso.js';
import { aplicarSobre, mejorarArma, mejorarArtefacto, mejorarEquipo } from '../public/js/juego/gacha/economia.js';

const T0 = new Date(2026, 9, 5, 12).getTime(), HORA = 3600000;
const IDS = ['a', 'b', 'c', 'd', 'e', 'f'];
const cuenta = (extra = 0, nivel = 40) => {
    const u = normalizarUsuario(ponerEquipoInicial(nuevoUsuario('u1', 'ABCDE23456', T0), IDS), T0);
    const jugadores = { ...u.jugadores, ...Object.fromEntries(Array.from({ length: extra }, (_, i) => [`x${i}`, { ...nuevoJugador(), invertido: {} }])) };
    return { ...u, nivelCuenta: nivel, xpCuenta: XP_CUENTA[nivel], jugadores };
};
const catalogo = Array.from({ length: 200 }, (_, i) => ({ id: i < 40 ? `x${i}` : `z${i}`, media: 60 + (i * 7) % 35 }));
const sync = (previo, nuevo, ahora = T0 + HORA) => validarSync(previo, nuevo, { ahora, referencia: T0 });

test('se anota lo gastado en el jugador y al despedirlo regresa el 90 %', () => {
    let u = cuenta(1);
    u.recursos = { ...u.recursos, monedas: 5e6, diamantes: 50000, materialAscenso: 500, libroHabilidad: 200, materialPotencial: 500, diamantesArtefacto: 500, fragmentosGlobales: 100 };
    u.jugadores.x0 = { ...u.jugadores.x0, nivel: 60, categoria: 'SR', fragmentos: 500 };
    const antes = structuredClone(u);
    const pasos = [
        (n) => ({ ...n, jugadores: { ...n.jugadores, x0: subirEstrella(n.jugadores.x0) } }), (n) => mejorarHabilidad(n, 'x0', 0), (n) => mejorarArma(n, 'x0'), (n) => mejorarArtefacto(n, 'x0', 'copa'),
        (n) => mejorarEquipo(n, 'x0', 'tacos'), (n) => usarPotencial(n, 'x0', 50), (n) => ascender(n, 'x0'),
        (n) => usarGlobales(n, 'x0', 10),
    ];
    for (const paso of pasos) u = anotarInversion(u, paso(u));
    const inv = u.jugadores.x0.invertido;
    for (const r of ['monedas', 'materialAscenso', 'libroHabilidad', 'materialPotencial', 'diamantesArtefacto']) assert.equal(inv[r], antes.recursos[r] - u.recursos[r], r);
    // Los 10 globales son ahora fragmentos suyos: no se cuentan dos veces
    assert.equal(inv.fragmentos, 510 - u.jugadores.x0.fragmentos);
    const r = despedirJugador(u, 'x0');
    assert.equal(r.usuario.jugadores.x0, undefined);
    for (const k of ['monedas', 'materialAscenso', 'libroHabilidad', 'materialPotencial']) assert.equal(r.usuario.recursos[k], u.recursos[k] + Math.floor(inv[k] * DEVOLUCION + 1e-9), k);
    assert.equal(r.usuario.inventario.fragmentos.x0, Math.floor((510 + 10) * DEVOLUCION));
});

test('los niveles con diamantes y lo que no es inversión', () => {
    let u = cuenta(1, 60);
    u.recursos = { ...u.recursos, diamantes: 5000 };
    u.jugadores.x0 = { ...u.jugadores.x0, categoria: 'SS', nivel: 100, estrellas: 7 };
    const n = anotarInversion(u, subirNivelDiamante(u, 'x0'));
    assert.equal(n.jugadores.x0.invertido.diamantes, u.recursos.diamantes - n.recursos.diamantes);
    assert.equal(anotarInversion(u, { ...u, recursos: { ...u.recursos, diamantes: 0 } }).jugadores.x0, u.jugadores.x0);
});

test('un jugador de antes de la regla recibe una estimación, una sola vez', () => {
    const viejo = { ...nuevoJugador(), nivel: 21, categoria: 'B', estrellas: 2 };
    const inv = estimarInvertido(viejo);
    let monedas = 2000;
    for (let n = 1; n < 21; n++) monedas += costoEntrenar(n, null, n < 20 ? 'C' : 'B');   // del 20 en adelante ya era B
    assert.equal(inv.monedas, monedas);
    const u = normalizarUsuario({ ...cuenta(), jugadores: { a: viejo } }, T0);
    assert.deepEqual(u.jugadores.a.invertido, inv);
    // Subir gratis (jugando partidos) después no aumenta lo que se regresa
    const subio = normalizarUsuario({ ...u, jugadores: { a: { ...u.jugadores.a, nivel: 30 } } }, T0);
    assert.deepEqual(invertidoEn(subio.jugadores.a), inv);
});

test('despedir: titulares no; almas y demás jugadores se quedan', () => {
    const u = { ...cuenta(3), alineacionB: ['x0'] };
    assert.match(motivoDespedir(u, 'a'), /titular/);
    assert.match(motivoDespedir(u, 'x0'), /equipo B/);
    assert.match(motivoDespedir(u, 'nadie'), /no está/);
    assert.equal(motivoDespedir(u, 'x1'), '');
    assert.equal(despedirJugador(u, 'a').usuario, u);
    u.almas = { ghost: { 1: { copias: 1, mejora: 1 } } };
    const r = despedirJugador(u, 'x1');
    assert.deepEqual(Object.keys(r.usuario.jugadores), [...IDS, 'x0', 'x2']);
    assert.deepEqual(r.usuario.almas, u.almas);
    assert.deepEqual(r.regresa, { fragmentos: 9 });
});

test('máximo 30: con el equipo lleno no se recluta y los sobres dan solo de los que ya tienes', () => {
    const casi = cuenta(MAX_JUGADORES - 7), lleno = cuenta(MAX_JUGADORES - 6);
    assert.ok(!plantillaLlena(casi)); assert.equal(motivoReclutar(casi), '');
    assert.ok(plantillaLlena(lleno)); assert.match(motivoReclutar(lleno), /30/);
    assert.equal(repartibles(casi, catalogo), catalogo);
    assert.ok(repartibles(lleno, catalogo).every(j => lleno.jugadores[j.id]));
    const cartas = Array.from({ length: 300 }, (_, i) => ({ rareza: ['normal', 'epico', 'leyenda'][i % 3], r: (i * 37 % 100) / 100 }));
    const de = (u) => aplicarSobre(u, catalogo, { cartas, contador: 0, gastado: 0 });
    assert.ok(de(lleno).recibio.every(c => lleno.jugadores[c.id]));
    assert.ok(de(casi).recibio.some(c => !casi.jugadores[c.id]));
    assert.equal(despedirJugador(lleno, 'x3').usuario.jugadores.x3, undefined);
    assert.equal(motivoReclutar(despedirJugador(lleno, 'x3').usuario), '');
});

test('Worker: acepta el despido con su devolución y no una mayor', () => {
    const previo = cuenta(24);
    previo.jugadores.x0 = { ...previo.jugadores.x0, nivel: 80, categoria: 'UR', invertido: { monedas: 900000, materialPotencial: 3000 } };
    const { usuario } = despedirJugador(previo, 'x0');
    const v = sync(previo, usuario);
    assert.ok(v.ok, v.motivo);
    const mas = { ...usuario, recursos: { ...usuario.recursos, monedas: usuario.recursos.monedas + 900000 } };
    assert.match(sync(previo, mas).motivo, /Demasiadas monedas/);
    // Cobrar la devolución sin despedir a nadie
    const sinDespedir = { ...previo, recursos: usuario.recursos };
    assert.match(sync(previo, sinDespedir).motivo, /Demasiad/);
});

test('Worker: despedir y volver a reclutar al mismo antes de subir', () => {
    const previo = cuenta(24);
    previo.jugadores.x0 = { ...previo.jugadores.x0, nivel: 80, estrellas: 5, categoria: 'UR', invertido: { monedas: 900000 } };
    const { usuario } = despedirJugador(previo, 'x0');
    const otra = (extra) => ({ ...usuario, jugadores: { ...usuario.jugadores, x0: { ...nuevoJugador(), invertido: {}, ...extra } } });
    const v = sync(previo, otra({ fichado: T0 + 1000 }));
    assert.ok(v.ok, v.motivo);
    assert.match(sync(previo, otra({})).motivo, /Demasiadas monedas|no pueden bajar/);
    assert.match(sync(previo, otra({ fichado: T0 + 1000, nivel: 15, categoria: 'B' })).motivo, /debe empezar en C/);
    assert.deepEqual([...revisarDespidos(previo, otra({ fichado: 5 })).ids], ['x0']);
});

test('Worker: ni más de 30 al reclutar ni inversiones inventadas; quien ya tenía más los conserva', () => {
    const previo = cuenta(24), nuevo = (id) => ({ [id]: { ...nuevoJugador(), invertido: {}, fichado: T0 } });
    assert.match(sync(previo, { ...previo, jugadores: { ...previo.jugadores, ...nuevo('y') } }).motivo, /Máximo 30/);
    const muchos = cuenta(34);
    const v = sync(muchos, muchos);
    assert.ok(v.ok, v.motivo);
    assert.match(sync(muchos, { ...muchos, jugadores: { ...muchos.jugadores, ...nuevo('y') } }).motivo, /Máximo 30/);
    const inventado = { ...previo, jugadores: { ...previo.jugadores, x1: { ...previo.jugadores.x1, invertido: { monedas: 5e6 } } } };
    assert.match(sync(previo, inventado).motivo, /no cuadra/);
    assert.match(motivoInvertido({ ...nuevoJugador(), invertido: { tokensGuerra: 5 } }), /inválida/);
    assert.equal(motivoInvertido(nuevoJugador()), '');
});

test('lo invertido de verdad nunca pasa del techo que acepta el Worker', () => {
    for (const j of [{ nivel: 45, categoria: 'S', estrellas: 6 }, { nivel: 110, categoria: 'SSS', estrellas: 28 }, { nivel: 200, categoria: 'SSS', estrellas: 28, potencial: 7, habilidades: [10, 10, 10, 10], arma: { nivel: 10, despertar: 3 }, artefactos: { copa: 100 }, equipamiento: { tacos: 100 } }]) {
        const x = { ...nuevoJugador(), ...j }, techo = estimarInvertido(x, { techo: true });
        for (const [r, n] of Object.entries(estimarInvertido(x))) assert.ok(n <= techo[r], `${j.categoria} ${r}`);
        assert.ok(Object.values(devolucionDe(x)).every(n => Number.isInteger(n) && n > 0));
    }
});
