// Mensajes de recordatorio (public/js/admin/comun/recordatorios.js). Mismos casos que RecordatoriosTest.kt de la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fechaLarga, nombreMesCorto, pesos, mensajeRenta, mensajeEscuela } from '../public/js/admin/comun/recordatorios.js';

test('fecha larga y meses en español sin depender del idioma', () => {
    assert.equal(fechaLarga('2026-12-21'), 'lunes 21 de diciembre');
    assert.equal(fechaLarga('2026-11-01'), 'domingo 1 de noviembre');
    assert.equal(nombreMesCorto('2026-10', 2026), 'octubre');
    assert.equal(nombreMesCorto('2025-12', 2026), 'diciembre 2025');
});

test('pesos con comas y centavos solo si hay', () => {
    assert.equal(pesos(125000), '$1,250');
    assert.equal(pesos(125050), '$1,250.50');
    assert.equal(pesos(0), '$0');
    assert.equal(pesos(100000000), '$1,000,000');
});

test('recordatorio de renta: saldo, anticipo y pagada', () => {
    const base = { cliente: 'Juan Pérez', canchaNombre: 'Fútbol 7 vs 7', fecha: '2026-12-21', inicio: '18:00', fin: '19:00', precioCent: 80000 };
    assert.equal(mensajeRenta({ ...base, pagadoCent: 0 }),
        'Hola Juan, te recordamos tu renta en La Cantera Indoor: Fútbol 7 vs 7, lunes 21 de diciembre de 18:00 a 19:00. El total es $800. ¡Te esperamos!');
    assert.equal(mensajeRenta({ ...base, pagadoCent: 30000 }),
        'Hola Juan, te recordamos tu renta en La Cantera Indoor: Fútbol 7 vs 7, lunes 21 de diciembre de 18:00 a 19:00. Llevas $300 pagados; quedan $500. ¡Te esperamos!');
    assert.equal(mensajeRenta({ ...base, pagadoCent: 90000 }),
        'Hola Juan, te recordamos tu renta en La Cantera Indoor: Fútbol 7 vs 7, lunes 21 de diciembre de 18:00 a 19:00. Ya está pagada. ¡Te esperamos!');
    assert.equal(mensajeRenta({ ...base, cliente: '  ', precioCent: 0, pagadoCent: 0 }),
        'Hola, te recordamos tu renta en La Cantera Indoor: Fútbol 7 vs 7, lunes 21 de diciembre de 18:00 a 19:00. ¡Te esperamos!');
});

test('recordatorio de la escuelita: meses que debe y total', () => {
    assert.equal(mensajeEscuela({ alumno: 'Leo', tutor: 'Ana López', debe: [], cuotaCent: 50000, anio: 2026 }),
        'Hola Ana, le escribimos de la escuelita de La Cantera sobre Leo.');
    assert.equal(mensajeEscuela({ alumno: 'Leo', tutor: 'Ana López', debe: ['2026-11'], cuotaCent: 50000, anio: 2026 }),
        'Hola Ana, le escribimos de la escuelita de La Cantera sobre Leo: tiene pendiente el mes de noviembre ($500 en total). Si ya pagó, por favor ignore este mensaje. ¡Gracias!');
    assert.equal(mensajeEscuela({ alumno: 'Leo', tutor: '', debe: ['2026-11', '2025-12', '2026-10'], cuotaCent: 0, anio: 2026 }),
        'Hola, le escribimos de la escuelita de La Cantera sobre Leo: tiene pendiente 3 meses: diciembre 2025, octubre y noviembre. Si ya pagó, por favor ignore este mensaje. ¡Gracias!');
});
