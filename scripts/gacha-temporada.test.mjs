// Pase de temporada, misiones semanales, logros, fichaje soñado y su validación en el Worker.
// Correr: node --test scripts/gacha-temporada.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../public/js/juego/gacha/temporada.js';
import { nuevoUsuario, normalizarUsuario, ponerEquipoInicial, validarSync, diaDe, XP_CUENTA, LIMITES_DIA } from '../public/js/juego/gacha/reglas.js';
import { MISIONES, avanzarMisiones, jugadorDeCarta, leyendasDe } from '../public/js/juego/gacha/economia.js';

const T0 = new Date(2026, 11, 22, 12).getTime(), DIA = 86400000;
const cuenta = (nivel = 5) => {
    const u = normalizarUsuario(nuevoUsuario({ uid: 'u1', claveAcceso: 'ABCDEFGH23', ahora: T0 }), T0);
    return ponerEquipoInicial({ ...u, nivelCuenta: nivel, xpCuenta: XP_CUENTA[nivel] }, ['a', 'b', 'c', 'd', 'e', 'f']);
};
const sync = (previo, nuevo, ahora = T0 + 3600000) => validarSync(previo, nuevo, { ahora, referencia: T0 });

test('temporada: 28 días seguidos, sin huecos, desde el lunes 21 de diciembre de 2026', () => {
    const a = P.temporadaDe(T0);
    assert.equal(a.t, 1);
    assert.equal(a.inicio, Date.UTC(2026, 11, 21));
    assert.equal(a.fin - a.inicio, 28 * DIA);
    assert.equal(P.temporadaDe(a.fin - 1).t, 1);
    assert.equal(P.temporadaDe(a.fin).t, 2);
    assert.equal(P.temporadaDe(a.fin).inicio, a.fin);
});

test('pase: se termina con unas dos terceras partes de lo que se puede juntar', () => {
    const maximo = 28 * P.PUNTOS_DIA + 4 * P.SEMANALES_POR_SEMANA * P.PASE.semanal, pide = P.PASE.niveles * P.PASE.puntosNivel;
    assert.ok(pide / maximo > 0.5 && pide / maximo < 0.7, String(pide / maximo));
    for (let n = 1; n <= P.PASE.niveles; n++) assert.ok(Object.values(P.premioPase(n)).every(v => v > 0), n);
});

test('partidos: 5 puntos cada uno con tope por día; cuentan para la semana y de por vida', () => {
    let u = cuenta();
    for (let k = 0; k < 30; k++) u = P.registrarAvance(u, { partidos: 1, goles: 2, inventado: 5 }, T0, diaDe(T0));
    assert.equal(P.paseDe(u, T0).puntos, P.PASE.topePartidos);
    assert.equal(P.contador(u, 'goles'), 60);
    assert.equal(u.progreso.contadores.inventado, undefined);
    assert.equal(P.semanaDe(u, T0).avance.partidos, 30);
    u = P.registrarAvance(u, { partidos: 1 }, T0 + DIA, diaDe(T0 + DIA));
    assert.equal(P.paseDe(u, T0 + DIA).puntos, P.PASE.topePartidos + 5);
    assert.deepEqual(P.semanaDe(u, T0 + 7 * DIA).avance, {});
});

test('cobrar: misión del día suma al pase, semanal una sola vez y niveles del pase de un jalón', () => {
    let u = avanzarMisiones(cuenta(), Object.fromEntries(MISIONES.map(m => [m.id, m.meta])));
    u = P.cobrarDiaria(u, 'jugar3', T0);
    assert.equal(P.cobrarDiaria(u, 'jugar3', T0), null);
    assert.equal(P.paseDe(u, T0).puntos, P.PASE.diaria);
    const m = P.semanalesDe(T0)[0];
    assert.equal(new Set(P.semanalesDe(T0).map(x => x.id)).size, 6);
    assert.equal(P.cobrarSemanal(u, m.id, T0), null);
    u = P.registrarAvance(u, { [m.id]: m.meta }, T0, diaDe(T0));
    u = P.cobrarSemanal(u, m.id, T0).usuario;
    assert.equal(P.cobrarSemanal(u, m.id, T0), null);
    assert.equal(P.cobrarPase(u, T0), null);
    u = P.sumarPuntosPase(u, 800, T0);
    const antes = u.recursos.diamantes, r = P.cobrarPase(u, T0);
    assert.equal(r.usuario.recursos.diamantes, antes + 600);   // nivel 5
    assert.equal(P.avancePase(r.usuario, T0).porCobrar, 0);
});

