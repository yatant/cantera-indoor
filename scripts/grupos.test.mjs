// Pestañas agrupadas de Tienda (public/js/admin/comun/grupos.js). Mismos casos que PestanasTiendaTest.kt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { agrupar } from '../public/js/admin/comun/grupos.js';

const GRUPOS = [
    { id: 'vender', nombre: 'Vender' },
    { id: 'productos', nombre: 'Productos' },
    { id: 'dinero', nombre: 'Dinero' },
    { id: 'ajustes', nombre: 'Ajustes', soloIcono: true },
];
const sub = (id, grupo) => ({ id, grupo, url: '/admin/tienda/' + id });
const TODAS = [
    sub('caja', 'vender'), sub('ventas', 'vender'), sub('cortes', 'vender'),
    sub('catalogo', 'productos'), sub('inventario', 'productos'), sub('compras', 'productos'), sub('proveedores', 'productos'),
    sub('estadisticas', 'dinero'), sub('resultados', 'dinero'), sub('gastos', 'dinero'),
    sub('puntos', 'ajustes'),
];

test('sin grupos regresa null (secciones normales)', () => {
    assert.equal(agrupar(TODAS, undefined, 'caja'), null);
    assert.equal(agrupar(TODAS, [], 'caja'), null);
});

test('marca el grupo de la pestaña abierta y muestra solo sus pestañas', () => {
    const r = agrupar(TODAS, GRUPOS, 'inventario');
    assert.deepEqual(r.grupos.map(g => g.id), ['vender', 'productos', 'dinero', 'ajustes']);
    assert.deepEqual(r.grupos.filter(g => g.on).map(g => g.id), ['productos']);
    assert.deepEqual(r.pestanas.map(s => s.id), ['catalogo', 'inventario', 'compras', 'proveedores']);
});

test('cada grupo lleva a su primera pestaña o a la última que abriste en él', () => {
    const r = agrupar(TODAS, GRUPOS, 'caja', { dinero: 'gastos', productos: 'ya-no-existe' });
    assert.equal(r.grupos.find(g => g.id === 'vender').url, '/admin/tienda/caja');
    assert.equal(r.grupos.find(g => g.id === 'dinero').url, '/admin/tienda/gastos');
    assert.equal(r.grupos.find(g => g.id === 'productos').url, '/admin/tienda/catalogo');
});

test('un grupo con una sola pestaña no muestra la segunda fila', () => {
    const r = agrupar(TODAS, GRUPOS, 'puntos');
    assert.equal(r.grupos.find(g => g.on).id, 'ajustes');
    assert.deepEqual(r.pestanas, []);
});

test('quita los grupos sin pestañas permitidas (cajero: solo Caja)', () => {
    const r = agrupar([sub('caja', 'vender')], GRUPOS, 'caja');
    assert.deepEqual(r.grupos.map(g => g.id), ['vender']);
    assert.deepEqual(r.pestanas, []);
});

test('si la pestaña abierta no está en ningún grupo, ningún grupo queda marcado', () => {
    const r = agrupar(TODAS, GRUPOS, null);
    assert.equal(r.grupos.some(g => g.on), false);
    assert.deepEqual(r.pestanas, []);
});
