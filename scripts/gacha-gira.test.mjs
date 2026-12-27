// Partido manual por turnos (pulso, atajadas y lectura) y Gira de leyendas.
// Correr: node --test scripts/gacha-gira.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/js/juego/gacha/turnos.js';
import * as G from '../public/js/juego/gacha/gira.js';
import { lugarPulso } from '../public/js/juego/gacha/duelo.js';

const equipo = (v, e) => Array.from({ length: 6 }, (_, i) => ({ id: `${e}${i}`, nombre: `J${i}`, tiro: v, velocidad: v, pase: v, defensa: v, control: v, porteria: i ? v - 15 : v, super: 'turbo', media: v }));
const nuevo = (o = {}) => T.crearPartidoTurnos({ mios: equipo(70, 'm'), rivales: equipo(70, 'r'), semilla: 5, ...o });

/** Juega con pulso perfecto (`bueno`) o siempre mal, leyendo o no el plan. */
function jugarManual(semilla, bueno, extra = {}) {
    const p = nuevo({ semilla, manual: true, ...extra });
    for (let k = 0; k < 900 && !p.fin; k++) {
        if (p.defensaPendiente) { T.elegirDefensa(p, p.eq === 1 ? (bueno ? T.PLANES[p.plan].gana : Object.keys(T.DEFENSAS).find(d => d !== T.PLANES[p.plan].gana)) : T.defensaIa(p)); continue; }
        const a = { ...T.accionIa(p) };
        if (a.tipo === 'tiro' || a.tipo === 'super') {
            const d = T.prepararDuelo(p);
            if (p.eq === 0) Object.assign(a, { zona: bueno ? (d.pista + 1) % 3 : d.pista, calidad: bueno ? 'perfecto' : 'mal' });
            else a.lance = bueno ? d.pista : (d.pista + 1) % 3;
        }
        assert.ok(T.jugar(p, a));
    }
    return p;
}

test('sin opciones nuevas el partido es el de siempre: no hay plan ni duelo', () => {
    const p = T.simular(nuevo());
    assert.equal(p.plan, null);
    assert.deepEqual(p.pulso, { perfectos: 0, adivinadas: 0, lecturas: 0 });
    assert.ok(p.eventos.every(e => e.zona === undefined && !e.lectura));
});

test('jugar bien gana mucho más que jugar mal con la misma fuerza', () => {
    const ganados = (bueno) => Array.from({ length: 150 }, (_, s) => jugarManual(s + 1, bueno).ganador === 0).filter(Boolean).length;
    const bien = ganados(true), mal = ganados(false);
    assert.ok(bien > 110, `bien: ${bien}/150`);
    assert.ok(mal < 60, `mal: ${mal}/150`);
});

test('pulso: el centro es perfecto y la orilla sale mal; la bolita va y viene', () => {
    const p = nuevo({ manual: true });
    T.elegirDefensa(p, 'presion');
    const d = T.prepararDuelo(p);
    assert.equal(T.prepararDuelo(p), d);   // el mismo duelo hasta que se tira
    assert.equal(T.calidadPulso(d, 0), 'perfecto');
    assert.equal(T.calidadPulso(d, -0.3), 'bien');
    assert.equal(T.calidadPulso(d, 1), 'mal');
    assert.equal(lugarPulso(0, 1), -1);
    assert.equal(lugarPulso(0.5, 1), 0);
    assert.equal(lugarPulso(1, 1), 1);
    assert.equal(lugarPulso(1.5, 1), 0);
});

