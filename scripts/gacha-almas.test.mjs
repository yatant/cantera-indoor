// Almas de leyenda del gacha (public/js/juego/gacha/almas.js): catálogo, fusión 1★→7★, mejora 1→100,
// repetidas, 4 espacios por jugador, tienda y evento en diamantes, migración y revisión del sync.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    LISTA_ALMAS_LEYENDA, ALMAS_LEYENDA, efectosAlma, agregarAlma, misAlmas, fusionarAlmas, motivoFusion, convertirAlmas, motivoConvertir,
    mejorarAlma, motivoMejoraAlma, costoMejoraAlma, equiparAlmaLeyenda, motivoEquipar, bonosAlmas, eventoAlmas, articulosAlmas, comprarAlma,
    motivoCompraAlma, ARTICULO_ELEGIDA, PRECIOS_ALMA, LIMITES_EVENTO_ALMA, FRAGMENTOS_CONVERTIR, migrarAlmasViejas, motivoAlmasSync, ESPACIOS_ALMA,
} from '../public/js/juego/gacha/almas.js';

const T = Date.UTC(2026, 11, 8, 12);
const cuenta = (extra = {}) => ({
    recursos: { diamantes: 200000, monedas: 1000000, fragmentosAlma: 0 },
    jugadores: { a: { almas: [null, null, null, null] }, b: { almas: [null, null, null, null] } }, almas: {}, ...extra,
});

test('hay 50 almas distintas, cada una con nombre de leyenda, icono y su poder', () => {
    assert.equal(LISTA_ALMAS_LEYENDA.length, 50);
    assert.equal(new Set(LISTA_ALMAS_LEYENDA.map(id => ALMAS_LEYENDA[id].nombre)).size, 50);
    for (const id of LISTA_ALMAS_LEYENDA) {
        const a = ALMAS_LEYENDA[id];
        assert.ok(a.nombre.startsWith('Alma de ') && a.icono.startsWith('fa-') && Object.keys(a.efectos).length >= 2, id);
    }
    assert.equal(new Set(LISTA_ALMAS_LEYENDA.map(id => JSON.stringify(ALMAS_LEYENDA[id].efectos))).size > 30, true, 'poderes variados');
});

test('los efectos crecen con las estrellas y la mejora 100 los duplica', () => {
    const t = (e, m) => efectosAlma('pele', e, m).tiro;
    for (let e = 1; e < 7; e++) assert.ok(t(e + 1, 1) > t(e, 1));
    assert.ok(Math.abs(t(3, 100) - 2 * t(3, 1)) < 1e-3);
    assert.ok(t(1, 50) > t(1, 1) && t(1, 50) < t(1, 100));
});

test('la repetida es copia: dos iguales se fusionan en una estrella más hasta 7★', () => {
    let u = agregarAlma(cuenta(), 'messi', 1, 2);
    assert.equal(misAlmas(u).length, 1, 'solo una por alma y estrellas');
    assert.equal(misAlmas(u)[0].copias, 2);
    u = fusionarAlmas(u, 'messi', 1);
    assert.deepEqual(Object.keys(u.almas.messi), ['2']);
    assert.match(motivoFusion(u, 'messi', 2), /2 iguales/);
    // 64 de 1★ hacen una 7★
    let v = agregarAlma(cuenta(), 'pele', 1, 64);
    for (let e = 1; e < 7; e++) while ((v.almas.pele?.[e]?.copias || 0) >= 2) v = fusionarAlmas(v, 'pele', e);
    assert.deepEqual(Object.keys(v.almas.pele), ['7']);
    assert.equal(v.almas.pele[7].copias, 1);
    assert.match(motivoFusion(v, 'pele', 7), /máximo/);
});

test('puedes tener la misma alma con distintas estrellas', () => {
    const u = agregarAlma(agregarAlma(cuenta(), 'zico', 1), 'zico', 3);
    assert.deepEqual(misAlmas(u).map(a => a.estrellas), [3, 1]);
});

test('la fusión conserva la mejora y el lugar en el jugador cuando se queda sin la anterior', () => {
    let u = agregarAlma(cuenta(), 'xavi', 1, 2);
    u = { ...u, almas: { xavi: { 1: { mejora: 40, copias: 2 } } } };
    u = equiparAlmaLeyenda(u, 'a', 2, 'xavi:1');
    u = fusionarAlmas(u, 'xavi', 1);
    assert.equal(u.almas.xavi[2].mejora, 40);
    assert.equal(u.jugadores.a.almas[2], 'xavi:2');
});

