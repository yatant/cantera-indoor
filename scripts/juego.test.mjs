// Copa Cantera (public/js/juego/): estadísticas, rivales, puntos, penales y motor del partido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    calcularEstadisticas, percentiles, factorEdad, armarRivales, leyendas, ordenarConPortero, mediaEquipo,
    POR_EQUIPO, NIVELES, DIFICULTAD, endurecer, golEndurece,
} from '../public/js/juego/estadisticas.js';
import {
    nuevoMarcadorPuntos, anotar, puntuarPartido, totalTorneo, entraEnTop, lugarEnTop, limpiarNombreJugador,
    multiplicadorNivel, PUNTOS, FINAL, PUNTOS_MAXIMOS,
} from '../public/js/juego/puntos.js';
import {
    crearTanda, registrar, turno, tirarPenal, marcadorTanda, tirarPenalApuntado, apunteMaquina, lanzamientoMaquina,
} from '../public/js/juego/penales.js';
import { LOGROS, nuevoResumen, registrarEvento, logrosNuevos } from '../public/js/juego/logros.js';
import { UNIFORMES_PROPIOS, BALONES, desbloqueado, elegido, siguienteDesbloqueo, uniformeRival } from '../public/js/juego/vestidor.js';
import { diaReto, equiposDelDia, nivelReto, textoDia } from '../public/js/juego/reto.js';
import { FORMACIONES, formacionRival } from '../public/js/juego/cancha.js';
import { puntosMaximos, golesDeMarcadores } from '../public/js/juego/puntos.js';
import { LIMITE_ABANDONO } from '../public/js/juego/guardado.js';
import {
    crearPartido, paso, ejecutarTiro, ejecutarPase, intentarEntrada, barrerse, ejecutarPaseHueco, ejecutarVaselina,
    prepararTiroLibre, probTarjeta, esCentro, EXPULSION, golpearConPoder, activarDefensa,
} from '../public/js/juego/motor.js';
import { DURACION_EFECTO, segundosEfecto } from '../public/js/juego/poderes.js';
import { enCancha, mejorPase } from '../public/js/juego/ia.js';
import { narrar, puedeHablar, nombreCorto } from '../public/js/juego/narrador.js';
import { crearGrabadora, indiceGol, velocidadEn, vistaDe } from '../public/js/juego/repeticion.js';
import { serializarTorneo, restaurarTorneo, VIGENCIA_MS } from '../public/js/juego/guardado.js';
import { PASOS, crearPractica, avanzarPractica } from '../public/js/juego/practica.js';
import {
    aMundo, rumbo, poseJugador, extremidades, metaCamara, vistaQueSeUsa, pixelesPorMetro, OPCIONES_VISTA, NOMBRES_VISTA,
    DISTANCIA_CAMARA, golAMundo, mundoAGol, balonPenal, porteroPenal, X_GOL, DISTANCIA_PENAL,
} from '../public/js/juego/vista3d.js';
import { LARGO as LARGO_3D, ANCHO as ANCHO_3D } from '../public/js/juego/cancha.js';
import { textoCompartir, hastaDonde, resumenTorneo } from '../public/js/juego/compartir.js';
import { PODERES, LISTA_PODERES, poderDe, nuevoEfecto, aplicarEfecto, CHANFLE } from '../public/js/juego/poderes.js';
import {
    PODERES_DEFENSA, LISTA_DEFENSA, poderDefensaDe, frenoPorDefensa, nuevaDefensa, ENFRIAMIENTO_DEFENSA, CARGA_DEFENSA, FRENO,
} from '../public/js/juego/poderes.js';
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
    for (let i = 0; i < 10; i++) ['gol', 'asistencia', 'tiroFuerte', 'tiroLejano', 'pase', 'paseAdelante', 'paseLargo', 'paseFiltrado', 'paseHueco', 'golTiroLibre'].forEach(a => anotar(m, a));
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

// ---------------- Dificultad dinámica

test('endurecer: cada paso es más rápido, preciso y agresivo (con topes)', () => {
    const base = DIFICULTAD[2];
    const uno = endurecer(base, 1), tres = endurecer(base, 3);
    assert.deepEqual(endurecer(base, 0), base);
    assert.ok(uno.reaccion < base.reaccion && tres.reaccion < uno.reaccion);
    assert.ok(tres.precision > uno.precision && uno.precision > base.precision);
    assert.ok(tres.reflejos > base.reflejos && tres.lectura > base.lectura && tres.entrada > base.entrada);
    const mucho = endurecer(DIFICULTAD[5], 20);
    assert.ok(mucho.precision <= 0.97 && mucho.reflejos <= 0.95 && mucho.reaccion >= 0.08 && mucho.presion <= 3);
});

test('solo endurece si, con el gol, el participante gana por 3 o más', () => {
    assert.equal(golEndurece(2, 0), false);
    assert.equal(golEndurece(3, 0), true);
    assert.equal(golEndurece(4, 2), false);
    assert.equal(golEndurece(5, 2), true);
});

/** Mete un gol del participante empujando el balón a la red rival. */
function golMio(p) {
    p.fase = 'juego';
    p.jugadores.find(o => o.eq === 1 && o.rol === 'portero').aturdido = 99;
    const delantero = p.jugadores[4];
    p.balon.dueno = null; p.balon.tipo = null; p.balon.ultimo = delantero.i;
    p.balon.x = ANCHO / 2; p.balon.y = 0.5; p.balon.z = 0; p.balon.vx = 0; p.balon.vy = -15;
    for (let i = 0; i < 30 && p.fase === 'juego'; i++) paso(p, 1 / 120, {});
}

test('goleado por 3, cada gol que recibe el rival lo pone más difícil', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[1], nivel: 2, semilla: 3 });
    const base = { ...p.dif[1] };
    golMio(p); golMio(p);
    assert.deepEqual(p.goles, [2, 0]);
    assert.equal(p.refuerzo, 0);
    p.eventos.length = 0;
    golMio(p);
    assert.equal(p.refuerzo, 1);
    assert.ok(p.dif[1].reaccion < base.reaccion && p.dif[1].precision > base.precision);
    assert.ok(p.eventos.some(e => e.tipo === 'jugada' && e.clave === 'endurece'));
    golMio(p);
    assert.equal(p.refuerzo, 2);
    assert.ok(p.dif[1].reaccion < endurecer(base, 1).reaccion);
});

// ---------------- Correr y energía

test('correr: va más rápido, gasta energía y se recupera al soltar', () => {
    const medir = (correr) => {
        const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 2 });
        const j = p.jugadores[3];
        prepararJugada(p, j, ANCHO / 2, LARGO - 6);
        for (const o of p.jugadores) if (o.eq === 1) o.aturdido = 99;
        const y0 = j.y;
        for (let i = 0; i < 120; i++) paso(p, 1 / 120, { mx: 0, my: -1, correr });
        return { avance: y0 - j.y, energia: j.energia, p, j };
    };
    const normal = medir(false), rapido = medir(true);
    assert.ok(rapido.avance > normal.avance * 1.15, `${rapido.avance} vs ${normal.avance}`);
    assert.ok(rapido.energia < 0.8 && normal.energia > 0.99);
    const { p, j } = rapido;
    const antes = j.energia;
    for (let i = 0; i < 240; i++) paso(p, 1 / 120, {});
    assert.ok(j.energia > antes);
});

// ---------------- Tiros libres y tarjetas

test('falta cerca del área: tiro libre con barrera de 2 a 4 m y todos quietos', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 6 });
    const mio = p.jugadores[4];
    prepararJugada(p, mio, ANCHO / 2 + 3, 12);
    prepararTiroLibre(p, mio, 1);
    assert.equal(p.fase, 'tiroLibre');
    const barrera = p.jugadores.filter(j => j.barrera);
    assert.equal(barrera.length, 2);
    for (const b of barrera) assert.ok(Math.abs(Math.hypot(b.x - mio.x, b.y - mio.y) - 4) < 1.3);
    for (const j of p.jugadores) if (j !== mio && !j.barrera && j.rol !== 'portero') assert.ok(Math.hypot(j.x - mio.x, j.y - mio.y) >= 3.9);
    const pos = barrera.map(b => ({ x: b.x, y: b.y }));
    for (let i = 0; i < 400; i++) paso(p, 1 / 120, {});
    assert.equal(p.fase, 'tiroLibre', 'espera a que el participante cobre');
    assert.equal(p.balon.dueno, mio.i);
    barrera.forEach((b, k) => assert.ok(Math.hypot(b.x - pos[k].x, b.y - pos[k].y) < 0.3));
    paso(p, 1 / 120, { b: true, bSostenido: false });
    assert.equal(p.fase, 'juego');
    assert.equal(p.balon.tipo, 'tiro');
    assert.equal(p.balon.tiro.libre, true);
    assert.ok(!p.jugadores.some(j => j.barrera));
});

test('falta dentro del área: el tiro libre se cobra en la orilla del área', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 6 });
    const mio = p.jugadores[4];
    prepararJugada(p, mio, ANCHO / 2, 3);
    prepararTiroLibre(p, mio, 1);
    assert.ok(Math.hypot(mio.x - ANCHO / 2, mio.y - 0) >= 7.9);
});

test('el rival cobra su tiro libre solo', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 6 });
    const suyo = p.jugadores[10];
    prepararJugada(p, suyo, ANCHO / 2 - 3, LARGO - 13);
    prepararTiroLibre(p, suyo, 0);
    for (let i = 0; i < 300 && p.fase === 'tiroLibre'; i++) paso(p, 1 / 120, {});
    assert.notEqual(p.fase, 'tiroLibre');
    assert.notEqual(p.balon.dueno, suyo.i);
});

test('tarjeta: por detrás y barrida es la más probable', () => {
    assert.ok(probTarjeta({ porDetras: true, barrida: true }) > probTarjeta({ porDetras: true }));
    assert.ok(probTarjeta({ porDetras: true }) > probTarjeta({ barrida: true }));
    assert.ok(probTarjeta({ barrida: true }) > probTarjeta({}));
});

test('dos amarillas = roja: 30 s en la banca, fuera de la jugada, y regresa', () => {
    let p, mio;
    for (let s = 1; s < 400; s++) {
        p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: s });
        mio = p.jugadores[3];
        mio.amarillas = 1;
        const rival = p.jugadores[9];
        prepararJugada(p, rival, ANCHO / 2, LARGO / 2);
        mio.x = ANCHO / 2; mio.y = LARGO / 2 - 1;          // por detrás
        rival.dir = { x: 0, y: 1 };
        intentarEntrada(p, mio, rival, 0, { barrida: true });
        if (mio.fuera > 0) break;
    }
    assert.equal(mio.fuera, EXPULSION);
    assert.equal(p.puntos.conteo.roja, 1);
    assert.ok(!enCancha(p).includes(mio));
    assert.ok(mio.x > ANCHO, 'en la banca');
    p.fase = 'juego';
    for (const j of p.jugadores) j.aturdido = 999;      // que nadie anote mientras pasa el tiempo
    mio.aturdido = 0;
    p.duracion = 999;
    for (let i = 0; i < (EXPULSION + 1) * 30; i++) paso(p, 1 / 30, {});
    assert.equal(mio.fuera, 0);
    assert.ok(mio.x <= ANCHO && enCancha(p).includes(mio));
});

// ---------------- Pase al hueco, vaselina, travesaño y centros

test('pase al hueco: el balón va adelante y el compañero corre a alcanzarlo', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 8 });
    const [a, b] = [p.jugadores[2], p.jugadores[4]];
    prepararJugada(p, a, ANCHO / 2, LARGO - 10);
    b.x = ANCHO / 2 + 2; b.y = LARGO - 20;
    const y0 = b.y;
    ejecutarPaseHueco(p, a, b);
    assert.ok(p.balon.meta.y < b.y - 3, 'la meta está adelante');
    for (let i = 0; i < 360 && p.balon.dueno !== b.i; i++) paso(p, 1 / 120, {});
    assert.equal(p.balon.dueno, b.i);
    assert.ok(b.y < y0 - 2, 'corrió hacia adelante');
    assert.equal(p.puntos.conteo.paseHueco, 1);
});

test('mejorPase no usa azar (sirve para la flecha) y elige al que apunta el joystick', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 8 });
    const a = p.jugadores[3];
    prepararJugada(p, a, ANCHO / 2, LARGO / 2);
    p.jugadores[1].x = 4; p.jugadores[1].y = LARGO / 2;
    p.jugadores[2].x = ANCHO - 4; p.jugadores[2].y = LARGO / 2;
    const antes = p.rnd();
    const q = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 8 });
    q.rnd();
    assert.equal(mejorPase(p, a, { x: -1, y: 0 }).i, 1);
    assert.equal(mejorPase(p, a, { x: 1, y: 0 }).i, 2);
    assert.equal(p.rnd(), q.rnd(), 'no consumió números al azar');
    assert.ok(antes >= 0);
});

