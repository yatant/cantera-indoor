// Guerra de recursos entre clubes (public/js/juego/gacha/guerraRecursos.js) y sus rutas del Worker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    GUERRA_RECURSOS, ZONAS, zonaDe, poderGuarnicion, guerraNueva, guerraVigente, liquidar, conJugador, quitarJugador, atacar, cobrar,
    pendienteCrudo, mejorarStatGuerra, costoStatGuerra, STATS_GUERRA, produccionClub, rankingClubes, vistaGuerra, poderEquipo, ataquesQuedan,
    TOPE_COBRO_DIA, temporadaDe, posicionDeEquipo, PREMIO_TEMPORADA, reforzar, comprarGuerra, TIENDA_GUERRA, quitadasRecientes,
} from '../public/js/juego/gacha/guerraRecursos.js';
import { crearManejador, CLAVE_GUERRA_RECURSOS } from '../gacha-worker/src/manejador.js';
import { repoMemoria } from '../gacha-worker/src/repoMemoria.js';
import { ponerEquipoInicial, XP_CUENTA, poderJugador } from '../public/js/juego/gacha/reglas.js';
import { nivelPara } from '../public/js/juego/gacha/progreso.js';

const HORA = 3600000;
const T0 = Date.UTC(2026, 11, 8, 10);   // martes
const base = (o = {}) => ({ uid: 'u1', nombre: 'Ana', club: 'AAAAAA', nombreClub: 'Toros', cual: 'A', poder: 100000, ahora: T0, ...o });

test('guerra de recursos: zonas cubren las 100 posiciones y la guarnición es más dura arriba', () => {
    for (let k = 1; k <= GUERRA_RECURSOS.posiciones; k++) assert.ok(zonaDe(k), `posición ${k}`);
    assert.equal(ZONAS[0].desde, 1);
    assert.equal(ZONAS.at(-1).hasta, 100);
    assert.ok(poderGuarnicion(1) > poderGuarnicion(10));
    assert.ok(poderGuarnicion(10) > poderGuarnicion(100));
    // Un equipo nuevo (~25,000) puede con el campamento pero no con la fortaleza
    assert.ok(poderGuarnicion(100) < 25000);
    assert.ok(poderGuarnicion(1) > 100000);
});

test('guerra de recursos: el más fuerte se queda con la posición (empate: el que defiende)', () => {
    let e = guerraNueva(T0);
    const a = atacar(e, base({ posicion: 50 }));
    assert.ok(a.ok && a.gano);
    e = a.estado;
    assert.equal(e.posiciones[49].club, 'AAAAAA');
    // Otro club no puede atacar mientras tiene escudo
    const otro = { uid: 'u2', nombre: 'Beto', club: 'BBBBBB', nombreClub: 'Águilas' };
    assert.match(atacar(e, base({ ...otro, poder: 999999, posicion: 50 })).motivo, /escudo/);
    const tarde = T0 + 60 * 60000;
    // Más débil: pierde y la posición sigue siendo del primero
    const debil = atacar(e, base({ ...otro, poder: 90000, posicion: 50, ahora: tarde }));
    assert.ok(debil.ok && !debil.gano);
    e = debil.estado;
    assert.equal(e.posiciones[49].uid, 'u1');
    assert.equal(e.jugadores.u1.totales.defensas, 1);
    // Empate exacto: se queda el que defiende
    const empate = atacar(e, base({ ...otro, poder: 100000, posicion: 50, ahora: tarde }));
    assert.ok(!empate.gano);
    // Más fuerte: se la queda
    const fuerte = atacar(empate.estado, base({ ...otro, poder: 100001, posicion: 50, ahora: tarde }));
    assert.ok(fuerte.gano);
    assert.equal(fuerte.estado.posiciones[49].club, 'BBBBBB');
    assert.equal(fuerte.estado.jugadores.u1.totales.perdidas, 1);
    // Tu propio club no se ataca
    assert.match(atacar(fuerte.estado, base({ ...otro, posicion: 50, ahora: tarde })).motivo, /tu club/);
});

