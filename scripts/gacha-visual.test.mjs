// Reglas puras de lo visual del juego gacha (public/js/juego/gacha/efectos.js): apertura de sobres,
// marcos, partículas, posiciones, transiciones, cuenta regresiva, tiendas, garantía, potencia, confeti y tips.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    mejorRareza, esEspecial, temblorDe, pararEn, ordenarResumen, conteoRarezas, totalFragmentos,
    marcoDe, particulasDe, tieneHolo, posicionDe, mejorPorPoder, direccionPantalla, direccionSeccion,
    cuentaAtras, etiquetasTienda, segmentosProbabilidad, medidorGarantia, tonoPotencia, coloresConfeti, tipDe, TIPS,
} from '../public/js/juego/gacha/efectos.js';

const c = (id, rareza, cantidad = 5, veces) => ({ id, rareza, cantidad, ...(veces ? { veces } : {}) });

test('el sobre brilla del color de la mejor carta; sin cartas, normal', () => {
    assert.equal(mejorRareza([c('a', 'normal'), c('b', 'epico'), c('c', 'normal')]), 'epico');
    assert.equal(mejorRareza([c('a', 'leyenda'), c('b', 'mvp')]), 'mvp');
    assert.equal(mejorRareza([]), 'normal');
});

test('solo leyenda y MVP tienen revelación a pantalla completa y ahí se detiene «Saltar»', () => {
    assert.equal(esEspecial('normal'), false);
    assert.equal(esEspecial('epico'), false);
    assert.equal(esEspecial('leyenda'), true);
    assert.equal(esEspecial('mvp'), true);
    assert.deepEqual(pararEn([c('a', 'normal'), c('b', 'leyenda'), c('c', 'epico'), c('d', 'mvp')]), [1, 3]);
});

test('el temblor crece con la rareza', () => {
    assert.deepEqual(['normal', 'epico', 'leyenda', 'mvp'].map(temblorDe), [0, 1, 2, 3]);
    assert.equal(temblorDe('otra'), 0);
});

test('el resumen va de más rara a menos y, empatadas, más fragmentos primero', () => {
    const r = ordenarResumen([c('a', 'normal', 5), c('b', 'leyenda', 20), c('c', 'epico', 10), c('d', 'normal', 15), c('e', 'epico', 10)]);
    assert.deepEqual(r.map(x => x.id), ['b', 'c', 'e', 'd', 'a']);
    assert.equal(r[0].i, 1, 'recuerda su lugar original');
});

test('conteo de rarezas cuenta las repetidas del ×100 y suma los fragmentos', () => {
    const cartas = [c('a', 'normal', 15, 3), c('b', 'epico', 10), c('c', 'leyenda', 20)];
    assert.deepEqual(conteoRarezas(cartas), { normal: 3, epico: 1, leyenda: 1, mvp: 0 });
    assert.equal(totalFragmentos(cartas), 45);
});

test('marcos y partículas por categoría', () => {
    assert.deepEqual(['C', 'B', 'A', 'S', 'SR', 'SSR', 'UR', 'SP', 'SS', 'SSS'].map(marcoDe),
        ['bronce', 'bronce', 'plata', 'plata', 'oro', 'oro', 'rubi', 'rubi', 'prisma', 'prisma']);
    assert.equal(marcoDe(undefined), 'bronce');
    assert.equal(particulasDe('S'), null);
    assert.equal(particulasDe('SSR'), 'chispas');
    assert.equal(particulasDe('SS'), 'llamas');
    assert.equal(particulasDe('SSS'), 'estrellas');
    assert.equal(tieneHolo('SR'), false);
    assert.equal(tieneHolo('SSR'), true);
    assert.equal(tieneHolo('SSS'), true);
});

test('la posición sale del estilo y el portero siempre es portero', () => {
    assert.equal(posicionDe('goleador'), 'delantero');
    assert.equal(posicionDe('muralla'), 'defensa');
    assert.equal(posicionDe('tecnico'), 'medio');
    assert.equal(posicionDe('porteria'), 'portero');
    assert.equal(posicionDe('goleador', true), 'portero');
    assert.equal(posicionDe('desconocido'), 'medio');
});

test('el jugador estrella del home es el de más poder', () => {
    assert.equal(mejorPorPoder([{ id: 'a', poder: 10 }, { id: 'b', poder: 30 }, { id: 'c', poder: 20 }]).id, 'b');
    assert.equal(mejorPorPoder([]), null);
});

