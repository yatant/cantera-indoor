// Pruebas de public/js/public-index/patrocinadores.js: logos de la TV y la web pública.
// Mismos casos que CanteraAndroid · PatrocinadoresTest.kt (data/Patrocinadores.kt). Si cambias uno, cambia el otro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    urlValida, patrocinadoresDe, activos, errorPatrocinador, conPatrocinador, moverPatrocinador, patrocinadorEnTurno,
    hayQueRefrescar, MAX_PATROCINADORES, VIGENCIA_MS, ROTACION_MS,
} from '../public/js/public-index/patrocinadores.js';

const logo = 'https://ejemplo.com/logo.png';

test('solo direcciones http(s) completas; el logo exige https', () => {
    assert.equal(urlValida(logo, true), true);
    assert.equal(urlValida('http://ejemplo.com/logo.png', true), false);
    assert.equal(urlValida('http://ejemplo.com'), true);
    assert.equal(urlValida('javascript:alert(1)'), false);
    assert.equal(urlValida('data:image/png;base64,AAAA'), false);
    assert.equal(urlValida('https://sin-punto'), false);
    assert.equal(urlValida('https://con espacio.com/x'), false);
    assert.equal(urlValida('https://a.com/' + 'x'.repeat(500)), false);
    assert.equal(urlValida(''), false);
});

test('la lista de Firestore se limpia: sin rotos, sin repetidos y con máximo', () => {
    const l = patrocinadoresDe({
        lista: [
            { id: 'a', nombre: ' Refaccionaria Pérez ', imagenUrl: logo, enlace: 'https://perez.mx', descripcion: ' Todo para tu auto ', activo: true },
            { id: 'a', nombre: 'Repetido', imagenUrl: logo },
            { id: 'b', nombre: 'Sin logo seguro', imagenUrl: 'http://x.com/l.png' },
            { id: 'c', nombre: '', imagenUrl: logo },
            { id: 'd', nombre: 'Tacos Don Beto', imagenUrl: logo, enlace: 'javascript:alert(1)', activo: false },
            null,
            { nombre: 'Sin id', imagenUrl: logo },
        ],
    });
    assert.deepEqual(l, [
        { id: 'a', nombre: 'Refaccionaria Pérez', imagenUrl: logo, enlace: 'https://perez.mx', descripcion: 'Todo para tu auto', activo: true },
        { id: 'd', nombre: 'Tacos Don Beto', imagenUrl: logo, enlace: '', descripcion: '', activo: false },
    ]);
    assert.deepEqual(activos(l).map(p => p.id), ['a']);
    assert.deepEqual(patrocinadoresDe(null), []);
    assert.deepEqual(patrocinadoresDe({ lista: 'x' }), []);
    const muchos = Array.from({ length: 25 }, (_, i) => ({ id: 'p' + i, nombre: 'P' + i, imagenUrl: logo }));
    assert.equal(patrocinadoresDe({ lista: muchos }).length, MAX_PATROCINADORES);
});

test('errores al guardar', () => {
    assert.equal(errorPatrocinador({ nombre: '  ', imagenUrl: logo }, []), 'Escribe el nombre del patrocinador.');
    assert.equal(errorPatrocinador({ nombre: 'x'.repeat(61), imagenUrl: logo }, []), 'El nombre es muy largo (máximo 60 letras).');
    assert.equal(errorPatrocinador({ nombre: 'Pérez', imagenUrl: 'logo.png' }, []), 'Pega la dirección del logo; debe empezar con https://');
    assert.equal(errorPatrocinador({ nombre: 'Pérez', imagenUrl: logo, enlace: 'perez.mx' }, []), 'El enlace debe empezar con https:// (o déjalo vacío).');
    assert.equal(errorPatrocinador({ nombre: 'Pérez', imagenUrl: logo, enlace: '' }, []), null);
    assert.equal(errorPatrocinador({ nombre: 'Pérez', imagenUrl: logo, descripcion: 'x'.repeat(91) }, []), 'La descripción es muy larga (máximo 90 letras).');
    assert.equal(errorPatrocinador({ nombre: 'Pérez', imagenUrl: logo, descripcion: 'x'.repeat(90) }, []), null);
    const llena = Array.from({ length: MAX_PATROCINADORES }, (_, i) => ({ id: 'p' + i }));
    assert.equal(errorPatrocinador({ nombre: 'Pérez', imagenUrl: logo }, llena), 'Caben hasta 20 patrocinadores.');
    // Editar uno existente sí se puede con la lista llena
    assert.equal(errorPatrocinador({ id: 'p1', nombre: 'Pérez', imagenUrl: logo }, llena), null);
});

test('agregar, editar y mover', () => {
    let l = conPatrocinador([], { nombre: ' A ', imagenUrl: logo + ' ', enlace: '' }, 'id1');
    l = conPatrocinador(l, { nombre: 'B', imagenUrl: logo, activo: false }, 'id2');
    assert.deepEqual(l, [
        { id: 'id1', nombre: 'A', imagenUrl: logo, enlace: '', descripcion: '', activo: true },
        { id: 'id2', nombre: 'B', imagenUrl: logo, enlace: '', descripcion: '', activo: false },
    ]);
    l = conPatrocinador(l, { id: 'id1', nombre: 'A2', imagenUrl: logo, enlace: 'https://a.mx', descripcion: ' 2x1 los martes ' }, 'no-se-usa');
    assert.deepEqual(l[0], { id: 'id1', nombre: 'A2', imagenUrl: logo, enlace: 'https://a.mx', descripcion: '2x1 los martes', activo: true });
    assert.deepEqual(moverPatrocinador(l, 'id2', -1).map(p => p.id), ['id2', 'id1']);
    assert.deepEqual(moverPatrocinador(l, 'id1', -1).map(p => p.id), ['id1', 'id2']);
    assert.deepEqual(moverPatrocinador(l, 'id2', 1).map(p => p.id), ['id1', 'id2']);
    assert.deepEqual(moverPatrocinador(l, 'x', 1).map(p => p.id), ['id1', 'id2']);
});

test('la TV rota entre los activos y la web refresca cada 6 horas', () => {
    const l = [{ id: 'a', activo: true }, { id: 'b', activo: false }, { id: 'c', activo: true }];
    assert.equal(patrocinadorEnTurno(l, 0).id, 'a');
    assert.equal(patrocinadorEnTurno(l, ROTACION_MS).id, 'c');
    assert.equal(patrocinadorEnTurno(l, ROTACION_MS * 2 + 5).id, 'a');
    assert.equal(patrocinadorEnTurno([], 0), null);
    assert.equal(hayQueRefrescar(1000, 1000 + VIGENCIA_MS), false);
    assert.equal(hayQueRefrescar(1000, 1001 + VIGENCIA_MS), true);
    assert.equal(hayQueRefrescar(undefined, 5), true);
    assert.equal(hayQueRefrescar(5000, 10), true);
});