test('guerra de recursos: cada equipo ocupa una sola posición y hay ataques por día', () => {
    let e = guerraNueva(T0);
    e = atacar(e, base({ posicion: 90 })).estado;
    e = atacar(e, base({ posicion: 80 })).estado;
    assert.equal(e.posiciones[89], null);
    assert.equal(posicionDeEquipo(e, 'u1', 'A'), 80);
    e = atacar(e, base({ posicion: 95, cual: 'B' })).estado;
    assert.equal(posicionDeEquipo(e, 'u1', 'B'), 95);
    const quedan = ataquesQuedan(e, 'u1', T0);
    assert.equal(quedan, GUERRA_RECURSOS.ataquesDia - 3);
    for (let i = 0; i < quedan; i++) e = atacar(e, base({ posicion: 99 - i, poder: 1 })).estado;
    assert.match(atacar(e, base({ posicion: 70 })).motivo, /ataques/);
    // Al día siguiente vuelven
    assert.ok(atacar(e, base({ posicion: 70, ahora: T0 + 24 * HORA })).ok);
    assert.match(atacar(e, base({ posicion: 70, poder: 0 })).motivo, /nube/);
    assert.match(atacar(e, base({ posicion: 101 })).motivo, /inválida/);
});

test('guerra de recursos: cada hora produce para TODO el club y cada miembro cobra lo suyo', () => {
    let e = guerraNueva(T0);
    e = conJugador(e, 'u3', 'AAAAAA', 'Toros');                 // miembro que no ataca
    e = atacar(e, base({ posicion: 30 })).estado;               // banco: 1500 monedas por hora
    // Dentro de la misma hora todavía no produce
    assert.deepEqual(pendienteCrudo(liquidar(e, T0 + 1000), 'u1'), {});
    const tres = T0 + 3 * HORA;
    e = liquidar(e, tres);
    assert.equal(pendienteCrudo(e, 'u1').monedas, 4500);
    assert.equal(pendienteCrudo(e, 'u3').monedas, 4500);
    // Quien ocupa la posición gana insignias por hora
    assert.equal(e.jugadores.u1.insignias, GUERRA_RECURSOS.insigniasCaptura + GUERRA_RECURSOS.insigniasPrimeraZona + 3 * zonaDe(30).insignias);
    // Un miembro que entra después no cobra lo de antes
    e = conJugador(e, 'u4', 'AAAAAA', 'Toros');
    assert.deepEqual(pendienteCrudo(e, 'u4'), {});
    const c = cobrar(e, 'u1', tres);
    assert.equal(c.recursos.monedas, 4500);
    assert.deepEqual(pendienteCrudo(c.estado, 'u1'), {});
    assert.equal(pendienteCrudo(c.estado, 'u3').monedas, 4500);
    assert.deepEqual(produccionClub(e, 'AAAAAA'), { monedas: 1500 });
    assert.equal(rankingClubes(e)[0].puntos, 3 * zonaDe(30).puntos);
});

test('guerra de recursos: el cobro respeta el tope por día y el botín lo aumenta', () => {
    let e = guerraNueva(T0);
    e = atacar(e, base({ posicion: 1, poder: 1e7 })).estado;   // fortaleza: 25 diamantes por hora
    e = liquidar(e, T0 + 48 * HORA);
    const c = cobrar(e, 'u1', T0 + 48 * HORA);
    assert.equal(c.recursos.diamantes, TOPE_COBRO_DIA.diamantes);
    // Lo que no cupo sigue pendiente para mañana
    assert.equal(pendienteCrudo(c.estado, 'u1').diamantes, 48 * 25 - TOPE_COBRO_DIA.diamantes);
    assert.deepEqual(cobrar(c.estado, 'u1', T0 + 48 * HORA).recursos.diamantes, undefined);
    // Botín +5 % por nivel
    let e2 = atacar(guerraNueva(T0), base({ posicion: 30 })).estado;
    e2.jugadores.u1.stats.botin = 2;
    e2 = liquidar(e2, T0 + 2 * HORA);
    assert.equal(cobrar(e2, 'u1', T0 + 2 * HORA).recursos.monedas, Math.floor(3000 * 1.1));
});