test('transiciones: entrar desliza adelante y regresar atrás; fuera del gacha no hay', () => {
    assert.equal(direccionPantalla('gacha-menu', 'gacha-seccion'), 'adelante');
    assert.equal(direccionPantalla('gacha-seccion', 'gacha-menu'), 'atras');
    assert.equal(direccionPantalla('gacha-menu', 'gacha-menu'), null);
    assert.equal(direccionPantalla('inicio', 'gacha-menu'), null);
    assert.equal(direccionPantalla(null, 'gacha-menu'), null);
    assert.equal(direccionSeccion('equipo', 'sobres'), 'adelante');
    assert.equal(direccionSeccion('misiones', 'sobres'), 'atras');
    assert.equal(direccionSeccion('equipo', 'jugador'), 'adelante', 'la ficha va adelante');
    assert.equal(direccionSeccion('jugador', 'equipo'), 'atras');
    assert.equal(direccionSeccion('sobres', 'sobres'), null);
});

test('cuenta regresiva: se vacía y es urgente en la última hora', () => {
    const h = 3600000;
    assert.deepEqual(cuentaAtras(0, 10 * h, 5 * h), { queda: 0.5, urgente: false, terminado: false });
    assert.equal(cuentaAtras(0, 10 * h, 9.5 * h).urgente, true);
    assert.deepEqual(cuentaAtras(0, 10 * h, 11 * h), { queda: 0, urgente: false, terminado: true });
});

test('tienda: «mejor valor» al que da más por precio y «favorito» al más comprado', () => {
    const arts = [
        { id: 'm1', precio: 100, da: { monedas: 1000 } },
        { id: 'm2', precio: 300, da: { monedas: 4000 } },
        { id: 'f', precio: 50, da: { fragmentos: 5, de: 'evento' } },
        { id: 'a', precio: 80, da: { alma: 1 } },
    ];
    assert.deepEqual(etiquetasTienda(arts, { f: 2, m2: 5 }), { m2: 'mejor', f: 'favorito' });
    // Empate en valor: nadie es «mejor»
    assert.deepEqual(etiquetasTienda([{ id: 'x', precio: 10, da: { monedas: 100 } }, { id: 'y', precio: 20, da: { monedas: 200 } }]), {});
    assert.deepEqual(etiquetasTienda([]), {});
});

test('barra de probabilidades: la leyenda se ve aunque sea 1.5 % y todo suma 100', () => {
    const s = segmentosProbabilidad({ normal: 86.5, epico: 12, leyenda: 1.5 });
    assert.deepEqual(s.map(x => x.rareza), ['normal', 'epico', 'leyenda']);
    assert.equal(s[2].ancho, 6);
    assert.ok(Math.abs(s.reduce((t, x) => t + x.ancho, 0) - 100) < 0.5);
    assert.ok(s[0].ancho > s[1].ancho);
});

test('medidor de la garantía en 10 casillas, «cerca» con 10 o menos', () => {
    assert.deepEqual(medidorGarantia(0, 60), { falta: 60, pct: 0, llenas: 0, cerca: false });
    assert.deepEqual(medidorGarantia(30, 60), { falta: 30, pct: 50, llenas: 5, cerca: false });
    assert.equal(medidorGarantia(52, 60).cerca, true);
    assert.equal(medidorGarantia(99, 60).llenas, 10);
});

test('color de la potencia del tiro', () => {
    assert.equal(tonoPotencia(40), 'gris');
    assert.equal(tonoPotencia(60), 'blanco');
    assert.equal(tonoPotencia(90), 'naranja');
    assert.equal(tonoPotencia(120), 'oro');
    assert.equal(tonoPotencia(40, { critico: true }), 'oro');
    assert.equal(tonoPotencia(40, { superTiro: true }), 'oro');
});

test('confeti con los colores del uniforme, sin repetir y solo colores válidos', () => {
    const u = { camisa: '#D22A2D', franja: '#ffffff', numero: '#ffffff', medias: 'rojo' };
    assert.deepEqual(coloresConfeti(u), ['#d22a2d', '#ffffff', '#facc15']);
    assert.deepEqual(coloresConfeti(null), ['#facc15', '#ffffff']);
});

test('los tips dan la vuelta con cualquier número', () => {
    assert.equal(tipDe(0), TIPS[0]);
    assert.equal(tipDe(TIPS.length), TIPS[0]);
    assert.equal(tipDe(-1), TIPS[TIPS.length - 1]);
    assert.equal(tipDe(2.7), TIPS[2]);
});