test('vaselina: pasa por encima del portero adelantado y es gol', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    const delantero = p.jugadores[4];
    prepararJugada(p, delantero, ANCHO / 2, 14);
    const portero = p.jugadores.find(o => o.eq === 1 && o.rol === 'portero');
    portero.x = ANCHO / 2; portero.y = 6;                // salió de su portería
    delantero.controlado = true;
    ejecutarVaselina(p, delantero, ANCHO / 2);
    let altoSobrePortero = 0;
    for (let i = 0; i < 240 && p.fase === 'juego'; i++) {
        paso(p, 1 / 120, {});
        if (Math.abs(p.balon.y - portero.y) < 0.6) altoSobrePortero = Math.max(altoSobrePortero, p.balon.z);
    }
    assert.ok(altoSobrePortero > 1.9, `iba a ${altoSobrePortero} m sobre el portero`);
    assert.equal(p.goles[0], 1);
    assert.equal(p.puntos.conteo.golVaselina, 1);
});

test('por encima del travesaño no es gol', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    prepararJugada(p, p.jugadores[4], ANCHO / 2, 10);
    p.jugadores.find(o => o.eq === 1 && o.rol === 'portero').aturdido = 5;
    Object.assign(p.balon, { dueno: null, x: ANCHO / 2, y: 2, z: 3, vx: 0, vy: -20, vz: 2, tipo: null });
    for (let i = 0; i < 40; i++) paso(p, 1 / 120, {});
    assert.equal(p.goles[0], 0);
});

test('centro desde la banda: va por el aire y el compañero remata de cabeza', () => {
    let cabezazos = 0;
    for (let s = 1; s <= 10; s++) {
        const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: s });
        const [a, b] = [p.jugadores[2], p.jugadores[4]];
        prepararJugada(p, a, 3, 12);
        b.x = ANCHO / 2; b.y = 5;
        assert.ok(esCentro(a, b));
        ejecutarPase(p, a, b);
        assert.equal(p.balon.centro, true);
        assert.ok(p.balon.vz > 5);
        for (let i = 0; i < 240; i++) {
            paso(p, 1 / 120, {});
            if (p.eventos.some(e => e.clave === 'cabezazo')) { cabezazos++; break; }
        }
    }
    assert.ok(cabezazos >= 7, `${cabezazos} de 10`);
});

test('un pase normal (al centro de la cancha) no es centro', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 1 });
    assert.equal(esCentro({ eq: 0, x: ANCHO / 2, y: 30 }, { eq: 0, x: ANCHO / 2, y: 20 }), false);
    assert.ok(p);
});

test('autopiloto con todo lo nuevo: partidos completos sin valores inválidos', () => {
    for (let s = 1; s <= 6; s++) {
        const p = crearPartido({ miEquipo: equipo, rival: rivales[s % 5], nivel: 1 + (s % 5), semilla: s * 13, autopiloto: true, duracion: 60 });
        let t = 0;
        while (p.fase !== 'fin' && t < 300) { paso(p, 1 / 60, {}); t += 1 / 60; p.eventos.length = 0; }
        assert.equal(p.fase, 'fin');
        for (const j of p.jugadores) assert.ok(Number.isFinite(j.x + j.y + j.energia));
        assert.ok(Number.isFinite(p.balon.x + p.balon.y + p.balon.z));
    }
});

// ---------------- Narrador

test('narrador: frases con el nombre corto y forma del gol', () => {
    const r = () => 0;
    assert.equal(nombreCorto('Juan Pérez López'), 'Juan P.');
    assert.match(narrar({ tipo: 'gol', eq: 0, autor: 'Ana Ruiz', forma: 'cabeza' }, r).texto, /cabeza.*Ana R\./i);
    assert.match(narrar({ tipo: 'gol', eq: 0, autor: 'Ana Ruiz', forma: 'vaselina' }, r).texto, /Vaselina/);
    assert.match(narrar({ tipo: 'gol', eq: 1, autor: 'Beto Gil', forma: null }, r).texto, /Beto G\./);
    assert.match(narrar({ tipo: 'gol', eq: 1, autor: 'Beto Gil', autogol: true }, r).texto, /utogol|propia/);
    assert.equal(narrar({ tipo: 'gol', eq: 0, autor: 'X' }, r).prioridad, 3);
    assert.match(narrar({ tipo: 'jugada', clave: 'roja', nombre: 'Leo Paz', eq: 1 }, r).texto, /Leo P\./);
    assert.equal(narrar({ tipo: 'jugada', clave: 'paseCompleto', nombre: 'x', eq: 0 }, r), null);
    assert.equal(narrar({ tipo: 'jugada', clave: 'robo', nombre: 'x', eq: 0 }, () => 0.9), null, 'lo común solo a veces');
});

test('narrador: lo importante interrumpe; lo demás espera su turno', () => {
    const gol = { prioridad: 3 }, robo = { prioridad: 0 };
    assert.ok(puedeHablar(robo, null, 0));
    assert.ok(puedeHablar(gol, robo, 0.1));
    assert.ok(!puedeHablar(robo, gol, 0.5));
    assert.ok(puedeHablar(robo, gol, 2));
});

// ---------------- Repetición

test('repetición: guarda solo los últimos segundos y encuentra el gol', () => {
    const g = crearGrabadora(1, 30);
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    for (let i = 0; i < 90; i++) { p.tiempo = i / 30; g.grabar(p, 1 / 30); }
    const fotos = g.clip();
    assert.equal(fotos.length, 30);
    assert.ok(fotos[0].t > 1.9, 'las más viejas se tiran');
    assert.equal(indiceGol(fotos), fotos.length - 1);
    fotos[20].fase = 'gol';
    assert.equal(indiceGol(fotos), 20);
    assert.ok(velocidadEn(20, 20) < 1 && velocidadEn(0, 100) === 1);
    const v = vistaDe(p, fotos[5]);
    assert.equal(v.repeticion, true);
    assert.equal(v.jugadores.length, p.jugadores.length);
    assert.equal(v.jugadores[3].nombre, p.jugadores[3].nombre);
    assert.equal(v.jugadores[3].x, fotos[5].j[3].x);
    g.reiniciar();
    assert.equal(g.clip().length, 0);
});

// ---------------- Torneo guardado

test('torneo guardado: se rearma igual (equipo, portero, rivales y partidos)', () => {
    const elegidos = todos.slice(30, 36);
    const t = { equipo: ordenarConPortero(elegidos, elegidos[4].id), semilla: 77, nivel: 3, partidos: [{ total: 900, gano: true, marcador: '2-1', lineas: [] }, { total: 1200, gano: true, marcador: '3-0', lineas: [] }] };
    t.rivales = armarRivales(todos, elegidos.map(j => j.id), 77);
    const g = JSON.parse(JSON.stringify(serializarTorneo(t, 1000)));
    const r = restaurarTorneo(g, todos, 2000);
    assert.equal(r.equipo[0].id, elegidos[4].id, 'mismo portero');
    assert.deepEqual(r.equipo.map(j => j.id).sort(), elegidos.map(j => j.id).sort());
    assert.equal(r.nivel, 3);
    assert.deepEqual(r.rivales.map(x => x.jugadores.map(j => j.id)), t.rivales.map(x => x.jugadores.map(j => j.id)));
    assert.equal(r.partidos[1].marcador, '3-0');
});

test('torneo guardado: se descarta si es viejo, raro o falta un jugador', () => {
    const elegidos = todos.slice(30, 36);
    const t = { equipo: ordenarConPortero(elegidos), semilla: 1, nivel: 2, partidos: [{ total: 10, gano: true, marcador: '1-0' }] };
    const g = serializarTorneo(t, 0);
    assert.ok(restaurarTorneo(g, todos, 10));
    assert.equal(restaurarTorneo(g, todos, VIGENCIA_MS + 1), null);
    assert.equal(restaurarTorneo({ ...g, nivel: 3 }, todos, 10), null, 'partidos que no cuadran');
    assert.equal(restaurarTorneo({ ...g, partidos: [{ total: 10, gano: false }] }, todos, 10), null);
    assert.equal(restaurarTorneo(g, todos.filter(j => j.id !== elegidos[2].id), 10), null);
    assert.equal(restaurarTorneo(null, todos), null);
    assert.equal(restaurarTorneo({ ...g, v: 99 }, todos, 10), null);
});

// ---------------- Práctica

test('práctica: los pasos avanzan con lo que hace el participante', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    p.fase = 'juego';
    const pr = crearPractica();
    assert.equal(avanzarPractica(pr, null, p), false);
    const j = p.jugadores[p.controlado];
    j.x += 5;
    assert.equal(avanzarPractica(pr, null, p), true, 'se movió');
    p.sprint = true;
    for (let i = 0; i < 70; i++) avanzarPractica(pr, null, p);
    assert.equal(pr.paso, 2, 'corrió');
    assert.equal(avanzarPractica(pr, { tipo: 'jugada', clave: 'paseCompleto', humano: false }, p), false, 'pases de la máquina no cuentan');
    assert.equal(avanzarPractica(pr, { tipo: 'jugada', clave: 'paseCompleto', humano: true }, p), true);
    avanzarPractica(pr, { tipo: 'jugada', clave: 'paseHueco', humano: true }, p);
    avanzarPractica(pr, { tipo: 'jugada', clave: 'tiro', humano: true }, p);
    avanzarPractica(pr, { tipo: 'jugada', clave: 'vaselina', humano: true }, p);
    assert.equal(pr.terminada, false);
    avanzarPractica(pr, { tipo: 'jugada', clave: 'robo', eq: 0 }, p);
    assert.equal(pr.paso, PASOS.length - 1);
    assert.equal(pr.terminada, true);
});

// ---------------- Compartir

test('compartir: texto según hasta dónde llegó y lista de partidos', () => {
    const rondas = ['Ronda 1', 'Octavos', 'Cuartos', 'Semifinal', 'Final'];
    const t = { partidos: [{ marcador: '2-0', gano: true }, { marcador: '1-3', gano: false }], rivales: rivales };
    assert.equal(hastaDonde(t, rondas, false), 'Octavos');
    assert.equal(hastaDonde(t, rondas, true), 'Campeón');
    const lista = resumenTorneo(t, rondas);
    assert.deepEqual(lista.map(p => [p.ronda, p.marcador, p.gano]), [['Ronda 1', '2-0', true], ['Octavos', '1-3', false]]);
    assert.equal(lista[0].rival, rivales[0].nombre);
    const texto = textoCompartir({ campeon: false, ronda: 'Semifinal', puntos: 12345, url: 'https://x/juego' });
    assert.match(texto, /la semifinal/);
    assert.match(texto, /12,345/);
    assert.match(texto, /https:\/\/x\/juego/);
    assert.match(textoCompartir({ campeon: true, ronda: 'Campeón', puntos: 1, url: '' }), /Gané la Copa/);
});

// ---------------- Poderes con efecto

/** Tiro con poder del delantero del participante desde (x, y) hacia el centro de la portería. */
function tiroConPoder(p, poder, x, y) {
    const delantero = p.jugadores[4];
    delantero.poder = poder;
    prepararJugada(p, delantero, x, y);
    ejecutarTiro(p, delantero, ANCHO / 2, 1);
    assert.equal(p.balon.tiro.poder, poder);
    return delantero;
}

test('Congelador: si el portero lo tapa se queda congelado de 1 a 5 segundos', () => {
    let congelado = false;
    for (let s = 1; s <= 30 && !congelado; s++) {
        const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: s });
        tiroConPoder(p, 'hielo', ANCHO / 2, 14);
        const portero = p.jugadores.find(o => o.eq === 1 && o.rol === 'portero');
        portero.x = ANCHO / 2; portero.y = 0.8;
        for (let i = 0; i < 240 && p.fase === 'juego'; i++) {
            paso(p, 1 / 120, {});
            if (portero.congelado > 0) {
                congelado = true;
                assert.ok(portero.congelado >= 0.9 && portero.congelado <= 5);
                assert.ok(p.eventos.some(e => e.tipo === 'efecto' && e.efecto === 'congelar'));
                break;
            }
        }
    }
    assert.ok(congelado, 'en 30 intentos el portero tapó alguno');
});