test('solo las repetidas se vuelven fragmentos de alma', () => {
    let u = agregarAlma(cuenta(), 'kaka', 2, 1);
    assert.match(motivoConvertir(u, 'kaka', 2), /repetidas/);
    u = agregarAlma(u, 'kaka', 2, 2);
    u = convertirAlmas(u, 'kaka', 2, 2);
    assert.equal(u.almas.kaka[2].copias, 1);
    assert.equal(u.recursos.fragmentosAlma, 2 * FRAGMENTOS_CONVERTIR[1]);
});

test('la mejora sube de 1 a 100 con fragmentos de alma y monedas', () => {
    let u = agregarAlma(cuenta(), 'henry', 1);
    assert.match(motivoMejoraAlma(u, 'henry', 1), /fragmentos/);
    u = { ...u, recursos: { ...u.recursos, fragmentosAlma: 100000 } };
    const c = costoMejoraAlma(1);
    u = mejorarAlma(u, 'henry', 1);
    assert.equal(u.almas.henry[1].mejora, 2);
    assert.equal(u.recursos.fragmentosAlma, 100000 - c.fragmentos);
    for (let i = 0; i < 200; i++) u = mejorarAlma(u, 'henry', 1);
    assert.equal(u.almas.henry[1].mejora, 100);
    assert.match(motivoMejoraAlma(u, 'henry', 1), /100/);
});

test('4 espacios por jugador: un alma en un solo jugador y sin repetir alma en el mismo jugador', () => {
    let u = agregarAlma(agregarAlma(agregarAlma(cuenta(), 'pele', 1), 'pele', 2), 'messi', 1);
    assert.equal(ESPACIOS_ALMA, 4);
    u = equiparAlmaLeyenda(u, 'a', 0, 'pele:1');
    assert.match(motivoEquipar(u, 'b', 0, 'pele:1'), /otro jugador/);
    assert.match(motivoEquipar(u, 'a', 1, 'pele:2'), /Ya lleva/);
    assert.equal(motivoEquipar(u, 'b', 0, 'pele:2'), '', 'otra estrella sí puede ir en otro jugador');
    assert.match(motivoEquipar(u, 'a', 4, 'messi:1'), /inválido/);
    u = equiparAlmaLeyenda(u, 'a', 3, 'messi:1');
    const b = bonosAlmas(u, 'a');
    assert.ok(b.mult.tiro > 0 && b.mult.control > 0 && b.combate.critico > 0 && b.combate.precision > 0);
    assert.deepEqual(bonosAlmas(u, 'b'), { mult: {}, combate: {}, estamina: 0 });
});

test('tienda: una 7★ desde 1★ al azar pide unos 100,000 diamantes; en el evento la 5★ sale en 10,000', () => {
    assert.ok(64 * PRECIOS_ALMA.azar >= 90000 && 64 * PRECIOS_ALMA.azar <= 110000);
    assert.equal(PRECIOS_ALMA.eventoCinco, 10000);
    const arts = articulosAlmas(T), ev = eventoAlmas(T);
    assert.equal(ev.destacadas.length, 2);
    assert.notEqual(ev.destacadas[0], ev.destacadas[1]);
    assert.notDeepEqual(eventoAlmas(T + 7 * 86400000).destacadas, ev.destacadas, 'cambia cada semana');
    const cinco = arts.find(a => a.id === `ev5-${ev.destacadas[0]}`);
    let u = cuenta();
    for (let i = 0; i < LIMITES_EVENTO_ALMA.cinco; i++) u = comprarAlma(u, cinco, T).usuario;
    assert.equal(u.almas[ev.destacadas[0]][5].copias, LIMITES_EVENTO_ALMA.cinco);
    assert.equal(u.recursos.diamantes, 200000 - LIMITES_EVENTO_ALMA.cinco * 10000);
    assert.match(motivoCompraAlma(u, cinco, T), /máximo/);
    assert.equal(motivoCompraAlma(u, cinco, ev.fin + 1000), '', 'se reinicia con el evento nuevo');
    // al azar, elegida y fragmentos
    const azar = comprarAlma(cuenta(), arts.find(a => a.id === 'azar'), T, { azar: () => 0 });
    assert.equal(azar.recibio.alma, LISTA_ALMAS_LEYENDA[0]);
    const eleg = comprarAlma(cuenta(), ARTICULO_ELEGIDA, T, { elegida: 'baggio' });
    assert.equal(eleg.usuario.almas.baggio[1].copias, 1);
    assert.equal(eleg.usuario.recursos.diamantes, 200000 - PRECIOS_ALMA.elegida);
    assert.equal(comprarAlma(cuenta({ recursos: { diamantes: 10 } }), cinco, T), null);
});

