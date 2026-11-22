// Copa Cantera (public/js/juego/): estadísticas, rivales, puntos, penales y motor del partido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    calcularEstadisticas, percentiles, factorEdad, armarRivales, leyendas, ordenarConPortero, mediaEquipo,
    POR_EQUIPO, NIVELES, DIFICULTAD,
} from '../public/js/juego/estadisticas.js';
import {
    nuevoMarcadorPuntos, anotar, puntuarPartido, totalTorneo, entraEnTop, lugarEnTop, limpiarNombreJugador,
    multiplicadorNivel, PUNTOS, FINAL, PUNTOS_MAXIMOS,
} from '../public/js/juego/puntos.js';
import { crearTanda, registrar, turno, tirarPenal, marcadorTanda } from '../public/js/juego/penales.js';
import { crearPartido, paso, ejecutarTiro, ejecutarPase, intentarEntrada, barrerse } from '../public/js/juego/motor.js';
import { PODERES, LISTA_PODERES, poderDe, nuevoEfecto, aplicarEfecto, CHANFLE } from '../public/js/juego/poderes.js';
import { ANCHO, LARGO, POSTE_DER } from '../public/js/juego/cancha.js';

const crudo = (i, extra = {}) => ({
    id: `j${i}`, nombre: `Jugador ${i}`, partidos: i % 30, goles: (i * 7) % 25, faltas: i % 9, torneos: i % 5,
    campeonatos: i % 3, campeonGoleador: i % 11 === 0 ? 1 : 0, mvp: i % 4, anioNacimiento: 1980 + (i % 25), ...extra,
});
const todos = calcularEstadisticas(Array.from({ length: 60 }, (_, i) => crudo(i)), 2026);
const fijo = (v) => () => v;

// ---------------- Estadísticas

test('percentiles: el menor 0, el mayor 1 y los empates comparten', () => {
    assert.deepEqual(percentiles([10, 20, 30]), [0, 0.5, 1]);
    assert.deepEqual(percentiles([5, 5, 9]), [0.25, 0.25, 1]);
    assert.deepEqual(percentiles([7, 7]), [0.5, 0.5]);
    assert.deepEqual(percentiles([3]), [0.5]);
});

test('la edad: mejor entre 18 y 28; sin año, neutro', () => {
    assert.equal(factorEdad(2000, 2026), 1);
    assert.ok(factorEdad(1970, 2026) < 0.5);
    assert.ok(factorEdad(2012, 2026) < 1);
    assert.equal(factorEdad(null, 2026), 0.5);
});

test('estadísticas en 1..99 y el goleador tira mejor que el que no anota', () => {
    const lista = calcularEstadisticas([
        crudo(1, { partidos: 40, goles: 60, faltas: 2 }),
        crudo(2, { partidos: 40, goles: 2, faltas: 30 }),
        crudo(3, { partidos: 10, goles: 5 }),
    ], 2026);
    for (const j of lista) for (const k of ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria', 'media']) {
        assert.ok(j[k] >= 1 && j[k] <= 99, `${k}=${j[k]}`);
    }
    assert.ok(lista[0].tiro > lista[1].tiro);
    assert.ok(lista[0].defensa > lista[1].defensa, 'menos faltas, mejor defensa');
});

test('un gol en un partido no supera a quien anota seguido en muchos', () => {
    const [suerte, goleador] = calcularEstadisticas([
        crudo(1, { partidos: 1, goles: 1, mvp: 0, campeonGoleador: 0 }),
        crudo(2, { partidos: 40, goles: 30, mvp: 0, campeonGoleador: 0 }),
    ], 2026);
    assert.ok(goleador.tiro > suerte.tiro);
});

test('sin partidos registrados las estadísticas quedan parejas y bajas', () => {
    const [nuevo] = calcularEstadisticas([crudo(1, { partidos: 0, goles: 0, mvp: 0, torneos: 0, campeonatos: 0 }), crudo(2)], 2026);
    assert.ok(nuevo.media <= 48);
});

