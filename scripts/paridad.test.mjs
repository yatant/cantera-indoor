// Paridad entre la app Android y el panel web /admin: las mismas secciones, con los mismos roles,
// y las mismas pestañas en Tienda y Cobros, en el mismo orden. Si agregas una pantalla en un lado,
// esta prueba falla hasta que exista también en el otro (ver BEST_PRACTICES.md → «Paridad app ↔ panel web»).
//
// Lee el código como texto: AdminApp.kt (enum Seccion), TiendaScreen.kt (PestanaTienda),
// CobrosScreen.kt (PestanaCobros), JugadoresScreen.kt (PestanaJugadores) y marco.js (SECCIONES y LISTAS).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, raiz), 'utf8');
const UI = 'CanteraAndroid/app/src/main/java/com/blacklabs/cantera/admin/ui/';

/** Entradas de un enum de Kotlin cuyo primer argumento es la etiqueta: `Nombre("Etiqueta", …)`. */
function enumKotlin(codigo, nombre) {
    const ini = codigo.indexOf(`enum class ${nombre}(`);
    assert.ok(ini >= 0, `No encontré enum class ${nombre}`);
    const cuerpo = codigo.slice(codigo.indexOf('{', codigo.indexOf(')', ini)) + 1);
    const fin = cuerpo.search(/^\s*;|^}/m);
    return [...cuerpo.slice(0, fin).matchAll(/^\s{4}(\w+)\("([^"]+)"([^\n]*)/gm)]
        .map(([, id, etiqueta, resto]) => ({ id, etiqueta, resto }));
}

/** Roles de una entrada de Seccion: `setOf(Rol.Admin, Rol.Arbitro)`, `Rol.entries.toSet()` o, sin nada, solo admin. */
function rolesKotlin(resto) {
    if (/Rol\.entries/.test(resto)) return ['admin', 'arbitro', 'cajero'];
    const m = /setOf\(([^)]*)\)/.exec(resto);
    return m ? [...m[1].matchAll(/Rol\.(\w+)/g)].map(x => x[1].toLowerCase()).sort() : ['admin'];
}

/** Evalúa un literal de JS de marco.js (sin importar el archivo, que carga Firebase desde la red). */
function literalJs(codigo, inicio) {
    const ini = codigo.indexOf(inicio);
    assert.ok(ini >= 0, `No encontré «${inicio}» en marco.js`);
    const abre = codigo.indexOf(inicio.endsWith('[') ? '[' : '(', ini);
    const cierra = { '[': ']', '(': ')' }[codigo[abre]];
    let nivel = 0, i = abre;
    for (; i < codigo.length; i++) {
        if (codigo[i] === codigo[abre]) nivel++;
        else if (codigo[i] === cierra && --nivel === 0) break;
    }
    return Function(`return ${codigo.slice(abre, i + 1)}`)();
}

const marco = leer('public/js/admin/comun/marco.js');
const SECCIONES = literalJs(marco, 'export const SECCIONES = [');
const LISTAS = new Set(literalJs(marco, 'const LISTAS = new Set(['));
const seccionWeb = (id) => SECCIONES.find(s => s.id === id);
const sinAcentos = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

test('las secciones de la app y del panel web son las mismas, en el mismo orden', () => {
    const app = enumKotlin(leer(UI + 'AdminApp.kt'), 'Seccion').map(s => s.etiqueta);
    assert.deepEqual(SECCIONES.map(s => s.nombre), app);
});

test('cada sección la ven los mismos roles en la app y en la web', () => {
    for (const s of enumKotlin(leer(UI + 'AdminApp.kt'), 'Seccion')) {
        const web = seccionWeb(sinAcentos(s.etiqueta));
        assert.ok(web, `Falta la sección ${s.etiqueta} en marco.js`);
        assert.deepEqual([...(web.roles || ['admin'])].sort(), rolesKotlin(s.resto), `Roles distintos en ${s.etiqueta}`);
    }
});

for (const [seccion, archivo, enumNombre] of [
    ['tienda', 'tienda/TiendaScreen.kt', 'PestanaTienda'],
    ['cobros', 'cobros/CobrosScreen.kt', 'PestanaCobros'],
    ['jugadores', 'jugadores/JugadoresScreen.kt', 'PestanaJugadores'],
]) {
    test(`las pestañas de ${seccion} son las mismas en la app y en la web`, () => {
        const app = enumKotlin(leer(UI + archivo), enumNombre).map(p => p.etiqueta);
        const web = seccionWeb(seccion).subs.filter(s => !s.oculta).map(s => s.nombre);
        assert.deepEqual(web, app);
    });
}

test('los grupos de pestañas de tienda son los mismos en la app y en la web, y cada pestaña va en el mismo grupo', () => {
    const codigo = leer(UI + 'tienda/TiendaScreen.kt');
    const tienda = seccionWeb('tienda');
    const grupos = enumKotlin(codigo, 'GrupoTienda');
    assert.deepEqual(tienda.grupos.map(g => g.nombre), grupos.map(g => g.etiqueta));
    assert.deepEqual(tienda.grupos.map(g => !!g.soloIcono), grupos.map(g => /soloIcono = true/.test(g.resto)));
    const idDe = Object.fromEntries(grupos.map((g, i) => [g.id, tienda.grupos[i].id]));
    const app = enumKotlin(codigo, 'PestanaTienda').map(p => [p.etiqueta, idDe[/GrupoTienda\.(\w+)/.exec(p.resto)?.[1]]]);
    assert.deepEqual(tienda.subs.map(s => [s.nombre, s.grupo]), app);
});

test('cada página de la navegación web existe y está publicada', () => {
    for (const sec of SECCIONES) {
        const paginas = sec.subs.length ? sec.subs.map(s => `${sec.id}/${s.id}`) : [sec.id];
        for (const p of paginas) {
            assert.ok(LISTAS.has(p), `${p} no está en LISTAS de marco.js: no sale en la navegación`);
            // El inicio es la raíz del panel (/admin/)
            const html = p === 'inicio' ? 'public/admin/index.html'
                : p.endsWith('/index') || !p.includes('/') ? `public/admin/${p.replace(/\/index$/, '')}/index.html` : `public/admin/${p}.html`;
            assert.ok(existsSync(new URL(html, raiz)), `Falta ${html}`);
        }
    }
});
