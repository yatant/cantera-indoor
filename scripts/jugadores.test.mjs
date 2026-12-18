// Pruebas de admin/jugadores/edades-calc.js y duplicados-calc.js.
// Espejo de EdadesJugadoresTest.kt y DuplicadosJugadoresTest.kt: mismos casos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumenPorEdad, golesPorPartido, RANGOS_EDAD } from '../public/js/admin/jugadores/edades-calc.js';
import { compararJugadores, posiblesDuplicados, distancia } from '../public/js/admin/jugadores/duplicados-calc.js';

const j = (id, nombre, anioNacimiento, extra = {}) => ({ id, nombre, anioNacimiento, partidos: 0, goles: 0, faltas: 0, mvp: 0, campeonatos: 0, ...extra });

test('goles por partido con 2 decimales', () => {
    assert.equal(golesPorPartido(7, 3), 2.33);
    assert.equal(golesPorPartido(5, 0), 0);
    assert.equal(golesPorPartido(1, 8), 0.13);
});

test('resumen por año de nacimiento, del más joven al más grande', () => {
    const r = resumenPorEdad([
        j('a', 'ANA', 2014, { partidos: 4, goles: 6, mvp: 1 }),
        j('b', 'BETO', 2014, { partidos: 2, goles: 6, faltas: 3 }),
        j('c', 'CARLOS', 1990, { partidos: 10, goles: 2, campeonatos: 1 }),
        j('d', 'DANI', 2014),
        j('e', 'EVA', null),
        j('f', 'FER', 2031),
    ], 2026);
    assert.deepEqual(r.anios.map(a => [a.anio, a.edad, a.jugadores, a.conPartidos, a.partidos, a.goles]), [[2014, 12, 3, 2, 6, 12], [1990, 36, 1, 1, 10, 2]]);
    assert.equal(r.anios[0].golesPorPartido, 2);
    assert.deepEqual(r.anios[0].goleador, { id: 'a', nombre: 'ANA', goles: 6 }, 'empate en goles: el primero por nombre');
    assert.equal(r.anios[1].goleador.nombre, 'CARLOS');
    assert.equal(r.anios[0].faltas, 3);
    assert.equal(r.anios[0].mvp, 1);
    assert.equal(r.anios[1].campeonatos, 1);
    assert.equal(r.sinAnio, 2, 'sin año o con un año imposible');
    assert.equal(r.conAnio, 4);
    assert.equal(r.edadPromedio, 18);
});

test('resumen por rango de edad', () => {
    const r = resumenPorEdad([j('a', 'A', 2014, { goles: 1, partidos: 1 }), j('b', 'B', 2009), j('c', 'C', 2008), j('d', 'D', 1997), j('e', 'E', 1996), j('f', 'F', 1986)], 2026);
    assert.deepEqual(r.rangos.map(x => [x.nombre, x.jugadores]), [['Hasta 12', 1], ['13 a 17', 1], ['18 a 29', 2], ['30 a 39', 1], ['40 o más', 1]]);
    assert.equal(r.rangos[0].golesPorPartido, 1);
    assert.equal(RANGOS_EDAD.length, 5);
    assert.equal(resumenPorEdad([], 2026).edadPromedio, null);
});

test('distancia de edición', () => {
    assert.equal(distancia('JUANPEREZ', 'JUANPERES'), 1);
    assert.equal(distancia('JUANPEREZ', 'JUANPEREZ'), 0);
    assert.equal(distancia('ABC', 'XYZ'), 3);
    assert.equal(distancia('ABCDEFG', 'XYZ', 1), 2, 'se detiene al pasar del máximo');
});

test('mismo nombre: muy probable salvo años lejanos', () => {
    assert.deepEqual(compararJugadores(j('1', 'José  Pérez', 2010), j('2', 'JOSE PEREZ', 2010)), { motivo: 'Mismo nombre y año', fuerza: 3 });
    assert.deepEqual(compararJugadores(j('1', 'JOSE PEREZ', 2010), j('2', 'JOSE PEREZ', null)), { motivo: 'Mismo nombre; uno no tiene año', fuerza: 3 });
    assert.deepEqual(compararJugadores(j('1', 'JOSE PEREZ', 2010), j('2', 'JOSE PEREZ', 2011)), { motivo: 'Mismo nombre; el año cambia por 1', fuerza: 3 });
    assert.deepEqual(compararJugadores(j('1', 'JOSE PEREZ', 1985), j('2', 'JOSE PEREZ', 2012)), { motivo: 'Mismo nombre; años distintos (1985 y 2012)', fuerza: 1 });
});

test('otras reglas: orden, nombre incompleto y error al escribir', () => {
    assert.deepEqual(compararJugadores(j('1', 'PEREZ JUAN', 2010), j('2', 'JUAN PEREZ', 2010)), { motivo: 'Mismas palabras en otro orden', fuerza: 3 });
    assert.deepEqual(compararJugadores(j('1', 'JUAN PEREZ', 2010), j('2', 'JUAN PEREZ LOPEZ', 2010)), { motivo: 'Un nombre completa al otro', fuerza: 2 });
    assert.deepEqual(compararJugadores(j('1', 'JUAN PEREZ', null), j('2', 'JUAN PEREZ LOPEZ', 2010)), { motivo: 'Un nombre completa al otro', fuerza: 1 });
    assert.deepEqual(compararJugadores(j('1', 'JUAN PEREZ', 2010), j('2', 'JUAN PERES', 2010)), { motivo: 'Nombre casi igual (puede ser un error al escribirlo)', fuerza: 2 });
    assert.deepEqual(compararJugadores(j('1', 'JUAN PEREZ', 2010), j('2', 'JUAN PERES', 2011)), { motivo: 'Nombre casi igual (puede ser un error al escribirlo)', fuerza: 1 });
    assert.equal(compararJugadores(j('1', 'JUAN PEREZ', 2010), j('2', 'JUAN PERES', 2015)), null, 'años lejanos');
    assert.equal(compararJugadores(j('1', 'JUAN', 2010), j('2', 'JUAN PEREZ', 2010)), null, 'una sola palabra en común no basta');
    assert.equal(compararJugadores(j('1', 'ANA RUIZ', 2010), j('2', 'ANA DIAZ', 2010)), null);
    assert.equal(compararJugadores(j('1', 'LUIS', 2010), j('2', 'LUZ', 2010)), null, 'nombres cortos no cuentan como error');
});

test('lista de posibles duplicados, de la más probable a la menos', () => {
    const r = posiblesDuplicados([
        j('1', 'JUAN PEREZ', 2010),
        j('2', 'PEREZ JUAN', 2010),
        j('3', 'JUAN PERES', 2010),
        j('4', 'MARIO LOPEZ', 1985),
        j('5', 'MARIO LOPEZ', 2012),
        j('6', 'ANA DIAZ', 2000),
    ]);
    assert.deepEqual(r.map(p => [p.a.id, p.b.id, p.fuerza]), [
        ['1', '2', 3],
        ['3', '1', 2],   // «JUAN PERES» va antes que «JUAN PEREZ»
        ['4', '5', 1],   // «PEREZ JUAN» y «JUAN PERES» no se parecen lo suficiente
    ]);
    assert.equal(r[2].motivo, 'Mismo nombre; años distintos (1985 y 2012)');
    assert.deepEqual(posiblesDuplicados([]), []);
});