test('ordenarConPortero: el elegido va primero; si no, el de más portería', () => {
    const seis = todos.slice(0, 6);
    assert.equal(ordenarConPortero(seis, seis[3].id)[0].id, seis[3].id);
    const mejor = seis.reduce((a, b) => (b.porteria > a.porteria ? b : a));
    assert.equal(ordenarConPortero(seis)[0].id, mejor.id);
});

test('las Leyendas son los 6 de mejor media que no eligió el participante', () => {
    const top = [...todos].sort((a, b) => b.media - a.media || a.nombre.localeCompare(b.nombre));
    assert.deepEqual(leyendas(todos).map(j => j.id).sort(), top.slice(0, 6).map(j => j.id).sort());
    const sinElMejor = leyendas(todos, [top[0].id]);
    assert.ok(!sinElMejor.some(j => j.id === top[0].id));
    assert.equal(sinElMejor.length, POR_EQUIPO);
});

test('5 rivales, sin repetir jugadores ni usar a los del participante, cada vez más fuertes', () => {
    const mios = todos.slice(20, 26).map(j => j.id);
    const rivales = armarRivales(todos, mios, 42);
    assert.equal(rivales.length, NIVELES);
    const usados = rivales.flatMap(r => r.jugadores.map(j => j.id));
    assert.equal(new Set(usados).size, usados.length);
    assert.ok(!usados.some(id => mios.includes(id)));
    rivales.forEach(r => assert.equal(r.jugadores.length, POR_EQUIPO));
    assert.ok(rivales[0].media < rivales[3].media);
    assert.ok(rivales[3].media <= rivales[4].media);
    assert.equal(rivales[4].nombre, 'Leyendas');
    assert.equal(rivales[4].media, mediaEquipo(ordenarConPortero(leyendas(todos, mios))));
});

test('con jugadores justos se repiten entre rivales (nunca dentro de uno) en vez de usar refuerzos', () => {
    const algunos = todos.slice(0, 18);
    const mios = algunos.slice(0, 6).map(j => j.id);
    const rivales = armarRivales(algunos, mios, 1);
    for (const r of rivales) {
        assert.equal(r.jugadores.length, POR_EQUIPO);
        assert.equal(new Set(r.jugadores.map(j => j.id)).size, POR_EQUIPO);
        assert.ok(!r.jugadores.some(j => j.id.startsWith('refuerzo') || mios.includes(j.id)));
    }
});

test('con muy pocos jugadores se completan los rivales con refuerzos', () => {
    const pocos = todos.slice(0, 8);
    const rivales = armarRivales(pocos, pocos.slice(0, 6).map(j => j.id), 1);
    rivales.forEach(r => assert.equal(r.jugadores.length, POR_EQUIPO));
    assert.ok(rivales[0].jugadores.some(j => !j.id.startsWith('refuerzo')), 'usa a los reales que quedan');
});

test('la inteligencia sube en cada nivel', () => {
    for (let n = 2; n <= NIVELES; n++) {
        const a = DIFICULTAD[n - 1], b = DIFICULTAD[n];
        assert.ok(b.reaccion < a.reaccion && b.precision > a.precision && b.reflejos > a.reflejos && b.lectura > a.lectura);
    }
});

// ---------------- Puntos

test('ponderación: gol > asistencia > parada > tiro a puerta > intercepción > robo > pase', () => {
    const p = PUNTOS;
    assert.ok(p.gol > p.asistencia && p.asistencia > p.parada && p.parada > p.tiroPuerta);
    assert.ok(p.tiroPuerta > p.intercepcion && p.intercepcion > p.robo && p.robo > p.pase);
    assert.ok(p.falta < 0 && p.paseCortado < 0 && p.golRecibido < 0);
});

test('anotar suma conteo y puntos', () => {
    const m = nuevoMarcadorPuntos();
    assert.equal(anotar(m, 'gol'), 1000);
    anotar(m, 'pase'); anotar(m, 'pase');
    assert.deepEqual(m.conteo, { gol: 1, pase: 2 });
    assert.equal(m.puntos, 1050);
    assert.throws(() => anotar(m, 'inventada'));
});

