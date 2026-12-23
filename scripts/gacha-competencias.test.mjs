// Competencias simuladas entre gamers (public/js/juego/gacha/competencias.js): liga, copa de gamers y rey.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    azarDe, partidoRapido, ganoA, elegirRivales, calendarioLiga, LIGA, ligaDe, jornadasAbiertas, rivalJornada, jugarJornada, tablaLiga, lugarLiga,
    premioLigaListo, premioJornada, COPA_GAMERS, copaGamersDe, vivosCopa, rivalCopa, jugarRondaCopa, copaTerminada, rondaAlcanzada, campeonCopa,
    REY, reyDe, reyPuedeEmpezar, resultadoRey, TOPE_PUNTOS_COMPETENCIAS, lunesDe, diaSemana, pronostico, rivalSemanaLiga, premioJornadaLiga,
} from '../public/js/juego/gacha/competencias.js';
import { TOPES_SOCIALES, ARENA } from '../public/js/juego/gacha/social.js';

const usuario = { uid: 'yo', nombre: 'Yo', progreso: {} };
const perfiles = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`p${i}`, { uid: `p${i}`, nombre: `Gamer ${i}`, poderTotal: 10000 * (i + 1), alineacion: [1, 2, 3, 4].map(n => ({ id: `j${n}` })) }]));

test('partido rápido: con mucho más poder se gana casi siempre; la eliminatoria no empata', () => {
    const rnd = azarDe('x');
    let gana = 0;
    for (let i = 0; i < 400; i++) gana += ganoA(partidoRapido(400000, 25000, rnd));
    assert.ok(gana > 320, `ganó ${gana}`);
    let parejo = 0;
    for (let i = 0; i < 400; i++) parejo += ganoA(partidoRapido(100000, 100000, rnd));
    assert.ok(parejo > 120 && parejo < 280, `parejo ${parejo}`);
    for (let i = 0; i < 200; i++) {
        const p = partidoRapido(5e4, 5e4, rnd, { empateValido: false });
        if (p.ga === p.gb) assert.ok(p.penales === 'a' || p.penales === 'b');
    }
});

test('rivales: los de poder más parecido y completa con rivales de práctica', () => {
    const r = elegirRivales(perfiles, 'yo', 150000, 5, 's');
    assert.equal(r.length, 5);
    assert.ok(r.every(x => !x.bot));
    assert.ok(r.every(x => x.poder >= 100000 && x.poder <= 220000), JSON.stringify(r.map(x => x.poder)));
    const b = elegirRivales({}, 'yo', 50000, 3, 's');
    assert.equal(b.length, 3);
    assert.ok(b.every(x => x.bot && x.poder > 0 && x.nombre));
    assert.deepEqual(elegirRivales({}, 'yo', 50000, 3, 's'), b);
});

test('liga: calendario todos contra todos, una jornada por día y tabla', () => {
    const cal = calendarioLiga(8);
    assert.equal(cal.length, 7);
    const vistos = new Set();
    for (const j of cal) {
        assert.equal(new Set(j.flat()).size, 8);
        for (const [a, b] of j) vistos.add([a, b].sort().join('-'));
    }
    assert.equal(vistos.size, 28);
    assert.equal(lunesDe('2026-12-10'), '2026-12-07');
    assert.equal(diaSemana('2026-12-07'), 0);
    assert.equal(jornadasAbiertas('2026-12-07'), 1);
    assert.equal(jornadasAbiertas('2026-12-13'), 7);
    let liga = ligaDe(usuario, '2026-12-07', perfiles, 100000);
    assert.equal(liga.equipos.length, 8);
    assert.ok(liga.equipos[0].yo);
    const rival = rivalJornada(0);
    assert.ok(rival > 0);
    liga = jugarJornada(liga, '2026-12-07', { gf: 3, gc: 1 });
    assert.equal(liga.resultados.length, 1);
    assert.equal(jugarJornada(liga, '2026-12-07', { gf: 1, gc: 0 }), null);   // la 2.ª abre el martes
    const t = tablaLiga(liga);
    assert.equal(t.find(x => x.yo).pts, 3);
    assert.equal(t.reduce((s, x) => s + x.pj, 0), 8);
    for (let d = 8; d <= 13; d++) liga = jugarJornada(liga, `2026-12-${d}`, { gf: 0, gc: 2 });
    assert.equal(liga.resultados.length, 7);
    assert.ok(tablaLiga(liga).every(x => x.pj === 7));
    assert.ok(lugarLiga(liga) >= 1 && lugarLiga(liga) <= 8);
    assert.ok(premioLigaListo(liga));
    assert.equal(premioJornada(2, 1), LIGA.premioJornada.gana);
    // La semana siguiente es otra liga
    assert.equal(ligaDe({ ...usuario, progreso: { liga } }, '2026-12-14', perfiles, 100000).resultados.length, 0);
});