test('las almas viejas sin nombre se vuelven fragmentos y quedan 4 espacios', () => {
    const v = migrarAlmasViejas({ recursos: {}, inventario: { almas: { alma_critico: 2 } }, jugadores: { a: { almas: ['alma_ataque', null, null] } } });
    assert.equal(v.recursos.fragmentosAlma, 300);
    assert.deepEqual(v.inventario.almas, {});
    assert.deepEqual(v.jugadores.a.almas, [null, null, null, null]);
    assert.deepEqual(migrarAlmasViejas(v), v, 'no vuelve a dar fragmentos');
});

test('el sync rechaza almas inventadas, de más estrellas, en dos jugadores o pasadas del límite del evento', () => {
    let u = equiparAlmaLeyenda(agregarAlma(cuenta(), 'pele', 1), 'a', 0, 'pele:1');
    assert.equal(motivoAlmasSync(u, true), '');
    assert.match(motivoAlmasSync(u, false), /antes de tiempo/);
    assert.match(motivoAlmasSync({ ...u, almas: { nadie: { 1: { mejora: 1, copias: 1 } } } }, true), /inválida/);
    assert.match(motivoAlmasSync({ ...u, almas: { pele: { 8: { mejora: 1, copias: 1 } } } }, true), /Estrellas/);
    assert.match(motivoAlmasSync({ ...u, almas: { pele: { 1: { mejora: 101, copias: 1 } } } }, true), /Mejora/);
    assert.match(motivoAlmasSync({ ...u, jugadores: { a: { almas: ['pele:1'] }, b: { almas: ['pele:1'] } } }, true), /dos jugadores/);
    assert.match(motivoAlmasSync({ ...u, jugadores: { a: { almas: [null, null, null, null, null] } } }, true), /inválidas/);
    assert.match(motivoAlmasSync({ ...u, tiendaAlmas: { clave: 'x', compras: { 'ev5-pele': 9 } } }, true), /límite/);
});

// ---------------------------------------------------------------- Niveles 100 → 200 con diamantes (progreso.js)
import { nivelTopeTotal, costoNivelDiamante, bonoNivelAlto, motivoNivelDiamante, subirNivelDiamante, nivelMaximoJugador } from '../public/js/juego/gacha/progreso.js';
import { factorStats, sumarXpJugador } from '../public/js/juego/gacha/reglas.js';

test('del 100 al 200 se sube con diamantes, cada nivel más caro y con más poder', () => {
    const ss = { categoria: 'SS', estrellas: 7, nivel: 100, xp: 0 };
    assert.equal(nivelMaximoJugador(ss), 100);
    assert.equal(nivelTopeTotal(ss), 200);
    assert.equal(nivelTopeTotal({ categoria: 'UR', estrellas: 7, nivel: 80 }), 80, 'sin llegar a 100 no hay niveles de diamante');
    for (let n = 100; n < 199; n++) assert.ok(costoNivelDiamante(n + 1) > costoNivelDiamante(n));
    assert.equal(costoNivelDiamante(100), 500);
    const paso = (n) => factorStats('SS', n + 1) - factorStats('SS', n);
    assert.ok(paso(150) > paso(120) && paso(199) > paso(150), 'cada nivel rinde más que el anterior');
    assert.ok(Math.abs(bonoNivelAlto(200) - 1.01) < 1e-9);
    assert.equal(bonoNivelAlto(100), 0);
    // la XP no pasa del tope normal ni baja a quien ya subió con diamantes
    assert.equal(sumarXpJugador({ ...ss, nivel: 100 }, 99999).jugador.nivel, 100);
    assert.equal(sumarXpJugador({ ...ss, nivel: 150 }, 500).jugador.nivel, 150);
    let u = { recursos: { diamantes: 1000 }, jugadores: { a: ss, b: { categoria: 'SS', estrellas: 7, nivel: 90, xp: 0 } } };
    assert.match(motivoNivelDiamante(u, 'b'), /Primero/);
    u = subirNivelDiamante(u, 'a');
    assert.equal(u.jugadores.a.nivel, 101);
    assert.equal(u.recursos.diamantes, 500);
    assert.match(motivoNivelDiamante(u, 'a'), /diamantes/);
    assert.match(motivoNivelDiamante({ recursos: { diamantes: 1e9 }, jugadores: { a: { ...ss, nivel: 200 } } }, 'a'), /máximo/);
});