test('victoria limpia en el nivel 1: acciones + victoria + diferencia + portería en cero + juego limpio', () => {
    const m = nuevoMarcadorPuntos();
    anotar(m, 'gol'); anotar(m, 'gol');
    const r = puntuarPartido(m, { golesFavor: 2, golesContra: 0 }, 1);
    assert.equal(r.gano, true);
    assert.equal(r.subtotal, 2000 + FINAL.victoria + 2 * FINAL.porGolDiferencia + FINAL.porteriaCero + FINAL.juegoLimpio[0]);
    assert.equal(r.total, r.subtotal);
});

test('el nivel multiplica lo positivo (×2 contra las Leyendas) pero no lo negativo', () => {
    const m = nuevoMarcadorPuntos();
    anotar(m, 'gol');
    const r = puntuarPartido(m, { golesFavor: 1, golesContra: 0 }, 5);
    assert.equal(r.total, r.subtotal * 2);
    const malo = nuevoMarcadorPuntos();
    anotar(malo, 'falta'); anotar(malo, 'falta'); anotar(malo, 'golRecibido'); anotar(malo, 'golRecibido');
    const rm = puntuarPartido(malo, { golesFavor: 0, golesContra: 2 }, 5);
    assert.equal(rm.total, rm.subtotal);
    assert.ok(rm.total < 0);
    assert.equal(multiplicadorNivel(3), 1.5);
});

test('juego limpio: 0 faltas suma más que 1; con 2 no suma', () => {
    const conFaltas = (n) => {
        const m = nuevoMarcadorPuntos();
        for (let i = 0; i < n; i++) anotar(m, 'falta');
        return puntuarPartido(m, { golesFavor: 0, golesContra: 1 }, 1).lineas.find(l => l.clave === 'juegoLimpio');
    };
    assert.equal(conFaltas(0).puntos, FINAL.juegoLimpio[0]);
    assert.equal(conFaltas(1).puntos, FINAL.juegoLimpio[1]);
    assert.equal(conFaltas(2), undefined);
});

test('ganar en penales cuenta como victoria, con menos puntos', () => {
    const r = puntuarPartido(nuevoMarcadorPuntos(), { golesFavor: 1, golesContra: 1, ganoPenales: true }, 1);
    assert.equal(r.gano, true);
    assert.ok(r.lineas.some(l => l.clave === 'victoriaPenales'));
    assert.ok(!r.lineas.some(l => l.clave === 'victoria'));
});

test('sin perder el balón: 3+ pases y ninguno cortado', () => {
    const m = nuevoMarcadorPuntos();
    anotar(m, 'pase', 3);
    assert.ok(puntuarPartido(m, { golesFavor: 0, golesContra: 1 }, 1).lineas.some(l => l.clave === 'sinPerderBalon'));
    anotar(m, 'paseCortado');
    assert.ok(!puntuarPartido(m, { golesFavor: 0, golesContra: 1 }, 1).lineas.some(l => l.clave === 'sinPerderBalon'));
});

test('total del torneo: nunca negativo y con bono de campeón', () => {
    assert.equal(totalTorneo([{ total: -500 }], false), 0);
    assert.equal(totalTorneo([{ total: 1000 }, { total: 2000 }], true), 3000 + FINAL.campeon);
});

test('el máximo realista cabe en lo que aceptan las reglas (60,000 por partido ganado + 1)', () => {
    // Partido absurdo pero posible: 10 goles con asistencias y extras, ×2.
    const m = nuevoMarcadorPuntos();
    for (let i = 0; i < 10; i++) ['gol', 'asistencia', 'tiroFuerte', 'tiroLejano', 'pase', 'paseAdelante', 'paseLargo', 'paseFiltrado'].forEach(a => anotar(m, a));
    anotar(m, 'intercepcion', 10); anotar(m, 'parada', 5); anotar(m, 'robo', 5);
    const r = puntuarPartido(m, { golesFavor: 10, golesContra: 0 }, 5);
    assert.ok(r.total < 60000, `total ${r.total}`);
    assert.ok(5 * 60000 + 5000 <= PUNTOS_MAXIMOS);
});

test('top 10: entra si hay lugar o si supera al décimo', () => {
    const top = Array.from({ length: 10 }, (_, i) => ({ puntos: 10000 - i * 1000 }));  // 10000..1000
    assert.equal(entraEnTop(1000, top), false);
    assert.equal(entraEnTop(1001, top), true);
    assert.equal(lugarEnTop(9500, top), 2);
    assert.equal(lugarEnTop(20000, top), 1);
    assert.equal(entraEnTop(50, top.slice(0, 3)), true);
    assert.equal(entraEnTop(0, []), false);
});

