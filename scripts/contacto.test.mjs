// Pruebas de public/js/public-index/contacto.js: WhatsApp del negocio en la web pública.
// Mismos casos que CanteraAndroid · ContactoTest.kt (data/Contacto.kt). Si cambias uno, cambia el otro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    limpiarTelefono, errorTelefono, contactoDe, telefonoBonito, enlaceWhatsApp, contactoVencido, VIGENCIA_CONTACTO_MS,
} from '../public/js/public-index/contacto.js';

test('el teléfono se limpia a 10 dígitos, escrito como sea', () => {
    assert.equal(limpiarTelefono('627 123 4567'), '6271234567');
    assert.equal(limpiarTelefono('(627) 123-45-67'), '6271234567');
    assert.equal(limpiarTelefono('+52 627 123 4567'), '6271234567');
    assert.equal(limpiarTelefono('+52 1 627 123 4567'), '6271234567');
    assert.equal(limpiarTelefono('123 4567'), '');
    assert.equal(limpiarTelefono('62712345678'), '');
    assert.equal(limpiarTelefono(''), '');
    assert.equal(limpiarTelefono(null), '');
});

test('vacío se vale (quita el WhatsApp); mal escrito no', () => {
    assert.equal(errorTelefono(''), null);
    assert.equal(errorTelefono('   '), null);
    assert.equal(errorTelefono('627 123 4567'), null);
    assert.match(errorTelefono('12345'), /10 dígitos/);
});

test('de Firestore solo pasan 10 dígitos', () => {
    assert.deepEqual(contactoDe({ whatsapp: '6271234567' }), { whatsapp: '6271234567' });
    assert.deepEqual(contactoDe({ whatsapp: '627 123 4567' }), { whatsapp: '' });
    assert.deepEqual(contactoDe({ whatsapp: 6271234567 }), { whatsapp: '' });
    assert.deepEqual(contactoDe(null), { whatsapp: '' });
});

test('formato bonito y enlace de WhatsApp con mensaje', () => {
    assert.equal(telefonoBonito('6271234567'), '627 123 4567');
    assert.equal(telefonoBonito(''), '');
    assert.equal(enlaceWhatsApp('6271234567'), 'https://wa.me/526271234567');
    assert.equal(enlaceWhatsApp('6271234567', 'Hola, ¿hay cancha?'), 'https://wa.me/526271234567?text=Hola%2C%20%C2%BFhay%20cancha%3F');
    assert.equal(enlaceWhatsApp('', 'Hola'), '');
});

test('lo guardado en el navegador vence a las 6 horas', () => {
    assert.equal(contactoVencido(1000, 1000 + VIGENCIA_CONTACTO_MS), false);
    assert.equal(contactoVencido(1000, 1001 + VIGENCIA_CONTACTO_MS), true);
    assert.equal(contactoVencido(5000, 1000), true, 'reloj hacia atrás');
    assert.equal(contactoVencido(undefined, 1000), true);
});
