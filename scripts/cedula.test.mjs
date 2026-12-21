// Cédula arbitral (public/js/admin/partidos/cedula.js). Mismos casos que CedulaTest.kt de la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cedulaHtml, RENGLONES_EXTRA } from '../public/js/admin/partidos/cedula.js';

const base = {
    torneo: 'Liga <A>', cancha: 'Fútbol 7 vs 7', fecha: '2026-12-21', hora: '18:00',
    local: { nombre: 'Tigres', jugadores: [{ nombre: 'Ana', suspension: null }, { nombre: 'Juan', suspension: 'Suspendido: roja contra Pumas' }] },
    visitor: { nombre: 'Lobos', jugadores: [{ nombre: 'Leo', suspension: null }] },
};

test('encabezado, plantillas con suspendidos marcados y renglones extra', () => {
    const h = cedulaHtml(base);
    assert.ok(h.startsWith('<!doctype html>'));
    assert.ok(h.includes('<p><b>Liga &lt;A&gt;</b> · Fútbol 7 vs 7</p>'));
    assert.ok(h.includes('<p>lunes 21 de diciembre · 18:00 · <b>Tigres</b> vs <b>Lobos</b></p>'));
    assert.ok(h.includes('<tr class="x"><td>2</td><td>Juan <span class="s">SUSPENDIDO: ROJA CONTRA PUMAS</span></td>'));
    assert.equal(RENGLONES_EXTRA, 3);
    // 3 del local + 3 extra, 1 del visitante + 3 extra
    assert.equal((h.match(/<tr>|<tr class="x">/g) || []).length - 2, 2 + 3 + 1 + 3);
    assert.ok(h.includes('<td>5</td><td></td>'));
    assert.ok(h.includes('Marcador final: Tigres ______ – ______ Lobos'));
});

test('sin rival sale «Por definir»', () => {
    const h = cedulaHtml({ ...base, visitor: null });
    assert.ok(h.includes('<b>Tigres</b> vs <b>Por definir</b>'));
    assert.ok(h.includes('<h2>Por definir</h2>'));
});

test('el HTML es idéntico al de la app (huella)', () => {
    // Misma huella en CedulaTest.kt: si cambias el formato, cámbialo en los dos lados.
    const huella = createHash('sha256').update(cedulaHtml(base)).digest('hex').slice(0, 16);
    assert.equal(huella, HUELLA);
});
const HUELLA = '7d3267f66d73f568';
