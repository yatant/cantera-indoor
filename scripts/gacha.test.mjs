// Juego gacha de la Copa Cantera: reglas (public/js/juego/gacha/reglas.js), catálogo y el Worker de
// Cloudflare (gacha-worker/src/manejador.js) con el repositorio en memoria.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    CATEGORIAS, nivelMaximoDe, XP_CUENTA, nivelCuentaDeXp, avanceCuenta, xpParaSubir, sumarXpJugador, factorStats,
    jugadorParaPartido, generarLlave, llaveValida, limpiarLlave, FORMATO_LLAVE, nuevoUsuario, nuevoJugador, ponerEquipoInicial,
    premiosPartido, aplicarPremios, decidirSync, faltaParaSync, validarSync, perfilPublico, FORMACIONES_VALIDAS,
    ESPERA_SYNC_MS, DIA_MS, LIMITES_DIA, NIVEL_CUENTA_MAXIMO,
} from '../public/js/juego/gacha/reglas.js';
import { armarCatalogo, estiloDe, talentoDe, vinculoDe, ESTILOS } from '../public/js/juego/gacha/catalogo.js';
import { calcularEstadisticas, mediaDe } from '../public/js/juego/estadisticas.js';
import { FORMACIONES } from '../public/js/juego/cancha.js';
import { crearManejador, LIMITES } from '../gacha-worker/src/manejador.js';
import { repoMemoria } from '../gacha-worker/src/repoMemoria.js';
import { firmarToken, verificarToken } from '../gacha-worker/src/token.js';
import {
    ENERGIA, nuevaEnergia, tickEnergia, gastarEnergia, ESTADOS, ponerEstado, aguantaEntrada, tickEstados, limpiarEstados,
    frenoEstados, probEfecto, sumarFuria, furiaLista, FURIA, jugadasDe, JUGADAS_ESTILO, JUGADAS_BASE, curvaMotor,
    statsCombate, CRITICO_BASE, convieneJugada,
} from '../public/js/juego/gacha/combate.js';
import { crearPartido, paso, jugadasActuales, motivoJugada, usarJugada } from '../public/js/juego/motor.js';

const T0 = Date.UTC(2026, 11, 5, 18);
const IDS = ['a', 'b', 'c', 'd', 'e', 'f'];
const conEquipo = () => ponerEquipoInicial(nuevoUsuario('u1', 'ABCDE12345', T0), IDS);

// ---------------- Categorías y niveles

test('categorías: C a SP activas, SS y SSS a futuro; el nivel máximo lo pone la categoría', () => {
    assert.deepEqual(CATEGORIAS.filter(c => c.activa).map(c => c.id), ['C', 'B', 'A', 'S', 'SR', 'SSR', 'UR', 'SP']);
    assert.deepEqual(CATEGORIAS.filter(c => !c.activa).map(c => c.id), ['SS', 'SSS']);
    assert.equal(nivelMaximoDe('C'), 20);
    assert.equal(nivelMaximoDe('SP'), 90);
    assert.equal(Math.round(70 * CATEGORIAS.find(c => c.id === 'SP').multiplicador), 196);   // ejemplo del Excel
});

test('XP de cuenta: la tabla del Excel, los niveles que faltan interpolados y siempre creciente', () => {
    assert.equal(XP_CUENTA[2], 280);
    assert.equal(XP_CUENTA[22], 10320);
    assert.equal(XP_CUENTA[23], 11040);
    assert.equal(XP_CUENTA[40], 25300);
    for (let n = 2; n <= NIVEL_CUENTA_MAXIMO; n++) assert.ok(XP_CUENTA[n] > XP_CUENTA[n - 1], `nivel ${n}`);
    assert.equal(nivelCuentaDeXp(0), 1);
    assert.equal(nivelCuentaDeXp(279), 1);
    assert.equal(nivelCuentaDeXp(280), 2);
    assert.equal(nivelCuentaDeXp(999999), 40);
    assert.deepEqual(avanceCuenta(140), { nivel: 1, siguiente: 2, faltan: 140, avance: 0.5 });
    assert.equal(avanceCuenta(30000).siguiente, null);
});

test('XP del jugador: sube varios niveles de un jalón y se detiene en el tope de su categoría', () => {
    const j = nuevoJugador();
    assert.equal(xpParaSubir(1), 100);
    const r = sumarXpJugador(j, 100 + 130 + 50);
    assert.equal(r.subio, 2);
    assert.deepEqual([r.jugador.nivel, r.jugador.xp], [3, 50]);
    const tope = sumarXpJugador({ ...j, nivel: 19, xp: 0 }, 99999);
    assert.equal(tope.jugador.nivel, 20);
    assert.equal(tope.jugador.xp, xpParaSubir(20) - 1);
    assert.equal(sumarXpJugador(tope.jugador, 500).subio, 0);
});

test('estadísticas en el partido: ×categoría y +1 % por nivel, con curva hacia 99 y stats de combate', () => {
    assert.equal(factorStats('C', 1), 1);
    assert.ok(Math.abs(factorStats('C', 20) - 1.19) < 1e-9);
    const base = { id: 'x', nombre: 'X', tiro: 80, velocidad: 50, pase: 50, defensa: 50, control: 50, porteria: 50, media: 57, poder: 'fuego' };
    const c1 = jugadorParaPartido(base, { categoria: 'C', nivel: 1 }, mediaDe);
    assert.equal(c1.tiro, 80);
    assert.equal(c1.media, mediaDe(c1));
    const sp = jugadorParaPartido(base, { categoria: 'SP', nivel: 90 }, mediaDe);
    assert.ok(sp.tiro > 98.5 && sp.tiro <= 99);
    assert.equal(sp.poder, 'fuego');
    // Las categorías altas siguen siendo distintas para el motor y en combate
    const sr = jugadorParaPartido(base, { categoria: 'SR', nivel: 1 }, mediaDe);
    const ur = jugadorParaPartido(base, { categoria: 'UR', nivel: 1 }, mediaDe);
    assert.ok(sr.tiro < ur.tiro && ur.tiro < sp.tiro);
    assert.ok(sr.combate.extraTiro < ur.combate.extraTiro);
    assert.ok(c1.combate.critico >= CRITICO_BASE && c1.combate.extraTiro === 0);
});

