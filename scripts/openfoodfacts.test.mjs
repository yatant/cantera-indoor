// Open Food Facts en el panel web (public/js/admin/tienda/openfoodfacts.js). Mismos casos que
// OpenFoodFactsTest.kt de la app, para que web y app llenen el catálogo igual.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsear, sugerirNombre, categoriaDe, codigoValido, MAX_NOMBRE } from '../public/js/admin/tienda/openfoodfacts.js';

test('refresco encontrado', () => {
    const p = parsear({
        code: '75007614', status: 1,
        product: {
            brands: 'Coca-Cola', categories_tags: ['en:beverages', 'en:sodas'], product_name: 'Coca cola', product_name_es: 'Coca cola',
            quantity: '600ml', image_front_url: 'https://images.openfoodfacts.org/images/products/750/076/14/front_es.4.400.jpg',
        },
    });
    assert.deepEqual(p, {
        nombre: 'Coca cola 600ml', categoria: 'Bebidas',
        imagenUrl: 'https://images.openfoodfacts.org/images/products/750/076/14/front_es.4.400.jpg',
    });
});

test('marca al inicio si el nombre no la trae', () => {
    const p = parsear({ status: 1, product: { brands: 'Bimbo', categories_tags: ['en:breads'], image_url: 'https://img/x.jpg', product_name: 'Pan blanco', quantity: '620g' } });
    assert.deepEqual(p, { nombre: 'Bimbo Pan blanco 620g', categoria: null, imagenUrl: 'https://img/x.jpg' });
});

test('varias marcas usa la primera', () => {
    assert.equal(sugerirNombre('Botana Sabritas Cheetos Xtra', 'Cheetos,Sabritas', '240 g'), 'Botana Sabritas Cheetos Xtra 240 g');
});

test('no encontrado o sin nombre', () => {
    assert.equal(parsear({ code: '7500478014286', status: 0, status_verbose: 'product not found' }), null);
    assert.equal(parsear({ status: 1, product: { brands: 'Coca-Cola', quantity: '600ml' } }), null);
});

test('imagen solo https', () => {
    assert.equal(parsear({ status: 1, product: { product_name: 'Agua', image_url: 'http://img/x.jpg' } }).imagenUrl, '');
});

test('marca y contenido sin importar espacios ni guiones', () => {
    assert.equal(sugerirNombre('Coca cola', 'Coca-Cola', '600ml'), 'Coca cola 600ml');
    assert.equal(sugerirNombre('Agua 600 ml', 'Ciel', '600ml'), 'Ciel Agua 600 ml');
});

test('nombre recortado al máximo', () => {
    assert.equal(sugerirNombre('x'.repeat(120), '', '').length, MAX_NOMBRE);
});

test('categorías', () => {
    assert.equal(categoriaDe(['en:snacks', 'en:salty-snacks']), 'Botanas');
    assert.equal(categoriaDe(['en:sweet-snacks', 'en:candies']), 'Dulces');
    assert.equal(categoriaDe(['en:plant-based-foods-and-beverages']), null);
});

test('códigos', () => {
    assert.ok(codigoValido('75007614'));
    assert.ok(codigoValido('7501055300075'));
    assert.ok(!codigoValido('12345'));
    assert.ok(!codigoValido('75010553000AB'));
});