test('Rayo: electrocuta de 1 a 5 s a los que toca, no se mueven y sigue después del saque', () => {
    assert.equal(segundosEfecto(0), 1);
    assert.equal(segundosEfecto(1), 5);
    assert.deepEqual(DURACION_EFECTO, [1, 5]);
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 9 });
    tiroConPoder(p, 'rayo', ANCHO / 2, 20);
    const defensa = p.jugadores.find(o => o.eq === 1 && o.rol !== 'portero');
    // En el camino del balón
    for (let i = 0; i < 5; i++) paso(p, 1 / 120, {});
    defensa.x = p.balon.x + p.balon.vx * 0.05; defensa.y = p.balon.y + p.balon.vy * 0.05;
    for (let i = 0; i < 30 && !(defensa.electrocutado > 0); i++) paso(p, 1 / 120, {});
    defensa.electrocutado = Math.max(defensa.electrocutado, 3);       // que dure lo suficiente para revisar
    assert.ok(defensa.electrocutado <= 5, `${defensa.electrocutado}`);
    assert.equal(p.balon.tipo, 'tiro', 'el balón lo atraviesa y sigue');
    const lugar = { x: defensa.x, y: defensa.y };
    defensa.objetivo = { x: 2, y: 2 };
    for (let i = 0; i < 120; i++) paso(p, 1 / 120, {});
    assert.ok(Math.hypot(defensa.x - lugar.x, defensa.y - lugar.y) < 0.6, 'no se movió');
    const resta = defensa.electrocutado;
    motorSaque(p);
    for (let i = 0; i < 12; i++) paso(p, 1 / 120, {});
    assert.ok(defensa.electrocutado > 0 && defensa.electrocutado < resta, 'sigue electrocutado después del saque');
    assert.ok(defensa.aturdido > 0);
});

test('congelar y electrocutar dan segundos distintos (al azar) entre 1 y 5, también al portero', () => {
    const vistos = new Set();
    for (let s = 1; s <= 20; s++) {
        const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: s });
        const j = p.jugadores[8], portero = p.jugadores[6];
        golpearConPoder(p, j, 'rayo');
        golpearConPoder(p, portero, s % 2 ? 'rayo' : 'hielo');
        assert.ok(j.electrocutado >= 1 && j.electrocutado <= 5);
        const g = portero.electrocutado || portero.congelado;
        assert.ok(g >= 1 && g <= 5);
        vistos.add(Math.round(j.electrocutado));
    }
    assert.ok(vistos.size >= 3);
});

test('Balón gigante: tumba a los que toca y sigue hacia la portería', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 3 });
    tiroConPoder(p, 'gigante', ANCHO / 2, 20);
    const defensa = p.jugadores.find(o => o.eq === 1 && o.rol !== 'portero');
    for (let i = 0; i < 5; i++) paso(p, 1 / 120, {});
    defensa.x = p.balon.x + p.balon.vx * 0.06 + 1; defensa.y = p.balon.y + p.balon.vy * 0.06;
    let tumbado = false;
    for (let i = 0; i < 40; i++) { paso(p, 1 / 120, {}); if (defensa.aturdido > 1) tumbado = true; }
    assert.ok(tumbado);
    assert.ok(p.eventos.some(e => e.tipo === 'efecto' && e.efecto === 'aplastar'));
});

function motorSaque(p) {
    // Simula el saque después de un gol (lo que reinicia a todos)
    p.fase = 'gol'; p.faseT = 0.001; p.ultimoGol = 0; p.oro = false;
    paso(p, 1 / 120, {});
}

// ---------------- Penales apuntados

test('penal apuntado: fuera de los postes es fuera; lejos del portero es gol; donde se lanza, atajado', () => {
    const tirador = { tiro: 99 }, portero = { porteria: 80 };
    const r0 = () => 0.5;   // sin error (gauss 0)
    assert.equal(tirarPenalApuntado(r0, tirador, portero, 0.8, { x: 1.2, y: 0.5 }, 0.5, 0).resultado, 'fuera');
    assert.equal(tirarPenalApuntado(r0, tirador, portero, 0.8, { x: 0.5, y: 1.2 }, 0.5, 0).resultado, 'fuera');
    assert.equal(tirarPenalApuntado(r0, tirador, portero, 0.8, { x: 0.85, y: 0.5 }, 0.8, -0.7).resultado, 'gol');
    assert.equal(tirarPenalApuntado(r0, tirador, portero, 0.8, { x: 0.6, y: 0.3 }, 0.5, 0.6).resultado, 'atajado');
});

test('penal apuntado: más potencia, más error', () => {
    const errores = (pot) => {
        let suma = 0, s = 1;
        const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
        for (let i = 0; i < 300; i++) suma += Math.abs(tirarPenalApuntado(rnd, { tiro: 50 }, { porteria: 50 }, 0.5, { x: 0, y: 0.5 }, pot, 0.9).x);
        return suma;
    };
    assert.ok(errores(1) > errores(0.2));
});

test('la máquina tira y se lanza dentro de la portería', () => {
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 50; i++) {
        const a = apunteMaquina(rnd);
        assert.ok(Math.abs(a.x) <= 0.9 && a.y >= 0.1 && a.y <= 0.85 && a.potencia > 0.5);
        assert.ok(Math.abs(lanzamientoMaquina(rnd, 0.8, a)) <= 1);
    }
});

// ---------------- Formaciones y paredes

test('formaciones: 6 lugares dentro de la cancha y el rival según su nivel', () => {
    for (const f of Object.values(FORMACIONES)) {
        assert.equal(f.length, 6);
        for (const l of f) assert.ok(l.x > 0 && l.x < 1 && l.y >= 0 && l.y < 1);
    }
    assert.equal(formacionRival(3), '1-3-1');
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 1, formaciones: ['3-1-1'] });
    assert.deepEqual(p.formacion, ['3-1-1', formacionRival(1)]);
    // En el saque, los defensas de la 3-1-1 se paran más atrás que en la 1-2-2
    const q = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 1, formaciones: ['1-2-2'] });
    assert.ok(p.jugadores[2].y > q.jugadores[2].y, 'defensa más cerca de su portería');
});

test('pared: pasas, vuelves a tocar Pase y te la regresan de primera al hueco', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 8 });
    const [a, b] = [p.jugadores[3], p.jugadores[4]];
    prepararJugada(p, a, ANCHO / 2, LARGO - 10);
    for (const o of p.jugadores) if (o.eq === 1) o.aturdido = 99;
    b.x = ANCHO / 2 + 4; b.y = LARGO - 16;
    a.controlado = true; p.controlado = a.i;
    paso(p, 1 / 120, { a: true, aSostenido: false });          // pase al pie
    assert.equal(p.balon.tipo, 'pase');
    assert.equal(p.controlado, b.i);
    paso(p, 1 / 120, { a: true, aSostenido: false });          // pide la pared
    assert.equal(p.balon.pared, a.i);
    let regreso = false;
    for (let i = 0; i < 300; i++) {
        paso(p, 1 / 120, {});
        if (p.balon.tipo === 'pase' && p.balon.destino === a.i && p.balon.hueco) { regreso = true; break; }
    }
    assert.ok(regreso, 'se la regresó al hueco');
    assert.equal(p.puntos.conteo.pared, 1);
    assert.equal(p.controlado, a.i, 'el control vuelve al que la pidió');
});

// ---------------- 2 jugadores

test('2 jugadores: cada uno mueve a su equipo con sus controles', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 0, semilla: 3, dosJugadores: true, difRival: DIFICULTAD[0] });
    assert.deepEqual(p.humanos, [true, true]);
    p.fase = 'juego';
    paso(p, 1 / 120, {}, {});
    const j1 = p.jugadores[p.controlado], j2 = p.jugadores[p.controlado2];
    assert.equal(j1.eq, 0);
    assert.equal(j2.eq, 1);
    const [x1, x2] = [j1.x, j2.x];
    for (let i = 0; i < 60; i++) paso(p, 1 / 120, { mx: 1, my: 0 }, { mx: -1, my: 0 });
    assert.ok(j1.x > x1 + 0.5, 'el 1 se movió a donde apuntó');
    assert.ok(j2.x < x2 - 0.5, 'el 2 se movió a donde apuntó');
});

test('2 jugadores: el jugador 2 tira hacia la portería del jugador 1', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 0, semilla: 3, dosJugadores: true, difRival: DIFICULTAD[0] });
    const j2 = p.jugadores[9];
    prepararJugada(p, j2, ANCHO / 2, LARGO - 12);
    j2.controlado = true; p.controlado2 = j2.i;
    paso(p, 1 / 120, {}, { b: true, bSostenido: false });
    assert.equal(p.balon.tipo, 'tiro');
    assert.ok(p.balon.vy > 0, 'va hacia y = LARGO (portería del equipo 0)');
});

// ---------------- Tope de puntos (igual que las reglas)

test('tope de puntos: 5,000 por gol + 15,000 por partido + campeón, y suma de goles', () => {
    assert.equal(puntosMaximos(0, 0, false), 15000);
    assert.equal(puntosMaximos(10, 5, true), 50000 + 90000 + FINAL.campeon);
    assert.equal(golesDeMarcadores(['2-0', '3-1', '0-4']), 5);
    // Un torneo realista de campeón con pocos goles cabe en el tope
    const partidos = [];
    for (let n = 1; n <= 5; n++) {
        const m = nuevoMarcadorPuntos();
        ['gol', 'asistencia', 'tiroFuerte', 'pase', 'pase', 'pase', 'paseAdelante', 'intercepcion', 'robo', 'parada'].forEach(a => anotar(m, a));
        partidos.push(puntuarPartido(m, { golesFavor: 1, golesContra: 0 }, n));
    }
    assert.ok(totalTorneo(partidos, true) <= puntosMaximos(5, 5, true), `${totalTorneo(partidos, true)}`);
});

// ---------------- Abandono

test('salir a media partida después del primer minuto cuenta como derrota', () => {
    const elegidos = todos.slice(30, 36);
    const t = { equipo: ordenarConPortero(elegidos), semilla: 1, nivel: 2, partidos: [{ total: 10, gano: true, marcador: '1-0' }] };
    const temprano = restaurarTorneo(serializarTorneo(t, 0, { tiempo: 20, goles: [0, 1] }), todos, 10);
    assert.equal(temprano.abandonado, null, 'en el primer minuto se vuelve a jugar');
    const tarde = restaurarTorneo(serializarTorneo(t, 0, { tiempo: LIMITE_ABANDONO + 5, goles: [1, 2] }), todos, 10);
    assert.deepEqual(tarde.abandonado, { marcador: '1-2' });
});

// ---------------- Logros

test('logros: se ganan con lo que pasa en el partido y no se repiten', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 1 });
    const r = nuevoResumen();
    registrarEvento(r, { tipo: 'gol', eq: 1, goles: [0, 1] }, p);
    registrarEvento(r, { tipo: 'gol', eq: 1, goles: [0, 2] }, p);
    for (let i = 1; i <= 3; i++) registrarEvento(r, { tipo: 'gol', eq: 0, forma: i === 1 ? 'vaselina' : i === 2 ? 'rayo' : null, goles: [i, 2] }, p);
    for (const i of [7, 8, 9]) registrarEvento(r, { tipo: 'efecto', efecto: 'electrocutar', i }, p);
    registrarEvento(r, { tipo: 'jugada', clave: 'pared', eq: 0 }, p);
    const nuevos = logrosNuevos({}, r, { golesFavor: 3, golesContra: 2 });
    for (const id of ['primerGol', 'hatTrick', 'vaselina', 'poder', 'electricista', 'pared', 'remontada']) assert.ok(nuevos.includes(id), id);
    assert.ok(!nuevos.includes('porteriaCero'));
    assert.deepEqual(logrosNuevos({ primerGol: 'x' }, r, null).includes('primerGol'), false);
    assert.deepEqual(logrosNuevos({}, null, null, { campeon: true, mediaEquipo: 60 }).sort(), ['campeon', 'humilde']);
    assert.ok(LOGROS.every(l => l.id && l.nombre && l.texto && l.icono));
    assert.equal(new Set(LOGROS.map(l => l.id)).size, LOGROS.length);
});

// ---------------- Vestidor

test('vestidor: se desbloquea con puntos y lo bloqueado no se puede usar', () => {
    assert.ok(desbloqueado(UNIFORMES_PROPIOS[0], 0));
    assert.equal(elegido(UNIFORMES_PROPIOS, 'leyenda', 100).id, 'cantera', 'sin puntos regresa el primero');
    assert.equal(elegido(BALONES, 'dorado', 50000).id, 'dorado');
    assert.equal(siguienteDesbloqueo(0).desde, Math.min(...[...UNIFORMES_PROPIOS, ...BALONES].filter(x => x.desde > 0).map(x => x.desde)));
    assert.equal(siguienteDesbloqueo(10 ** 7), null);
    // Si tu camisa es como la del rival, el rival se cambia
    const rojo = UNIFORMES_PROPIOS[0];
    const otro = uniformeRival(rojo, { camisa: '#d22a2d' }, [{ camisa: '#d22a2d' }, { camisa: '#2563eb' }]);
    assert.equal(otro.camisa, '#2563eb');
});

// ---------------- Reto del día

