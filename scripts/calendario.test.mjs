// Pruebas de public/js/public-index/calendario.js: archivo .ics con los partidos de Mi equipo (solo web pública).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    fechaIcs, fechaUtcIcs, textoIcs, plegarIcs, partidosDelEquipo, icsPartidos, nombreArchivoIcs,
} from '../public/js/public-index/calendario.js';
import { fechasDeLaSemana } from '../public/js/public-index/utils.js';

// Semana del domingo 8 al sábado 14 de noviembre de 2026
const fechas = fechasDeLaSemana(new Date(2026, 10, 11, 12));
const jornada = {
    'Lunes-20:00': { local: { nombre: 'Tigres' }, visitor: { nombre: 'Pumas' }, torneoId: 't1', nombreTorneo: 'Liga Otoño', status: 'finalizado' },
    'Jueves-21:20': { local: { nombre: 'Leones' }, visitor: { nombre: 'Tigres' }, torneoId: 't1', nombreTorneo: 'Liga Otoño' },
    'Sábado-09:00': { local: 'tigres', visitor: 'Águilas', torneoId: 't1', nombreTorneo: 'Liga Otoño' },
    'Sábado-10:00': { local: { nombre: 'Tigres' }, visitor: null, torneoId: 't1' },
    'Viernes-15:00': { local: { nombre: 'Tigres' }, visitor: { nombre: 'Halcones' }, torneoId: 'otro' },
    'Martes-15:30': { local: { nombre: 'Pumas' }, visitor: { nombre: 'Leones' }, torneoId: 't1' },
};

test('fechas en formato de calendario', () => {
    assert.equal(fechaIcs(new Date(2026, 10, 14, 9, 5)), '20261114T090500');
    assert.equal(fechaUtcIcs(new Date(Date.UTC(2026, 10, 13, 20, 15, 7))), '20261113T201507Z');
    assert.equal(textoIcs('Tigres, FC; a\\b\nfin'), 'Tigres\\, FC\\; a\\\\b\\nfin');
});

test('partidos pendientes del equipo, sin finalizados, sin rival, de su torneo y en orden', () => {
    const l = partidosDelEquipo({ jornada, fechas, semana: '2026-W46', equipo: 'Tigres', torneoId: 't1' });
    assert.deepEqual(l.map(p => p.key), ['Jueves-21:20', 'Sábado-09:00']);
    assert.equal(l[0].inicio.getTime(), new Date(2026, 10, 12, 21, 20).getTime());
    assert.equal(l[1].local, 'tigres');
    // Sin torneo se incluyen los de cualquier torneo
    assert.equal(partidosDelEquipo({ jornada, fechas, semana: '2026-W46', equipo: 'tigres' }).length, 3);
    // Los que ya empezaron no van
    const desde = new Date(2026, 10, 13, 0, 0);
    assert.deepEqual(partidosDelEquipo({ jornada, fechas, semana: '2026-W46', equipo: 'Tigres', torneoId: 't1', desde }).map(p => p.key), ['Sábado-09:00']);
    assert.deepEqual(partidosDelEquipo({ jornada: null, fechas, semana: 'x', equipo: 'Tigres' }), []);
});

test('el archivo .ics trae un evento por partido con UID fijo y aviso 1 hora antes', () => {
    const partidos = partidosDelEquipo({ jornada, fechas, semana: '2026-W46', equipo: 'Tigres', torneoId: 't1' });
    const ics = icsPartidos({ partidos, equipo: 'Tigres', cancha: { id: 'f7', nombre: 'Fútbol 7vs7' }, ahora: new Date(Date.UTC(2026, 10, 11, 18)) });
    assert.ok(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n'));
    assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
    assert.equal(ics.match(/BEGIN:VEVENT/g).length, 2);
    assert.ok(ics.includes('UID:2026-W46-Jueves-21:20-f7@cantera-indoor\r\n'));
    assert.ok(ics.includes('DTSTART:20261112T212000\r\nDTEND:20261112T221000\r\n'));
    assert.ok(ics.includes('SUMMARY:⚽ Leones vs Tigres\r\n'));
    assert.ok(ics.includes('LOCATION:La Cantera Indoor · Fútbol 7vs7\r\n'));
    assert.ok(ics.includes('TRIGGER:-PT1H'));
    assert.ok(ics.includes('DTSTAMP:20261111T180000Z'));
    // El acento de Sábado no rompe el UID
    assert.ok(ics.includes('UID:2026-W46-Sabado-09:00-f7@cantera-indoor'));
    // Ninguna línea pasa de 75 octetos
    for (const linea of ics.split('\r\n')) assert.ok(new TextEncoder().encode(linea).length <= 75, linea);
});

test('las líneas largas se pliegan sin partir letras', () => {
    const larga = 'DESCRIPTION:' + 'ñ'.repeat(60);
    const plegada = plegarIcs(larga);
    assert.ok(plegada.includes('\r\n '));
    assert.equal(plegada.replace(/\r\n /g, ''), larga);
    assert.equal(plegarIcs('corta'), 'corta');
});

test('nombre del archivo sin acentos ni espacios', () => {
    assert.equal(nombreArchivoIcs('Los Águilas FC'), 'partidos-los-aguilas-fc.ics');
    assert.equal(nombreArchivoIcs('***'), 'partidos-equipo.ics');
});