test('guerra de recursos: estadísticas de guerra con insignias, solo dentro de la guerra', () => {
    let e = conJugador(guerraNueva(T0), 'u1', 'AAAAAA', 'Toros');
    assert.match(mejorarStatGuerra(e, 'u1', 'asalto').motivo, /insignias/);
    e.jugadores.u1.insignias = 1000;
    const m = mejorarStatGuerra(e, 'u1', 'asalto');
    assert.ok(m.ok);
    assert.equal(m.estado.jugadores.u1.stats.asalto, 1);
    assert.equal(m.estado.jugadores.u1.insignias, 1000 - costoStatGuerra(0));
    assert.ok(costoStatGuerra(5) > costoStatGuerra(4));
    assert.equal(mejorarStatGuerra(e, 'u1', 'trampa').ok, false);
    // Asalto +3 %: 100,000 le gana a 102,000 de defensa
    e = m.estado;
    const otro = { uid: 'u2', club: 'BBBBBB', nombreClub: 'Águilas', nombre: 'Beto', poder: 102000 };
    e = atacar(e, base({ ...otro, posicion: 60 })).estado;
    const r = atacar(e, base({ posicion: 60, ahora: T0 + HORA }));
    assert.ok(r.gano);
    assert.equal(r.ataque, 103000);
    // Muralla del que defiende
    e = r.estado;
    e.jugadores.u1.stats.muralla = 10;
    const d = atacar(e, base({ ...otro, poder: 120000, posicion: 60, ahora: T0 + 3 * HORA }));
    assert.equal(d.defensa, 130000);
    assert.equal(d.gano, false);
    // Logística: más ataques al día
    e.jugadores.u1.stats.logistica = 2;
    assert.equal(ataquesQuedan(e, 'u1', T0 + 5 * 24 * HORA), GUERRA_RECURSOS.ataquesDia + 2);
    for (const k of Object.keys(STATS_GUERRA)) assert.ok(STATS_GUERRA[k].texto(1));
});

test('guerra de recursos: temporada semanal, conserva estadísticas y cierra con ranking', () => {
    let e = atacar(guerraNueva(T0), base({ posicion: 10, poder: 1e6 })).estado;
    e.jugadores.u1.stats.asalto = 4;
    const lunes = Date.UTC(2026, 11, 14, 1);
    assert.equal(temporadaDe(lunes), temporadaDe(T0) + 1);
    const { estado, cierre } = guerraVigente(e, lunes);
    assert.equal(estado.posiciones.filter(Boolean).length, 0);
    assert.equal(estado.jugadores.u1.stats.asalto, 4);
    assert.equal(cierre.clubes[0].id, 'AAAAAA');
    assert.ok(cierre.clubes[0].puntos > 0);
    assert.equal(guerraVigente(e, T0 + HORA).cierre, null);
    // Salir del club quita sus equipos del mapa
    const q = quitarJugador(e, 'u1');
    assert.equal(q.posiciones[9], null);
});

test('guerra de recursos: poder de un equipo con el catálogo y vista', () => {
    const perfil = { alineacion: [{ id: 'a', categoria: 'B', nivel: 10, estrellas: 2 }, { id: 'x', categoria: 'C', nivel: 1 }], alineacionB: [{ id: 'b', categoria: 'C', nivel: 1, estrellas: 1 }] };
    const medias = { a: 70, b: 60 };
    const mediaDe = (id) => medias[id] ?? null;
    assert.equal(poderEquipo(perfil, 'A', mediaDe), poderJugador(70, { categoria: 'B', nivel: 10, estrellas: 2 }));
    assert.equal(poderEquipo(perfil, 'B', mediaDe), poderJugador(60, { categoria: 'C', nivel: 1, estrellas: 1 }));
    const e = atacar(guerraNueva(T0), base({ posicion: 40 })).estado;
    const v = vistaGuerra(e, 'u1', T0, { A: 100000, B: 0 });
    assert.equal(v.posiciones.length, 100);
    assert.ok(v.posiciones[39].mia && v.posiciones[39].miClub);
    assert.equal(v.posiciones[0].club, null);
    assert.equal(v.yo.equipos.A.posicion, 40);
    assert.equal(v.club.nombre, 'Toros');
    assert.ok(v.msHora > 0 && v.msTemporada > 0);
});

