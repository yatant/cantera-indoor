// Pruebas de public/js/admin/cobros/ocupacion-calc.js: ocupación de canchas (Cobros → Ocupación).
// Mismos casos que CanteraAndroid · OcupacionCanchasTest.kt (domain/OcupacionCanchas.kt). Si cambias uno, cambia el otro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    diasDelPeriodo, domingosDe, indiceDia, ventanaFutbol, intervaloSlot, unionMinutos, ventanaPadel, ocupacionCanchas,
} from '../public/js/admin/cobros/ocupacion-calc.js';

const esquema = { Lunes: ['18:00', '19:00'], Martes: ['20:00'] };

test('días del periodo: el mes en curso hasta hoy, los demás completos', () => {
    assert.deepEqual(diasDelPeriodo('2026-11', '2026-11-03'), ['2026-11-01', '2026-11-02', '2026-11-03']);
    assert.equal(diasDelPeriodo('2026-10', '2026-11-03').length, 31);
    assert.equal(diasDelPeriodo('2028-02', '2026-11-03').length, 29);
});

test('semanas (domingos) que tocan los días, también la que empieza el mes anterior', () => {
    assert.deepEqual(domingosDe(['2026-11-01', '2026-11-02', '2026-11-08']), ['2026-11-01', '2026-11-08']);
    assert.deepEqual(domingosDe(['2026-10-31']), ['2026-10-25']);
    assert.equal(indiceDia('2026-11-02'), 0); // lunes
    assert.equal(indiceDia('2026-11-01'), 6); // domingo
});

test('horarios: ventana del día, duración de un partido y unión de intervalos', () => {
    assert.deepEqual(ventanaFutbol('Lunes', esquema), [1080, 1190]);
    assert.equal(ventanaFutbol('Jueves', esquema), null);
    assert.deepEqual(intervaloSlot('Lunes', '18:00', esquema), [1080, 1140]);
    assert.deepEqual(intervaloSlot('Lunes', '19:00', esquema), [1140, 1190]);
    assert.deepEqual(unionMinutos([[10, 30], [20, 40], [50, 60]], [0, 55]), { dentro: 35, fuera: 5 });
    assert.deepEqual(unionMinutos([[10, 30]], null), { dentro: 0, fuera: 20 });
    assert.deepEqual(ventanaPadel({ abierto: true, abre: '08:00', cierra: '10:30' }), [480, 600]);
    assert.deepEqual(ventanaPadel({ abierto: true, abre: '22:00', cierra: '24:00' }), [1320, 1440]);
    assert.equal(ventanaPadel({ abierto: false, abre: '08:00', cierra: '22:00' }), null);
    assert.equal(ventanaPadel({ abierto: true, abre: '08:00', cierra: '08:30' }), null);
});

