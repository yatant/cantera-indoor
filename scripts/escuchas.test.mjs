// Pruebas de public/js/public-index/escuchas.js (solo web pública, sin espejo en la app).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crearEscuchas, crearMedidor, lecturasDe, textoActualizado, PAUSA_OCULTA_MS } from '../public/js/public-index/escuchas.js';

/** Temporizador falso: guarda la función y la corre a mano. */
function relojFalso() {
    let siguiente = 1;
    const pendientes = new Map();
    return {
        poner: (f, ms) => { const id = siguiente++; pendientes.set(id, { f, ms }); return id; },
        quitar: (id) => pendientes.delete(id),
        correr() { const lista = [...pendientes.values()]; pendientes.clear(); lista.forEach(p => p.f()); },
        get cuantos() { return pendientes.size; },
        get ms() { return [...pendientes.values()][0]?.ms; },
    };
}

/** Escucha falsa que lleva la cuenta de cuántas veces se abrió y cerró. */
function escuchaFalsa() {
    const c = { abiertas: 0, cerradas: 0 };
    c.abrir = () => { c.abiertas++; return () => { c.cerradas++; }; };
    return c;
}

test('abrir otra escucha con la misma clave cierra la anterior (nunca dos iguales)', () => {
    const e = crearEscuchas({ temporizador: relojFalso() });
    const a = escuchaFalsa(), b = escuchaFalsa();
    e.escuchar('jornada', a.abrir);
    e.escuchar('jornada', b.abrir);
    assert.deepEqual([a.abiertas, a.cerradas, b.abiertas, b.cerradas], [1, 1, 1, 0]);
    assert.deepEqual(e.claves, ['jornada']);
    e.cerrar('jornada');
    assert.equal(b.cerradas, 1);
    assert.deepEqual(e.claves, []);
});

test('con la pestaña oculta se pausan tras el tiempo de espera y al volver se reabren', () => {
    const reloj = relojFalso();
    const e = crearEscuchas({ temporizador: reloj });
    const t = escuchaFalsa(), j = escuchaFalsa();
    e.escuchar('torneos', t.abrir);
    e.escuchar('jugadores', j.abrir);

    e.visibilidad(true);
    assert.equal(reloj.ms, PAUSA_OCULTA_MS);
    assert.equal(t.cerradas, 0, 'no cierra al instante');
    e.visibilidad(true);
    assert.equal(reloj.cuantos, 1, 'no programa dos pausas');
    reloj.correr();
    assert.ok(e.pausadas);
    assert.deepEqual([t.cerradas, j.cerradas], [1, 1]);

    e.visibilidad(false);
    assert.ok(!e.pausadas);
    assert.deepEqual([t.abiertas, j.abiertas], [2, 2]);
});

test('si vuelve antes del tiempo de espera no se cierra nada', () => {
    const reloj = relojFalso();
    const e = crearEscuchas({ temporizador: reloj });
    const t = escuchaFalsa();
    e.escuchar('torneos', t.abrir);
    e.visibilidad(true);
    e.visibilidad(false);
    assert.equal(reloj.cuantos, 0);
    assert.deepEqual([t.abiertas, t.cerradas], [1, 0]);
});

test('una escucha nueva con la pestaña pausada se abre hasta que vuelve', () => {
    const e = crearEscuchas({ temporizador: relojFalso() });
    e.pausar();
    const j = escuchaFalsa();
    e.escuchar('jornada', j.abrir);
    assert.equal(j.abiertas, 0);
    e.reanudar();
    assert.equal(j.abiertas, 1);
});

test('lecturas: la copia local no cuesta; una consulta cobra todo la primera vez y luego solo lo que cambió', () => {
    const consulta = (fromCache, size, cambios) => ({ metadata: { fromCache }, size, docChanges: () => Array(cambios).fill({}) });
    assert.equal(lecturasDe(consulta(true, 5, 5), true), 0);
    assert.equal(lecturasDe(consulta(false, 5, 0), true), 5);
    assert.equal(lecturasDe(consulta(false, 0, 0), true), 1, 'una consulta vacía cobra 1');
    assert.equal(lecturasDe(consulta(false, 5, 2), false), 2);
    assert.equal(lecturasDe({ metadata: { fromCache: false } }, true), 1, 'documento suelto');
    assert.equal(lecturasDe({ metadata: { fromCache: true } }, true), 0);
    assert.equal(lecturasDe({ metadata: { fromCache: false } }, false, false), 0, 'aviso del servidor sin cambios');
    assert.equal(lecturasDe({ metadata: { fromCache: false } }, false, true), 1, 'el documento cambió');
    assert.equal(lecturasDe(null, true), 0);
});

test('el medidor suma por sección y da el total', () => {
    const m = crearMedidor({ torneos: 3 });
    m.sumar('torneos', 2);
    m.sumar('jornada', 1);
    m.sumar('jornada', 0);
    assert.deepEqual(m.resumen(), { torneos: 5, jornada: 1, total: 6 });
});

test('texto de la última actualización', () => {
    const ahora = new Date(2026, 11, 12, 18, 0).getTime();
    assert.equal(textoActualizado(null, ahora), null);
    assert.equal(textoActualizado(ahora - 20_000, ahora), 'Actualizado hace un momento');
    assert.equal(textoActualizado(ahora - 5 * 60_000, ahora), 'Actualizado hace 5 min');
    assert.equal(textoActualizado(ahora - 3 * 3600_000, ahora), 'Actualizado hace 3 h');
    assert.match(textoActualizado(new Date(2026, 11, 3, 10).getTime(), ahora), /^Actualizado el 3 dic/);
});