test('reto del día: el mismo día da los mismos equipos y otro día cambia', () => {
    const dia = diaReto(new Date(Date.UTC(2026, 10, 22, 12)));
    assert.equal(dia, 20261122);
    assert.equal(textoDia(dia), '22 de noviembre');
    assert.ok(nivelReto(dia) >= 2 && nivelReto(dia) <= 4);
    const a = equiposDelDia(todos, dia), b = equiposDelDia(todos, dia), c = equiposDelDia(todos, dia + 1);
    assert.deepEqual(a.equipo.map(j => j.id), b.equipo.map(j => j.id));
    assert.notDeepEqual(a.equipo.map(j => j.id), c.equipo.map(j => j.id));
    assert.equal(a.equipo.length, POR_EQUIPO);
    assert.equal(a.rival.jugadores.length, POR_EQUIPO);
    assert.equal(new Set(a.equipo.map(j => j.id)).size, POR_EQUIPO);
    assert.ok(Math.abs(mediaEquipo(a.equipo) - a.rival.media) <= 12, 'parejos');
});

test('reto del día con pocos jugadores: equipos completos sin repetidos dentro de cada uno', () => {
    const pocos = todos.slice(0, 8);
    const { equipo: e, rival } = equiposDelDia(pocos, 20260101);
    assert.equal(new Set(e.map(j => j.id)).size, POR_EQUIPO);
    assert.equal(new Set(rival.jugadores.map(j => j.id)).size, POR_EQUIPO);
});

// ── Sprites de pixel art (sprite.js) ──
import { spriteLado, spriteFrente, suavizar, ANCHO_SPRITE, ALTO_SPRITE, PEINADOS, PASES_SUAVIZADO } from '../public/js/juego/sprite.js';

const COLORES_PRUEBA = { piel: '#e0ac69', pelo: '#1f1308', camisa: '#d22a2d', short: '#ffffff', medias: '#d22a2d', franja: '#ffffff' };
const opaco = (p, x, y) => p.d[(y * p.w + x) * 4 + 3] > 0;
const color = (p, x, y) => Array.from(p.d.subarray((y * p.w + x) * 4, (y * p.w + x) * 4 + 3));

test('sprite de lado: tamaño fijo, pies abajo y contorno oscuro en la silueta', () => {
    const p = spriteLado({ ...COLORES_PRUEBA, peinado: 0, cuadro: -1, pose: 'normal', cara: 'normal' });
    assert.equal(p.w, ANCHO_SPRITE);
    assert.equal(p.h, ALTO_SPRITE);
    assert.equal(p.d.length, ANCHO_SPRITE * ALTO_SPRITE * 4);
    // Algo pintado en la fila de las botas y nada fuera de la cuadrícula
    assert.ok([...Array(p.w).keys()].some(x => opaco(p, x, 30)));
    // El píxel opaco más alto de cada columna es contorno (oscuro)
    for (let x = 0; x < p.w; x++) {
        const y = [...Array(p.h).keys()].find(yy => opaco(p, x, yy));
        if (y !== undefined) assert.ok(color(p, x, y).every(v => v < 40), `columna ${x}`);
    }
});

test('sprite de lado: la carrera tiene cuadros distintos y todos los peinados se arman', () => {
    const cuadros = new Set();
    for (let c = 0; c < 8; c++) cuadros.add(Buffer.from(spriteLado({ ...COLORES_PRUEBA, peinado: 1, cuadro: c, pose: 'normal', cara: 'normal' }).d).toString('base64'));
    assert.ok(cuadros.size >= 4);
    for (let i = 0; i < PEINADOS + 2; i++) assert.equal(spriteLado({ ...COLORES_PRUEBA, peinado: i, cuadro: -1 }).w, ANCHO_SPRITE);
    const normal = spriteLado({ ...COLORES_PRUEBA, cuadro: -1, cara: 'normal' });
    const feliz = spriteLado({ ...COLORES_PRUEBA, cuadro: -1, pose: 'arriba', cara: 'feliz' });
    assert.notDeepEqual(normal.d, feliz.d);
});

test('sprite de frente y de espaldas: el portero lleva guantes blancos', () => {
    const portero = spriteFrente({ ...COLORES_PRUEBA, guantes: true, brazos: 1 });
    let blancos = 0;
    for (let i = 0; i < portero.d.length; i += 4) if (portero.d[i] === 248 && portero.d[i + 1] === 250 && portero.d[i + 3]) blancos++;
    assert.ok(blancos >= 4);
    const tirador = spriteFrente({ ...COLORES_PRUEBA, espaldas: true, numero: '#ffffff', patada: true });
    assert.equal(tirador.w, ANCHO_SPRITE);
});

test('suavizado Scale2x: 4 veces más grande, sin colores nuevos y con orillas redondeadas', () => {
    const p = spriteLado({ ...COLORES_PRUEBA, peinado: 0, cuadro: 2, pose: 'normal', cara: 'normal' });
    const s = suavizar(p);
    const f = 2 ** PASES_SUAVIZADO;
    assert.equal(s.w, p.w * f);
    assert.equal(s.h, p.h * f);
    const clave = (d, i) => `${d[i]},${d[i + 1]},${d[i + 2]},${d[i + 3]}`;
    const originales = new Set();
    for (let i = 0; i < p.d.length; i += 4) originales.add(clave(p.d, i));
    for (let i = 0; i < s.d.length; i += 4) assert.ok(originales.has(clave(s.d, i)));
    // Una diagonal de 2 píxeles se redondea: Scale2x rellena la esquina interior
    const diag = { w: 2, h: 2, d: new Uint8ClampedArray([255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 255]) };
    const r = suavizar(diag, 1);
    assert.equal(r.d[(1 * 4 + 2) * 4 + 3], 255);   // (2,1): entre los dos rojos, se rellena
    assert.equal(r.d[(0 * 4 + 3) * 4 + 3], 0);     // (3,0): esquina de afuera, queda vacía
});

// ── Poderes defensivos ──

test('poder defensivo: 5 distintos, fijo por id y repartido entre los jugadores', () => {
    assert.equal(LISTA_DEFENSA.length, 5);
    for (const k of LISTA_DEFENSA) {
        const d = PODERES_DEFENSA[k];
        assert.ok(d.nombre && d.icono.startsWith('fa-') && /^#[0-9a-f]{6}$/i.test(d.color) && d.duracion > 0, k);
    }
    assert.equal(poderDefensaDe('abc'), poderDefensaDe('abc'));
    const vistos = new Set(Array.from({ length: 200 }, (_, i) => poderDefensaDe(`jugador${i}`)));
    assert.equal(vistos.size, 5);
});

test('poder defensivo: la cámara lenta frena a todos y el lodazal solo a los que lo pisan', () => {
    const d = nuevaDefensa();
    assert.equal(frenoPorDefensa(d, { x: 0, y: 0 }), 1);
    Object.assign(d, { poder: 'lento', t: 2 });
    assert.equal(frenoPorDefensa(d, { x: 0, y: 0 }), FRENO.lento);
    Object.assign(d, { poder: 'lodo', t: 2, x: 10, y: 10 });
    assert.equal(frenoPorDefensa(d, { x: 11, y: 10 }), FRENO.lodo);
    assert.equal(frenoPorDefensa(d, { x: 20, y: 10 }), 1);
    d.t = 0;
    assert.equal(frenoPorDefensa(d, { x: 11, y: 10 }), 1);
});

test('poder defensivo: el ventarrón tumba al rival cercano, le quita el balón y luego hay que esperar', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    const rival = p.jugadores.find(o => o.eq === 1 && o.rol !== 'portero');
    prepararJugada(p, rival, ANCHO / 2, 30);
    const mio = p.jugadores[3];
    mio.x = ANCHO / 2 - 2; mio.y = 30; mio.poderDef = 'viento';
    assert.equal(activarDefensa(p, mio), true);
    assert.equal(p.balon.dueno, null);
    assert.ok(rival.aturdido >= 1);
    assert.ok(p.eventos.some(e => e.tipo === 'poderDef' && e.poder === 'viento'));
    assert.equal(p.defensa[0].enfriamiento, ENFRIAMIENTO_DEFENSA);
    assert.equal(activarDefensa(p, mio), false, 'en espera no se puede otra vez');
});

test('poder defensivo: con Entrada sostenida hasta llenar la barra se activa al soltar', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 6 });
    const rival = p.jugadores.find(o => o.eq === 1 && o.rol !== 'portero');
    prepararJugada(p, rival, ANCHO / 2, 30);
    const mio = p.jugadores[3];
    mio.x = 3; mio.y = 10; mio.poderDef = 'lento';
    p.controlado = mio.i; mio.controlado = true;
    paso(p, 1 / 60, { b: true, bSostenido: true });
    for (let t = 0; t < CARGA_DEFENSA + 0.1; t += 1 / 60) paso(p, 1 / 60, { bSostenido: true });
    assert.ok(p.cargaDef >= CARGA_DEFENSA);
    paso(p, 1 / 60, { bSuelto: true });
    assert.equal(p.defensa[0].poder, 'lento');
    assert.ok(p.defensa[0].t > 0);
    assert.equal(p.cargaDef, null);
});

test('poder defensivo: soltar antes de llenar la barra no activa nada', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 6 });
    const rival = p.jugadores.find(o => o.eq === 1 && o.rol !== 'portero');
    prepararJugada(p, rival, ANCHO / 2, 30);
    const mio = p.jugadores[3];
    mio.x = 3; mio.y = 10;
    p.controlado = mio.i; mio.controlado = true;
    paso(p, 1 / 60, { b: true, bSostenido: true });
    for (let t = 0; t < 0.3; t += 1 / 60) paso(p, 1 / 60, { bSostenido: true });
    paso(p, 1 / 60, { bSuelto: true });
    assert.equal(p.defensa[0].t, 0);
    assert.equal(p.defensa[0].enfriamiento, 0);
});

test('poder defensivo: el imán jala el balón suelto hacia el que lo activó', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 7 });
    const mio = p.jugadores[3];
    prepararJugada(p, mio, ANCHO / 2, 30);
    p.balon.dueno = null; p.balon.x = ANCHO / 2 + 5; p.balon.y = 30; p.balon.vx = p.balon.vy = 0; p.balon.z = 0;
    for (const o of p.jugadores) if (o !== mio) { o.x = 1; o.y = 2; o.aturdido = 9; }
    mio.poderDef = 'iman';
    activarDefensa(p, mio);
    const antes = Math.hypot(p.balon.x - mio.x, p.balon.y - mio.y);
    for (let i = 0; i < 30; i++) paso(p, 1 / 60, {});
    const despues = p.balon.dueno === mio.i ? 0 : Math.hypot(p.balon.x - mio.x, p.balon.y - mio.y);
    assert.ok(despues < antes - 1, `${antes} → ${despues}`);
});

test('poder defensivo: el guante gigante hace que el portero ataje más', () => {
    const atajadas = (conGuante) => {
        let n = 0;
        for (let s = 1; s <= 40; s++) {
            const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: s });
            const delantero = p.jugadores[4];
            prepararJugada(p, delantero, ANCHO / 2, 9);
            const portero = p.jugadores.find(o => o.eq === 1 && o.rol === 'portero');
            portero.x = ANCHO / 2; portero.y = 1.2;
            if (conGuante) Object.assign(p.defensa[1], { poder: 'guante', t: 6 });
            ejecutarTiro(p, delantero, ANCHO / 2 + 0.8, 0.9);
            for (let i = 0; i < 120 && p.fase === 'juego'; i++) paso(p, 1 / 120, {});
            if (p.goles[0] === 0) n++;
        }
        return n;
    };
    assert.ok(atajadas(true) > atajadas(false));
});

// ---------------- Súper poderes, IA, progreso, historial, en línea y balón (mejoras)

import {
    SUPER, LISTA_SUPER, superDe, nuevoSuper, cargarSuper, superListo, convieneSuper, destinoTeletransporte, CARGA_SUPER, SUPER_LLENO,
    MURALLA,
} from '../public/js/juego/superpoderes.js';
import { activarSuper } from '../public/js/juego/motor.js';
import { porteroEnArco, margenPase, regate, lineaLibre, vieneSolo } from '../public/js/juego/ia.js';
import { nivelPorElecciones, bonusDe, siguienteNivel, aplicarProgreso, UMBRALES, NIVEL_MAXIMO } from '../public/js/juego/progreso.js';
import {
    nuevoHistorial, leerHistorial, sumarPartido, sumarElegidos, ranking, rankingDe, valor, MAX_JUGADORES,
} from '../public/js/juego/historial.js';
import {
    fotoRed, aplicarFoto, indiceEspejo, eventoParaInvitado, entradaParaAnfitrion, crearControlesRemotos, jugadorParaRed, equipoDeRed,
} from '../public/js/juego/enLinea.js';
import { aCodigo, deCodigo, sdpACorto, cortoASdp } from '../public/js/juego/red.js';
import { PENTAGONOS, girarOrientacion } from '../public/js/juego/dibujo.js';
import { POSTE_IZQ, RADIO_AREA } from '../public/js/juego/cancha.js';