// ---------------- Llave y cuenta

test('llave: 5 letras sin I ni O y 5 números; se limpia lo que se teclea', () => {
    let i = 0;
    const llave = generarLlave((n) => (i++ * 7) % n);
    assert.match(llave, FORMATO_LLAVE);
    for (let k = 0; k < 200; k++) assert.match(generarLlave((n) => Math.floor(Math.random() * n)), FORMATO_LLAVE);
    assert.equal(limpiarLlave(' kxrtm-48217 '), 'KXRTM48217');
    assert.ok(llaveValida('kxrtm48217'));
    assert.ok(!llaveValida('KXRTI48217'));   // con I
    assert.ok(!llaveValida('KXRTO48217'));   // con O
    assert.ok(!llaveValida('KXRT482171'));
});

test('equipo inicial: 6 distintos, empiezan en C nivel 1 y 1★, y solo una vez', () => {
    const u = conEquipo();
    assert.deepEqual(u.jugadoresIniciales, IDS);
    assert.deepEqual(u.alineacion, IDS);
    assert.deepEqual(u.jugadores.a, nuevoJugador());
    assert.throws(() => ponerEquipoInicial(u, IDS), /ya se eligió/);
    assert.throws(() => ponerEquipoInicial(nuevoUsuario('u', 'ABCDE12345', T0), ['a', 'a', 'b', 'c', 'd', 'e']), /6 jugadores distintos/);
    assert.throws(() => ponerEquipoInicial(nuevoUsuario('u', 'ABCDE12345', T0), ['a', 'b']), /6 jugadores distintos/);
});

test('formaciones del gacha = las del motor', () => {
    assert.deepEqual([...FORMACIONES_VALIDAS].sort(), Object.keys(FORMACIONES).sort());
});

// ---------------- Premios

test('premios: victoria, goles, ronda y campeón', () => {
    const p = premiosPartido({ gano: true, nivel: 1, golesFavor: 2, golesPor: { a: 2 }, equipoIds: IDS });
    assert.equal(p.xpCuenta, 80);
    assert.equal(p.monedas, 400);
    assert.equal(p.xpJugadores.a, 100);
    assert.equal(p.xpJugadores.b, 60);
    const derrota = premiosPartido({ gano: false, nivel: 3, golesFavor: 0, equipoIds: IDS });
    assert.equal(derrota.xpCuenta, 40);
    assert.equal(derrota.monedas, 150);
    assert.equal(derrota.xpJugadores.f, 30);
    const final = premiosPartido({ gano: true, nivel: 5, golesFavor: 1, equipoIds: IDS, campeon: true });
    assert.equal(final.xpCuenta, 280);
    assert.equal(final.monedas, Math.round(350 * 2) + 1000);
});

test('aplicar premios: suben cuenta, monedas y jugadores; se respetan los topes del día', () => {
    const u = conEquipo();
    const r = aplicarPremios(u, { xpCuenta: 300, monedas: 400, xpJugadores: { a: 100, zz: 50 } }, T0);
    assert.equal(r.usuario.xpCuenta, 300);
    assert.equal(r.usuario.nivelCuenta, 2);
    assert.ok(r.subioCuenta);
    assert.equal(r.usuario.recursos.monedas, 400);
    assert.deepEqual(r.subieron, [{ id: 'a', de: 1, a: 2 }]);
    assert.equal(r.usuario.jugadores.zz, undefined);
    assert.equal(u.recursos.monedas, 0, 'no cambia el original');
    // Tope de monedas por día
    const lleno = aplicarPremios({ ...u, diario: { ...u.diario, monedas: LIMITES_DIA.monedas - 100 } }, { xpCuenta: 0, monedas: 400, xpJugadores: {} }, T0);
    assert.equal(lleno.real.monedas, 100);
    assert.ok(lleno.tope);
    // Tope de 5 niveles de cuenta por día (desde el nivel con que empezó)
    const mucho = aplicarPremios(u, { xpCuenta: 50000, monedas: 0, xpJugadores: {} }, T0);
    assert.equal(mucho.usuario.nivelCuenta, 6);
    assert.equal(mucho.usuario.xpCuenta, XP_CUENTA[7] - 1);
    // Al otro día se reinician los topes
    const manana = aplicarPremios(mucho.usuario, { xpCuenta: 100, monedas: 10, xpJugadores: {} }, T0 + DIA_MS);
    assert.equal(manana.real.xpCuenta, 100);
    assert.equal(manana.usuario.diario.nivelInicio, 6);
});

// ---------------- Sincronización

test('decidir sync: cuenta nueva, 2 h entre subidas, eventos, a mano y la diaria', () => {
    assert.equal(decidirSync({ ultimaSync: null, ahora: T0 }), 'subir');
    assert.equal(decidirSync({ ultimaSync: T0, ahora: T0 + 1000 }), 'nada');
    assert.equal(decidirSync({ ultimaSync: T0, pendiente: true, ahora: T0 + 1000 }), 'esperar');
    assert.equal(decidirSync({ ultimaSync: T0, manual: true, ahora: T0 + 1000 }), 'esperar');
    assert.equal(decidirSync({ ultimaSync: T0, ahora: T0 + ESPERA_SYNC_MS }), 'nada');
    assert.equal(decidirSync({ ultimaSync: T0, pendiente: true, ahora: T0 + ESPERA_SYNC_MS }), 'subir');
    assert.equal(decidirSync({ ultimaSync: T0, manual: true, ahora: T0 + ESPERA_SYNC_MS }), 'subir');
    assert.equal(decidirSync({ ultimaSync: T0, ahora: T0 + DIA_MS }), 'subir');
    assert.equal(faltaParaSync(T0, T0 + 1000), ESPERA_SYNC_MS - 1000);
    assert.equal(faltaParaSync(null, T0), 0);
});