test('copa de gamers: llave de 16, si pierdes se simula hasta la final', () => {
    let c = copaGamersDe(usuario, '2026-12-09', perfiles, 100000);
    assert.equal(c.equipos.length, 16);
    assert.equal(vivosCopa(c).length, 16);
    assert.equal(vivosCopa(c, 3).length, 16);   // rondas que no se han jugado: los mismos de ahora
    assert.ok(rivalCopa(c) >= 0);
    c = jugarRondaCopa(c, { gf: 2, gc: 0 });
    assert.equal(vivosCopa(c).length, 8);
    assert.equal(rondaAlcanzada(c), 1);
    c = jugarRondaCopa(c, { gf: 1, gc: 1, penales: 'rival' });
    assert.ok(c.fuera);
    assert.ok(copaTerminada(c));
    assert.equal(c.rondas.length, 4);
    assert.equal(rondaAlcanzada(c), 1);
    assert.ok(campeonCopa(c) >= 0);
    assert.equal(jugarRondaCopa(c, { gf: 1, gc: 0 }), null);
    // Campeón
    let d = copaGamersDe(usuario, '2026-12-10', perfiles, 100000);
    for (let r = 0; r < 4; r++) d = jugarRondaCopa(d, { gf: 1, gc: 0 });
    assert.equal(rondaAlcanzada(d), 4);
    assert.equal(d.equipos[campeonCopa(d)].yo, true);
    assert.equal(COPA_GAMERS.rondas.length, 4);
});

test('rey de la cancha: racha, intentos por día y mejor de la semana', () => {
    let r = reyDe(usuario, '2026-12-09');
    assert.ok(reyPuedeEmpezar(r));
    let x = resultadoRey(r, true, 'A');
    assert.equal(x.racha, 1);
    assert.equal(x.puntos, REY.puntosVictoria);
    let u = { ...usuario, progreso: { rey: x.rey } };
    r = reyDe(u, '2026-12-09');
    assert.ok(r.enCurso && !reyPuedeEmpezar(r));
    x = resultadoRey(r, true, 'B');
    assert.equal(x.racha, 2);
    assert.equal(x.monedas, REY.monedasVictoria * 2);
    u = { ...usuario, progreso: { rey: x.rey } };
    // Comodín: la primera derrota del intento no lo acaba
    x = resultadoRey(reyDe(u, '2026-12-09'), false, 'C');
    assert.ok(x.salvado);
    assert.equal(x.rey.enCurso, true);
    assert.equal(x.rey.racha, 2);
    assert.equal(x.puntos + x.monedas, 0);
    u = { ...usuario, progreso: { rey: x.rey } };
    assert.equal(reyDe(u, '2026-12-09').comodin, true);
    x = resultadoRey(reyDe(u, '2026-12-09'), false, 'C');
    assert.equal(x.rey.enCurso, false);
    assert.equal(x.rey.mejor, 2);
    assert.equal(x.rey.intentos, 1);
    assert.equal(x.rey.historial[0].racha, 2);
    assert.ok(REY.fuerza(5) > REY.fuerza(0));
    u = { ...usuario, progreso: { rey: { ...x.rey, intentos: REY.intentosDia } } };
    assert.equal(reyPuedeEmpezar(reyDe(u, '2026-12-09')), false);
    assert.ok(reyPuedeEmpezar(reyDe(u, '2026-12-10')));
    assert.equal(reyDe(u, '2026-12-14').mejor, 0);
});

test('topes: los puntos de arena de las competencias se suman al tope que revisa el Worker', () => {
    assert.equal(TOPES_SOCIALES.puntosArena, ARENA.combatesDia * ARENA.puntosGana + TOPE_PUNTOS_COMPETENCIAS);
    assert.ok(TOPE_PUNTOS_COMPETENCIAS >= LIGA.premioJornada.gana * 7);
});

test('pronóstico: suma 100, favorece al más fuerte y es estable', () => {
    const p = pronostico(100000, 100000);
    assert.equal(p.gana + p.empata + p.pierde, 100);
    assert.ok(Math.abs(p.gana - p.pierde) < 15);
    const f = pronostico(400000, 100000);
    assert.ok(f.gana > 55 && f.gana > p.gana + 20, `fuerte gana ${f.gana}`);
    assert.deepEqual(pronostico(400000, 100000), f);
    assert.equal(pronostico(100000, 100000, { penales: true }).empata, 0);
});

test('liga: el rival de la semana da puntos dobles si le ganas', () => {
    const liga = ligaDe(usuario, '2026-12-07', {}, 100000);
    const k = rivalSemanaLiga(liga);
    assert.ok(liga.equipos.every((e, i) => i === 0 || e.poder <= liga.equipos[k].poder));
    const j = [...Array(LIGA.jornadas).keys()].find(x => rivalJornada(x) === k);
    const otra = [...Array(LIGA.jornadas).keys()].find(x => rivalJornada(x) !== k);
    assert.equal(premioJornadaLiga(liga, j, 2, 0), LIGA.premioJornada.gana * LIGA.multiplicadorRival);
    assert.equal(premioJornadaLiga(liga, j, 0, 2), LIGA.premioJornada.pierde);
    assert.equal(premioJornadaLiga(liga, otra, 2, 0), LIGA.premioJornada.gana);
});