const sinNaN = (p) => p.jugadores.every(j => Number.isFinite(j.x) && Number.isFinite(j.y)) && Number.isFinite(p.balon.x) && Number.isFinite(p.balon.y);
/** Partido en juego con la barra del súper llena y `poder` en el jugador `j`. */
function conSuperListo(poder, eq = 0) {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 9 });
    p.fase = 'juego';
    p.super[eq].carga = SUPER_LLENO;
    const j = p.jugadores.find(o => o.eq === eq && o.slot === 4);
    j.super = poder;
    return { p, j };
}

test('súper: 10 distintos, cada jugador tiene el suyo fijo y salen todos', () => {
    assert.equal(LISTA_SUPER.length, 10);
    for (const k of LISTA_SUPER) assert.ok(SUPER[k].nombre && SUPER[k].color && SUPER[k].icono && SUPER[k].cuando.length);
    assert.equal(superDe('abc'), superDe('abc'));
    const vistos = new Set(Array.from({ length: 300 }, (_, i) => superDe(`jugador-${i}`)));
    assert.equal(vistos.size, 10);
    assert.ok(todos.every(j => LISTA_SUPER.includes(j.super)));
});

test('súper: la barra se llena sola en ~70 s y más rápido con jugadas', () => {
    const s = nuevoSuper();
    assert.equal(superListo(s), false);
    assert.equal(cargarSuper(s, 'tiempo', 30), false);
    assert.ok(Math.abs(s.carga - 30 * CARGA_SUPER.tiempo) < 1e-9);
    cargarSuper(s, 'robo'); cargarSuper(s, 'pase');
    assert.equal(cargarSuper(s, 'golRecibido', 3), true, 'avisa cuando se llena');
    assert.equal(s.carga, SUPER_LLENO);
    assert.equal(superListo(s), true);
    assert.equal(cargarSuper(s, 'nada'), false);
    assert.ok(100 / CARGA_SUPER.tiempo > 50 && 100 / CARGA_SUPER.tiempo < 90);
    assert.equal(convieneSuper('muralla', 'defensa'), true);
    assert.equal(convieneSuper('muralla', 'ataque'), false);
});

test('súper: sin la barra llena no se activa; al usarlo la barra vuelve a 0', () => {
    const { p, j } = conSuperListo('turbo');
    p.super[0].carga = 50;
    assert.equal(activarSuper(p, j), false);
    p.super[0].carga = SUPER_LLENO;
    assert.equal(activarSuper(p, j), true);
    assert.equal(p.super[0].carga, 0);
    assert.equal(p.super[0].poder, 'turbo');
    assert.ok(p.eventos.some(e => e.tipo === 'super' && e.poder === 'turbo'));
    assert.equal(p.registro[j.s.id].supers, 1);
});

test('súper: los 10 corren unos segundos sin valores inválidos', () => {
    for (const poder of LISTA_SUPER) {
        for (const conBalon of [true, false]) {
            const { p, j } = conSuperListo(poder);
            const rival = p.jugadores.find(o => o.eq === 1 && o.slot === 3);
            prepararJugada(p, conBalon ? j : rival, ANCHO / 2, LARGO / 2);
            if (!conBalon) { j.x = ANCHO / 2 + 2; j.y = LARGO / 2 + 2; }
            assert.equal(activarSuper(p, j), true, poder);
            for (let i = 0; i < 360; i++) paso(p, 1 / 120, {});
            assert.ok(sinNaN(p), `${poder} dejó valores inválidos`);
        }
    }
});

test('Terremoto: tumba a los rivales y el que traía el balón lo suelta', () => {
    const { p, j } = conSuperListo('terremoto');
    const rival = p.jugadores.find(o => o.eq === 1 && o.slot === 3);
    prepararJugada(p, rival, ANCHO / 2, LARGO / 2);
    activarSuper(p, j);
    assert.notEqual(p.balon.dueno, rival.i);
    assert.ok(p.jugadores.filter(o => o.eq === 1).every(o => o.aturdido >= 1.8));
    assert.ok(p.jugadores.filter(o => o.eq === 0).every(o => o.aturdido === 0));
});

test('Teletransporte: sin balón aparece junto al rival y se lo quita; con balón avanza 8 m', () => {
    const { p, j } = conSuperListo('teletransporte');
    const rival = p.jugadores.find(o => o.eq === 1 && o.slot === 3);
    prepararJugada(p, rival, 10, 20);
    j.x = 25; j.y = 40;
    activarSuper(p, j);
    assert.equal(p.balon.dueno, j.i);
    assert.ok(Math.hypot(j.x - 10, j.y - 20) < 1.5);
    const q = conSuperListo('teletransporte');
    prepararJugada(q.p, q.j, ANCHO / 2, 30);
    activarSuper(q.p, q.j);
    assert.ok(Math.abs(q.j.y - 22) < 0.5, `quedó en ${q.j.y}`);
    assert.equal(q.p.balon.dueno, q.j.i);
    const d = destinoTeletransporte({ x: 1, y: 1 }, { x: -1, y: -1 }, 8, ANCHO, LARGO);
    assert.deepEqual(d, { x: 1, y: 1 });
});

test('Escudo: con él no te quitan el balón; Coloso: sus entradas salen más', () => {
    const { p, j } = conSuperListo('escudo');
    prepararJugada(p, j, ANCHO / 2, LARGO / 2);
    activarSuper(p, j);
    const rival = p.jugadores.find(o => o.eq === 1 && o.slot === 3);
    for (let n = 0; n < 30; n++) {
        rival.enfriamientoEntrada = 0;
        assert.equal(intentarEntrada(p, rival, j, 0.5), 'fallo');
    }
    assert.equal(p.balon.dueno, j.i);
    let robosNormal = 0, robosColoso = 0;
    for (let s = 1; s <= 60; s++) {
        for (const coloso of [false, true]) {
            const q = conSuperListo('coloso');
            q.p.rnd = azarSemilla(s);
            const r = q.p.jugadores.find(o => o.eq === 1 && o.slot === 3);
            prepararJugada(q.p, r, ANCHO / 2, LARGO / 2);
            if (coloso) activarSuper(q.p, q.j);
            const res = intentarEntrada(q.p, q.j, r, 0);
            if (res === 'robo') { if (coloso) robosColoso++; else robosNormal++; }
        }
    }
    assert.ok(robosColoso > robosNormal, `${robosColoso} vs ${robosNormal}`);
});

function azarSemilla(s) { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

test('Muralla: rechaza un tiro raso hacia su portería', () => {
    const { p, j } = conSuperListo('muralla', 1);
    const tirador = p.jugadores.find(o => o.eq === 0 && o.slot === 4);
    prepararJugada(p, tirador, ANCHO / 2, 12);
    activarSuper(p, j);
    p.jugadores.find(o => o.eq === 1 && o.rol === 'portero').aturdido = 5;
    tirador.controlado = true;
    ejecutarTiro(p, tirador, ANCHO / 2, 0.6);
    p.balon.vz = 0;
    for (let i = 0; i < 120 && p.fase === 'juego'; i++) paso(p, 1 / 120, {});
    assert.equal(p.goles[0], 0);
    assert.ok(p.balon.y > MURALLA.distancia - 0.2);
});

test('Barrida gigante: se lleva el balón sin falta y tumba al rival', () => {
    const { p, j } = conSuperListo('barrida');
    const rival = p.jugadores.find(o => o.eq === 1 && o.slot === 3);
    prepararJugada(p, rival, ANCHO / 2, LARGO / 2);
    j.x = ANCHO / 2; j.y = LARGO / 2 + 4;
    activarSuper(p, j);
    for (let i = 0; i < 60; i++) paso(p, 1 / 120, {});
    assert.equal(p.balon.dueno, j.i);
    assert.ok(rival.aturdido > 0);
    assert.equal(p.stats.faltas[0], 0);
});

test('Meteoro con balón: tiro que cae en la portería; la máquina usa sus súper', () => {
    let goles = 0;
    for (let s = 1; s <= 10; s++) {
        const { p, j } = conSuperListo('meteoro');
        p.rnd = azarSemilla(s);
        prepararJugada(p, j, ANCHO / 2 + 3, 18);
        const g = p.jugadores.find(o => o.eq === 1 && o.rol === 'portero');
        g.x = ANCHO / 2; g.y = 1.2;
        activarSuper(p, j);
        assert.equal(p.balon.tipo, 'tiro');
        for (let i = 0; i < 360 && p.fase === 'juego'; i++) paso(p, 1 / 120, {});
        goles += p.goles[0];
    }
    assert.ok(goles >= 6, `solo ${goles} de 10`);
    let usados = 0;
    for (let s = 0; s < 3; s++) {
        const p = crearPartido({ miEquipo: equipo, rival: rivales[3], nivel: 4, semilla: 40 + s, autopiloto: true });
        while (p.fase !== 'fin') { paso(p, 1 / 60, {}); usados += p.eventos.filter(e => e.tipo === 'super').length; p.eventos.length = 0; }
    }
    assert.ok(usados > 0);
});

test('registro por jugador: faltas, tarjetas, goles y asistencias de los dos equipos', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    const [a, b] = [p.jugadores[2], p.jugadores[4]];
    prepararJugada(p, a, ANCHO / 2, 20);
    b.x = ANCHO / 2; b.y = 10;
    a.controlado = true;
    ejecutarPase(p, a, b);
    for (let i = 0; i < 200 && p.balon.dueno !== b.i; i++) paso(p, 1 / 120, {});
    assert.equal(p.balon.dueno, b.i);
    const g = p.jugadores.find(o => o.eq === 1 && o.rol === 'portero');
    g.aturdido = 5; g.x = 1;
    ejecutarTiro(p, b, ANCHO / 2, 1);
    for (let i = 0; i < 200 && p.fase === 'juego'; i++) paso(p, 1 / 120, {});
    assert.equal(p.goles[0], 1);
    assert.equal(p.registro[b.s.id].goles, 1);
    assert.equal(p.registro[b.s.id].tiros, 1);
    assert.equal(p.registro[a.s.id].asistencias, 1);
    let faltas = 0;
    for (let s = 1; s <= 40; s++) {
        const q = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: s });
        const [d, o] = [q.jugadores.find(x => x.eq === 1 && x.slot === 2), q.jugadores[4]];
        prepararJugada(q, o, ANCHO / 2, LARGO / 2);
        d.x = o.x; d.y = o.y + 0.8;
        if (intentarEntrada(q, d, o, 0) === 'falta') { faltas++; assert.equal(q.registro[d.s.id].faltas, 1); }
    }
    assert.ok(faltas > 0);
});

test('portero: se para en la bisectriz, dentro de su área, y sale a achicar', () => {
    for (const eq of [0, 1]) {
        for (const bx of [3, ANCHO / 2, ANCHO - 3]) {
            for (const by of [eq === 0 ? 30 : 18, eq === 0 ? 42 : 6]) {
                const p = porteroEnArco(eq, { x: bx, y: by });
                assert.ok(p.x >= POSTE_IZQ - 0.6 - 1e-9 && p.x <= ANCHO - POSTE_IZQ + 0.6 + 1e-9);
                const linea = eq === 0 ? LARGO : 0;
                assert.ok(Math.abs(p.y - linea) <= RADIO_AREA, `y ${p.y}`);
            }
        }
    }
    const centro = porteroEnArco(1, { x: ANCHO / 2, y: 12 });
    assert.ok(Math.abs(centro.x - ANCHO / 2) < 1e-6);
    const izq = porteroEnArco(1, { x: 8, y: 6 }), der = porteroEnArco(1, { x: ANCHO - 8, y: 6 });
    assert.ok(Math.abs((izq.x - ANCHO / 2) + (der.x - ANCHO / 2)) < 1e-6, 'simétrico');
    assert.ok(izq.x < ANCHO / 2);
    const normal = porteroEnArco(1, { x: ANCHO / 2, y: 10 }), achica = porteroEnArco(1, { x: ANCHO / 2, y: 10 }, 1);
    assert.ok(achica.y > normal.y + 1, 'sale más con achique');
});

