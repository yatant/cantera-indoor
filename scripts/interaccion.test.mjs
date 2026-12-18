// Espejo de InteraccionTest.kt (app): mismos casos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tramosCoincidencia, diaRelativo, faltaPara, mostrarCarga, repetidos, nombresPegados, enRango, focoCiclico, etiquetaSumar, textoTarjetas } from '../public/js/admin/comun/interaccion.js';

test('resaltar búsqueda sin importar acentos ni mayúsculas', () => {
    assert.deepEqual(tramosCoincidencia('Íker Ramírez', 'ram'), [{ t: 'Íker ', si: false }, { t: 'Ram', si: true }, { t: 'írez', si: false }]);
    assert.deepEqual(tramosCoincidencia('Íker Ramírez', 'IKER'), [{ t: 'Íker', si: true }, { t: ' Ramírez', si: false }]);
    assert.deepEqual(tramosCoincidencia('Pumas', ''), [{ t: 'Pumas', si: false }]);
    assert.deepEqual(tramosCoincidencia('', 'x'), []);
    assert.deepEqual(tramosCoincidencia('Tigres', 'zz'), [{ t: 'Tigres', si: false }]);
    assert.deepEqual(tramosCoincidencia('ana banana', 'ana'), [{ t: 'ana', si: true }, { t: ' b', si: false }, { t: 'ana', si: true }, { t: 'na', si: false }]);
    assert.deepEqual(tramosCoincidencia('Peña', 'pena'), [{ t: 'Peña', si: true }]);
});

test('día relativo', () => {
    assert.equal(diaRelativo('2026-11-06', '2026-11-06'), 'Hoy');
    assert.equal(diaRelativo('2026-11-05', '2026-11-06'), 'Ayer');
    assert.equal(diaRelativo('2026-11-07', '2026-11-06'), 'Mañana');
    assert.equal(diaRelativo('2026-12-31', '2027-01-01'), 'Ayer');
    assert.equal(diaRelativo('2026-11-01', '2026-11-06'), null);
    assert.equal(diaRelativo('', '2026-11-06'), null);
});

test('cuánto falta', () => {
    assert.equal(faltaPara(0), 'Ahora');
    assert.equal(faltaPara(5), 'en 5 min');
    assert.equal(faltaPara(59), 'en 59 min');
    assert.equal(faltaPara(60), 'en 1 h');
    assert.equal(faltaPara(90), 'en 1 h 30 min');
    assert.equal(faltaPara(1439), 'en 23 h 59 min');
    assert.equal(faltaPara(1440), null);
    assert.equal(faltaPara(-1), null);
});

test('indicador de carga con retraso', () => {
    assert.equal(mostrarCarga(true, 100), false);
    assert.equal(mostrarCarga(true, 300), true);
    assert.equal(mostrarCarga(false, 1000), false);
});

test('nombres repetidos', () => {
    assert.deepEqual(repetidos(['Tigres', 'Pumas'], ['TIGRES']), ['Tigres']);
    assert.deepEqual(repetidos(['Atlético', 'atletico ', 'León'], []), ['atletico']);
    assert.deepEqual(repetidos(['  ', 'Halcones'], ['Pumas']), []);
});

test('nombres pegados de una lista', () => {
    assert.deepEqual(nombresPegados('1. Tigres\n2) Pumas\n- Halcones\n\n• Leones  FC'), ['Tigres', 'Pumas', 'Halcones', 'Leones FC']);
    assert.deepEqual(nombresPegados('Águilas, Cobras; Lobos'), ['Águilas', 'Cobras', 'Lobos']);
    assert.deepEqual(nombresPegados(''), []);
});

test('atajos de fecha', () => {
    // 2026-12-11 es viernes: la semana empieza el lunes 7
    assert.equal(enRango('2026-12-11', 'hoy', '2026-12-11'), true);
    assert.equal(enRango('2026-12-10', 'hoy', '2026-12-11'), false);
    assert.equal(enRango('2026-12-07', 'semana', '2026-12-11'), true);
    assert.equal(enRango('2026-12-06', 'semana', '2026-12-11'), false);
    assert.equal(enRango('2026-12-01', 'mes', '2026-12-11'), true);
    assert.equal(enRango('', 'mes', '2026-12-11'), false);
});

test('foco cíclico dentro de un diálogo', () => {
    assert.equal(focoCiclico(0, 3), 1);
    assert.equal(focoCiclico(2, 3), 0);
    assert.equal(focoCiclico(0, 3, true), 2);
    assert.equal(focoCiclico(-1, 3), 0);
    assert.equal(focoCiclico(-1, 3, true), 2);
    assert.equal(focoCiclico(0, 1), 0);
    assert.equal(focoCiclico(0, 0), -1);
});

test('etiqueta de sumar y tarjetas en palabras', () => {
    assert.equal(etiquetaSumar('gol', 'JUAN PÉREZ', 2), 'Sumar gol a JUAN PÉREZ. Lleva 2');
    assert.equal(etiquetaSumar('falta', '  ', 0), 'Sumar falta a jugador. Lleva 0');
    assert.equal(textoTarjetas(0, 0), '');
    assert.equal(textoTarjetas(1, 0), '1 amarilla');
    assert.equal(textoTarjetas(2, 1), '2 amarillas y roja');
    assert.equal(textoTarjetas(0, 1), 'roja');
});
