// Pruebas de public-index/versiones.js (versión de la liga en Realtime Database para no repetir lecturas).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decidir, escucharConVersion, almacenVersiones, subirVersiones, MAX_COPIA_MS } from '../public/js/public-index/versiones.js';

const HORA = 60 * 60 * 1000;

test('decidir: copia solo si la versión es la misma y la copia es reciente', () => {
    const ahora = 10 * HORA;
    assert.equal(decidir({ remota: 5, guardada: { v: 5, t: ahora - HORA }, ahora }), 'copia');
    assert.equal(decidir({ remota: 6, guardada: { v: 5, t: ahora - HORA }, ahora }), 'servidor');
    assert.equal(decidir({ remota: 5, guardada: null, ahora }), 'servidor');
    assert.equal(decidir({ remota: null, guardada: { v: null, t: ahora }, ahora }), 'servidor');
    assert.equal(decidir({ remota: 5, guardada: { v: 5, t: ahora - MAX_COPIA_MS }, ahora }), 'servidor');
    assert.equal(decidir({ remota: 5, guardada: { v: 5, t: ahora + HORA }, ahora }), 'servidor', 'reloj hacia atrás');
});

/** Arma escucharConVersion con todo falso: versión a mano, Firestore simulado y reloj fijo. */
function armar({ guardada = null, hayCopia = true, ahora = 100 * HORA } = {}) {
    const mem = new Map();
    const guardado = almacenVersiones('prueba', { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) });
    if (guardada) guardado.escribir('torneos', guardada);
    const r = { aperturas: 0, cierres: 0, copias: 0, alServidor: [], timers: [], mem, guardado };
    let cbVersion, falloVersion;
    r.cerrar = escucharConVersion({
        suscribirVersion: (cb, alFallar) => { cbVersion = cb; falloVersion = alFallar; return () => {}; },
        clave: 'torneos', guardado, ahora: () => ahora,
        abrir: (alServidor) => { r.aperturas++; r.alServidor.push(alServidor); return () => { r.cierres++; }; },
        desdeCopia: async () => { r.copias++; return hayCopia; },
        temporizador: { poner: (f) => { r.timers.push(f); return r.timers.length; }, quitar: () => {} },
    });
    r.version = (v) => cbVersion(v);
    r.fallaVersion = () => falloVersion(new Error('sin permiso'));
    r.esperaVence = () => r.timers.forEach(f => f());
    return r;
}
const pausa = () => new Promise(res => setTimeout(res, 0));

test('la misma versión que la última descarga usa la copia y no abre Firestore', async () => {
    const r = armar({ guardada: { v: 7, t: 99 * HORA } });
    r.version(7);
    await pausa();
    assert.equal(r.copias, 1);
    assert.equal(r.aperturas, 0);
});

test('100 recargas sin cambios: una sola descarga del servidor', async () => {
    const mem = new Map();
    const almacen = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
    let aperturas = 0;
    for (let i = 0; i < 100; i++) {
        let cb;
        escucharConVersion({
            suscribirVersion: (f) => { cb = f; return () => {}; }, clave: 'torneos', guardado: almacenVersiones('p', almacen),
            ahora: () => 100 * HORA + i * HORA / 100,
            abrir: (alServidor) => { aperturas++; alServidor(); return () => {}; },
            desdeCopia: async () => true,
            temporizador: { poner: () => 0, quitar: () => {} },
        });
        cb(7);
        await pausa();
    }
    assert.equal(aperturas, 1);
});

test('versión distinta: abre Firestore y guarda la versión al llegar el primer dato del servidor', async () => {
    const r = armar({ guardada: { v: 7, t: 99 * HORA } });
    r.version(8);
    assert.equal(r.aperturas, 1);
    assert.deepEqual(r.guardado.leer('torneos'), { v: 7, t: 99 * HORA }, 'todavía no llegan datos');
    r.alServidor[0]();
    assert.deepEqual(r.guardado.leer('torneos'), { v: 8, t: 100 * HORA });
});

test('si la versión cambia con la escucha abierta, se reabre y guarda la nueva con el dato siguiente', () => {
    const r = armar();
    r.version(8);
    r.alServidor[0]();
    r.version(9);
    assert.equal(r.aperturas, 2);
    assert.equal(r.cierres, 1);
    assert.equal(r.guardado.leer('torneos').v, 8, 'la del primer dato de antes del cambio no cuenta');
    r.alServidor[0]();
    assert.equal(r.guardado.leer('torneos').v, 8, 'un dato de la escucha vieja no guarda la versión nueva');
    r.alServidor[1]();
    assert.equal(r.guardado.leer('torneos').v, 9);
    r.version(9);
    assert.equal(r.aperturas, 2, 'la misma versión otra vez no reabre');
});

test('sin copia local se pide al servidor', async () => {
    const r = armar({ guardada: { v: 7, t: 99 * HORA }, hayCopia: false });
    r.version(7);
    await pausa();
    assert.equal(r.aperturas, 1);
});

test('sin versión en Realtime Database (nadie la ha subido) siempre va al servidor y no guarda versión', () => {
    const r = armar();
    r.version(null);
    assert.equal(r.aperturas, 1);
    r.alServidor[0]();
    assert.equal(r.guardado.leer('torneos'), null);
});

test('si la versión falla o no contesta, se abre Firestore como antes', () => {
    const a = armar({ guardada: { v: 7, t: 99 * HORA } });
    a.fallaVersion();
    assert.equal(a.aperturas, 1);
    const b = armar({ guardada: { v: 7, t: 99 * HORA } });
    b.esperaVence();
    assert.equal(b.aperturas, 1);
});

test('después de cerrar no abre nada ni guarda', async () => {
    const r = armar();
    r.cerrar();
    r.version(8);
    r.esperaVence();
    await pausa();
    assert.equal(r.aperturas, 0);
});

test('subirVersiones sube cada clave una vez y no lanza si una falla', async () => {
    const subidas = [];
    const avisos = console.warn; console.warn = () => {};
    subirVersiones(async (c) => { subidas.push(c); if (c === 'jornadas') throw new Error('sin red'); }, 'torneos', 'jornadas', 'torneos');
    await pausa(); await pausa();
    console.warn = avisos;
    assert.deepEqual(subidas.sort(), ['jornadas', 'torneos']);
});