test('IA: un rival en la línea corta el pase; el regate queda en la cancha; mano a mano', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    const [a, b] = [p.jugadores[2], p.jugadores[4]];
    for (const o of p.jugadores) { o.x = 1; o.y = 1; }
    a.x = 10; a.y = 30; b.x = 10; b.y = 14;
    assert.ok(margenPase(p, a, b) > 0, 'sin nadie, el pase llega');
    const r = p.jugadores.find(o => o.eq === 1 && o.slot === 3);
    r.x = 10.3; r.y = 22;
    assert.ok(margenPase(p, a, b) < 0, 'con un rival en medio lo corta');
    assert.ok(lineaLibre(p, 0, a, b) < 0.5);
    const q = regate(p, a, DIFICULTAD[3]);
    assert.ok(q.x >= 0 && q.x <= ANCHO && q.y >= 0 && q.y <= LARGO);
    for (const o of p.jugadores) { o.x = 1; o.y = 1; o.aturdido = 0; o.fuera = 0; }
    a.x = ANCHO / 2; a.y = 10;
    assert.equal(vieneSolo(p, a), true);
    r.x = ANCHO / 2; r.y = 5;
    assert.equal(vieneSolo(p, a), false);
});

test('progreso: los más elegidos suben de nivel y de estadísticas (tope 99)', () => {
    assert.equal(nivelPorElecciones(0), 1);
    assert.equal(nivelPorElecciones(UMBRALES[1]), 2);
    assert.equal(nivelPorElecciones(UMBRALES[1] - 1), 1);
    assert.equal(nivelPorElecciones(99999), NIVEL_MAXIMO);
    assert.equal(bonusDe(1), 0);
    assert.equal(bonusDe(NIVEL_MAXIMO), NIVEL_MAXIMO - 1);
    const sig = siguienteNivel(5);
    assert.equal(sig.nivel, 2); assert.equal(sig.faltan, UMBRALES[2] - 5);
    assert.ok(sig.avance > 0 && sig.avance < 1);
    assert.equal(siguienteNivel(99999).siguiente, null);
    const base = todos.slice(0, 3);
    const subidos = aplicarProgreso(base, { [base[0].id]: 60, [base[1].id]: 0 });
    assert.equal(subidos[0].nivel, nivelPorElecciones(60));
    assert.equal(subidos[0].tiro, Math.min(99, base[0].tiro + bonusDe(subidos[0].nivel)));
    assert.ok(subidos[0].media >= base[0].media);
    assert.equal(subidos[1].tiro, base[1].tiro);
    const tope = aplicarProgreso([{ ...base[2], tiro: 98 }], { [base[2].id]: 99999 })[0];
    assert.equal(tope.tiro, 99);
});

test('historial del teléfono: suma partidos, elegidos y ordena faltistas', () => {
    const h = nuevoHistorial();
    sumarPartido(h, {
        jugadores: [{ id: 'a', nombre: 'Ana' }, { id: 'b', nombre: 'Beto' }, { id: 'refuerzo-1-0', nombre: 'Ref' }],
        registro: { a: { goles: 2, faltas: 1 }, b: { faltas: 2, amarillas: 1, rojas: 1 } }, goles: [3, 1],
    });
    sumarPartido(h, { jugadores: [{ id: 'a', nombre: 'Ana' }], registro: { a: { goles: 1 } }, goles: [0, 0] });
    sumarPartido(h, { jugadores: [{ id: 'a', nombre: 'Ana' }], registro: {}, goles: [2, 0], cuenta: false });
    assert.equal(h.partidos, 2); assert.equal(h.ganados, 1); assert.equal(h.empatados, 1);
    assert.equal(h.jugadores.a.pj, 3); assert.equal(h.jugadores.a.goles, 3);
    assert.equal(h.jugadores['refuerzo-1-0'], undefined);
    assert.equal(valor(h.jugadores.b, 'faltistas'), 2 + 1 + 3);
    assert.deepEqual(ranking(h, 'faltistas').map(r => r.id), ['b', 'a']);
    assert.deepEqual(ranking(h, 'goles').map(r => r.id), ['a']);
    sumarElegidos(h, [{ id: 'b', nombre: 'Beto' }]);
    assert.equal(h.jugadores.b.elegido, 1);
    assert.deepEqual(rankingDe({ x: 3, y: 0, z: 7 }), [['z', 7], ['x', 3]]);
    assert.equal(leerHistorial('{roto').partidos, 0);
    assert.equal(leerHistorial(JSON.stringify(h)).jugadores.a.goles, 3);
    const grande = nuevoHistorial();
    sumarPartido(grande, { jugadores: Array.from({ length: MAX_JUGADORES + 20 }, (_, i) => ({ id: `j${i}`, nombre: `J${i}` })), goles: [0, 0] });
    assert.equal(Object.keys(grande.jugadores).length, MAX_JUGADORES);
});

test('en línea: la foto llega girada al invitado (equipos, índices, posiciones y marcador)', () => {
    const host = crearPartido({ miEquipo: equipo, rival: { nombre: 'B', jugadores: rivales[0].jugadores }, nivel: 0, semilla: 3, dosJugadores: true });
    const invitado = crearPartido({ miEquipo: rivales[0].jugadores, rival: { nombre: 'A', jugadores: equipo }, nivel: 0, semilla: 3 });
    for (let i = 0; i < 240; i++) paso(host, 1 / 120, {}, {});
    host.goles = [2, 1];
    host.super[0].carga = 40; host.super[1].carga = 80;
    const foto = JSON.parse(JSON.stringify(fotoRed(host)));
    assert.ok(JSON.stringify(foto).length < 4000, 'la foto es chica');
    assert.equal(aplicarFoto(invitado, foto), true);
    assert.deepEqual(invitado.goles, [1, 2]);
    assert.equal(invitado.super[0].carga, 80);
    assert.equal(invitado.super[1].carga, 40);
    const j = host.jugadores[3], k = invitado.jugadores[indiceEspejo(3)];
    assert.equal(k.s.id, j.s.id, 'el mismo jugador');
    assert.ok(Math.abs(k.x - (ANCHO - j.x)) < 0.01 && Math.abs(k.y - (LARGO - j.y)) < 0.01);
    assert.equal(invitado.controlado, indiceEspejo(host.controlado2));
    if (host.balon.dueno !== null) assert.equal(invitado.balon.dueno, indiceEspejo(host.balon.dueno));
    assert.equal(aplicarFoto(invitado, { j: [1, 2] }), false, 'fotos rotas se ignoran');
});

test('en línea: eventos girados y con textos limpios; controles remotos al revés', () => {
    const e = eventoParaInvitado({ tipo: 'gol', eq: 0, autor: '<img src=x onerror=alert(1)>Juan', goles: [1, 0], x: 1, y: 2, i: 2 });
    assert.equal(e.eq, 1);
    assert.deepEqual(e.goles, [0, 1]);
    assert.ok(!/[<>]/.test(e.autor));
    assert.equal(e.x, ANCHO - 1); assert.equal(e.y, LARGO - 2); assert.equal(e.i, 8);
    assert.equal(eventoParaInvitado({ tipo: 'puntos', valor: 100 }), null);
    assert.equal(eventoParaInvitado({ tipo: 'super', poder: 'inventado' }), null);
    assert.equal(eventoParaInvitado({ tipo: 'super', poder: 'turbo', eq: 1 }).eq, 0);
    assert.deepEqual(entradaParaAnfitrion({ mx: 0.5, my: -1, d: 1 }).mx, -0.5);
    const c = crearControlesRemotos();
    c.recibir({ mx: 1, my: 0, a: true });
    c.recibir({ mx: 0, my: 1, a: false, d: true });
    const leido = c.leer();
    assert.equal(leido.a, true, 'el toque no se pierde');
    assert.equal(leido.d, true);
    assert.equal(leido.my, -1);
    assert.equal(c.leer().a, false);
    const limpio = jugadorParaRed({ id: 'x', nombre: '<b>Ana</b>', tiro: 250, velocidad: 'a' });
    assert.equal(limpio.nombre, 'bAna/b');
    assert.equal(limpio.tiro, 99);
    assert.equal(limpio.velocidad, 50);
    assert.equal(equipoDeRed([1, 2]), null);
    assert.equal(equipoDeRed(equipo.map(jugadorParaRed)).length, 6);
});

test('en línea: el código de conexión va y regresa igual', async () => {
    const desc = { type: 'offer', sdp: 'v=0\r\no=- 123 2 IN IP4 127.0.0.1\r\na=candidate:1 1 udp 2122260223 192.168.1.5 54321 typ host\r\n'.repeat(5) };
    const codigo = await aCodigo(desc);
    assert.ok(codigo.startsWith('CC1.'));
    assert.deepEqual(await deCodigo(`  ${codigo.slice(0, 20)}\n${codigo.slice(20)} `), desc);
    await assert.rejects(() => deCodigo('hola'));
});

// SDP real de Chrome (oferta con dos canales de datos, ya con sus direcciones)
const OFERTA_CHROME = [
    'v=0', 'o=- 6145685533806943357 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=extmap-allow-mixed', 'a=msid-semantic: WMS',
    'm=application 34756 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 98.97.147.22',
    'a=candidate:2816709338 1 udp 2113937151 01d897ec-e894-4b02-addd-6b0f6f944fb6.local 59862 typ host generation 0 network-cost 999',
    'a=candidate:3225240484 1 udp 2113939711 d6aba441-82ff-4257-a0ef-50df45ea7b4b.local 56043 typ host generation 0 network-cost 999',
    'a=candidate:3809961804 1 udp 1677729535 98.97.147.22 34756 typ srflx raddr 0.0.0.0 rport 0 generation 0 network-cost 999',
    'a=candidate:3352417814 1 udp 1677732095 2605:59c0:4282:c310:e065:50af:88aa:5d5b 56043 typ srflx raddr :: rport 0 generation 0 network-cost 999',
    'a=candidate:9 1 tcp 1518280447 192.168.1.5 9 typ host tcptype active generation 0',
    'a=ice-ufrag:OQNR', 'a=ice-pwd:yLk/RA9pDjl2wTMGHRCcyZHy', 'a=ice-options:trickle',
    'a=fingerprint:sha-256 15:A8:54:51:6D:5F:0E:E0:AB:39:C7:61:3B:AA:0C:3A:E4:DC:59:72:64:92:13:4D:68:D6:59:81:D9:02:AD:13',
    'a=setup:actpass', 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', '',
].join('\r\n');

test('en línea: el código corto lleva solo lo necesario y se vuelve a armar el SDP', async () => {
    const codigo = await aCodigo({ type: 'offer', sdp: OFERTA_CHROME });
    assert.ok(codigo.startsWith('CC2.'));
    assert.ok(codigo.length < 170, `código de ${codigo.length} letras`);
    const { type, sdp } = await deCodigo(`  ${codigo.slice(0, 30)}\n${codigo.slice(30)} `);
    assert.equal(type, 'offer');
    const linea = (txt) => sdp.split('\r\n').filter(l => l.startsWith(txt));
    assert.deepEqual(linea('a=ice-ufrag:'), ['a=ice-ufrag:OQNR']);
    assert.deepEqual(linea('a=ice-pwd:'), ['a=ice-pwd:yLk/RA9pDjl2wTMGHRCcyZHy']);
    assert.deepEqual(linea('a=fingerprint:'), ['a=fingerprint:sha-256 15:A8:54:51:6D:5F:0E:E0:AB:39:C7:61:3B:AA:0C:3A:E4:DC:59:72:64:92:13:4D:68:D6:59:81:D9:02:AD:13']);
    assert.deepEqual(linea('a=setup:'), ['a=setup:actpass']);
    assert.deepEqual(linea('m='), ['m=application 9 UDP/DTLS/SCTP webrtc-datachannel']);
    const cands = linea('a=candidate:').map(l => l.split(' ').slice(4, 8).join(' '));
    assert.deepEqual(cands, [
        '01d897ec-e894-4b02-addd-6b0f6f944fb6.local 59862 typ host',
        'd6aba441-82ff-4257-a0ef-50df45ea7b4b.local 56043 typ host',
        '98.97.147.22 34756 typ srflx',
        '2605:59c0:4282:c310:e065:50af:88aa:5d5b 56043 typ srflx',
    ], 'quita el TCP y conserva las direcciones UDP');
    // Volver a encogerlo da el mismo código (la respuesta usa el mismo formato)
    assert.equal(await aCodigo({ type, sdp }), codigo);
    const respuesta = OFERTA_CHROME.replace('a=setup:actpass', 'a=setup:active');
    assert.equal(cortoASdp(sdpACorto({ type: 'answer', sdp: respuesta })).type, 'answer');
    assert.match(cortoASdp(sdpACorto({ type: 'answer', sdp: respuesta })).sdp, /a=setup:active\r\n/);
});