test('cambio de temporada: lo que faltó cobrar se entrega solo, una vez, y el Worker lo acepta', () => {
    const u = P.sumarPuntosPase(cuenta(), 5 * P.PASE.puntosNivel, T0), luego = P.temporadaDe(T0).fin + 1000;
    const n = P.renovarPase(u, luego);
    assert.equal(n.recursos.diamantes, u.recursos.diamantes + 600);
    assert.equal(n.progreso.pase.t, 2);
    assert.equal(n.progreso.pase.puntos, 0);
    assert.equal(P.renovarPase(n, luego), n);
    // También si el juego se quedó abierto y lo primero que pasa es un partido
    const m = P.registrarAvance(u, { partidos: 1 }, luego, diaDe(luego));
    assert.equal(m.recursos.diamantes, u.recursos.diamantes + 600);
    assert.equal(m.progreso.pase.puntos, 5);
    assert.equal(sync(u, m, luego).ok, true);
});

test('logros: salen de lo que ya tenías, se cobran por nivel y no dos veces', () => {
    const u = cuenta(12);
    const l = P.LOGROS.find(x => x.id === 'cuenta');
    assert.equal(P.estadoLogro(u, l).porCobrar, 2);   // niveles 5 y 10
    const r = P.cobrarLogros(u, 'cuenta');
    assert.equal(r.dado.diamantes, 300);
    assert.equal(P.cobrarLogros(r.usuario, 'cuenta'), null);
    for (const x of P.LOGROS) assert.ok(x.metas.length === 5 && x.metas.every((m, i) => !i || m > x.metas[i - 1]), x.id);
    assert.ok(P.porCobrar(u, T0).logros >= 2);
});

test('Worker: pase y logros legítimos pasan aunque den más diamantes que el tope del día', () => {
    const previo = cuenta(12);
    let u = P.registrarAvance(previo, { partidos: 20, victorias: 20, goles: 60, perfectos: 60, adivinadas: 30, lecturas: 60 }, T0, diaDe(T0));
    u = P.sumarPuntosPase(u, 900, T0);
    u = P.cobrarPase(u, T0).usuario;
    u = P.cobrarLogros(u).usuario;
    assert.ok(u.recursos.diamantes - previo.recursos.diamantes > LIMITES_DIA.diamantes * 2);
    const r = sync(previo, u);
    assert.equal(r.ok, true, r.motivo);
});

test('Worker: rechaza pase, logros y contadores inflados', () => {
    const previo = cuenta(12), con = (progreso) => ({ ...previo, progreso: { ...previo.progreso, ...progreso } });
    const t = 1;
    for (const [que, progreso] of [
        ['puntos de más', { pase: { t, puntos: 6000, cobrado: 0 } }],
        ['cobrado sin puntos', { pase: { t, puntos: 100, cobrado: 3 } }],
        ['temporada futura', { pase: { t: 9, puntos: 0, cobrado: 0 } }],
        ['pase anterior repetido', { pase: { t, puntos: 0, cobrado: 0, previa: { t, puntos: 900, cobrado: 6 } } }],
        ['logro sin cumplir', { logros: { torre: 2 } }],
        ['contador inflado', { contadores: { partidos: 99999 } }],
        ['contador raro', { contadores: { goles: 1.5 } }],
    ]) assert.equal(sync(previo, con(progreso)).ok, false, que);
    // Los diamantes de más siguen sin pasar
    assert.equal(sync(previo, { ...previo, recursos: { ...previo.recursos, diamantes: previo.recursos.diamantes + 5000 } }).ok, false);
    // Nada baja
    const guardado = con({ pase: { t, puntos: 300, cobrado: 2 }, logros: { cuenta: 2 }, contadores: { goles: 9 } });
    assert.equal(sync(guardado, guardado).ok, true);
    assert.equal(sync(guardado, { ...guardado, progreso: { ...guardado.progreso, pase: { t, puntos: 300, cobrado: 1 } } }).ok, false);
    assert.equal(sync(guardado, { ...guardado, progreso: { ...guardado.progreso, logros: {} } }).ok, false);
    assert.equal(sync(guardado, { ...guardado, progreso: { ...guardado.progreso, pase: undefined } }).ok, false);
});

test('fichaje soñado: la mitad de las leyendas; no cambia épicos, normales ni a quien no eligió', () => {
    const cat = Array.from({ length: 50 }, (_, i) => ({ id: `j${i}`, media: 40 + i }));
    const deseado = leyendasDe(cat)[3].id, N = 1000;
    const cuenta50 = Array.from({ length: N }, (_, i) => jugadorDeCarta(cat, { rareza: 'leyenda', r: i / N }, deseado));
    assert.equal(cuenta50.filter(id => id === deseado).length, N / 2);
    assert.equal(new Set(cuenta50).size, leyendasDe(cat).length);
    for (const rareza of ['normal', 'epico']) assert.equal(jugadorDeCarta(cat, { rareza, r: 0.4 }, deseado), jugadorDeCarta(cat, { rareza, r: 0.4 }));
    assert.equal(jugadorDeCarta(cat, { rareza: 'leyenda', r: 0.2 }, 'j0'), jugadorDeCarta(cat, { rareza: 'leyenda', r: 0.2 }));   // ya no es leyenda
});