test('validar sync: acepta el progreso normal y pone los campos del servidor', () => {
    const previo = nuevoUsuario('u1', 'ABCDE12345', T0);
    const nuevo = { ...conEquipo(), claveAcceso: 'ZZZZZ99999', creado: 1, uid: 'otro', version: 99 };
    const r = validarSync(previo, aplicarPremios(nuevo, premiosPartido({ gano: true, nivel: 1, equipoIds: IDS }), T0).usuario, { ahora: T0, referencia: T0 });
    assert.ok(r.ok, r.motivo);
    assert.equal(r.datos.claveAcceso, 'ABCDE12345');
    assert.equal(r.datos.uid, 'u1');
    assert.equal(r.datos.creado, T0);
    assert.equal(r.datos.version, undefined);
});

test('validar sync: rechaza lo imposible', () => {
    const previo = conEquipo();
    const ok = (n) => validarSync(previo, n, { ahora: T0, referencia: T0 });
    const casos = [
        [{ ...previo, recursos: { ...previo.recursos, monedas: 999999 } }, /monedas/],
        [{ ...previo, recursos: { ...previo.recursos, monedas: -1 } }, /monedas/],
        [{ ...previo, xpCuenta: 300 }, /no cuadra/],
        [{ ...previo, xpCuenta: XP_CUENTA[20], nivelCuenta: 20 }, /demasiados niveles/],
        [{ ...previo, jugadores: { ...previo.jugadores, a: { ...previo.jugadores.a, nivel: 21 } } }, /arriba de su máximo/],
        [{ ...previo, jugadores: { ...previo.jugadores, a: { ...previo.jugadores.a, categoria: 'SS' } } }, /Categoría inválida/],
        [{ ...previo, jugadores: { ...previo.jugadores, a: { ...previo.jugadores.a, categoria: 'SP' } } }, /Ascenso antes de tiempo/],
        [{ ...previo, jugadores: { ...previo.jugadores, nuevo: nuevoJugador() } }, /reclutar/],
        [{ ...previo, jugadores: { ...previo.jugadores, a: { ...previo.jugadores.a, estrellas: 2 } } }, /Estrellas antes de tiempo/],
        [{ ...previo, progreso: { ...previo.progreso, torrePiso: 1 } }, /Torre antes de tiempo/],
        [{ ...previo, jugadoresIniciales: ['a', 'b', 'c', 'd', 'e', 'g'] }, /no se puede cambiar/],
        [{ ...previo, alineacion: ['a', 'b', 'c', 'd', 'e', 'zz'] }, /Alineación/],
        [{ ...previo, formacion: '5-0-0' }, /Formación/],
        [{ ...previo, nombre: 'x'.repeat(21) }, /20 caracteres/],
        [{ ...previo, energiaInicial: 9 }, /Energía/],
        [{ ...previo, relleno: 'x'.repeat(400 * 1024) }, /grandes/],
    ];
    for (const [datos, motivo] of casos) {
        const r = ok(datos);
        assert.equal(r.ok, false, String(motivo));
        assert.match(r.motivo, motivo);
    }
    // Lo que no puede bajar
    const subido = { ...previo, jugadores: { ...previo.jugadores, a: { ...previo.jugadores.a, estrellas: 3, categoria: 'B' } } };
    assert.match(validarSync(subido, previo, { ahora: T0, referencia: T0 }).motivo, /no pueden bajar/);
    const conNivel = { ...previo, xpCuenta: 300, nivelCuenta: 2 };
    assert.match(validarSync(conNivel, previo, { ahora: T0, referencia: T0 }).motivo, /no puede bajar/);
    // Con más días se permite ganar más
    const muchas = { ...previo, recursos: { ...previo.recursos, monedas: LIMITES_DIA.monedas * 3 } };
    assert.ok(validarSync(previo, muchas, { ahora: T0 + 2 * DIA_MS, referencia: T0 }).ok);
});

test('perfil público: sin llave ni recursos', () => {
    const p = perfilPublico({ ...conEquipo(), nombre: 'Toño', poderTotal: 423 }, T0);
    assert.equal(p.nombre, 'Toño');
    assert.equal(p.alineacion.length, 6);
    assert.equal(p.poderTotal, 423);
    assert.equal(p.claveAcceso, undefined);
    assert.equal(p.recursos, undefined);
    assert.ok(!JSON.stringify(p).includes('ABCDE12345'));
});

// ---------------- Catálogo

test('catálogo: estadísticas del motor más estilo, kit, talento y vínculo', () => {
    const crudos = Array.from({ length: 12 }, (_, i) => ({
        id: `j${i}`, nombre: `J ${i}`, partidos: i * 3, goles: i * 2, faltas: i % 4, torneos: i % 5, campeonatos: i % 3, campeonGoleador: 0, mvp: i % 4,
        anioNacimiento: i ? 1985 + i : undefined,
    }));
    const cat = armarCatalogo(calcularEstadisticas(crudos, 2026), crudos);
    assert.equal(cat.length, 12);
    for (const j of cat) {
        for (const k of ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria', 'media', 'ataque', 'defensaTotal', 'estamina']) {
            assert.ok(j[k] >= 1 && j[k] <= 99, `${j.id} ${k}`);
        }
        assert.ok(ESTILOS[j.estilo], j.estilo);
        assert.equal(j.kit.jugadas.length, 3);
        assert.ok(j.talento);
    }
    assert.equal(cat[0].vinculo, null);
    assert.equal(cat[5].vinculo, 'Generación 90');
    assert.equal(vinculoDe(2003), 'Generación 00');
    assert.equal(talentoDe({ partidos: 0 }), 'novato');
    assert.equal(estiloDe({ tiro: 50, velocidad: 50, pase: 50, defensa: 50, control: 50, porteria: 90 }), 'porteria');
});