test('en línea: IPv6 abreviado, y si el SDP no cabe en el corto se usa el largo', async () => {
    const v6 = OFERTA_CHROME.replace('2605:59c0:4282:c310:e065:50af:88aa:5d5b', '2605:59c0::1');
    assert.match(cortoASdp(sdpACorto({ type: 'offer', sdp: v6 })).sdp, / 2605:59c0:0:0:0:0:0:1 56043 typ srflx raddr :: rport 0/);
    for (const raro of [
        OFERTA_CHROME.replace('sha-256 15:A8', 'sha-1 15:A8'),
        OFERTA_CHROME.replace('a=mid:0', 'a=mid:datos'),
        OFERTA_CHROME + 'm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',
    ]) {
        assert.equal(sdpACorto({ type: 'offer', sdp: raro }), null);
        const codigo = await aCodigo({ type: 'offer', sdp: raro });
        assert.ok(codigo.startsWith('CC1.'));
        assert.equal((await deCodigo(codigo)).sdp, raro);
    }
    const codigo = await aCodigo({ type: 'offer', sdp: OFERTA_CHROME });
    await assert.rejects(() => deCodigo(codigo.slice(0, 40)), /incompleto/);
});

test('balón: 12 gajos de 5 esquinas sobre la esfera y la orientación no se deforma', () => {
    assert.equal(PENTAGONOS.length, 12);
    for (const pg of PENTAGONOS) {
        assert.equal(pg.esquinas.length, 5);
        for (const e of [pg.centro, ...pg.esquinas]) assert.ok(Math.abs(Math.hypot(...e) - 1) < 1e-9);
    }
    let m = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let i = 0; i < 2000; i++) m = girarOrientacion(m, 0.13, -0.07);
    for (let i = 0; i < 3; i++) {
        assert.ok(Math.abs(Math.hypot(...m[i]) - 1) < 1e-6);
        for (let k = i + 1; k < 3; k++) assert.ok(Math.abs(m[i][0] * m[k][0] + m[i][1] * m[k][1] + m[i][2] * m[k][2]) < 1e-6);
    }
});

// ---------------- Clima, árbitro, festejos, racha, mapa de tiros, mira, cámara lenta y resumen

import { CLIMAS, LISTA_CLIMAS, climaDe, datosClima } from '../public/js/juego/clima.js';
import { metaArbitro, moverArbitro, nuevoArbitro, VELOCIDAD_ARBITRO } from '../public/js/juego/arbitro.js';
import { FESTEJOS, LISTA_FESTEJOS, festejoDe, poseFestejo } from '../public/js/juego/festejos.js';
import { estadisticasPartido, jugadorDelPartido, conteoTiros, RESULTADOS_TIRO } from '../public/js/juego/resumenPartido.js';
import { metaTiro, factorCamaraLenta, RACHA_PASES, FINAL_DRAMATICO } from '../public/js/juego/motor.js';
import { PALETAS, ZOOM_CAMARA } from '../public/js/juego/dibujo.js';
import { ETIQUETAS } from '../public/js/juego/puntos.js';

test('clima: sale de la semilla, siempre el mismo, todos aparecen y cada uno tiene colores', () => {
    assert.equal(climaDe(12345), climaDe(12345));
    const vistos = new Map();
    for (let s = 0; s < 4000; s++) { const c = climaDe(s * 7919 + 3); vistos.set(c, (vistos.get(c) || 0) + 1); }
    for (const c of LISTA_CLIMAS) {
        assert.ok(vistos.get(c) > 200, `${c} sale seguido`);
        assert.ok(PALETAS[c], `${c} tiene paleta`);
        assert.ok(CLIMAS[c].nombre && CLIMAS[c].icono && CLIMAS[c].detalle);
    }
    assert.ok(vistos.get('despejado') > vistos.get('nieve'), 'lo más común es despejado');
    assert.equal(datosClima('inventado'), CLIMAS.despejado);
});

test('clima: con lluvia el balón rueda más lejos y con nieve menos; en la nieve corren más lento', () => {
    const rodar = (clima) => {
        const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5, clima });
        p.fase = 'juego';
        for (const o of p.jugadores) { o.x = 1; o.y = 1; o.aturdido = 9; }
        Object.assign(p.balon, { dueno: null, tipo: null, x: ANCHO / 2, y: 40, z: 0, vx: 0, vy: -9, vz: 0 });
        for (let i = 0; i < 240; i++) paso(p, 1 / 120, {});
        return 40 - p.balon.y;
    };
    const [seco, lluvia, nieve] = [rodar('despejado'), rodar('lluvia'), rodar('nieve')];
    assert.ok(lluvia > seco + 0.5, `lluvia ${lluvia} > seco ${seco}`);
    assert.ok(nieve < seco - 0.5, `nieve ${nieve} < seco ${seco}`);
    assert.equal(crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5, clima: 'inventado' }).clima, 'despejado');
    assert.ok(CLIMAS.nieve.velocidad < 1 && CLIMAS.lluvia.rodar < 1 && CLIMAS.nieve.rodar > 1);
});

test('árbitro: se queda a un lado del balón, dentro de la cancha, y no corre más de su tope', () => {
    for (const b of [{ x: 15, y: 24 }, { x: 2, y: 3 }, { x: 29, y: 46 }, { x: 0, y: 0 }]) {
        const m = metaArbitro(b);
        assert.ok(m.x >= 1.2 && m.x <= ANCHO - 1.2 && m.y >= 3 && m.y <= LARGO - 3);
        assert.ok(Math.hypot(m.x - b.x, m.y - b.y) > 3, 'no se para encima del balón');
    }
    const a = nuevoArbitro();
    const antes = { x: a.x, y: a.y };
    moverArbitro(a, { x: 25, y: 5 }, 0.1);
    assert.ok(Math.hypot(a.x - antes.x, a.y - antes.y) <= VELOCIDAD_ARBITRO * 0.1 + 1e-9);
    for (let i = 0; i < 600; i++) moverArbitro(a, { x: 25, y: 5 }, 1 / 60);
    const m = metaArbitro({ x: 25, y: 5 });
    assert.ok(Math.hypot(a.x - m.x, a.y - m.y) < 0.5, 'llega a su lugar');
});

test('festejos: cada jugador tiene siempre el mismo y salen los cuatro', () => {
    assert.equal(festejoDe('abc'), festejoDe('abc'));
    const vistos = new Set(Array.from({ length: 200 }, (_, i) => festejoDe(`j${i}`)));
    assert.equal(vistos.size, LISTA_FESTEJOS.length);
    for (const f of LISTA_FESTEJOS) {
        assert.ok(FESTEJOS[f]);
        for (const t of [0, 0.3, 0.9, 2.1]) {
            const p = poseFestejo(f, t, t < 1);
            assert.ok(Number.isFinite(p.giro) && Number.isFinite(p.alzado) && p.escalaY > 0.5 && p.escalaY <= 1);
        }
    }
    assert.ok(Math.abs(poseFestejo('voltereta', 0.25, false).giro) > 2, 'la voltereta da la vuelta');
    assert.equal(poseFestejo('avion', 0.3, true).piesQuietos, false, 'en el avión corre moviendo los pies');
    assert.equal(poseFestejo('baile', 0.3, true).piesQuietos, false);
    assert.equal(poseFestejo('rodillas', 0.3, true).piesQuietos, true, 'de rodillas se desliza con los pies quietos');
});

test('racha de pases: cada 5 seguidos da puntos, súper y aviso; si la toca el rival vuelve a 0', () => {
    assert.equal(RACHA_PASES, 5);
    assert.ok(ETIQUETAS.rachaPases && PUNTOS.rachaPases > 0 && CARGA_SUPER.racha > 0);
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    const [a, b] = [p.jugadores[2], p.jugadores[3]];
    prepararJugada(p, a, ANCHO / 2, 30);
    b.x = ANCHO / 2 + 6; b.y = 30;
    const superAntes = p.super[0].carga;
    let eventos = [];
    for (let n = 0; n < RACHA_PASES; n++) {
        const [de, a2] = n % 2 ? [b, a] : [a, b];
        a2.x = n % 2 ? ANCHO / 2 : ANCHO / 2 + 6; a2.y = 30;
        assert.equal(p.balon.dueno, de.i);
        ejecutarPase(p, de, a2);
        for (let i = 0; i < 240 && p.balon.dueno !== a2.i; i++) paso(p, 1 / 120, {});
        assert.equal(p.balon.dueno, a2.i, `pase ${n + 1} completo`);
        eventos.push(...p.eventos); p.eventos.length = 0;
    }
    assert.equal(p.racha.eq, 0);
    assert.equal(p.racha.n, RACHA_PASES);
    assert.equal(p.stats.pases[0], RACHA_PASES);
    assert.ok(eventos.some(e => e.tipo === 'racha' && e.n === RACHA_PASES));
    assert.ok(eventos.some(e => e.tipo === 'jugada' && e.clave === 'racha'));
    assert.equal(p.puntos.conteo.rachaPases, 1);
    assert.ok(p.super[0].carga >= superAntes + CARGA_SUPER.racha);
    const texto = narrar({ tipo: 'jugada', clave: 'racha', nombre: 'Ana López', n: 5 }, () => 0).texto;
    assert.match(texto, /5/);
    // El rival se queda con el balón: la racha se reinicia para él
    const rival = p.jugadores.find(o => o.eq === 1 && o.rol !== 'portero');
    rival.x = p.balon.x; rival.y = p.balon.y + 0.7;
    intentarEntrada(p, rival, p.jugadores[p.balon.dueno], 1);
    if (p.balon.dueno === rival.i) assert.deepEqual(p.racha, { eq: 1, n: 0 });
});

test('mapa de tiros: cada tiro queda con dónde se tiró y cómo terminó', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    const d = p.jugadores[4];
    prepararJugada(p, d, ANCHO / 2, 12);
    const g = p.jugadores.find(o => o.eq === 1 && o.rol === 'portero');
    g.aturdido = 5; g.x = 1;
    ejecutarTiro(p, d, ANCHO / 2, 0.8);
    assert.deepEqual(p.mapaTiros[0], { eq: 0, x: ANCHO / 2, y: 12, r: 'fuera' });
    for (let i = 0; i < 240 && p.fase === 'juego'; i++) paso(p, 1 / 120, {});
    assert.equal(p.goles[0], 1);
    assert.equal(p.mapaTiros[0].r, 'gol');
    // Un tiro muy desviado se queda como «fuera»
    const q = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 6 });
    const e = q.jugadores[4];
    prepararJugada(q, e, 3, 14);
    ejecutarTiro(q, e, 0.5, 0.5);
    for (let i = 0; i < 360; i++) paso(q, 1 / 120, {});
    assert.equal(q.mapaTiros.length, 1);
    assert.notEqual(q.mapaTiros[0].r, 'gol');
    assert.deepEqual(conteoTiros(p.mapaTiros, 0), { gol: 1, atajada: 0, poste: 0, bloqueado: 0, fuera: 0 });
    for (const r of Object.values(RESULTADOS_TIRO)) assert.match(r.color, /^#[0-9a-f]{6}$/);
});

test('mira: mientras cargas el tiro se ve a dónde va; al tirar va justo ahí', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    const d = p.jugadores[4];
    prepararJugada(p, d, ANCHO / 2, 16);
    p.controlado = d.i; d.controlado = true;
    const e = { mx: 0.8, my: 0 };
    assert.deepEqual(metaTiro(p, d, e), { x: ANCHO / 2 + 3.5 - 0.6, vaselina: false });
    assert.equal(metaTiro(p, d, { mx: 0, my: 0.9 }).vaselina, true, 'joystick hacia tu portería = vaselina');
    paso(p, 1 / 120, { ...e, b: true, bSostenido: true });
    paso(p, 1 / 120, { ...e, bSostenido: true });
    assert.deepEqual(p.mira, { x: ANCHO / 2 + 2.9, vaselina: false });
    paso(p, 1 / 120, { ...e, bSuelto: true });
    assert.equal(p.mira, null, 'al soltar ya no hay mira');
    assert.equal(p.balon.tipo, 'tiro');
});

test('cámara lenta: solo en los tiros a portería del final o del gol de oro, cerca de la línea', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5, duracion: 60 });
    const d = p.jugadores[4];
    prepararJugada(p, d, ANCHO / 2, 8);
    const g = p.jugadores.find(o => o.eq === 1 && o.rol === 'portero');
    g.aturdido = 5; g.x = 1;
    ejecutarTiro(p, d, ANCHO / 2, 0.6);
    assert.equal(factorCamaraLenta(p), 1, 'a mitad del partido no');
    p.tiempo = 60 - FINAL_DRAMATICO + 1;
    assert.ok(factorCamaraLenta(p) < 1, 'en los últimos segundos sí');
    p.tiempo = 10; p.oro = true;
    assert.ok(factorCamaraLenta(p) < 1, 'en el gol de oro también');
    p.balon.tipo = null;
    assert.equal(factorCamaraLenta(p), 1);
});