// ---------------------------------------------------------------- Worker

const ORIGEN = 'https://cantera-indoor.web.app';
function worker() {
    const reloj = { t: T0 };
    const repo = repoMemoria();
    const manejar = crearManejador({ repo, secreto: 'prueba', origenes: [ORIGEN], ahora: () => reloj.t });
    const pedir = async (metodo, ruta, cuerpo, token) => {
        const res = await manejar(new Request(`https://w${ruta}`, {
            method: metodo, headers: { Origin: ORIGEN, 'CF-Connecting-IP': '1.1.1.1', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        }));
        let datos = null;
        try { datos = await res.json(); } catch { /* texto */ }
        return { status: res.status, datos };
    };
    return { reloj, repo, pedir };
}

test('worker: guerra de recursos entre dos clubes, cobro al buzón y estadísticas', async () => {
    const { pedir, repo, reloj } = worker();
    for (const [id, media] of [['a', 80], ['b', 60], ['c', 60], ['d', 60], ['e', 60], ['f', 60]]) repo.catalogo.set(id, { id, nombre: id, media });
    const cuenta = async (nivel, cat) => {
        const c = await pedir('POST', '/cuenta/crear');
        const u = repo.usuarios.get(c.datos.uid);
        u.datos = { ...ponerEquipoInicial(u.datos, ['a', 'b', 'c', 'd', 'e', 'f']), xpCuenta: XP_CUENTA[nivel], nivelCuenta: nivel };
        repo.perfiles.set(c.datos.uid, { nombre: `J${nivel}${cat}`, alineacion: ['a', 'b', 'c', 'd', 'e', 'f'].map(id => ({ id, categoria: cat, nivel: 1, estrellas: 1 })), alineacionB: [] });
        return { token: c.datos.token, uid: c.datos.uid };
    };
    const chico = await cuenta(nivelPara('guerraRecursos') - 1, 'C');
    assert.equal((await pedir('GET', '/guerra-recursos', null, chico.token)).status, 403);
    const a = await cuenta(25, 'SR'), b = await cuenta(25, 'C');
    // Sin club se ve el mapa pero no se ataca
    const v0 = await pedir('GET', '/guerra-recursos', null, a.token);
    assert.equal(v0.status, 200);
    assert.equal(v0.datos.posiciones.length, 100);
    assert.equal(v0.datos.club, null);
    assert.equal((await pedir('POST', '/guerra-recursos/atacar', { posicion: 90, cual: 'A' }, a.token)).status, 409);
    await pedir('POST', '/club/crear', { nombre: 'Los Toros' }, a.token);
    await pedir('POST', '/club/crear', { nombre: 'Las Águilas' }, b.token);
    const v1 = await pedir('GET', '/guerra-recursos', null, a.token);
    assert.ok(v1.datos.yo.equipos.A.poder > v1.datos.yo.equipos.A.poder / 2);
    assert.equal(v1.datos.yo.equipos.B.poder, 0);
    // A (categoría SR) conquista el banco 30; B (C) es más débil y no se lo quita
    const at = await pedir('POST', '/guerra-recursos/atacar', { posicion: 30, cual: 'A' }, a.token);
    assert.equal(at.status, 200);
    assert.equal(at.datos.gano, true);
    assert.equal(at.datos.vista.posiciones[29].mia, true);
    assert.equal((await pedir('POST', '/guerra-recursos/atacar', { posicion: 30, cual: 'B' }, a.token)).status, 409);  // sin equipo B
    reloj.t += 60 * 60000;
    const bt = await pedir('POST', '/guerra-recursos/atacar', { posicion: 30, cual: 'A' }, b.token);
    assert.equal(bt.status, 200);
    assert.equal(bt.datos.gano, false);
    // Dos horas después el club de A cobra; el regalo llega al buzón y se cobra con /buzon/cobrar
    reloj.t = T0 + 2 * HORA;
    const co = await pedir('POST', '/guerra-recursos/cobrar', {}, a.token);
    assert.equal(co.status, 200);
    assert.equal(co.datos.regalo.recursos.monedas, 3000);
    const bz = await pedir('POST', '/buzon/cobrar', { id: co.datos.regalo.id }, a.token);
    assert.equal(bz.status, 200);
    assert.equal((await pedir('POST', '/guerra-recursos/cobrar', {}, a.token)).datos.regalo, null);
    // Estadísticas de guerra: con las insignias ganadas sube el asalto
    const me = await pedir('POST', '/guerra-recursos/mejorar', { stat: 'asalto' }, a.token);
    assert.equal(me.status, 200);
    assert.equal(me.datos.vista.yo.stats.asalto, 1);
    assert.equal((await pedir('POST', '/guerra-recursos/mejorar', { stat: 'nada' }, a.token)).status, 409);
    // La versión del mapa sube con cada cambio guardado
    assert.ok((await repo.leerMeta(CLAVE_GUERRA_RECURSOS)).version >= 3);
    // Salir del club libera su posición
    await pedir('POST', '/club/salir', {}, a.token);
    assert.equal((await repo.leerMeta(CLAVE_GUERRA_RECURSOS)).posiciones[29], null);
});

test('worker: la temporada que cierra premia una vez a los miembros del mejor club', async () => {
    const { pedir, repo, reloj } = worker();
    repo.catalogo.set('a', { id: 'a', nombre: 'a', media: 90 });
    const c = await pedir('POST', '/cuenta/crear');
    const u = repo.usuarios.get(c.datos.uid);
    u.datos = { ...ponerEquipoInicial(u.datos, ['a', 'b', 'c', 'd', 'e', 'f']), xpCuenta: XP_CUENTA[25], nivelCuenta: 25 };
    repo.perfiles.set(c.datos.uid, { nombre: 'Ana', alineacion: [{ id: 'a', categoria: 'SSR', nivel: 50, estrellas: 7 }], alineacionB: [] });
    await pedir('POST', '/club/crear', { nombre: 'Los Toros' }, c.datos.token);
    assert.equal((await pedir('POST', '/guerra-recursos/atacar', { posicion: 99, cual: 'A' }, c.datos.token)).datos.gano, true);
    reloj.t = Date.UTC(2026, 11, 14, 2);
    const v = await pedir('GET', '/guerra-recursos', null, c.datos.token);
    assert.equal(v.datos.posiciones.filter(p => p.club).length, 0);
    const premios = repo.regalos.filter(r => r.uid === c.datos.uid);
    assert.equal(premios.length, 1);
    assert.deepEqual(premios[0].recursos, PREMIO_TEMPORADA[0]);
    await pedir('GET', '/guerra-recursos', null, c.datos.token);
    assert.equal(repo.regalos.filter(r => r.uid === c.datos.uid).length, 1);
});

test('repo en memoria: guardarMetaSi no pisa una versión más nueva', async () => {
    const repo = repoMemoria();
    assert.equal(await repo.guardarMetaSi('k', { version: 1 }, null), true);
    assert.equal(await repo.guardarMetaSi('k', { version: 2 }, null), false);
    assert.equal(await repo.guardarMetaSi('k', { version: 2 }, 1), true);
    assert.equal(await repo.guardarMetaSi('k', { version: 3 }, 1), false);
});

test('guerra de recursos: primera conquista de cada zona da insignias extra', () => {
    let e = guerraNueva(T0);
    const a = atacar(e, base({ posicion: 99 }));
    assert.ok(a.primeraZona);
    assert.equal(a.estado.jugadores.u1.insignias, GUERRA_RECURSOS.insigniasCaptura + GUERRA_RECURSOS.insigniasPrimeraZona);
    const b = atacar(a.estado, base({ posicion: 98 }));
    assert.equal(b.primeraZona, false);
    assert.equal(b.estado.jugadores.u1.insignias, a.estado.jugadores.u1.insignias + GUERRA_RECURSOS.insigniasCaptura);
});

test('guerra de recursos: reforzar una posición de tu club con un equipo más fuerte', () => {
    let e = atacar(guerraNueva(T0), base({ uid: 'u2', nombre: 'Débil', poder: 60000, posicion: 80 })).estado;
    assert.match(reforzar(e, base({ poder: 50000, posicion: 80 })).motivo, /más fuerte/);
    assert.match(reforzar(e, base({ poder: 90000, posicion: 81 })).motivo, /de tu club/);
    e = atacar(e, base({ posicion: 90 })).estado;
    const r = reforzar(e, base({ poder: 90000, posicion: 80 }));
    assert.ok(r.ok);
    assert.equal(r.dejo, 90);
    assert.equal(r.estado.posiciones[89], null);
    assert.equal(r.estado.posiciones[79].uid, 'u1');
    assert.equal(r.estado.posiciones[79].poder, 90000);
    // No gasta ataques
    assert.equal(ataquesQuedan(r.estado, 'u1', T0), ataquesQuedan(e, 'u1', T0));
});

test('guerra de recursos: tienda de insignias (ataque y escudo extra)', () => {
    let e = atacar(guerraNueva(T0), base({ posicion: 70 })).estado;
    e.jugadores.u1.insignias = 500;
    const antes = ataquesQuedan(e, 'u1', T0);
    let r = comprarGuerra(e, 'u1', 'ataque', { ahora: T0 });
    assert.ok(r.ok);
    assert.equal(ataquesQuedan(r.estado, 'u1', T0), antes + 1);
    assert.equal(r.estado.jugadores.u1.insignias, 500 - TIENDA_GUERRA.ataque.costo);
    r = comprarGuerra(r.estado, 'u1', 'ataque', { ahora: T0 });
    assert.match(comprarGuerra(r.estado, 'u1', 'ataque', { ahora: T0 }).motivo, /Máximo/);
    assert.equal(ataquesQuedan(r.estado, 'u1', T0 + 24 * HORA), GUERRA_RECURSOS.ataquesDia);
    assert.match(comprarGuerra(r.estado, 'u1', 'escudo', { posicion: 71, ahora: T0 }).motivo, /tu equipo/);
    const esc = r.estado.posiciones[69].escudo;
    const s = comprarGuerra(r.estado, 'u1', 'escudo', { posicion: 70, ahora: T0 });
    assert.equal(s.estado.posiciones[69].escudo, esc + 30 * 60000);
    assert.equal(comprarGuerra(e, 'u1', 'nada', { ahora: T0 }).ok, false);
});

test('guerra de recursos: aviso de posiciones que te quitaron', () => {
    let e = atacar(guerraNueva(T0), base({ posicion: 60 })).estado;
    const otro = { uid: 'u2', club: 'BBBBBB', nombreClub: 'Águilas', nombre: 'Beto', poder: 999999, posicion: 60, ahora: T0 + HORA };
    e = atacar(e, base(otro)).estado;
    const q = quitadasRecientes(e, 'u1', T0 + 2 * HORA);
    assert.equal(q.length, 1);
    assert.equal(q[0].k, 60);
    assert.equal(q[0].club, 'Águilas');
    assert.equal(quitadasRecientes(e, 'u1', T0 + 30 * HORA).length, 0);
    assert.equal(vistaGuerra(e, 'u1', T0 + 2 * HORA).yo.quitadas.length, 1);
});