// ---------------- Worker

const ORIGEN = 'https://cantera-indoor.web.app';
function worker() {
    const reloj = { t: T0 };
    const repo = repoMemoria();
    const manejar = crearManejador({ repo, secreto: 'prueba', origenes: [ORIGEN], ahora: () => reloj.t });
    const pedir = async (metodo, ruta, cuerpo, { token, origen = ORIGEN, ip = '1.1.1.1' } = {}) => {
        const res = await manejar(new Request(`https://w${ruta}`, {
            method: metodo,
            headers: { Origin: origen, 'CF-Connecting-IP': ip, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
            body: cuerpo ? JSON.stringify(cuerpo) : undefined,
        }));
        let datos = null;
        try { datos = await res.clone().json(); } catch { /* texto */ }
        return { status: res.status, datos, res };
    };
    return { reloj, repo, pedir };
}

test('token: firma, vence y no acepta cambios', async () => {
    const t = await firmarToken('u1', 's', T0);
    assert.equal(await verificarToken(t, 's', T0 + 1000), 'u1');
    assert.equal(await verificarToken(t, 'otro', T0), null);
    assert.equal(await verificarToken(t, 's', T0 + 91 * DIA_MS), null);
    assert.equal(await verificarToken(`${t}x`, 's', T0), null);
    assert.equal(await verificarToken('basura', 's', T0), null);
});

test('worker: CORS solo desde el dominio del juego', async () => {
    const { pedir } = worker();
    assert.equal((await pedir('POST', '/cuenta/crear', null, { origen: 'https://otro.com' })).status, 403);
    const pre = await pedir('OPTIONS', '/sync');
    assert.equal(pre.status, 204);
    assert.equal(pre.res.headers.get('Access-Control-Allow-Origin'), ORIGEN);
});

test('worker: crear cuenta, primera subida, entrar con la llave y bajar los datos', async () => {
    const { pedir, reloj } = worker();
    const c = await pedir('POST', '/cuenta/crear');
    assert.equal(c.status, 200);
    assert.match(c.datos.llave, FORMATO_LLAVE);
    assert.equal(c.datos.version, 0);
    const datos = ponerEquipoInicial(c.datos.datos, IDS);
    const s = await pedir('POST', '/sync', { version: 1, datos }, { token: c.datos.token });
    assert.equal(s.status, 200);
    assert.equal(s.datos.version, 1);
    reloj.t += 1000;
    const e = await pedir('POST', '/cuenta/entrar', { llave: c.datos.llave.toLowerCase(), dispositivo: 'tel2' });
    assert.equal(e.status, 200);
    assert.equal(e.datos.version, 1);
    assert.deepEqual(e.datos.datos.jugadoresIniciales, IDS);
    assert.equal(e.datos.datos.claveAcceso, c.datos.llave);
    const u = await pedir('GET', '/usuario', null, { token: e.datos.token });
    assert.equal(u.datos.version, 1);
    assert.equal((await pedir('GET', '/usuario')).status, 401);
});

test('worker: 2 h entre subidas, conflicto de versión y datos imposibles', async () => {
    const { pedir, reloj, repo } = worker();
    const c = (await pedir('POST', '/cuenta/crear')).datos;
    const datos = ponerEquipoInicial(c.datos, IDS);
    assert.equal((await pedir('POST', '/sync', { version: 1, datos }, { token: c.token })).status, 200);
    const pronto = await pedir('POST', '/sync', { version: 2, datos }, { token: c.token });
    assert.equal(pronto.status, 429);
    assert.ok(pronto.datos.faltaMs > 0);
    reloj.t += ESPERA_SYNC_MS;
    const viejo = await pedir('POST', '/sync', { version: 1, datos }, { token: c.token });
    assert.equal(viejo.status, 409);
    assert.equal(viejo.datos.version, 1);
    assert.deepEqual(viejo.datos.datos.jugadoresIniciales, IDS);
    const trampa = await pedir('POST', '/sync', { version: 2, datos: { ...datos, recursos: { ...datos.recursos, monedas: 1e7 } } }, { token: c.token });
    assert.equal(trampa.status, 422);
    assert.match(trampa.datos.error, /monedas/);
    const bien = await pedir('POST', '/sync', { version: 2, datos: { ...datos, nombre: 'Toño' } }, { token: c.token });
    assert.equal(bien.status, 200);
    assert.equal(repo.perfiles.get(c.uid).nombre, 'Toño');
    assert.ok(!JSON.stringify(repo.perfiles.get(c.uid)).includes(c.llave));
});

test('worker: llave incorrecta, máximo 5 intentos por hora por dispositivo', async () => {
    const { pedir, reloj } = worker();
    const c = (await pedir('POST', '/cuenta/crear')).datos;
    for (let i = 0; i < LIMITES.entrarDispositivo; i++) {
        const r = await pedir('POST', '/cuenta/entrar', { llave: 'ZZZZZ00000', dispositivo: 'malo' });
        assert.equal(r.status, 404);
        assert.equal(r.datos.error, 'Llave no válida');
    }
    assert.equal((await pedir('POST', '/cuenta/entrar', { llave: c.llave, dispositivo: 'malo' })).status, 429);
    assert.equal((await pedir('POST', '/cuenta/entrar', { llave: c.llave, dispositivo: 'bueno' })).status, 200);
    reloj.t += 60 * 60 * 1000;
    assert.equal((await pedir('POST', '/cuenta/entrar', { llave: c.llave, dispositivo: 'malo' })).status, 200);
});

test('worker: cambiar la llave invalida la vieja', async () => {
    const { pedir } = worker();
    const c = (await pedir('POST', '/cuenta/crear')).datos;
    const r = await pedir('POST', '/cuenta/cambiar-llave', {}, { token: c.token });
    assert.equal(r.status, 200);
    assert.notEqual(r.datos.llave, c.llave);
    assert.equal((await pedir('POST', '/cuenta/entrar', { llave: c.llave, dispositivo: 'x' })).status, 404);
    const e = await pedir('POST', '/cuenta/entrar', { llave: r.datos.llave, dispositivo: 'x' });
    assert.equal(e.status, 200);
    assert.equal(e.datos.datos.claveAcceso, r.datos.llave);
});

test('worker: tope de cuentas nuevas por hora', async () => {
    const { pedir } = worker();
    for (let i = 0; i < LIMITES.crearIp; i++) assert.equal((await pedir('POST', '/cuenta/crear', null, { ip: '9.9.9.9' })).status, 200);
    assert.equal((await pedir('POST', '/cuenta/crear', null, { ip: '9.9.9.9' })).status, 429);
    assert.equal((await pedir('POST', '/cuenta/crear', null, { ip: '8.8.8.8' })).status, 200);
});

// ---------------- Fase 2: combate en el partido (gacha/combate.js y motor.js → «Juego gacha»)

test('energía: empieza en 3, +1 cada 4 s, tope 10; las jugadas la gastan', () => {
    const e = nuevaEnergia();
    assert.equal(e.valor, ENERGIA.inicial);
    for (let i = 0; i < 4 * 60 + 1; i++) tickEnergia(e, 1 / 60);
    assert.equal(e.valor, 4);
    for (let i = 0; i < 100 * 60; i++) tickEnergia(e, 1 / 60);
    assert.equal(e.valor, ENERGIA.maxima);
    assert.equal(gastarEnergia(e, 3), true);
    assert.equal(e.valor, 7);
    assert.equal(gastarEnergia({ valor: 2 }, 3), false);
    assert.equal(nuevaEnergia(5).valor, 5);
});

test('estados: duraciones del Excel; inmunidad, invencible y escudo los frenan; crítico dura ×1.5', () => {
    assert.equal(ESTADOS.aturdido.segundos, 1.5);
    assert.equal(ESTADOS.congelado.segundos, 2);
    assert.equal(ESTADOS.lentitud.segundos, 3);
    assert.equal(ESTADOS.silencio.segundos, 3);
    const ef = {};
    assert.equal(ponerEstado(ef, 'lentitud', { prob: 1, azar: 0.5 }), 'puesto');
    assert.equal(ef.lentitud, 3);
    assert.ok(Math.abs(frenoEstados(ef) - 0.7) < 1e-9);
    assert.equal(ponerEstado(ef, 'mareo', { prob: 0.3, azar: 0.5 }), 'resistio');
    ponerEstado(ef, 'aturdido', { critico: true });
    assert.equal(ef.aturdido, 2.25);
    limpiarEstados(ef);
    assert.deepEqual(ef, {});
    ponerEstado(ef, 'escudo');
    assert.equal(ponerEstado(ef, 'aturdido'), 'escudo');
    assert.equal(ef.escudo, undefined);
    assert.equal(ef.aturdido, undefined);
    ponerEstado(ef, 'inmunidad');
    assert.equal(ponerEstado(ef, 'congelado'), 'inmune');
    tickEstados(ef, 3.1);
    assert.deepEqual(ef, {});
    // Escudo aguanta 1 entrada; invencible todas
    const e2 = {};
    ponerEstado(e2, 'escudo');
    assert.equal(aguantaEntrada(e2), true);
    assert.equal(aguantaEntrada(e2), false);
    ponerEstado(e2, 'invencible');
    assert.equal(aguantaEntrada(e2), true);
    assert.equal(aguantaEntrada(e2), true);
    assert.ok(probEfecto(99, 20) === 1 && probEfecto(20, 99) === 0.25);
});

test('furia: se llena con el tiempo y con las jugadas; avisa una vez al llenarse', () => {
    const j = { furia: 0 };
    sumarFuria(j, { segundos: 10 });
    assert.equal(j.furia, 10 * FURIA.porSegundo);
    assert.equal(furiaLista(j), false);
    let avisos = 0;
    for (let i = 0; i < 30; i++) if (sumarFuria(j, { costo: 3 })) avisos++;
    assert.equal(j.furia, FURIA.llena);
    assert.equal(avisos, 1);
    assert.equal(furiaLista(j), true);
});

test('jugadas: 3 por estilo con costo 1, 2 y 3; las que no sirven con/sin balón se cambian por las de siempre', () => {
    for (const estilo of Object.keys(ESTILOS)) {
        assert.deepEqual(JUGADAS_ESTILO[estilo].map(j => j.costo), [1, 2, 3], estilo);
        for (const conBalon of [true, false]) {
            const lista = jugadasDe(estilo, conBalon);
            assert.deepEqual(lista.map(j => j.costo), [1, 2, 3]);
            assert.ok(lista.every(j => j.cuando === (conBalon ? 'balon' : 'sin')));
        }
    }
    assert.deepEqual(jugadasDe('goleador', true).map(j => j.nombre), ['Remate de primera', 'Tiro cruzado', 'Cañonazo']);
    assert.deepEqual(jugadasDe('goleador', false), JUGADAS_BASE.sin);
    assert.deepEqual(jugadasDe('muralla', false).map(j => j.nombre), ['Despeje', 'Barrida limpia', 'Cerrojo']);
    assert.deepEqual(jugadasDe('porteria', false).map(j => j.nombre), ['Presión', 'Achique', 'Atajada imposible']);
    // La máquina solo tira de lejos con la de 3 puntos
    const tiro = JUGADAS_ESTILO.goleador[0], canon = JUGADAS_ESTILO.goleador[2];
    assert.equal(convieneJugada(tiro, { dGol: 20 }), false);
    assert.equal(convieneJugada(canon, { dGol: 20 }), true);
});

test('curva del motor: igual hasta 92, se aplana hacia 99 sin llegar; stats de combate', () => {
    assert.equal(curvaMotor(80), 80);
    assert.equal(curvaMotor(92), 92);
    assert.ok(curvaMotor(150) > curvaMotor(120) && curvaMotor(300) < 99);
    const c = statsCombate({ tiro: 200, velocidad: 50, pase: 60, defensa: 50, control: 60, estamina: 99 });
    assert.ok(c.extraTiro > 0 && c.extraTiro <= 0.15);
    assert.equal(c.extraVel, 0);
    assert.ok(c.critico > CRITICO_BASE && c.critico <= 0.25);
    assert.ok(c.gasto < 1);
});

// Partidos simulados (la máquina juega por los dos)
const equipoPrueba = (p) => Array.from({ length: 6 }, (_, i) => ({
    id: `${p}${i}`, nombre: `${p} ${i}`, tiro: 70 + i, velocidad: 65, pase: 60 + i, defensa: 55 + 2 * i, control: 60,
    porteria: i === 0 ? 80 : 40, media: 60, estilo: ['porteria', 'goleador', 'tecnico', 'presion', 'muralla', 'contragolpe'][i],
}));
function simular(opciones, alEvento = () => {}) {
    const p = crearPartido({ miEquipo: equipoPrueba('A'), rival: { jugadores: equipoPrueba('B') }, nivel: 3, autopiloto: true, ...opciones });
    for (let t = 0; t < 120 * 220 && p.fase !== 'fin'; t++) {
        paso(p, 1 / 120, {}, {});
        for (const e of p.eventos) alEvento(e, p);
        p.eventos.length = 0;
    }
    return p;
}

test('partido del gacha: los dos equipos usan jugadas, súper con furia y estados, y termina', () => {
    const jugadas = new Set(), estados = new Set();
    let supers = 0;
    for (const semilla of [1, 2, 3]) {
        const p = simular({ semilla, gacha: { energiaInicial: 3 } }, (e) => {
            if (e.tipo === 'jugadaGacha') jugadas.add(`${e.eq}:${e.costo}`);
            if (e.tipo === 'estadoGacha') estados.add(e.texto);
            if (e.tipo === 'super') supers++;
        });
        assert.equal(p.fase, 'fin');
        assert.equal(p.super[0].carga, 0);   // la barra del equipo no se usa en el gacha
    }
    for (const k of ['0:1', '0:2', '0:3', '1:1', '1:2', '1:3']) assert.ok(jugadas.has(k), k);
    assert.ok(supers > 0);
    assert.ok(estados.has('Lento') && estados.has('Aturdido'));
});

test('partido del gacha: botones y energía de la persona', () => {
    const p = crearPartido({ miEquipo: equipoPrueba('A'), rival: { jugadores: equipoPrueba('B') }, nivel: 1, semilla: 4, gacha: { energiaInicial: 3 } });
    for (let i = 0; i < 200; i++) paso(p, 1 / 120, {}, {});
    const j = p.jugadores[p.controlado];
    assert.equal(p.balon.dueno, j.i);
    const lista = jugadasActuales(p, j);
    assert.deepEqual(lista.map(x => x.cuando), ['balon', 'balon', 'balon']);
    const antes = p.gacha.energia[0].valor;
    assert.equal(motivoJugada(p, j, 0), '');
    paso(p, 1 / 120, { jugada: 1 }, {});
    assert.equal(p.gacha.energia[0].valor, antes - lista[0].costo);
    p.gacha.energia[0].valor = 0;
    assert.equal(motivoJugada(p, j, 0), 'energia');
    assert.equal(usarJugada(p, j, 0), false);
    p.gacha.energia[0].valor = 10;
    j.ef.silencio = 2;
    assert.equal(motivoJugada(p, j, 0), 'silencio');
});

test('partido normal (torneo): sin gacha no hay energía, estados ni furia', () => {
    const p = simular({ semilla: 7 });
    assert.equal(p.gacha, null);
    assert.ok(p.jugadores.every(j => j.ef === undefined && j.furia === undefined));
    assert.deepEqual(jugadasActuales(p, p.jugadores[1]), []);
});

// ---------------- Fases 3 y 4: progreso, economía, sobres y candados

import {
    desbloqueado, textoCandado, nivelMaximoJugador, motivoEstrella, subirEstrella, motivoAscenso, ascender, costoEntrenar,
    motivoHabilidad, mejorarHabilidad, motivoPuerta, abrirPuerta, kitJugador, quimica, COSTO_ESTRELLA,
} from '../public/js/juego/gacha/progreso.js';
import {
    sortearSobre, jugadorDeCarta, aplicarSobre, GARANTIA_LEYENDA, TIENDAS, articulosDe, motivoCompra, comprar, tiendaAbierta,
    candadoTienda, motivoArma, mejorarArma, equiparAlma, espaciosAlma, bonosEquipamiento, pisoTorre, MISIONES, avanzarMisiones,
    cobrarMision, ganar, TOPE_MONEDAS_DIA, eventoDe, fichasPartido, articulosMercado,
} from '../public/js/juego/gacha/economia.js';
import { normalizarUsuario } from '../public/js/juego/gacha/reglas.js';

/** Cuenta con equipo en un nivel de cuenta dado (XP que cuadra con el nivel). */
const enNivel = (nivel, extra = {}) => normalizarUsuario({ ...conEquipo(), xpCuenta: XP_CUENTA[nivel], nivelCuenta: nivel, ...extra }, T0);
const con = (u, id, cambios) => ({ ...u, jugadores: { ...u.jugadores, [id]: { ...u.jugadores[id], ...cambios } } });

test('candados: cada mecánica se abre en su nivel y el texto lo dice', () => {
    assert.equal(desbloqueado(2, 'estrellas'), false);
    assert.equal(desbloqueado(3, 'estrellas'), true);
    assert.equal(textoCandado('torre'), 'Se desbloquea en nivel 12');
    assert.equal(tiendaAbierta(4, 'general'), false);
    assert.equal(tiendaAbierta(5, 'general'), true);
    assert.equal(candadoTienda('arena'), 'Se desbloquea en nivel 15');
});

test('estrellas: cuestan fragmentos y suben el nivel máximo', () => {
    const j = { ...nuevoJugador(), fragmentos: 15 };
    assert.equal(nivelMaximoJugador({ ...j, categoria: 'B' }), 20);   // 1★ limita a 20 aunque B dé 30
    assert.match(motivoEstrella(j, 2), /nivel 3/);
    assert.equal(motivoEstrella(j, 3), '');
    const s = subirEstrella(j);
    assert.equal(s.estrellas, 2);
    assert.equal(s.fragmentos, 15 - COSTO_ESTRELLA[2]);
    assert.equal(nivelMaximoJugador({ ...s, categoria: 'B' }), 30);
    assert.match(motivoEstrella(s, 3), /Faltan/);
});

test('ascenso: pide nivel, fragmentos y monedas; máximo 1 por día', () => {
    let u = enNivel(4);
    u = con(u, 'a', { nivel: 20, fragmentos: 25 });
    u = { ...u, recursos: { ...u.recursos, monedas: 5000 } };
    assert.equal(motivoAscenso(u, 'a'), '');
    const n = ascender(u, 'a');
    assert.equal(n.jugadores.a.categoria, 'B');
    assert.equal(n.jugadores.a.fragmentos, 5);
    assert.equal(n.recursos.monedas, 3000);
    assert.ok(motivoAscenso(con(n, 'a', { nivel: 30, fragmentos: 99 }), 'a'));   // ya ascendió hoy
    assert.match(motivoAscenso(enNivel(3), 'a'), /nivel 4/);
    assert.equal(costoEntrenar(1), 140);
});

test('habilidades y potencial: candado, costo y efecto en el kit', () => {
    let u = enNivel(5, { recursos: { ...conEquipo().recursos, monedas: 10000, libroHabilidad: 5 } });
    assert.equal(motivoHabilidad(u, 'a', 0), '');
    u = mejorarHabilidad(u, 'a', 0);
    assert.equal(u.jugadores.a.habilidades[0], 2);
    assert.equal(u.recursos.libroHabilidad, 4);
    assert.match(motivoHabilidad(enNivel(4), 'a', 0), /nivel 5/);
    assert.match(motivoPuerta(u, 'a'), /nivel 15/);
    let v = enNivel(15, { recursos: { ...conEquipo().recursos, monedas: 10000, materialPotencial: 10 } });
    v = con(v, 'a', { categoria: 'A' });
    assert.equal(motivoPuerta(v, 'a'), '');
    v = abrirPuerta(v, 'a');
    assert.equal(v.jugadores.a.potencial, 1);
    assert.ok(kitJugador(v.jugadores.a, 15).jugadas[0] > kitJugador(u.jugadores.b, 15).jugadas[0]);
});

test('química: formación, estilos y vínculos se abren por nivel', () => {
    const bases = IDS.map((id, i) => ({ id, estilo: i < 3 ? 'goleador' : 'muro', vinculo: i < 2 ? '2015' : null }));
    const bajo = quimica(bases, '2-1-2', 1);
    assert.ok(bajo.lineas.length > 0 && bajo.lineas.every(l => !l.abierto));
    assert.deepEqual(bajo.porJugador.a, {});
    const alto = quimica(bases, '2-1-2', 10);
    assert.ok(alto.lineas.every(l => l.abierto));
    assert.ok(Object.values(alto.porJugador.a).some(v => v > 0));
    assert.ok(Object.keys(alto.porJugador.a).length >= Object.keys(alto.porJugador.f).length);
});

test('sobres: leyenda segura a los 60, el de 10 trae épico y la carta elige jugador', () => {
    const r = sortearSobre('uno', GARANTIA_LEYENDA - 1, () => 0.99);
    assert.equal(r.cartas[0].rareza, 'leyenda');
    assert.equal(r.contador, 0);
    const d = sortearSobre('diez', 0, () => 0.99);
    assert.equal(d.cartas.length, 10);
    assert.ok(d.cartas.some(k => k.rareza === 'epico'));
    assert.equal(d.contador, 10);
    const cat = Array.from({ length: 50 }, (_, i) => ({ id: `j${i}`, media: 40 + i }));
    assert.equal(jugadorDeCarta(cat, { rareza: 'leyenda', r: 0 }), 'j49');
    const n = jugadorDeCarta(cat, { rareza: 'normal', r: 0.5 });
    assert.ok(Number(n.slice(1)) < 30);
    const u = aplicarSobre({ ...conEquipo(), recursos: { ...conEquipo().recursos, diamantes: 40 } }, cat, { cartas: [{ rareza: 'leyenda', r: 0 }], contador: 0, gastado: 30, costo: 30 });
    assert.equal(u.usuario.recursos.diamantes, 10);
    assert.equal(u.usuario.inventario.fragmentos.j49, 20);
    assert.equal(u.usuario.gacha.gastado, 30);
});

test('tiendas: límite por reinicio, precio y fragmentos al elegido', () => {
    let u = enNivel(5, { recursos: { ...conEquipo().recursos, monedas: 100000 } });
    const art = articulosDe('general', u.uid, T0).find(a => a.id === 'libro');
    for (let i = 0; i < art.limite; i++) {
        assert.equal(motivoCompra(u, 'general', art, T0), '');
        u = comprar(u, 'general', art, T0, { elegir: () => 'a' }).usuario;
    }
    assert.equal(u.recursos.libroHabilidad, art.limite);
    assert.match(motivoCompra(u, 'general', art, T0), /reinicio/);
    assert.equal(motivoCompra(u, 'general', art, T0 + DIA_MS), '');   // al día siguiente se reinicia
    const frag = articulosDe('general', u.uid, T0).find(a => a.id === 'frag_equipo');
    const r = comprar(u, 'general', frag, T0, { elegir: () => 'b' });
    assert.equal(r.usuario.jugadores.b.fragmentos, 5);
    assert.ok(validarSync(enNivel(5), { ...r.usuario, recursos: { ...r.usuario.recursos, monedas: 0 } }, { ahora: T0, referencia: T0 }).ok);
    // El mercado misterioso cambia cada 8 h pero es el mismo en todos los teléfonos
    assert.deepEqual(articulosMercado('u1', T0), articulosMercado('u1', T0 + 1000));
});

test('botín, almas y equipamiento: candados y bonos al partido', () => {
    let u = enNivel(20, { recursos: { ...conEquipo().recursos, monedas: 100000 } });
    assert.match(motivoArma(u, 'a'), /SR/);
    u = con(u, 'a', { categoria: 'SR', nivel: 50, estrellas: 5, fragmentos: 50 });
    assert.equal(motivoArma(u, 'a'), '');
    u = mejorarArma(u, 'a');
    assert.equal(u.jugadores.a.arma.nivel, 1);
    assert.ok(bonosEquipamiento(u, 'a').mult.tiro > 0);
    assert.equal(espaciosAlma('C'), 0);
    assert.equal(espaciosAlma('SP'), 3);
    let v = enNivel(18, { inventario: { almas: { alma_critico: 1 }, equipo: {}, fragmentos: {} } });
    v = con(v, 'a', { categoria: 'S' });
    v = equiparAlma(v, 'a', 0, 'alma_critico');
    assert.equal(v.jugadores.a.almas[0], 'alma_critico');
    assert.equal(v.inventario.almas.alma_critico, 0);
    assert.ok(bonosEquipamiento(v, 'a').combate.critico > 0);
    assert.equal(equiparAlma(v, 'b', 0, 'alma_critico'), v);   // ya no quedan
});

test('torre, misiones, eventos y tope de monedas', () => {
    assert.equal(pisoTorre(1).categoria, 'C');
    assert.ok(pisoTorre(5).premio.alma);
    assert.ok(pisoTorre(20).inteligencia > pisoTorre(1).inteligencia);
    let u = enNivel(2);
    u = avanzarMisiones(u, Object.fromEntries(MISIONES.map(m => [m.id, m.meta])));
    for (const m of MISIONES) u = cobrarMision(u, m.id);
    u = cobrarMision(u, 'todas');
    assert.equal(cobrarMision(u, 'todas'), null);
    assert.equal(u.recursos.diamantes, MISIONES.length * 20 + 50);
    assert.ok(validarSync(enNivel(2), u, { ahora: T0, referencia: T0 }).ok);
    assert.equal(avanzarMisiones(enNivel(1), { jugar3: 1 }).diario.misiones.jugar3, undefined);   // nivel 1: sin misiones
    const g = ganar({ ...u, diario: { ...u.diario, monedas: TOPE_MONEDAS_DIA - 100 } }, { monedas: 500, medallasTorre: 10 });
    assert.equal(g.dado.monedas, 100);
    assert.equal(g.dado.medallasTorre, 10);
    assert.notEqual(eventoDe(T0).clave, eventoDe(T0 + 7 * DIA_MS).clave);
    assert.equal(fichasPartido({ id: 'goleador' }, { gano: true, golesFavor: 2 }), 70);
    assert.equal(fichasPartido({ id: 'muralla' }, { gano: false, golesContra: 0 }), 40);
});

test('partido del gacha en nivel 1: la jugada 3 queda bloqueada', () => {
    const p = crearPartido({ miEquipo: equipoPrueba('A'), rival: { jugadores: equipoPrueba('B') }, nivel: 1, semilla: 4, gacha: { energiaInicial: 3, nivelCuenta: 1 } });
    for (let i = 0; i < 200; i++) paso(p, 1 / 120, {}, {});
    const j = p.jugadores[p.controlado];
    p.gacha.energia[0].valor = 10;
    assert.equal(motivoJugada(p, j, 2), 'bloqueada');
    assert.equal(usarJugada(p, j, 2), false);
    assert.equal(motivoJugada(p, j, 0), '');
});

test('worker: sobres en el servidor (gratis 1 al día, diamantes y sync que cuadra)', async () => {
    const { pedir, reloj } = worker();
    const c = await pedir('POST', '/cuenta/crear');
    const token = c.datos.token;
    const g = await pedir('POST', '/sobre/abrir', { tipo: 'gratis', diamantes: 0 }, { token });
    assert.equal(g.status, 200);
    assert.equal(g.datos.cartas.length, 1);
    assert.equal(g.datos.costo, 0);
    assert.equal((await pedir('POST', '/sobre/abrir', { tipo: 'gratis', diamantes: 0 }, { token })).status, 409);
    assert.equal((await pedir('POST', '/sobre/abrir', { tipo: 'uno', diamantes: 10 }, { token })).status, 400);
    const u = await pedir('POST', '/sobre/abrir', { tipo: 'uno', diamantes: 30 }, { token });
    assert.equal(u.status, 200);
    assert.equal(u.datos.gastado, 30);
    const e = await pedir('GET', '/sobre/estado', null, { token });
    assert.equal(e.datos.gastado, 30);
    assert.equal(e.datos.contador, 2);
    // La subida debe traer lo mismo que dice el servidor
    reloj.t += 1000;
    const datos = ponerEquipoInicial(c.datos.datos, IDS);
    const mal = await pedir('POST', '/sync', { version: 1, datos }, { token });
    assert.equal(mal.status, 422);
    assert.match(mal.datos.error, /no cuadran/);
    const bien = await pedir('POST', '/sync', { version: 1, datos: { ...datos, gacha: { ...datos.gacha, gastado: 30, contadorGarantia: 2 } } }, { token });
    assert.equal(bien.status, 200);
});