test('nombre del top: sin etiquetas, sin espacios de más y máximo 16', () => {
    assert.equal(limpiarNombreJugador('  <b>Toño</b>   el   crack  '), 'bToño/b el crack');
    assert.equal(limpiarNombreJugador('x'.repeat(30)).length, 16);
    assert.equal(limpiarNombreJugador(null), '');
});

// ---------------- Penales

test('tanda: se decide en cuanto uno ya no alcanza', () => {
    const t = crearTanda();
    assert.equal(turno(t), 'mio');
    ['gol', 'fuera', 'gol', 'atajado', 'gol'].forEach(r => registrar(t, r));  // 3–0, ellos llevan 2 tiros
    assert.equal(t.terminado, false);  // con 3 tiros les alcanza para empatar
    registrar(t, 'fuera');             // 3–0 y les quedan 2: ya no alcanzan
    assert.equal(t.terminado, true);
    assert.equal(t.gano, true);
    assert.deepEqual(marcadorTanda(t), [3, 0]);
});

test('tanda: muerte súbita después de 5 por lado', () => {
    const t = crearTanda();
    for (let i = 0; i < 10; i++) registrar(t, 'gol');
    assert.equal(t.terminado, false);
    registrar(t, 'atajado'); registrar(t, 'gol');
    assert.equal(t.terminado, true);
    assert.equal(t.gano, false);
});

test('penal: si el portero no adivina es gol (salvo que se vaya fuera)', () => {
    const tirador = { tiro: 99 }, portero = { porteria: 99 };
    assert.equal(tirarPenal(fijo(0.5), tirador, portero, 1, 'izquierda', 'derecha'), 'gol');
    assert.equal(tirarPenal(fijo(0.5), tirador, portero, 1, 'centro', 'centro'), 'atajado');
    assert.equal(tirarPenal(fijo(0.01), { tiro: 10 }, portero, 1, 'izquierda', 'derecha'), 'fuera');
});

// ---------------- Motor

const equipo = ordenarConPortero(todos.slice(20, 26));
const rivales = armarRivales(todos, equipo.map(j => j.id), 3);

test('un partido completo termina con resultado y sin valores inválidos', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[2], nivel: 3, semilla: 11, autopiloto: true, duracion: 60 });
    let t = 0;
    while (p.fase !== 'fin' && t < 200) { paso(p, 1 / 60, {}); t += 1 / 60; }
    assert.equal(p.fase, 'fin');
    assert.ok(p.resultado);
    for (const j of p.jugadores) assert.ok(Number.isFinite(j.x) && Number.isFinite(j.y) && j.x >= 0 && j.x <= ANCHO && j.y >= 0 && j.y <= LARGO);
    assert.ok(p.stats.tiros[0] + p.stats.tiros[1] > 0);
});

test('mismo partido con la misma semilla: mismo resultado', () => {
    const jugar = () => {
        const p = crearPartido({ miEquipo: equipo, rival: rivales[1], nivel: 2, semilla: 99, autopiloto: true, duracion: 40 });
        while (p.fase !== 'fin') paso(p, 1 / 60, {});
        return [...p.goles, p.puntos.puntos];
    };
    assert.deepEqual(jugar(), jugar());
});

/** Deja el partido en juego con el balón en los pies de `j`, en la posición dada. */
function prepararJugada(p, j, x, y) {
    p.fase = 'juego';
    for (const o of p.jugadores) { o.x = o.eq === j.eq ? 2 : ANCHO - 2; o.y = LARGO / 2; o.vx = o.vy = 0; }
    j.x = x; j.y = y;
    p.balon.dueno = j.i; p.balon.x = x; p.balon.y = y - 0.6;
    p.eventos.length = 0;
}