test('leer el plan del rival da energía; los más listos a veces lo esconden', () => {
    const p = nuevo({ manual: true });
    while (p.eq === 0) { if (p.defensaPendiente) T.elegirDefensa(p, 'bloque'); else T.jugar(p, { tipo: 'tiro', zona: 0, calidad: 'mal' }); }
    assert.ok(T.PLANES[p.plan]);
    assert.equal(T.planVisible(p), p.plan);   // inteligencia 3 con esta semilla: a la vista
    const antes = p.energia[0];
    const e = T.elegirDefensa(p, T.PLANES[p.plan].gana);
    assert.equal(e.lectura, true);
    assert.equal(p.energia[0], antes + 1);
    let escondidos = 0;
    for (let s = 0; s < 400; s++) if (T.planVisible({ plan: 'toque', nivelIa: 5, mods: [T.MODS_CERO], semilla: s, posesiones: [0, 1], extra: 0 }) === null) escondidos++;
    assert.ok(escondidos > 90 && escondidos < 200, String(escondidos));
});

test('los efectos de las cartas cambian el partido', () => {
    const m = T.sumarMods({ golInicial: 1, energia: 2 }, { pases: 1, energia: 1, inventado: 9 });
    assert.equal(m.energia, 3);
    assert.equal(m.inventado, undefined);
    const p = nuevo({ manual: true, mods: [m, null] });
    assert.deepEqual(p.goles, [1, 0]);
    assert.equal(T.pasesDe(p, 0), 4);
    assert.equal(T.pasesDe(p, 1), 3);
});

// ---------------------------------------------------------------- Gira

/** Recorre una gira ganando (o perdiendo) todos los partidos. */
function recorrer(semilla, { gana = () => true, dificultad = 0 } = {}) {
    let g = G.nuevaGira(semilla, dificultad), pasos = 0;
    while (g.fase !== 'fin') {
        assert.ok(pasos++ < 200, `se atoró en ${g.fase}`);
        const antes = g;
        if (g.fase === 'camino') g = G.elegirParada(g, pasos % G.opcionesParada(g).length);
        else if (g.fase === 'partido') g = G.resultadoParada(g, { gano: gana(g), golesFavor: 2, golesContra: 0, perfectos: 3 });
        else if (g.fase === 'cartas') g = G.tomarCarta(g, G.ofertaCartas(g)[0]);
        else if (g.fase === 'mercado') g = G.salirMercado(g);
        else if (g.fase === 'vestidor') g = G.usarVestidor(g, pasos % 2 ? 'descansar' : 'entrenar');
        else if (g.fase === 'evento') g = G.resolverEvento(g, 1);
        assert.notEqual(g, antes);
        assert.equal(new Set(g.cartas).size, g.cartas.length, 'cartas repetidas');
    }
    return g;
}

test('gira: ganando todo se llega al final desde cualquier semilla; perdiendo se acaba con el ánimo', () => {
    for (let s = 1; s <= 200; s++) {
        const g = recorrer(s);
        assert.equal(g.victoria, true);
        assert.equal(G.paradasHechas(g), G.GIRA.paradas);
        assert.ok(g.puntos > 0);
    }
    const mala = recorrer(3, { gana: () => false });
    assert.equal(mala.victoria, false);
    assert.equal(mala.animo, 0);
});

test('gira: los jefes son obligatorios, antes hay vestidor y mercado, y la misma semilla da lo mismo', () => {
    for (let s = 1; s < 60; s++) {
        const en = (parada) => G.opcionesParada({ ...G.nuevaGira(s), parada });
        assert.deepEqual(en(5).map(n => n.tipo), ['jefe']);
        assert.deepEqual(en(10).map(n => n.tipo), ['jefe']);
        assert.deepEqual(en(4).map(n => n.tipo), ['partido', 'vestidor', 'mercado']);
        for (const n of [2, 3, 6, 7, 8]) { const t = en(n).map(x => x.tipo); assert.equal(new Set(t).size, 3); }
        assert.deepEqual(en(3), en(3));
    }
    const g = { ...G.nuevaGira(9), fase: 'cartas', nodo: { tipo: 'partido' } };
    assert.deepEqual(G.ofertaCartas(g), G.ofertaCartas(g));
    assert.equal(new Set(G.ofertaCartas(g)).size, 3);
    assert.equal(G.tomarCarta(g, 'no-existe'), g);
});

