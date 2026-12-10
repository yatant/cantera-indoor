// Pruebas de public/js/juego/reactivo.js (morfar y crearReactivo) con un DOM falso mínimo, sin dependencias.
import test from 'node:test';
import assert from 'node:assert/strict';
import { igualarHijos, crearReactivo } from '../public/js/juego/reactivo.js';

// ---- DOM falso: lo justo que usa igualarHijos
class Nodo {
    constructor(tipo, nombre, valor = null) { this.nodeType = tipo; this.nodeName = nombre; this.nodeValue = valor; this.childNodes = []; this.padre = null; this._at = new Map(); }
    get attributes() { return [...this._at].map(([name, value]) => ({ name, value })); }
    getAttribute(k) { return this._at.has(k) ? this._at.get(k) : null; }
    setAttribute(k, v) { this._at.set(k, String(v)); }
    removeAttribute(k) { this._at.delete(k); }
    hasAttribute(k) { return this._at.has(k); }
    appendChild(n) { n.padre?.quitarHijo(n); n.padre = this; this.childNodes.push(n); return n; }
    replaceChild(n, v) { n.padre?.quitarHijo(n); const i = this.childNodes.indexOf(v); this.childNodes[i] = n; n.padre = this; v.padre = null; return v; }
    quitarHijo(n) { this.childNodes = this.childNodes.filter(x => x !== n); n.padre = null; }
    remove() { this.padre?.quitarHijo(this); }
}
const el = (nombre, atributos = {}, ...hijos) => {
    const n = new Nodo(1, nombre.toUpperCase());
    for (const [k, v] of Object.entries(atributos)) n.setAttribute(k, v);
    for (const h of hijos) n.appendChild(typeof h === 'string' ? new Nodo(3, '#text', h) : h);
    return n;
};
const texto = (n) => (n.nodeType === 3 ? n.nodeValue : n.childNodes.map(texto).join(''));

test('morfar cambia solo el texto distinto y conserva los nodos', () => {
    const b = el('b', {}, 'Nv 1');
    const raiz = el('div', {}, el('section', { class: 'ficha' }, b), el('p', {}, 'igual'));
    const seccion = raiz.childNodes[0], p = raiz.childNodes[1];
    igualarHijos(raiz, el('div', {}, el('section', { class: 'ficha' }, el('b', {}, 'Nv 2')), el('p', {}, 'igual')));
    assert.equal(raiz.childNodes[0], seccion);
    assert.equal(seccion.childNodes[0], b);
    assert.equal(raiz.childNodes[1], p);
    assert.equal(texto(raiz), 'Nv 2igual');
});

test('morfar iguala atributos: cambia, agrega y quita', () => {
    const boton = el('button', { class: 'btn', disabled: '' }, 'Subir');
    const raiz = el('div', {}, boton);
    igualarHijos(raiz, el('div', {}, el('button', { class: 'btn on', 'data-id': 'x' }, 'Subir')));
    assert.equal(raiz.childNodes[0], boton);
    assert.equal(boton.getAttribute('class'), 'btn on');
    assert.equal(boton.getAttribute('data-id'), 'x');
    assert.equal(boton.hasAttribute('disabled'), false);
});

test('morfar agrega y quita hijos al final, y cambia los de otra etiqueta', () => {
    const raiz = el('ul', {}, el('li', {}, 'a'), el('li', {}, 'b'), el('li', {}, 'c'));
    igualarHijos(raiz, el('ul', {}, el('li', {}, 'a'), el('p', {}, 'x')));
    assert.deepEqual(raiz.childNodes.map(n => n.nodeName), ['LI', 'P']);
    assert.equal(texto(raiz), 'ax');
    igualarHijos(raiz, el('ul', {}, el('li', {}, 'a'), el('p', {}, 'x'), el('li', {}, 'nuevo')));
    assert.equal(texto(raiz), 'axnuevo');
});

test('morfar cambia entero un elemento con data-clave distinta', () => {
    const ficha = el('section', { 'data-clave': 'j1' }, el('b', {}, 'Juan'));
    const raiz = el('div', {}, ficha);
    igualarHijos(raiz, el('div', {}, el('section', { 'data-clave': 'j1' }, el('b', {}, 'Juan'))));
    assert.equal(raiz.childNodes[0], ficha, 'misma clave: se conserva');
    igualarHijos(raiz, el('div', {}, el('section', { 'data-clave': 'j2' }, el('b', {}, 'Iván'))));
    assert.notEqual(raiz.childNodes[0], ficha, 'otra clave: elemento nuevo');
    assert.equal(texto(raiz), 'Iván');
});

test('crearReactivo repinta una sola vez por cuadro y solo si cambió el HTML', () => {
    const cola = [], pintados = [];
    const r = crearReactivo({ n: 1, nombre: 'a' }, { programar: (fn) => cola.push(fn), pintar: (e, html) => pintados.push([e, html]) });
    r.vista('caja', (s) => `<b>${s.n}</b>`);
    r.vista('otra', (s) => `<i>${s.nombre}</i>`);
    assert.deepEqual(pintados, [['caja', '<b>1</b>'], ['otra', '<i>a</i>']], 'al registrar se pinta');
    r.estado.n = 2; r.estado.n = 3; r.estado.n = 3;
    assert.equal(cola.length, 1, 'muchos cambios: un solo repintado programado');
    cola.shift()();
    assert.deepEqual(pintados.slice(2), [['caja', '<b>3</b>']], 'la vista sin cambios no se toca');
    r.estado.n = 3;
    assert.equal(cola.length, 0, 'asignar el mismo valor no repinta');
});

test('crearReactivo: repintar(true) fuerza y la función de vista la quita', () => {
    const pintados = [];
    const r = crearReactivo({ n: 1 }, { programar: (fn) => fn(), pintar: (e, html) => pintados.push(html) });
    const quitar = r.vista('caja', (s) => `${s.n}`);
    r.repintar(true);
    assert.deepEqual(pintados, ['1', '1']);
    quitar();
    r.estado.n = 5;
    assert.deepEqual(pintados, ['1', '1']);
});

test('crearReactivo: efecto corre al registrarse y después de cada repintado', () => {
    const vistos = [];
    const r = crearReactivo({ n: 0 }, { programar: (fn) => fn(), pintar: () => {} });
    const quitar = r.efecto((s) => vistos.push(s.n));
    r.estado.n = 1; r.estado.n = 2;
    assert.deepEqual(vistos, [0, 1, 2]);
    quitar();
    r.estado.n = 3;
    assert.deepEqual(vistos, [0, 1, 2]);
});