test('un tiro a puerta sin portero es gol y da puntos al participante', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    const delantero = p.jugadores[4];
    prepararJugada(p, delantero, ANCHO / 2, 8);
    const portero = p.jugadores.find(o => o.eq === 1 && o.rol === 'portero');
    portero.x = 1; portero.y = 2;                       // fuera del camino
    portero.aturdido = 5;
    delantero.controlado = true;
    ejecutarTiro(p, delantero, ANCHO / 2, 1);
    for (let i = 0; i < 120 && p.fase === 'juego'; i++) paso(p, 1 / 120, {});
    assert.equal(p.goles[0], 1);
    assert.equal(p.fase, 'gol');
    assert.ok(p.puntos.conteo.gol === 1);
    assert.ok(p.puntos.conteo.tiroFuerte === 1, 'tiro a máxima potencia');
});

test('un tiro desviado rebota en la pared del fondo y no es gol', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    const delantero = p.jugadores[4];
    prepararJugada(p, delantero, POSTE_DER + 4, 10);
    p.jugadores.find(o => o.eq === 1 && o.rol === 'portero').aturdido = 5;
    p.balon.dueno = null;
    p.balon.x = POSTE_DER + 4; p.balon.y = 3; p.balon.vx = 0; p.balon.vy = -20; p.balon.tipo = null;
    for (let i = 0; i < 60; i++) paso(p, 1 / 120, {});
    assert.equal(p.goles[0], 0);
    assert.ok(p.balon.vy > 0, 'rebotó hacia la cancha');
});

test('un pase completo suma puntos de pase al participante', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 8 });
    const [a, b] = [p.jugadores[2], p.jugadores[4]];
    prepararJugada(p, a, ANCHO / 2, LARGO - 10);
    b.x = ANCHO / 2; b.y = LARGO - 22;                   // 12 m adelante, solo
    ejecutarPase(p, a, b);
    for (let i = 0; i < 240 && p.balon.dueno !== b.i; i++) paso(p, 1 / 120, {});
    assert.equal(p.balon.dueno, b.i);
    assert.equal(p.puntos.conteo.pase, 1);
    assert.equal(p.puntos.conteo.paseAdelante, 1);
});

test('entrada: roba, falla o es falta; la falta resta puntos y da el balón al rival', () => {
    const resultados = new Set();
    for (let s = 1; s < 80; s++) {
        const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: s });
        const rival = p.jugadores[9], mio = p.jugadores[3];
        prepararJugada(p, rival, ANCHO / 2, LARGO / 2);
        mio.x = ANCHO / 2; mio.y = LARGO / 2 + 1;
        const r = intentarEntrada(p, mio, rival);
        resultados.add(r);
        if (r === 'falta') {
            assert.equal(p.puntos.conteo.falta, 1);
            assert.equal(p.balon.dueno, rival.i);
            assert.equal(p.fase, 'falta');
        }
        if (r === 'robo') assert.equal(p.puntos.conteo.robo, 1);
    }
    assert.deepEqual([...resultados].sort(), ['fallo', 'falta', 'robo']);
});

test('empate al final: gol de oro y, si sigue empatado, termina como empate (penales)', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 1, duracion: 1 });
    p.fase = 'juego';
    // Nadie se mueve: congelamos a todos para que no haya goles
    for (const j of p.jugadores) j.aturdido = 999;
    while (p.fase !== 'fin') paso(p, 1 / 30, {});
    assert.equal(p.oro, true);
    assert.equal(p.resultado.empate, true);
});

// ---------------- Poderes y jugadas nuevas

test('cada jugador tiene siempre el mismo poder y hay de todos', () => {
    assert.equal(poderDe('j1'), poderDe('j1'));
    const vistos = new Set(Array.from({ length: 200 }, (_, i) => poderDe(`id${i}`)));
    assert.deepEqual([...vistos].sort(), [...LISTA_PODERES].sort());
    assert.ok(todos.every(j => PODERES[j.poder]));
});

test('chanfle: dobla el ángulo completo; rayo: zigzag que vuelve a su dirección', () => {
    const ch = { vx: 20, vy: 0, efecto: nuevoEfecto('chanfle', 1) };
    for (let i = 0; i < 120; i++) aplicarEfecto(ch, 1 / 120);
    assert.ok(Math.abs(Math.atan2(ch.vy, ch.vx) - CHANFLE.angulo) < 1e-6);
    const ra = { vx: 20, vy: 0, efecto: nuevoEfecto('rayo', 1) };
    let maximo = 0;
    for (let i = 0; i < 120; i++) { aplicarEfecto(ra, 1 / 120); maximo = Math.max(maximo, Math.abs(Math.atan2(ra.vy, ra.vx))); }
    assert.ok(Math.abs(Math.atan2(ra.vy, ra.vx)) < 1e-6);
    assert.ok(maximo > 0.3);
});