test('gira: cartas bien armadas y familias que se activan con 3 y 5', () => {
    for (const c of Object.values(G.CARTAS)) {
        assert.ok(G.FAMILIAS[c.familia] && G.RAREZAS[c.rareza], c.id);
        for (const k of Object.keys(c.mods)) assert.ok(k in T.MODS_CERO, `${c.id}: ${k}`);
    }
    for (const id of Object.keys(G.FAMILIAS)) assert.ok(Object.values(G.CARTAS).filter(c => c.familia === id).length >= 6, id);
    const g = { ...G.nuevaGira(1), cartas: ['guantes', 'espinilleras'] };
    assert.equal(G.modsGira(g).porteria, 0.08);
    const g3 = { ...g, cartas: [...g.cartas, 'muralla'] };
    assert.equal(G.modsGira(g3).porteria, 0.2);   // +12 % de la familia Muro
    assert.equal(G.familiasDe(g3).find(f => f.id === 'muro').bonos[0].activo, true);
});

test('gira: el mercado cobra, no vende dos veces lo mismo y la oferta no cambia al comprar', () => {
    let g = { ...G.nuevaGira(4), parada: 4, fase: 'mercado', nodo: { tipo: 'mercado' }, fichas: 500, cartas: ['calma'] };
    const oferta = G.ofertaMercado(g);
    assert.equal(oferta.length, 4);
    const n = G.comprarEnMercado(g, oferta[1]);
    assert.equal(n.fichas, 500 - G.GIRA.precio[G.CARTAS[oferta[1]].rareza]);
    assert.deepEqual(G.ofertaMercado(n), oferta);
    assert.equal(G.comprarEnMercado(n, oferta[1]), n);
    const a = G.comprarEnMercado(n, 'animo');
    assert.equal(a.animo, 4);
    assert.equal(G.comprarEnMercado(a, 'animo'), a);
    assert.equal(G.comprarEnMercado({ ...g, fichas: 0 }, oferta[0]).fichas, 0);
});

test('gira: el cofre completo es 2 veces al día y ganar la más difícil abre la siguiente', () => {
    const fin = { ...G.nuevaGira(1), fase: 'fin', victoria: true, puntos: 900 };
    let u = { progreso: {} };
    for (let k = 1; k <= 3; k++) {
        const r = G.cerrarGira(G.guardarGira(u, { actual: { ...fin, dificultad: G.giraDe(u).abierta } }), '2026-12-26');
        assert.equal(r.abrio, true);
        assert.equal(r.completo, k <= 2);
        assert.equal(!!r.premio.diamantes, k <= 2);
        u = r.usuario;
        assert.equal(G.giraDe(u).abierta, k);
    }
    assert.equal(G.giraDe(u, '2026-12-27').hoy, 0);
    assert.equal(G.cerrarGira(u, '2026-12-26'), null);
    assert.deepEqual(Object.keys(G.cofreGira({ paradas: 0 })), ['monedas']);
});

test('gira en el Worker: acepta lo normal y rechaza trampas', () => {
    const con = (gira) => ({ progreso: { gira } });
    const ok = G.revisarGiraSync({ progreso: {} }, con({ cofres: 2, completas: 1, abierta: 1, record: 900 }), 1);
    assert.equal(ok.motivo, '');
    assert.ok(ok.extra.diamantes >= 400);
    assert.ok(G.revisarGiraSync({ progreso: {} }, con({ cofres: 3 }), 1).motivo);
    assert.ok(G.revisarGiraSync(con({ cofres: 5 }), con({ cofres: 4 }), 1).motivo);
    assert.ok(G.revisarGiraSync({ progreso: {} }, con({ cofres: 1, completas: 1, abierta: 9 }), 1).motivo);
    assert.ok(G.revisarGiraSync({ progreso: {} }, con({ cofres: 'x' }), 1).motivo);
    assert.ok(G.revisarGiraSync(con({ cofres: 5 }), { progreso: {} }, 1).motivo);
});
