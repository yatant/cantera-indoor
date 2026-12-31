// Error junto a su campo: comun/campos.js ↔ domain/CamposError.kt (mismos casos en CamposErrorTest.kt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { campoDeError, fijarError, limpiarCampo } from '../public/js/admin/comun/campos.js';

const TODOS = ['nombre', 'email', 'actual', 'password', 'confirmacion', 'pin', 'precio', 'costo', 'stock', 'stockMinimo',
    'codigo', 'imagenUrl', 'cantidad', 'proveedor', 'dia', 'vence', 'monto', 'rfc', 'diasCredito', 'sueldo', 'descripcion'];

const CASOS = [
    ['Escribe el nombre.', 'nombre'],
    ['Escribe tu nombre.', 'nombre'],
    ['Escribe el nombre del producto.', 'nombre'],
    ['Escribe el nombre del proveedor.', 'nombre'],
    ['Escribe el nombre del punto de venta.', 'nombre'],
    ['Escribe el nombre de la categoría.', 'nombre'],
    ['El nombre es muy largo (máximo 40 letras).', 'nombre'],
    ['Ya hay un punto de venta con ese nombre.', 'nombre'],
    ['Esa categoría ya está en el catálogo.', 'nombre'],
    ['Escribe un correo válido.', 'email'],
    ['Ya hay un usuario con ese correo.', 'email'],
    ['Ese correo ya tiene una cuenta.', 'email'],
    ['Escribe tu contraseña actual.', 'actual'],
    ['La contraseña actual no es correcta.', 'actual'],
    ['La contraseña debe tener al menos 6 caracteres.', 'password'],
    ['La contraseña es muy débil.', 'password'],
    ['Las contraseñas no coinciden.', 'confirmacion'],
    ['Los PIN no coinciden.', 'confirmacion'],
    ['El PIN debe tener de 4 a 6 números.', 'pin'],
    ['Elige un PIN menos obvio (no 1234 ni 0000).', 'pin'],
    ['Escribe el PIN.', 'pin'],
    ['PIN incorrecto. Te quedan 2 intentos.', 'pin'],
    ['Escribe un precio válido (por ejemplo 25 o 25.50).', 'precio'],
    ['El costo no es válido.', 'costo'],
    ['El stock inicial debe ser un número entero.', 'stock'],
    ['El stock mínimo debe ser un número entero.', 'stockMinimo'],
    ['Ya hay otro producto con ese código de barras.', 'codigo'],
    ['La foto debe ser un enlace que empiece con https://', 'imagenUrl'],
    ['Escribe una cantidad entera.', 'cantidad'],
    ['Escribe cuántas piezas pasan (un número entero).', 'cantidad'],
    ['En Barra cancha solo hay 3 piezas.', 'cantidad'],
    ['En el origen solo hay 1 pieza.', 'cantidad'],
    ['Elige el proveedor.', 'proveedor'],
    ['Elige una fecha que no sea futura.', 'dia'],
    ['La fecha de pago no puede ser antes de la compra.', 'vence'],
    ['Escribe el monto.', 'monto'],
    ['El abono es mayor que lo que se debe.', 'monto'],
    ['El RFC no tiene el formato correcto (12 o 13 caracteres).', 'rfc'],
    ['Los días de crédito deben ser un número entero entre 0 y 365.', 'diasCredito'],
    ['El sueldo no es válido.', 'sueldo'],
    ['Escribe en qué se gastó.', 'descripcion'],
    // Al pie: chips, renglones, reglas de la lista y errores del servidor
    ['Elige quién autoriza.', ''],
    ['Demasiados intentos. Espera 30 s.', ''],
    ['Agrega al menos un producto.', ''],
    ['Revisa el costo de cada producto.', ''],
    ['Elige de qué caja (turno abierto) salió el dinero.', ''],
    ['Debe quedar al menos un punto de venta activo.', ''],
    ['No se puede quitar: hay productos con esa categoría.', ''],
    ['Elige de qué punto sale y a cuál entra.', ''],
    ['Sin conexión. Intenta de nuevo.', ''],
    ['', ''],
];

test('cada mensaje va a su campo (o al pie)', () => {
    for (const [msg, campo] of CASOS) assert.equal(campoDeError(msg, TODOS), campo, msg);
});