test('tiro cargado al máximo activa el poder del jugador', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    const delantero = p.jugadores[4];
    delantero.poder = 'hielo';
    prepararJugada(p, delantero, ANCHO / 2, 14);
    const defensa = p.jugadores.find(o => o.eq === 1 && o.rol !== 'portero');
    defensa.x = ANCHO / 2; defensa.y = 8;                  // en la línea del tiro
    ejecutarTiro(p, delantero, ANCHO / 2, 1);
    assert.equal(p.balon.tiro.poder, 'hielo');
    assert.ok(defensa.congelado > 0 && defensa.aturdido > 0, 'el rival quedó congelado');
    assert.ok(p.eventos.some(e => e.tipo === 'poder' && e.poder === 'hielo'));
    const normal = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    prepararJugada(normal, normal.jugadores[4], ANCHO / 2, 14);
    ejecutarTiro(normal, normal.jugadores[4], ANCHO / 2, 0.6);
    assert.equal(normal.balon.tiro.poder, null);
});

test('el chanfle que sale abierto termina entre los postes', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 9 });
    const delantero = p.jugadores[4];
    delantero.poder = 'chanfle'; delantero.controlado = true;
    prepararJugada(p, delantero, ANCHO / 2, 13);
    ejecutarTiro(p, delantero, ANCHO / 2, 1);
    assert.equal(p.balon.tiro.aPuerta, true);
});

test('al pasar, el que recibe se queda quieto hasta tener el balón', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 8 });
    const [a, b] = [p.jugadores[2], p.jugadores[4]];
    prepararJugada(p, a, ANCHO / 2, LARGO - 10);
    b.x = ANCHO / 2 + 3; b.y = LARGO - 22;
    const inicio = { x: b.x, y: b.y };
    ejecutarPase(p, a, b);
    let maxMov = 0;
    for (let i = 0; i < 240 && p.balon.dueno !== b.i; i++) {
        paso(p, 1 / 120, { mx: 1, my: 0 });                // aunque muevan el joystick
        if (p.balon.dueno !== b.i) maxMov = Math.max(maxMov, Math.hypot(b.x - inicio.x, b.y - inicio.y));
    }
    assert.equal(p.balon.dueno, b.i);
    assert.ok(maxMov < 0.3, `se movió ${maxMov}`);
});

test('la barrida que alcanza al rival roba o comete falta', () => {
    const resultados = new Set();
    for (let s = 1; s < 60; s++) {
        const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: s });
        const rival = p.jugadores[9], mio = p.jugadores[3];
        prepararJugada(p, rival, ANCHO / 2, LARGO / 2);
        mio.x = ANCHO / 2; mio.y = LARGO / 2 + 2.5;
        barrerse(p, mio, { x: 0, y: -1 });
        for (let i = 0; i < 40 && !mio.barridaResuelta; i++) paso(p, 1 / 120, {});
        resultados.add(p.fase === 'falta' ? 'falta' : p.balon.dueno === mio.i ? 'robo' : 'fallo');
    }
    assert.ok(resultados.has('robo') && resultados.has('falta'));
});

test('el portero se lanza a los tiros que van lejos de él', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 4 });
    const delantero = p.jugadores[4];
    prepararJugada(p, delantero, ANCHO / 2, 13);
    const portero = p.jugadores.find(o => o.eq === 1 && o.rol === 'portero');
    portero.x = ANCHO / 2; portero.y = 0.8;
    ejecutarTiro(p, delantero, ANCHO / 2 + 3, 0.7);
    let seLanzo = false;
    for (let i = 0; i < 120 && p.fase === 'juego'; i++) { paso(p, 1 / 120, {}); if (portero.estirada > 0) seLanzo = true; }
    assert.ok(seLanzo);
});