test('ocupación por cancha: liga, rentas, fuera de horario, pádel y total', () => {
    const r = ocupacionCanchas({
        dias: diasDelPeriodo('2026-11', '2026-11-03'), // domingo 1, lunes 2 y martes 3
        esquema,
        canchas: [{ id: 'rapido', nombre: 'Rápido' }, { id: 'f7', nombre: 'F7' }],
        jornadas: [{
            canchaId: 'rapido', domingo: '2026-11-01',
            partidos: {
                'Lunes-18:00': { local: { nombre: 'A' }, visitor: { nombre: 'B' } },
                'Lunes-19:00': { local: { nombre: 'C' }, visitor: null },
                'Martes-20:00': { local: 'D', visitor: 'E' },
            },
        }],
        rentas: [
            { canchaId: 'rapido', fecha: '2026-11-02', inicio: '19:00', minutos: 60, precioCent: 50000, estado: 'apartada' },
            { canchaId: 'rapido', fecha: '2026-11-01', inicio: '10:00', minutos: 120, precioCent: 80000, estado: 'apartada' },
            { canchaId: 'rapido', fecha: '2026-11-03', inicio: '20:00', minutos: 60, precioCent: 99999, estado: 'cancelada' },
            { canchaId: 'f7', fecha: '2026-11-03', inicio: '20:30', minutos: 30, precioCent: 20000, estado: 'apartada' },
            { canchaId: 'f7', fecha: '2026-11-10', inicio: '20:00', minutos: 60, precioCent: 99999, estado: 'apartada' },
        ],
        padel: {
            canchas: [{ id: 'negra', nombre: 'Negra' }, { id: 'azul', nombre: 'Azul' }],
            horario: {
                lunes: { abierto: true, abre: '08:00', cierra: '10:30' },
                martes: { abierto: false, abre: '08:00', cierra: '22:00' },
                domingo: { abierto: true, abre: '22:00', cierra: '24:00' },
            },
            apartados: [
                { cancha: 'negra', fecha: '2026-11-02', inicio: '08:00', minutos: 60, precioCent: 30000 },
                { cancha: 'negra', fecha: '2026-11-01', inicio: '22:00', minutos: 60, precioCent: 30000 },
                { cancha: 'azul', fecha: '2026-11-03', inicio: '09:00', minutos: 60, precioCent: 30000 },
            ],
        },
    });
    const [rapido, f7, negra, azul] = r.canchas;
    assert.deepEqual(r.canchas.map(c => [c.id, c.tipo]), [['rapido', 'futbol'], ['f7', 'futbol'], ['negra', 'padel'], ['azul', 'padel']]);

    // Rápido: lunes 110 min de horario, ocupado todo (partido 18:00 + renta 19:00, que se pasa 10 min);
    // martes 50 de 50; el domingo no hay horario y la renta cuenta como fuera de horario
    assert.equal(rapido.horarioMin, 160);
    assert.equal(rapido.ligaMin, 110);
    assert.equal(rapido.rentaMin, 180);
    assert.equal(rapido.ocupadoMin, 160);
    assert.equal(rapido.fueraMin, 130);
    assert.equal(rapido.pct, 100);
    assert.equal(rapido.ingresosCent, 130000);
    assert.equal(rapido.rentaHoraCent, 43333);
    assert.deepEqual(rapido.dias[0], { horarioMin: 110, ocupadoMin: 110, pct: 100 });
    assert.deepEqual(rapido.dias[1], { horarioMin: 50, ocupadoMin: 50, pct: 100 });
    assert.deepEqual(rapido.dias[6], { horarioMin: 0, ocupadoMin: 0, pct: null });

    // F7: sin jornada; la renta del martes entra 20 min en el horario
    assert.equal(f7.horarioMin, 160);
    assert.equal(f7.ligaMin, 0);
    assert.equal(f7.ocupadoMin, 20);
    assert.equal(f7.fueraMin, 10);
    assert.equal(f7.pct, 13);
    assert.equal(f7.ingresosCent, 20000);
    assert.equal(f7.rentaHoraCent, 40000);

    // Pádel: lunes 2 horas (10:30 se redondea a 10:00), martes cerrado, domingo 22–24
    assert.equal(negra.horarioMin, 240);
    assert.equal(negra.ocupadoMin, 120);
    assert.equal(negra.pct, 50);
    assert.equal(negra.ingresosCent, 60000);
    assert.equal(negra.rentaHoraCent, 30000);
    assert.equal(azul.horarioMin, 240);
    assert.equal(azul.ocupadoMin, 0);
    assert.equal(azul.fueraMin, 60);
    assert.equal(azul.pct, 0);
    assert.equal(azul.ingresosCent, 30000);

    assert.deepEqual(r.total, { horarioMin: 800, ocupadoMin: 300, ingresosCent: 240000, pct: 38 });
});

test('sin datos: horario completo y nada ocupado', () => {
    const r = ocupacionCanchas({ dias: ['2026-11-02'], esquema, canchas: [{ id: 'rapido', nombre: 'Rápido' }] });
    assert.equal(r.canchas[0].pct, 0);
    assert.equal(r.canchas[0].rentaHoraCent, null);
    assert.deepEqual(r.total, { horarioMin: 110, ocupadoMin: 0, ingresosCent: 0, pct: 0 });
    assert.deepEqual(ocupacionCanchas({ dias: [], esquema }).total, { horarioMin: 0, ocupadoMin: 0, ingresosCent: 0, pct: null });
});