test('resumen: estadísticas de los dos equipos y jugador del partido', () => {
    const p = crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 });
    Object.assign(p.stats, { posesion: [30, 10], tiros: [5, 2], tirosPuerta: [3, 1], pases: [12, 4], faltas: [1, 2], amarillas: [0, 1], rojas: [0, 1] });
    const filas = estadisticasPartido(p);
    const por = Object.fromEntries(filas.map(f => [f.clave, f]));
    assert.deepEqual(por.posesion.valores, [75, 25]);
    assert.deepEqual(por.posesion.textos, ['75%', '25%']);
    assert.deepEqual(por.tarjetas.valores, [0, 2]);
    assert.deepEqual(por.pases.textos, ['12', '4']);
    assert.equal(estadisticasPartido(crearPartido({ miEquipo: equipo, rival: rivales[0], nivel: 1, semilla: 5 }))[0].valores[0], 50);
    assert.equal(jugadorDelPartido(p), null, 'sin acciones no hay jugador del partido');
    const [a, b, g] = [p.jugadores[4], p.jugadores[3], p.jugadores.find(o => o.eq === 1 && o.rol === 'portero')];
    p.registro = { [a.s.id]: { goles: 2, tiros: 3 }, [b.s.id]: { asistencias: 1 }, [g.s.id]: { atajadas: 4 } };
    p.goles = [2, 0];
    const mvp = jugadorDelPartido(p);
    assert.equal(mvp.i, a.i);
    assert.equal(mvp.detalle, '2 goles');
    p.registro[g.s.id] = { atajadas: 9 };
    assert.equal(jugadorDelPartido(p).i, g.i, 'un portero con muchas atajadas también puede ser el mejor');
    assert.equal(jugadorDelPartido(p).detalle, '9 atajadas');
});

test('en línea: la racha de pases llega girada al invitado; ZOOM de cámara', () => {
    const host = crearPartido({ miEquipo: equipo, rival: { nombre: 'B', jugadores: rivales[0].jugadores }, nivel: 0, semilla: 3, dosJugadores: true });
    const invitado = crearPartido({ miEquipo: rivales[0].jugadores, rival: { nombre: 'A', jugadores: equipo }, nivel: 0, semilla: 3 });
    host.racha = { eq: 1, n: 4 };
    aplicarFoto(invitado, JSON.parse(JSON.stringify(fotoRed(host))));
    assert.deepEqual(invitado.racha, { eq: 0, n: 4 });
    assert.ok(eventoParaInvitado({ tipo: 'racha', eq: 1, n: 5 }).eq === 0);
    assert.ok(ZOOM_CAMARA.cerca > 1 && ZOOM_CAMARA.lejos < 1 && ZOOM_CAMARA.normal === 1);
});

// ---------------------------------------------------------------- Vista 3D (vista3d.js, lógica pura)

test('vista 3D: la 3D solo si se eligió y el teléfono la soporta; opciones con nombre', () => {
    assert.equal(vistaQueSeUsa('tresd', true), 'tresd');
    assert.equal(vistaQueSeUsa('tresd', false), 'clasica', 'sin WebGL o sin librería, la clásica');
    assert.equal(vistaQueSeUsa('clasica', true), 'clasica');
    assert.deepEqual(OPCIONES_VISTA, ['tresd', 'clasica']);
    for (const o of OPCIONES_VISTA) assert.ok(NOMBRES_VISTA[o]);
});

test('vista 3D: coordenadas de la cancha al mundo (a la derecha ataca el participante)', () => {
    assert.deepEqual(aMundo(ANCHO_3D / 2, LARGO_3D / 2, 0), [0, 0, 0], 'el centro de la cancha es el origen');
    assert.ok(aMundo(10, 0)[0] > aMundo(10, LARGO_3D)[0], 'la portería rival (y = 0) queda a la derecha');
    assert.ok(aMundo(0, 10)[2] < aMundo(ANCHO_3D, 10)[2], 'la pared lejana (x = 0) queda al fondo');
    assert.equal(aMundo(5, 5, 2.1)[1], 2.1, 'la altura es Y');
});

test('vista 3D: rumbo del jugador según su dirección', () => {
    const cerca = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 1e-9;
    assert.ok(cerca(rumbo({ x: 0, y: -1 }), Math.PI / 2), 'hacia y = 0 mira a la derecha (+X)');
    assert.ok(cerca(rumbo({ x: 0, y: 1 }), -Math.PI / 2), 'hacia y = LARGO mira a la izquierda');
    assert.ok(cerca(rumbo({ x: 1, y: 0 }), 0), 'hacia la pared cercana mira a la cámara (+Z)');
    assert.ok(cerca(rumbo(null, 0), Math.PI / 2) && cerca(rumbo({ x: 0, y: 0 }, 1), -Math.PI / 2), 'sin dirección, hacia donde ataca');
});

test('vista 3D: poses del jugador (correr, barrida, estirada, festejo, banca, súper)', () => {
    const base = { i: 3, eq: 0, slot: 3, rol: 'jugador', x: 10, y: 20, vx: 0, vy: -6, dir: { x: 0, y: -1 }, carrera: 1, nombre: 'Ana B.' };
    const partido = { fase: 'juego', super: [], defensa: [], autorGol: null };
    const corre = poseJugador(base, partido);
    assert.equal(corre.piernas, 'correr');
    assert.equal(corre.corre, 1);
    assert.ok(corre.inclina > 0, 'se inclina hacia adelante al correr');
    const e = extremidades(corre);
    assert.ok(Math.sign(e.musloI) === -Math.sign(e.musloD) || e.musloI === 0, 'las piernas van alternadas');
    assert.equal(poseJugador({ ...base, barrida: 0.3 }, partido).piernas, 'barrida');
    const estirada = poseJugador({ ...base, rol: 'portero', estirada: 0.4, ladoEstirada: 1 }, partido);
    assert.equal(estirada.brazos, 'arriba');
    assert.ok(estirada.alzado > 0 && Math.abs(estirada.ladeo) > 1, 'el portero vuela de lado');
    const otroLado = poseJugador({ ...base, rol: 'portero', estirada: 0.4, ladoEstirada: -1 }, partido);
    assert.equal(Math.sign(otroLado.ladeo), -Math.sign(estirada.ladeo), 'se avienta hacia el lado del tiro');
    const gol = { ...partido, fase: 'gol', autorGol: 3 };
    const festejo = poseJugador({ ...base, celebra: 2 }, gol, 1, 0);
    assert.equal(festejo.cara, 'feliz');
    assert.ok(['arriba', 'abiertos', 'normal'].includes(festejo.brazos));
    assert.equal(poseJugador({ ...base, i: 4, celebra: 2 }, gol).brazos, 'arriba', 'los compañeros festejan con los brazos arriba');
    const banca = poseJugador({ ...base, fuera: 20 }, partido, 0, 0, true);
    assert.equal(banca.piernas, 'juntas');
    assert.equal(banca.corre, 0);
    const coloso = poseJugador(base, { ...partido, super: [{ t: 3, poder: 'coloso', autor: 3 }] });
    assert.ok(coloso.escala > 1.5, 'el Coloso se ve gigante');
    const tornado = [0, 0.1].map(r => poseJugador(base, { ...partido, super: [{ t: 3, poder: 'tornado', autor: 3 }] }, r).yaw);
    assert.notEqual(tornado[0], tornado[1], 'el Tornado gira sin parar');
    assert.equal(poseJugador({ ...base, aturdido: 1 }, partido).cara, 'mareado');
    assert.equal(poseJugador({ ...base, barrera: true }, partido).brazos, 'adelante');
});

test('vista 3D: la cámara sigue al balón sin salirse de la cancha y se acerca con el zoom', () => {
    const partido = { fase: 'juego', balon: { x: ANCHO_3D / 2, y: LARGO_3D / 2, vx: 0, vy: 0 }, jugadores: [] };
    const centro = metaCamara(partido, 1, 16 / 9);
    assert.equal(centro.x, 0);
    assert.equal(centro.distancia, DISTANCIA_CAMARA);
    const orilla = metaCamara({ ...partido, balon: { x: 15, y: 0, vx: 0, vy: 0 } }, 1, 16 / 9);
    assert.ok(orilla.x > 0 && orilla.x < LARGO_3D / 2, 'llega hacia la portería pero no muestra de más afuera');
    assert.ok(metaCamara(partido, 1.3).distancia < centro.distancia, 'más zoom, más cerca');
    assert.ok(metaCamara(partido, 1, 1).distancia > centro.distancia, 'en pantalla angosta se aleja');
    const autor = { x: 3, y: 5 };
    const fest = metaCamara({ ...partido, fase: 'gol', autorGol: 0, jugadores: [autor] }, 1, 16 / 9);
    assert.ok(Math.abs(fest.x - metaCamara({ ...partido, balon: { ...autor, vx: 0, vy: 0 } }, 1, 16 / 9).x) < 1e-9, 'en el festejo sigue al que anotó');
    assert.ok(pixelesPorMetro(400, 10, 30) > pixelesPorMetro(400, 20, 30), 'de lejos se ve más chico');
});

test('penales 3D: portería ↔ mundo, vuelo del balón y lanzamiento del portero', () => {
    const [X, Y, Z] = golAMundo(1, 1);
    assert.equal(X, X_GOL);
    assert.deepEqual(mundoAGol(Y, Z), { x: 1, y: 1 }, 'ida y vuelta');
    assert.ok(golAMundo(0.5, 0)[2] > 0, 'a la derecha en pantalla es +Z');
    assert.deepEqual(balonPenal(null, 0), [X_GOL - DISTANCIA_PENAL, 0.22, 0], 'sin tiro, en el punto penal');
    const tiro = { hasta: { x: 0.6, y: 0.5 }, dura: 0.4, resultado: 'gol' };
    const llega = balonPenal(tiro, 0.4);
    assert.ok(Math.abs(llega[0] - X_GOL) < 1e-9 && llega[2] > 0, 'llega a la línea donde apuntó');
    assert.ok(balonPenal(tiro, 0.2)[1] > 0.22, 'va por el aire');
    assert.ok(balonPenal(tiro, 1.2)[0] > X_GOL && balonPenal(tiro, 5)[0] <= X_GOL + 1.4, 'gol: se mete a la red sin atravesarla');
    assert.ok(balonPenal({ ...tiro, resultado: 'atajado' }, 1)[0] < X_GOL, 'atajado: sale rebotado hacia la cancha');
    assert.ok(balonPenal({ ...tiro, resultado: 'fuera' }, 1)[0] > X_GOL + 5, 'fuera: se va');
    const quieto = porteroPenal(0.8, 0);
    assert.equal(quieto.z, 0);
    const lanzado = porteroPenal(0.8, 1);
    assert.ok(lanzado.z > 2 && Math.abs(lanzado.pose.ladeo) > 1 && lanzado.pose.brazos === 'arriba', 'se avienta hacia su lado');
    assert.ok(porteroPenal(-0.8, 1).z < 0 && Math.sign(porteroPenal(-0.8, 1).pose.ladeo) === -Math.sign(lanzado.pose.ladeo));
    assert.equal(porteroPenal(0, 1).pose.ladeo, 0, 'al centro se queda parado');
});

test('recargar la página: vuelve a la pantalla donde estaba', async () => {
    const { destinoAlRecargar } = await import('../public/js/juego/recargar.js');
    assert.equal(destinoAlRecargar(null), null);
    assert.deepEqual(destinoAlRecargar({ p: 'gacha-menu', g: true }), { gacha: true, p: 'gacha-menu', s: null });
    assert.deepEqual(destinoAlRecargar({ p: 'gacha-perfil', g: true }), { gacha: true, p: 'gacha-perfil', s: null });
    assert.deepEqual(destinoAlRecargar({ p: 'gacha-seccion', g: true, s: { tipo: 'jugador', arg: 'abc' } }), { gacha: true, p: 'gacha-seccion', s: { tipo: 'jugador', arg: 'abc' } });
    assert.deepEqual(destinoAlRecargar({ p: 'gacha-seccion', g: true, s: null }), { gacha: true, p: 'gacha-menu', s: null });
    // Un partido del gacha a medias no se retoma: al menú del gacha
    assert.deepEqual(destinoAlRecargar({ p: 'partido', g: true }), { gacha: true, p: 'gacha-menu', s: null });
    assert.deepEqual(destinoAlRecargar({ p: 'gacha-fin', g: true }), { gacha: true, p: 'gacha-menu', s: null });
    // Torneo de siempre: menús tal cual (esperando a los jugadores si hace falta); partido a medias, al inicio
    assert.deepEqual(destinoAlRecargar({ p: 'inicio', g: false }), { gacha: false, p: 'inicio', esperar: false });
    assert.deepEqual(destinoAlRecargar({ p: 'top', g: false }), { gacha: false, p: 'top', esperar: true });
    assert.deepEqual(destinoAlRecargar({ p: 'partido', g: false }), { gacha: false, p: 'inicio', esperar: false });
});