test('si el formulario no tiene ese campo, el error se queda al pie', () => {
    assert.equal(campoDeError('Escribe el monto.', ['nombre']), '');
    assert.equal(campoDeError('Escribe el nombre.', ['nombre']), 'nombre');
    assert.equal(campoDeError(null, TODOS), '');
});

test('fijarError y limpiarCampo', () => {
    const d = { error: '', campo: '' };
    fijarError(d, 'Escribe el PIN.', ['pin']);
    assert.deepEqual(d, { error: 'Escribe el PIN.', campo: 'pin' });
    limpiarCampo(d, 'confirmacion');
    assert.equal(d.error, 'Escribe el PIN.');
    limpiarCampo(d, 'pin');
    assert.deepEqual(d, { error: '', campo: '' });
    fijarError(d, 'Sin conexión.', ['pin']);
    assert.deepEqual(d, { error: 'Sin conexión.', campo: '' });
    limpiarCampo(d, 'pin');
    assert.equal(d.error, 'Sin conexión.');
});

test('errores de la compra van a su campo (mismos casos en CamposErrorTest.kt)', () => {
    const C = ['proveedor', 'dia', 'productos', 'vence', 'turno', 'pago'];
    const casos = [
        ['Agrega al menos un producto.', 'productos'],
        ['Cada producto necesita una cantidad entera mayor que cero.', 'productos'],
        ['Revisa el costo de cada producto.', 'productos'],
        ['Hay un producto repetido; junta las piezas en un solo renglón.', 'productos'],
        ['La compra no puede ser de $0.', 'productos'],
        ['Elige de qué caja (turno abierto) salió el dinero.', 'turno'],
        ['Elige cómo se pagó.', 'pago'],
        ['Elige el proveedor.', 'proveedor'],
        ['La fecha de pago no puede ser antes de la compra.', 'vence'],
        ['Sin conexión. Intenta de nuevo.', ''],
    ];
    for (const [m, c] of casos) assert.equal(campoDeError(m, C), c, m);
});

test('Cuenta (WhatsApp y patrocinadores), rentas y pádel (mismos casos en CamposErrorTest.kt)', () => {
    const C = ['telefono', 'nombre', 'imagenUrl', 'enlace', 'descripcion', 'cliente', 'inicio', 'minutos', 'fecha', 'precio', 'precios', 'horario'];
    const casos = [
        ['Escribe el número a 10 dígitos, por ejemplo 627 123 4567.', 'telefono'],
        ['Escribe el nombre del patrocinador.', 'nombre'],
        ['El nombre es muy largo (máximo 40 letras).', 'nombre'],
        ['Pega la dirección del logo; debe empezar con https://', 'imagenUrl'],
        ['El enlace debe empezar con https:// (o déjalo vacío).', 'enlace'],
        ['La descripción es muy larga (máximo 90 letras).', 'descripcion'],
        ['Caben hasta 12 patrocinadores.', ''],
        ['Escribe a nombre de quién es la renta.', 'cliente'],
        ['Escribe la hora como 18:00.', 'inicio'],
        ['La renta debe durar entre 30 minutos y 6 horas.', 'minutos'],
        ['El precio no es válido.', 'precio'],
        ['Choca con Liga 19:00–20:00.', ''],
        ['La fecha ya pasó.', 'fecha'],
        ['El precio de Fútbol rápido no es válido.', 'precios'],
        ['Lunes: escribe las horas como 08:00.', 'horario'],
        ['Sábado: cierra al menos 1 hora después de abrir.', 'horario'],
        ['Sin conexión. Intenta de nuevo.', ''],
    ];
    for (const [m, c] of casos) assert.equal(campoDeError(m, C), c, m);
});

test('promociones y descuento de la caja', () => {
    const C = ['nombre', 'lleva', 'paga', 'porcentaje', 'valor', 'pin'];
    const casos = [
        ['El porcentaje va de 1 a 100.', 'porcentaje'],
        ['Las piezas que lleva van de 2 a 20.', 'lleva'],
        ['Las piezas que paga deben ser menos que las que lleva.', 'paga'],
        ['El descuento va de 1 a 99 %.', 'valor'],
        ['Escribe de cuánto es el descuento.', 'valor'],
        ['El descuento es muy chico para este ticket.', 'valor'],
        ['El descuento debe ser menor que el total. Para no cobrar nada usa Cortesía.', 'valor'],
        ['Elige la categoría.', ''],
    ];
    for (const [m, c] of casos) assert.equal(campoDeError(m, C), c, m);
});
