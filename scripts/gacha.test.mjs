// Juego gacha de la Copa Cantera: reglas (public/js/juego/gacha/reglas.js), catálogo y el Worker de
// Cloudflare (gacha-worker/src/manejador.js) con el repositorio en memoria.
import { test } from 'node:test';
import { agregarAlma, equiparAlmaLeyenda } from '../public/js/juego/gacha/almas.js';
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
import { firmarToken, verificarToken, firmarTokenAdmin, esAdmin } from '../gacha-worker/src/token.js';
import { huellaClave, claveCorrecta } from '../gacha-worker/src/clave.js';
import { LIMITES_ADMIN } from '../gacha-worker/src/admin.js';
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

test('categorías: C a SSS activas (SP, SS y SSS solo con base UR); el nivel máximo lo pone la categoría', () => {
    assert.deepEqual(CATEGORIAS.filter(c => c.activa).map(c => c.id), ['C', 'B', 'A', 'S', 'SR', 'SSR', 'UR', 'SP', 'SS', 'SSS']);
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
    assert.equal(nivelCuentaDeXp(25300), 40);
    assert.deepEqual(avanceCuenta(140), { nivel: 1, siguiente: 2, faltan: 140, avance: 0.5 });
    assert.equal(avanceCuenta(30000).siguiente, 43);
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
    assert.deepEqual(u.jugadores.a, { ...nuevoJugador(), invertido: {} });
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
    // Tope de 50 niveles de cuenta por día (desde el nivel con que empezó)
    assert.equal(LIMITES_DIA.nivelesCuenta, 50);
    const mucho = aplicarPremios(u, { xpCuenta: 1e9, monedas: 0, xpJugadores: {} }, T0);
    assert.equal(mucho.usuario.nivelCuenta, 51);
    assert.equal(mucho.usuario.xpCuenta, XP_CUENTA[52] - 1);
    // Una cuenta nueva sí pasa del 6 el primer día
    assert.equal(aplicarPremios(u, { xpCuenta: 25300, monedas: 0, xpJugadores: {} }, T0).usuario.nivelCuenta, 40);
    // Al otro día se reinician los topes
    const manana = aplicarPremios(mucho.usuario, { xpCuenta: 100, monedas: 10, xpJugadores: {} }, T0 + DIA_MS);
    assert.equal(manana.real.xpCuenta, 100);
    assert.equal(manana.usuario.diario.nivelInicio, 51);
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
        [{ ...previo, xpCuenta: XP_CUENTA[60], nivelCuenta: 60 }, /demasiados niveles/],
        [{ ...previo, jugadores: { ...previo.jugadores, a: { ...previo.jugadores.a, nivel: 21 } } }, /arriba de su máximo/],
        [{ ...previo, jugadores: { ...previo.jugadores, a: { ...previo.jugadores.a, categoria: 'SS' } } }, /base C no llega a SS/],
        [{ ...previo, jugadores: { ...previo.jugadores, a: { ...previo.jugadores.a, categoria: 'B' } } }, /Ascenso antes de tiempo/],
        [{ ...previo, jugadores: { ...previo.jugadores, a: { ...previo.jugadores.a, categoria: 'XX' } } }, /Categoría inválida/],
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
function worker(extra = {}) {
    const reloj = { t: T0 };
    const repo = repoMemoria();
    const manejar = crearManejador({ repo, secreto: 'prueba', origenes: [ORIGEN], ahora: () => reloj.t, ...extra });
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
    motivoHabilidad, mejorarHabilidad, motivoPotencial, usarPotencial, puntosPuerta, puntosPotencialTotal, bonoPuntosPotencial, esenciaPiso, factorRango, costoHabilidad, kitJugador, quimica, COSTO_ESTRELLA,
} from '../public/js/juego/gacha/progreso.js';
import {
    sortearSobre, agruparCartas, SOBRES, jugadorDeCarta, aplicarSobre, GARANTIA_LEYENDA, TIENDAS, articulosDe, motivoCompra, comprar, tiendaAbierta,
    estadoMision, probabilidadesSobre, candadoTienda, motivoArma, mejorarArma, bonosEquipamiento, pisoTorre, MISIONES, avanzarMisiones,
    cobrarMision, ganar, TOPE_MONEDAS_DIA, eventoDe, fichasPartido, articulosMercado,
} from '../public/js/juego/gacha/economia.js';
import { normalizarUsuario, REGALO_INICIO } from '../public/js/juego/gacha/reglas.js';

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
    assert.match(motivoPotencial(u, 'a'), /nivel 15/);
    // Potencial: 7 puertas con esencia de la torre; la 1.ª pide 980 en C y cada una 20 % más
    let v = enNivel(15, { recursos: { ...conEquipo().recursos, monedas: 0, materialPotencial: 1400 } });
    assert.equal(puntosPuerta(1, 'C'), 980);
    assert.equal(puntosPuerta(2, 'C'), 1176);
    assert.equal(motivoPotencial(v, 'a'), '', 'no pide monedas');
    v = usarPotencial(v, 'a', 1400);
    assert.equal(v.jugadores.a.potencial, 1);
    assert.equal(v.jugadores.a.potencialPuntos, 420);
    assert.equal(v.recursos.materialPotencial, 0);
    assert.match(motivoPotencial(v, 'a'), /torre/);
    assert.ok(kitJugador(v.jugadores.a, 15).jugadas[0] > kitJugador(u.jugadores.b, 15).jugadas[0]);
    assert.ok(bonoPuntosPotencial(v.jugadores.a) > 0, 'cada esencia sube estadísticas');
    // la 6.ª y 7.ª piden nivel 40; un C llena las 7 con ~12,700 y un SSS con ~98,000
    let w = usarPotencial(enNivel(15, { recursos: { ...conEquipo().recursos, materialPotencial: 999999 } }), 'a', 999999);
    assert.equal(w.jugadores.a.potencial, 5);
    w = usarPotencial(enNivel(40, { recursos: { ...conEquipo().recursos, materialPotencial: 999999 } }), 'a', 999999);
    assert.equal(w.jugadores.a.potencial, 7);
    assert.equal(w.recursos.materialPotencial, 999999 - puntosPotencialTotal('C'));
    assert.ok(Math.abs(bonoPuntosPotencial(w.jugadores.a) - 0.2) < 1e-9);
    assert.ok(puntosPotencialTotal('SSS') >= 94000 && puntosPotencialTotal('SSS') <= 102000);
    assert.ok(puntosPotencialTotal('C') > 12000 && puntosPotencialTotal('C') < 13500);
    // mínimo un mes por jugador: ni con el tope diario se llenan las 7 de un C en menos de 30 días
    assert.ok(puntosPotencialTotal('C') / TOPES_RECURSOS_DIA.materialPotencial >= 30);
    // y el tope alcanza lo que da jugar al máximo: 10 pisos de torre al día más la tienda de la torre
    assert.ok(esenciaPiso(200) * 10 + 90 / 7 <= TOPES_RECURSOS_DIA.materialPotencial);
    // un rango alto pide más para todo
    assert.ok(factorRango('SSS') > factorRango('SR') && factorRango('SR') > factorRango('C'));
    assert.ok(costoHabilidad(3, 'SSS').monedas > costoHabilidad(3, 'C').monedas);
    assert.ok(costoEntrenar(10, null, 'SS') > costoEntrenar(10));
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
    // Almas de leyenda (almas.js): 4 espacios por jugador y suman al partido
    let v = agregarAlma(enNivel(18), 'pele', 1, 1);
    v = equiparAlmaLeyenda(v, 'a', 0, 'pele:1');
    assert.equal(v.jugadores.a.almas[0], 'pele:1');
    assert.ok(bonosEquipamiento(v, 'a').combate.critico > 0);
    assert.ok(bonosEquipamiento(v, 'a').mult.tiro > 0);
    assert.equal(equiparAlmaLeyenda(v, 'b', 0, 'pele:1'), v);   // ya la lleva otro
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
    assert.equal(u.recursos.diamantes, REGALO_INICIO.diamantes + MISIONES.length * 20 + 50);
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
    // Azar fijo sin leyendas: una leyenda regresa el contador a 0 y la prueba fallaba de vez en cuando
    const { pedir, reloj } = worker({ aleatorio: (n) => n - 1 });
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

test('worker: una leyenda regresa a 0 el contador de garantía', async () => {
    let leyenda = false;
    // El sorteo pide números hasta 1e9: 0 es leyenda y el más alto, normal
    const { pedir } = worker({ aleatorio: (n) => (leyenda && n === 1e9 ? 0 : n - 1) });
    const { token } = (await pedir('POST', '/cuenta/crear')).datos;
    const abrir = async () => (await pedir('POST', '/sobre/abrir', { tipo: 'uno', diamantes: 1000 }, { token })).datos;
    assert.equal((await abrir()).contador, 1);
    leyenda = true;
    const r = await abrir();
    assert.equal(r.cartas[0].rareza, 'leyenda');
    assert.equal(r.contador, 0);
    assert.equal((await pedir('GET', '/sobre/estado', null, { token })).datos.contador, 0);
});

// ---------------- Fase 5: perfiles, resumen, arena, ranking, ayuda, clubes, jefe, guerra, doble y duelo

import { faltaParaSubir, rankingJugadores,
    paginar, fechasParaBajar, mezclarPerfiles, ARENA, arenaDe, escaleraArena, retablesArena, resultadoArena, semanaArena, diasParaReinicio, nombreBotArena, fuerzaBotArena, puestoPerfil, ranking, pedirAyuda, ayudaPendiente,
    usarAyuda, limpiarNombreClub, generarCodigoClub, codigoValido, danoJefe, jefeDe, rivalGuerra, resultadoDoble, TOPES_SOCIALES, JEFE,
} from '../public/js/juego/gacha/social.js';
import { armarResumen } from '../gacha-worker/src/manejador.js';

test('resumen: páginas de 600, hasta 3 días y perfiles mezclados sin el propio', () => {
    assert.equal(paginar(Array.from({ length: 1201 }, (_, i) => i)).length, 3);
    assert.deepEqual(paginar([]), [[]]);
    assert.deepEqual(fechasParaBajar(null, T0), ['2026-12-03', '2026-12-04', '2026-12-05']);
    assert.deepEqual(fechasParaBajar('2026-12-04', T0), ['2026-12-05']);
    assert.deepEqual(fechasParaBajar('2026-12-05', T0), []);
    const m = mezclarPerfiles({ x: { nombre: 'viejo' } }, [{ uid: 'x', perfil: { nombre: 'nuevo' } }, { uid: 'yo', perfil: { nombre: 'yo' } }], 'yo');
    assert.equal(m.x.nombre, 'nuevo');
    assert.equal(m.yo, undefined);
});

test('arena semanal: 100 puestos, empiezas en el 101, retas hasta 10 arriba e intercambias al ganar', () => {
    const al = IDS.map(id => ({ id, categoria: 'C', nivel: 1 }));
    const perfiles = Object.fromEntries([800, 1000, 1010, 1500, 3000].map((t, i) => [`p${i}`, { uid: `p${i}`, nombre: `P${i}`, poderTotal: t, alineacion: al }]));
    perfiles.corto = { uid: 'corto', poderTotal: 9999, alineacion: al.slice(0, 2) };   // sin 4 jugadores no entra
    const orden = escaleraArena(perfiles, 'yo');
    assert.equal(orden.length, ARENA.inicio);
    assert.equal(orden[ARENA.inicio - 1], 'yo');
    assert.equal(new Set(orden).size, ARENA.inicio);
    assert.ok(!orden.includes('corto'));
    assert.ok(orden.indexOf('p4') < orden.indexOf('p0'));                 // el más fuerte más arriba
    assert.equal(orden.filter(x => x.startsWith('bot:')).length, ARENA.puestos - 5);
    // Semana: de lunes a domingo, se reinicia el lunes
    assert.equal(semanaArena('2026-12-08'), '2026-12-07');
    assert.equal(semanaArena('2026-12-13'), '2026-12-07');
    assert.equal(semanaArena('2026-12-14'), '2026-12-14');
    assert.equal(diasParaReinicio('2026-12-07'), 7);
    assert.equal(diasParaReinicio('2026-12-13'), 1);
    // Estado inicial: puesto 101; la semana pasada no cuenta
    const u = { uid: 'yo', progreso: {} };
    const a = arenaDe(u, '2026-12-08', perfiles);
    assert.equal(a.puesto, 101);
    assert.equal(a.combates, 0);
    assert.deepEqual(retablesArena(101), [91, 92, 93, 94, 95, 96, 97, 98, 99, 100]);
    assert.deepEqual(retablesArena(5), [1, 2, 3, 4]);
    assert.deepEqual(retablesArena(1), []);
    // Fuera de alcance no se vale
    assert.equal(resultadoArena(a, 90, true, '2026-12-08'), null);
    // Ganar al 91: cambian de lugar
    const rival = a.orden[90];
    const g = resultadoArena(a, 91, true, '2026-12-08');
    assert.equal(g.puesto, 91);
    assert.equal(g.arena.orden[90], 'yo');
    assert.equal(g.arena.orden[100], rival);
    assert.equal(g.puntosArena, ARENA.puntosGana);
    // Perder: te quedas igual, pero gasta combate
    const p = resultadoArena(a, 95, false, '2026-12-08');
    assert.equal(p.puesto, 101);
    assert.equal(p.arena.combates, 1);
    assert.equal(p.puntosArena, ARENA.puntosPierde);
    // Lo guardado se respeta en la misma semana y se reinicia en la siguiente
    const u2 = { uid: 'yo', progreso: { arena: g.arena } };
    assert.equal(arenaDe(u2, '2026-12-10', perfiles).puesto, 91);
    assert.equal(arenaDe(u2, '2026-12-10', perfiles).combates, 0);           // otro día, combates nuevos
    assert.equal(arenaDe(u2, '2026-12-08', perfiles).combates, 1);
    assert.equal(arenaDe(u2, '2026-12-14', perfiles).puesto, 101);
    // 5 combates al día como máximo
    assert.equal(resultadoArena({ ...a, combates: ARENA.combatesDia }, 95, true, '2026-12-08'), null);
    // Rivales de práctica: 100 nombres distintos y más fuertes arriba
    assert.equal(new Set(Array.from({ length: 100 }, (_, i) => nombreBotArena(i + 1))).size, 100);
    assert.ok(fuerzaBotArena(1) > fuerzaBotArena(50) && fuerzaBotArena(50) > fuerzaBotArena(100));
});

test('ranking: por poder y por puesto de arena de la semana', () => {
    const al = IDS.map(id => ({ id, categoria: 'C', nivel: 1 }));
    const perfiles = Object.fromEntries([800, 1000, 1010, 1500, 3000].map((t, i) => [`p${i}`, { uid: `p${i}`, nombre: `P${i}`, poderTotal: t, alineacion: al, arena: 50 + i, arenaSemana: '2026-12-07' }]));
    perfiles.viejo = { uid: 'viejo', nombre: 'V', poderTotal: 1, arena: 1, arenaSemana: '2026-11-30' };   // otra semana: 101
    const k = ranking(perfiles, { uid: 'u1', nombre: 'Yo', poderTotal: 1200, nivelCuenta: 20 }, 'poder');
    assert.equal(k.mio.lugar, 3);
    assert.equal(k.lista[0].valor, 3000);
    const r = ranking(perfiles, { uid: 'u1', nombre: 'Yo', arena: 10, arenaSemana: '2026-12-07' }, 'arena', 50, '2026-12-07');
    assert.equal(r.lista[0].uid, 'u1');
    assert.equal(r.lista[1].valor, 50);
    assert.equal(puestoPerfil(perfiles.viejo, '2026-12-07'), 101);
    assert.equal(puestoPerfil({ arena: 1000 }, '2026-12-07'), 101);        // perfiles con trofeos de antes
});

test('ayuda de amigos: 1 al día desde el nivel 9 y se gasta al usarla', () => {
    const perfil = { nombre: 'Ana', alineacion: [{ id: 'z', categoria: 'S', nivel: 40, estrellas: 3, habilidades: [1, 1, 1, 1] }] };
    assert.equal(pedirAyuda(enNivel(8), perfil, 0, '2026-12-05'), null);
    const u = pedirAyuda(enNivel(9), perfil, 0, '2026-12-05');
    assert.equal(ayudaPendiente(u, '2026-12-05').jugador.id, 'z');
    assert.equal(ayudaPendiente(usarAyuda(u), '2026-12-05'), null);
    assert.equal(pedirAyuda(usarAyuda(u), perfil, 0, '2026-12-05'), null);
    assert.ok(validarSync(enNivel(9), u, { ahora: T0, referencia: T0 }).ok);
});

test('clubes: nombre, código, jefe semanal, guerra emparejada y partido doble', () => {
    assert.equal(limpiarNombreClub('  Los <Toros>  '), 'Los Toros');
    assert.equal(limpiarNombreClub('ab'), '');
    const codigo = generarCodigoClub((n) => n - 1);
    assert.ok(codigoValido(codigo));
    assert.equal(codigoValido('ABC10O'), false);
    assert.ok(danoJefe({ gano: true, goles: 3 }) > danoJefe({ gano: false, goles: 3 }));
    assert.equal(danoJefe({ gano: true, goles: 99 }), 30000);
    assert.equal(jefeDe({ jefe: { semana: -1, vida: 5 } }, T0).vida, JEFE.vida);   // semana nueva, jefe nuevo
    const ids = ['A', 'B', 'C', 'D', 'E'];
    for (const s of [0, 1, 2]) {
        for (const id of ids) {
            const r = rivalGuerra(ids, id, s);
            assert.ok(r && r !== id, `${id} semana ${s}`);
        }
        assert.equal(rivalGuerra(ids, rivalGuerra(ids, 'A', s), s) === 'A' || ids.length % 2 === 1, true);
    }
    assert.equal(rivalGuerra(['A'], 'A', 0), null);
    assert.equal(resultadoDoble({ gano: true, golesFavor: 3, golesContra: 0 }, { gano: false, golesFavor: 0, golesContra: 1 }), true);
    assert.equal(resultadoDoble({ gano: true, golesFavor: 1, golesContra: 0 }, { gano: false, golesFavor: 0, golesContra: 3 }), false);
    assert.equal(resultadoDoble({ gano: true }, { gano: true }), true);
});

test('validar sync de fase 5: topes de monedas sociales, arena semanal, y el club lo pone el servidor', () => {
    const p = enNivel(15);
    const ok = (n, extra = {}) => validarSync(p, n, { ahora: T0, referencia: T0, ...extra });
    assert.match(ok({ ...p, recursos: { ...p.recursos, puntosArena: TOPES_SOCIALES.puntosArena + 1 } }).motivo, /puntosArena/);
    assert.ok(ok({ ...p, recursos: { ...p.recursos, puntosArena: TOPES_SOCIALES.puntosArena } }).ok);
    // Arena semanal: escalera válida, puesto que cuadre y sin subir más de 10 por combate
    const uid = p.uid;
    const orden = escaleraArena({}, uid);
    const subir = (de, a) => { const o = [...orden]; [o[de - 1], o[a - 1]] = [o[a - 1], o[de - 1]]; return o; };
    const arena = (o, puesto, extra = {}) => ({ ...p, progreso: { ...p.progreso, arena: { semana: '2026-11-30', orden: o, puesto, dia: '2026-12-05', combates: 1, mejor: puesto, ...extra } } });
    assert.ok(ok(arena(subir(101, 91), 91)).ok);
    assert.match(ok(arena(subir(101, 40), 40)).motivo, /Subiste demasiado/);
    assert.match(ok(arena(subir(101, 91), 50)).motivo, /Puesto de arena/);
    assert.match(ok(arena(orden.slice(1), 100)).motivo, /Arena inválida/);
    assert.match(ok(arena(orden, 101, { combates: 6 })).motivo, /combates/);
    assert.ok(ok({ ...p, progreso: { ...p.progreso, arena: { trofeos: 1025, dia: '2026-12-05', combates: 1 } } }).ok);   // juego viejo en caché
    const p14 = enNivel(14);
    assert.match(validarSync(p14, { ...p14, progreso: { ...p14.progreso, arena: { semana: '2026-11-30', orden: escaleraArena({}, p14.uid), puesto: 101, combates: 1 } } }, { ahora: T0, referencia: T0 }).motivo, /Arena antes/);
    const v = ok({ ...p, club: { id: 'TRAMPA' } }, { club: 'ABCDEF' });
    assert.equal(v.datos.club.id, 'ABCDEF');
    assert.equal(ok({ ...p, club: { id: 'TRAMPA' } }, { club: null }).datos.club.id, null);
});

test('worker fase 5: resumen diario por Cron y descarga sin token', async () => {
    const { pedir, reloj, repo } = worker();
    const c = await pedir('POST', '/cuenta/crear');
    const datos = { ...ponerEquipoInicial(c.datos.datos, IDS), nombre: 'Ana' };
    assert.equal((await pedir('POST', '/sync', { version: 1, datos }, { token: c.datos.token })).status, 200);
    assert.equal((await pedir('GET', '/resumen/2026-12-05/0')).status, 404);
    reloj.t += 1000;
    const r = await armarResumen(repo, reloj.t);
    assert.deepEqual(r, { fecha: '2026-12-05', perfiles: 1, paginas: 1 });
    const g = await pedir('GET', '/resumen/2026-12-05/0');
    assert.equal(g.status, 200);
    assert.equal(g.datos.perfiles[0].perfil.nombre, 'Ana');
    assert.equal(g.datos.perfiles[0].perfil.claveAcceso, undefined);
    assert.equal(g.datos.perfiles[0].perfil.recursos, undefined);
    assert.match(g.res.headers.get('Cache-Control'), /max-age=86400/);
    // Al día siguiente solo van los que cambiaron
    reloj.t += DIA_MS;
    assert.equal((await armarResumen(repo, reloj.t)).perfiles, 0);
});

test('worker fase 5: club, jefe 1 vez al día, guerra entre 2 clubes y el club en el sync', async () => {
    const { pedir, reloj, repo } = worker();
    const cuenta = async (nivel) => {
        const c = await pedir('POST', '/cuenta/crear');
        const u = repo.usuarios.get(c.datos.uid);
        u.datos = { ...ponerEquipoInicial(u.datos, IDS), xpCuenta: XP_CUENTA[nivel], nivelCuenta: nivel };
        return c.datos.token;
    };
    const chico = await cuenta(19);
    assert.equal((await pedir('POST', '/club/crear', { nombre: 'Los Toros' }, { token: chico })).status, 403);
    const a = await cuenta(32), b = await cuenta(32);
    const cr = await pedir('POST', '/club/crear', { nombre: 'Los Toros' }, { token: a });
    assert.equal(cr.status, 200);
    const codigo = cr.datos.club.id;
    assert.ok(codigoValido(codigo));
    assert.equal((await pedir('POST', '/club/unirse', { codigo }, { token: a })).status, 409);
    assert.equal((await pedir('POST', '/club/unirse', { codigo: 'ZZZZZZ' }, { token: b })).status, 404);
    assert.equal((await pedir('POST', '/club/unirse', { codigo }, { token: b })).status, 200);
    const info = await pedir('GET', '/club', null, { token: b });
    assert.equal(info.datos.club.miembros.length, 2);
    // Jefe
    const j = await pedir('POST', '/club/jefe', { gano: true, goles: 2 }, { token: a });
    assert.equal(j.status, 200);
    assert.equal(j.datos.dano, danoJefe({ gano: true, goles: 2 }));
    assert.equal((await pedir('POST', '/club/jefe', { gano: true, goles: 2 }, { token: a })).status, 409);
    assert.equal((await pedir('POST', '/club/jefe/cobrar', {}, { token: a })).status, 409);   // sigue en pie
    // Guerra: con un solo club no hay rival
    assert.equal((await pedir('GET', '/club/guerra', null, { token: a })).datos.rival, null);
    const c2 = await cuenta(32);
    await pedir('POST', '/club/crear', { nombre: 'Las Águilas' }, { token: c2 });
    const gu = await pedir('GET', '/club/guerra', null, { token: a });
    assert.equal(gu.datos.rival.nombre, 'Las Águilas');
    for (let i = 0; i < 3; i++) assert.equal((await pedir('POST', '/club/guerra', { gano: true }, { token: a })).status, 200);
    assert.equal((await pedir('POST', '/club/guerra', { gano: true }, { token: a })).status, 409);
    assert.equal((await pedir('GET', '/club/guerra', null, { token: b })).datos.puntos, 9);
    // El sync pone el club del servidor aunque el teléfono diga otro
    reloj.t += 1000;
    const fila = await repo.obtenerUsuario([...repo.miembros.keys()][0]);
    const s = await pedir('POST', '/sync', { version: 1, datos: { ...fila.datos, club: { id: 'OTRO12' } } }, { token: a });
    assert.equal(s.status, 200);
    assert.equal(repo.usuarios.get([...repo.miembros.keys()][0]).datos.club.id, codigo);
    // Salir: el líder pasa al siguiente; el último en salir borra el club
    assert.equal((await pedir('POST', '/club/salir', {}, { token: a })).status, 200);
    assert.equal((await repo.obtenerClub(codigo)).lider !== undefined, true);
    await pedir('POST', '/club/salir', {}, { token: b });
    assert.equal(await repo.obtenerClub(codigo), null);
});

test('partido de 4 y duelo: el motor juega con 4 y con 2 por equipo', () => {
    for (const n of [4, 2]) {
        const eq = (p) => equipoPrueba(p).slice(0, n);
        const p = crearPartido({ miEquipo: eq('A'), rival: { jugadores: eq('B') }, nivel: 3, autopiloto: true, semilla: 3, gacha: { energiaInicial: 3, nivelCuenta: 20 } });
        for (let t = 0; t < 120 * 220 && p.fase !== 'fin'; t++) { paso(p, 1 / 120, {}, {}); p.eventos.length = 0; }
        assert.equal(p.fase, 'fin');
        assert.equal(p.jugadores.length, 2 * n);
    }
});

test('regalo de inicio: 10,000 diamantes y 100,000 monedas una sola vez', () => {
    const base = { ...conEquipo(), regaloInicio: undefined };
    delete base.regaloInicio;
    const antes = base.recursos;
    const u = normalizarUsuario(base, T0);
    assert.equal(u.regaloInicio, true);
    assert.equal(u.recursos.diamantes, (antes.diamantes || 0) + 10000);
    assert.equal(u.recursos.monedas, (antes.monedas || 0) + 100000);
    // No se vuelve a dar
    assert.equal(normalizarUsuario(u, T0).recursos.diamantes, u.recursos.diamantes);
    // El servidor lo acepta la primera vez
    assert.ok(validarSync(base, u, { ahora: T0, referencia: T0 }).ok);
    // Pero no si ya lo tenía, ni quitando la marca
    assert.equal(validarSync(u, { ...u, recursos: { ...u.recursos, diamantes: u.recursos.diamantes + 10000 } }, { ahora: T0, referencia: T0 }).ok, false);
    assert.equal(validarSync(u, { ...u, regaloInicio: false }, { ahora: T0, referencia: T0 }).ok, false);
});

// ---------------- Cancha a la mitad, turnos, balonazos, lesiones y modo historia

import { TURNOS, siguienteTurno, LESION, danoBalonazo } from '../public/js/juego/gacha/combate.js';
import { lesionActiva, lesionar, curarLesion, motivoCurar, minutosLesion } from '../public/js/juego/gacha/economia.js';
import {
    HISTORIA, CAPITULOS, nivelHistoria, historiaGanada, nivelAbierto, estrellasDe, motivoHistoria, resultadoHistoria, totalEstrellas,
} from '../public/js/juego/gacha/historia.js';
import { CANCHA_MITAD, CANCHA_NORMAL } from '../public/js/juego/cancha.js';
import { diaDe } from '../public/js/juego/gacha/reglas.js';

test('el gacha juega en la cancha de la mitad y el torneo en la normal', () => {
    const g = crearPartido({ miEquipo: equipoPrueba('A'), rival: { jugadores: equipoPrueba('B') }, nivel: 1, semilla: 2, gacha: { energiaInicial: 3 } });
    assert.equal(g.medidas.id, CANCHA_MITAD.id);
    const t = crearPartido({ miEquipo: equipoPrueba('A'), rival: { jugadores: equipoPrueba('B') }, nivel: 1, semilla: 2 });
    assert.equal(t.medidas.id, CANCHA_NORMAL.id);
    assert.ok(CANCHA_MITAD.ancho * CANCHA_MITAD.largo <= CANCHA_NORMAL.ancho * CANCHA_NORMAL.largo / 2 + 1);
});

test('turnos: el balón rota entre jugadores y se dispara todo el tiempo', () => {
    assert.equal(siguienteTurno(-1, 5), 0);
    assert.equal(siguienteTurno(4, 5), 0);
    assert.ok(TURNOS.relojMaquina < TURNOS.relojPersona);
    const p = crearPartido({ miEquipo: equipoPrueba('A'), rival: { jugadores: equipoPrueba('B') }, nivel: 3, autopiloto: true, semilla: 5, duracion: 60, gacha: { nivelCuenta: 40 } });
    const turnos = [0, 0];
    while (p.fase !== 'fin') { paso(p, 1 / 120); for (const e of p.eventos) if (e.tipo === 'turnoGacha') turnos[e.eq]++; p.eventos.length = 0; }
    assert.ok(turnos[0] > 3 && turnos[1] > 3, `turnos ${turnos}`);
    assert.ok(p.stats.tiros[0] + p.stats.tiros[1] >= 25, `tiros ${p.stats.tiros}`);   // ~1 tiro cada 2 s
    // Sin turnos (el torneo no tiene gacha): no hay eventos de turno
    const t = crearPartido({ miEquipo: equipoPrueba('A'), rival: { jugadores: equipoPrueba('B') }, nivel: 3, autopiloto: true, semilla: 5, duracion: 20 });
    let hay = false;
    while (t.fase !== 'fin') { paso(t, 1 / 120); if (t.eventos.some(e => e.tipo === 'turnoGacha' || e.tipo === 'balonazo')) hay = true; t.eventos.length = 0; }
    assert.equal(hay, false);
});

test('balonazos: la resistencia amortigua y en 0 de aguante sale lesionado', () => {
    assert.equal(danoBalonazo(LESION.velMinima - 1, 50), 0);
    assert.ok(danoBalonazo(30, 20) > danoBalonazo(30, 90));
    assert.ok(danoBalonazo(35, 50) > danoBalonazo(20, 50));
    let golpes = 0, lesiones = 0;
    for (const semilla of [1, 2, 3, 4]) {
        const p = crearPartido({ miEquipo: equipoPrueba('A'), rival: { jugadores: equipoPrueba('B') }, nivel: 3, autopiloto: true, semilla, duracion: 90, gacha: { nivelCuenta: 40 } });
        while (p.fase !== 'fin') {
            paso(p, 1 / 120);
            for (const e of p.eventos) {
                if (e.tipo === 'balonazo') { golpes++; assert.ok(e.dano > 0); }
                if (e.tipo === 'lesion') { lesiones++; assert.ok(p.jugadores[e.i].fuera > 0); }
            }
            p.eventos.length = 0;
        }
        assert.equal(p.gacha.lesiones.length, p.jugadores.filter(j => j.lesionado).length);
        // Siempre quedan al menos 2 de campo por equipo
        for (const eq of [0, 1]) assert.ok(p.jugadores.filter(j => j.eq === eq && j.rol !== 'portero' && !j.lesionado).length >= 2);
    }
    assert.ok(golpes > 10, `balonazos ${golpes}`);
    // El que viene lesionado empieza con la mitad de aguante
    const eq = equipoPrueba('A'); eq[2] = { ...eq[2], lesionado: true };
    const p = crearPartido({ miEquipo: eq, rival: { jugadores: equipoPrueba('B') }, nivel: 1, semilla: 1, gacha: {} });
    assert.equal(p.jugadores[2].aguante, LESION.lesionado);
    assert.equal(p.jugadores[3].aguante, LESION.aguante);
});

test('lesiones en la cuenta: duran unas horas y se curan con monedas', () => {
    let u = lesionar(conEquipo(), ['b'], T0);
    assert.ok(lesionActiva(u.jugadores.b, T0 + 1000));
    assert.equal(lesionActiva(u.jugadores.b, T0 + LESION.horas * 3600000 + 1), false);
    assert.equal(minutosLesion(u.jugadores.b, T0), LESION.horas * 60);
    assert.equal(motivoCurar(u, 'c', T0), 'No está lesionado');
    u = { ...u, recursos: { ...u.recursos, monedas: LESION.costoCurar } };
    assert.equal(motivoCurar(u, 'b', T0), '');
    const c = curarLesion(u, 'b', T0);
    assert.equal(lesionActiva(c.jugadores.b, T0), false);
    assert.equal(c.recursos.monedas, 0);
    assert.equal(motivoCurar({ ...u, recursos: { ...u.recursos, monedas: 0 } }, 'b', T0), 'Faltan monedas');
});

test('modo historia: 100 niveles, se abren en orden, jefes cada 10 y tope diario', () => {
    assert.equal(CAPITULOS.length * HISTORIA.porCapitulo, HISTORIA.niveles);
    assert.equal(nivelHistoria(10).jefe, true);
    assert.equal(nivelHistoria(11).jefe, false);
    assert.equal(nivelHistoria(100).capitulo, 10);
    assert.ok(nivelHistoria(90).nivel > nivelHistoria(5).nivel);
    assert.ok(nivelHistoria(100).inteligencia <= 5);
    assert.equal(estrellasDe({ gano: false }), 0);
    assert.equal(estrellasDe({ gano: true, golesFavor: 2, golesContra: 0 }), 3);
    assert.equal(estrellasDe({ gano: true, golesFavor: 3, golesContra: 1 }), 2);
    assert.equal(estrellasDe({ gano: true, golesFavor: 2, golesContra: 1 }), 1);
    const dia = diaDe(T0);
    let u = conEquipo();
    assert.ok(nivelAbierto(u, 1));
    assert.equal(nivelAbierto(u, 2), false);
    assert.notEqual(motivoHistoria(u, 2, dia), '');
    // Perder no abre nada
    assert.equal(resultadoHistoria(u, 1, { gano: false }, dia).usuario, u);
    let r = resultadoHistoria(u, 1, { gano: true, golesFavor: 1, golesContra: 0 }, dia);
    assert.equal(r.nuevo, true); assert.equal(r.estrellas, 3); assert.deepEqual(r.premio, nivelHistoria(1).premio);
    u = r.usuario;
    assert.equal(historiaGanada(u), 1);
    assert.ok(nivelAbierto(u, 2));
    // Repetir mejora estrellas con premio chico
    r = resultadoHistoria(u, 1, { gano: true, golesFavor: 2, golesContra: 1 }, dia);
    assert.equal(r.nuevo, false); assert.deepEqual(r.premio, HISTORIA.premioRepetir); assert.equal(r.usuario.progreso.historiaEstrellas[1], 3);
    // Tope de niveles nuevos por día
    for (let n = 2; n <= HISTORIA.porDia; n++) u = resultadoHistoria(u, n, { gano: true, golesFavor: 1, golesContra: 0 }, dia).usuario;
    assert.equal(historiaGanada(u), HISTORIA.porDia);
    assert.match(motivoHistoria(u, HISTORIA.porDia + 1, dia), /mañana/);
    assert.equal(motivoHistoria(u, HISTORIA.porDia + 1, diaDe(T0 + DIA_MS)), '');
    assert.equal(totalEstrellas(u), HISTORIA.porDia * 3);
    // Validación del Worker
    const previo = conEquipo();
    assert.ok(validarSync(previo, { ...previo, progreso: { ...previo.progreso, historiaCapitulo: HISTORIA.porDia } }, { ahora: T0, referencia: T0 }).ok);
    assert.equal(validarSync(previo, { ...previo, progreso: { ...previo.progreso, historiaCapitulo: HISTORIA.porDia + 1 } }, { ahora: T0, referencia: T0 }).ok, false);
    const avanzado = { ...previo, progreso: { ...previo.progreso, historiaCapitulo: 5 } };
    assert.equal(validarSync(avanzado, { ...avanzado, progreso: { ...avanzado.progreso, historiaCapitulo: 3 } }, { ahora: T0, referencia: T0 }).ok, false);
});

// ---------------- Administrador del juego (/juego/admin/)

test('admin: la huella PBKDF2 acepta solo la contraseña correcta y no guarda el texto', async () => {
    const h = await huellaClave('clave-de-prueba', 1000);
    assert.match(h, /^pbkdf2-sha256\$1000\$[\w-]+\$[\w-]+$/);
    assert.equal(h.includes('clave-de-prueba'), false);
    assert.notEqual(h, await huellaClave('clave-de-prueba', 1000));   // sal distinta cada vez
    assert.equal(await claveCorrecta('clave-de-prueba', h), true);
    assert.equal(await claveCorrecta('Clave-de-prueba', h), false);
    assert.equal(await claveCorrecta('clave-de-prueba', 'basura'), false);
    assert.equal(esAdmin('admin:yatant'), true);
    assert.equal(esAdmin('u1'), false);
});

const adminWorker = async () => worker({ adminUsuario: 'yatant', adminHash: await huellaClave('clave-de-prueba', 1000) });

test('admin: sin configurar no abre; entrar, tope de intentos y token separado del de jugador', async () => {
    assert.equal((await worker().pedir('POST', '/admin/entrar', { usuario: 'yatant', password: 'x' })).status, 503);
    const { pedir, reloj } = await adminWorker();
    assert.equal((await pedir('GET', '/admin/estado')).status, 401);
    assert.equal((await pedir('POST', '/admin/entrar', { usuario: 'otro', password: 'clave-de-prueba' })).status, 401);
    assert.equal((await pedir('POST', '/admin/entrar', { usuario: 'yatant', password: 'mal' })).status, 401);
    const ok = await pedir('POST', '/admin/entrar', { usuario: 'Yatant ', password: 'clave-de-prueba' });
    assert.equal(ok.status, 200);
    assert.equal(ok.datos.usuario, 'yatant');
    const admin = ok.datos.token;
    // El token de admin no sirve en rutas de jugador, ni el de jugador en las de admin
    assert.equal((await pedir('GET', '/usuario', null, { token: admin })).status, 401);
    const c = await pedir('POST', '/cuenta/crear');
    assert.equal((await pedir('GET', '/admin/estado', null, { token: c.datos.token })).status, 401);
    assert.equal((await pedir('GET', '/admin/estado', null, { token: await firmarTokenAdmin('otro', 'prueba', reloj.t) })).status, 401);
    const e = await pedir('GET', '/admin/estado', null, { token: admin });
    assert.equal(e.status, 200);
    assert.equal(e.datos.usuarios, 1);
    // Vence a las 12 h
    reloj.t += 13 * 3600e3;
    assert.equal((await pedir('GET', '/admin/estado', null, { token: admin })).status, 401);
    // Tope por IP: tras 5 fallos ni la contraseña buena entra en esa hora
    for (let i = 0; i < LIMITES_ADMIN.entrarIp; i++) await pedir('POST', '/admin/entrar', { usuario: 'yatant', password: `mal${i}` }, { ip: '9.9.9.9' });
    assert.equal((await pedir('POST', '/admin/entrar', { usuario: 'yatant', password: 'clave-de-prueba' }, { ip: '9.9.9.9' })).status, 429);
    assert.equal((await pedir('POST', '/admin/entrar', { usuario: 'yatant', password: 'clave-de-prueba' }, { ip: '8.8.8.8' })).status, 200);
});

test('admin: buscar, ver, bloquear, borrar cuentas y clubes, con registro', async () => {
    const { pedir, repo } = await adminWorker();
    const admin = (await pedir('POST', '/admin/entrar', { usuario: 'yatant', password: 'clave-de-prueba' })).datos.token;
    const yo = { token: admin };
    const nueva = async (nombre, nivel = 32) => {
        const c = await pedir('POST', '/cuenta/crear');
        const u = repo.usuarios.get(c.datos.uid);
        u.datos = { ...ponerEquipoInicial(u.datos, IDS), nombre, xpCuenta: XP_CUENTA[nivel], nivelCuenta: nivel };
        return c.datos;
    };
    const ana = await nueva('Ana'), beto = await nueva('Beto');
    // Buscar por nombre y por llave
    assert.deepEqual((await pedir('GET', '/admin/usuarios?q=an', null, yo)).datos.usuarios.map(u => u.nombre), ['Ana']);
    assert.equal((await pedir('GET', '/admin/usuarios', null, yo)).datos.usuarios.length, 2);
    assert.deepEqual((await pedir('GET', `/admin/usuarios?q=${ana.llave}`, null, yo)).datos.usuarios.map(u => u.uid), [ana.uid]);
    // Detalle: la llave va aparte, no dentro de los datos
    const d = await pedir('GET', `/admin/usuario/${ana.uid}`, null, yo);
    assert.equal(d.status, 200);
    assert.equal(d.datos.llave, ana.llave);
    assert.equal(d.datos.datos.claveAcceso, undefined);
    assert.equal((await pedir('GET', '/admin/usuario/no-existe', null, yo)).status, 404);
    // Bloquear: no entra ni usa su token; desbloquear lo regresa
    assert.equal((await pedir('POST', `/admin/usuario/${ana.uid}/bloquear`, { bloqueado: true, motivo: 'trampas' }, yo)).status, 200);
    assert.equal((await pedir('POST', '/cuenta/entrar', { llave: ana.llave, dispositivo: 'x' })).status, 403);
    assert.equal((await pedir('GET', '/usuario', null, { token: ana.token })).status, 403);
    assert.equal((await pedir('GET', '/admin/estado', null, yo)).datos.bloqueados, 1);
    await pedir('POST', `/admin/usuario/${ana.uid}/bloquear`, { bloqueado: false }, yo);
    assert.equal((await pedir('GET', '/usuario', null, { token: ana.token })).status, 200);
    // Clubes: Ana líder, Beto miembro. Borrar a Ana pasa el liderazgo a Beto
    const club = (await pedir('POST', '/club/crear', { nombre: 'Los Toros' }, { token: ana.token })).datos.club.id;
    await pedir('POST', '/club/unirse', { codigo: club }, { token: beto.token });
    assert.deepEqual((await pedir('GET', '/admin/clubes', null, yo)).datos.clubes.map(c => [c.id, c.miembros]), [[club, 2]]);
    assert.equal((await pedir('POST', `/admin/usuario/${ana.uid}/borrar`, { confirmar: 'otro' }, yo)).status, 400);
    assert.equal((await pedir('POST', `/admin/usuario/${ana.uid}/borrar`, { confirmar: ana.uid }, yo)).status, 200);
    assert.equal((await pedir('POST', '/cuenta/entrar', { llave: ana.llave, dispositivo: 'y' })).status, 404);
    assert.equal((await pedir('GET', '/club', null, { token: beto.token })).datos.club.lider, beto.uid);
    // Borrar club completo (confirmando el código)
    assert.equal((await pedir('POST', `/admin/club/${club}/borrar`, { confirmar: 'NO' }, yo)).status, 400);
    assert.equal((await pedir('POST', `/admin/club/${club}/borrar`, { confirmar: club }, yo)).status, 200);
    assert.equal((await pedir('GET', '/club', null, { token: beto.token })).datos.club, null);
    // Resumen a mano y registro de todo lo hecho (lo más nuevo primero)
    assert.equal((await pedir('POST', '/admin/resumen', null, yo)).status, 200);
    const reg = (await pedir('GET', '/admin/registro', null, yo)).datos.registro.map(r => r.accion);
    assert.deepEqual(reg, ['armar resumen', 'borrar club', 'borrar cuenta', 'desbloquear', 'bloquear', 'entrar']);
});

// ---------------- Catálogo en Cloudflare y eventos MVP

import {
    MVP, PODERES_MVP, LISTA_PODERES_MVP, poderesDe, poderEnTurno, validarEventoMvp, jugadorMvp, mvpActivo, fragmentosParaReclutar, esIdMvp,
} from '../public/js/juego/gacha/mvp.js';
import { poderJugador } from '../public/js/juego/gacha/reglas.js';
import { jugadorDelEvento } from '../public/js/juego/gacha/economia.js';

import { activarSuper } from '../public/js/juego/motor.js';
import { limpiarJugadorCatalogo } from '../gacha-worker/src/admin.js';

const EVENTO = { id: 'navidad', nombre: 'Navidad MVP', jugador: 'a', categoria: 'SS', poderes: ['tormenta', 'remate_dorado'], inicio: T0, fin: T0 + 7 * DIA_MS };

test('MVP: poderes por categoría, cada vez más rotos, y validación del evento', () => {
    assert.equal(LISTA_PODERES_MVP.length, 30);
    assert.deepEqual([poderesDe('SP').length, poderesDe('SS').length, poderesDe('SSS').length], [10, 20, 30]);
    assert.deepEqual(poderesDe('SSS'), LISTA_PODERES_MVP);
    // En orden de menos a más rotos: primero los 10 de SP, luego SS y al final SSS
    assert.deepEqual(LISTA_PODERES_MVP.map(p => PODERES_MVP[p].desde), [...Array(10).fill('SP'), ...Array(10).fill('SS'), ...Array(10).fill('SSS')]);
    assert.deepEqual([MVP.SP, MVP.SS, MVP.SSS].map(m => m.maxPoderes), [1, 2, 3]);
    assert.ok(MVP.SP.porNivel < MVP.SS.porNivel && MVP.SS.porNivel < MVP.SSS.porNivel);
    assert.equal(poderEnTurno({ poderes: ['a', 'b'] }, 0), 'a');
    assert.equal(poderEnTurno({ poderes: ['a', 'b'] }, 3), 'b');
    const ids = new Set(['a', 'b']);
    assert.equal(validarEventoMvp(EVENTO, ids).ok, true);
    assert.equal(validarEventoMvp({ ...EVENTO, jugador: 'zz' }, ids).ok, false);
    assert.equal(validarEventoMvp({ ...EVENTO, categoria: 'SP' }, ids).ok, false);              // SP: 1 poder y sin tormenta
    assert.equal(validarEventoMvp({ ...EVENTO, categoria: 'SP', poderes: ['iman'] }, ids).ok, true);
    assert.equal(validarEventoMvp({ ...EVENTO, poderes: ['modo_dios'] }, ids).ok, false);        // modo dios es solo SSS
    assert.equal(validarEventoMvp({ ...EVENTO, categoria: 'SSS', poderes: ['modo_dios', 'agujero_negro', 'tormenta'] }, ids).ok, true);
    assert.equal(validarEventoMvp({ ...EVENTO, fin: T0 }, ids).ok, false);
    assert.equal(validarEventoMvp({ ...EVENTO, id: 'X!' }, ids).ok, false);
    assert.ok(Object.values(PODERES_MVP).every(p => p.nombre && p.detalle));
});

test('MVP: jugador del catálogo, evento activo, costos, nivel máximo y estadísticas por nivel', () => {
    const base = { id: 'a', nombre: 'Ana', media: 70, tiro: 70, velocidad: 60, pase: 60, defensa: 50, control: 60, porteria: 40 };
    const m = jugadorMvp(base, EVENTO);
    assert.equal(m.id, 'mvp-navidad');
    assert.ok(esIdMvp(m.id));
    assert.equal(m.nombre, 'Ana MVP');
    assert.equal(m.mvp.categoria, 'SS');
    assert.equal(mvpActivo([m], T0 + 1000)?.id, m.id);
    assert.equal(mvpActivo([m], T0 + 8 * DIA_MS), null);
    assert.equal(jugadorDelEvento([base], T0 + 1000, [m]), m.id);
    assert.equal(fragmentosParaReclutar(m), MVP.SS.reclutar);
    assert.equal(fragmentosParaReclutar(base), 10);
    const j = { ...nuevoJugador(), categoria: 'SS', mvp: 'SS' };
    assert.equal(nivelMaximoJugador(j), MVP.SS.nivelMaximo);
    assert.equal(costoEntrenar(10, 'SS'), costoEntrenar(10) * MVP.SS.costoEntrenar);
    assert.match(motivoAscenso({ nivelCuenta: 50, jugadores: { x: j }, recursos: {} }, 'x'), /no asciende/);
    // Cada nivel sube más que a un jugador normal de la misma categoría
    const normal = poderJugador(70, { categoria: 'SP', nivel: 50 }), mvp = poderJugador(70, { categoria: 'SP', nivel: 50, mvp: 'SP' });
    assert.ok(mvp > normal);
    assert.ok(Math.abs(factorStats('SS', 11, MVP.SS.porNivel) - 3.3 * 1.3) < 1e-9);
    // Cartas del sobre marcadas como MVP dan fragmentos del MVP
    const r = aplicarSobre(conEquipo(), [base], { cartas: [{ rareza: 'leyenda', r: 0.1, mvp: m.id }], contador: 0, gastado: 30, costo: 30 });
    assert.equal(r.recibio[0].id, m.id);
});

test('MVP: el Worker acepta al MVP recién reclutado solo si conoce el evento', () => {
    const previo = { ...conEquipo(), nivelCuenta: 20, xpCuenta: XP_CUENTA[20] };
    const nuevo = { ...previo, jugadores: { ...previo.jugadores, 'mvp-navidad': { ...nuevoJugador(), categoria: 'SS', mvp: 'SS' } } };
    const opc = { ahora: T0, referencia: T0 };
    assert.equal(validarSync(previo, nuevo, opc).ok, false);
    assert.ok(validarSync(previo, nuevo, { ...opc, mvps: new Map([['mvp-navidad', 'SS']]) }).ok);
    assert.equal(validarSync(previo, nuevo, { ...opc, mvps: new Map([['mvp-navidad', 'SSS']]) }).ok, false);
    // Un jugador normal no puede ser SS ni marcarse como MVP
    const trampa = { ...previo, jugadores: { ...previo.jugadores, a: { ...previo.jugadores.a, categoria: 'SS' } } };
    assert.equal(validarSync(previo, trampa, opc).ok, false);
    const trampa2 = { ...previo, jugadores: { ...previo.jugadores, a: { ...previo.jugadores.a, mvp: 'SP' } } };
    assert.equal(validarSync(previo, trampa2, opc).ok, false);
    // El que ya lo tenía lo conserva aunque el evento ya no exista
    assert.ok(validarSync(nuevo, { ...nuevo }, opc).ok);
});

test('MVP en el partido: su súper es el poder MVP y lo turna', () => {
    const eq = equipoPrueba('A');
    eq[1] = { ...eq[1], mvp: { categoria: 'SSS', poderes: ['modo_dios', 'agujero_negro'] } };
    const p = crearPartido({ miEquipo: eq, rival: { jugadores: equipoPrueba('B') }, nivel: 1, semilla: 4, gacha: { energiaInicial: 3, nivelCuenta: 50 } });
    for (let i = 0; i < 400; i++) paso(p, 1 / 120, {}, {});
    const j = p.jugadores.find(x => x.eq === 0 && x.mvp);
    j.furia = 100;
    p.eventos.length = 0;
    assert.equal(activarSuper(p, j), true);
    const ev = p.eventos.find(e => e.tipo === 'super');
    assert.equal(ev.mvp, 'modo_dios');
    assert.ok(p.jugadores.filter(o => o.eq === 1).every(o => o.congelado > 0));
    assert.ok(j.ef.invencible > 0);
    // El siguiente súper usa el otro poder
    p.super[0].t = 0; j.furia = 100; p.eventos.length = 0;
    assert.equal(activarSuper(p, j), true);
    assert.equal(p.eventos.find(e => e.tipo === 'super').mvp, 'agujero_negro');
    assert.equal(p.gacha.energia[0].valor, 10);
    assert.ok(p.jugadores.filter(o => o.eq === 1).every(o => o.ef.silencio > 0 || o.ef.invencible > 0));
});

test('MVP: los 30 poderes funcionan en el partido (con y sin balón) y hacen algo', () => {
    const EFECTOS = new Set(['malo', 'tumbar', 'bueno', 'super', 'robar', 'arco', 'meteoro', 'energia', 'furia', 'quitarFuria', 'quitarEnergia', 'limpiar', 'curar']);
    for (const poder of LISTA_PODERES_MVP) {
        const d = PODERES_MVP[poder];
        assert.ok(d.efectos.length && d.efectos.every(e => EFECTOS.has(e.t)), poder);
        for (const conBalon of [true, false]) {
            const eq = equipoPrueba('A');
            eq[1] = { ...eq[1], mvp: { categoria: 'SSS', poderes: [poder] } };
            const p = crearPartido({ miEquipo: eq, rival: { jugadores: equipoPrueba('B') }, nivel: 1, semilla: 7, gacha: { energiaInicial: 3, nivelCuenta: 50 } });
            for (let i = 0; i < 300; i++) paso(p, 1 / 120, {}, {});
            const j = p.jugadores.find(x => x.eq === 0 && x.mvp);
            const rival = p.jugadores.find(x => x.eq === 1 && x.rol !== 'portero');
            if (conBalon) { p.balon.dueno = j.i; } else { p.balon.dueno = rival.i; rival.x = j.x + 1; rival.y = j.y; }
            j.furia = 100; p.super[0].t = 0;
            assert.equal(activarSuper(p, j), true, poder);
            assert.equal(p.eventos.filter(e => e.tipo === 'super').at(-1).mvp, poder);
            assert.equal(j.furia, 0);
            for (let i = 0; i < 240; i++) paso(p, 1 / 120, {}, {});   // sigue el partido sin romperse
        }
    }
});

test('admin: catálogo en Cloudflare (lotes, nuevos y todos), eventos MVP y el juego lo baja sin token', async () => {
    const { pedir, reloj, repo } = await adminWorker();
    const yo = { token: (await pedir('POST', '/admin/entrar', { usuario: 'yatant', password: 'clave-de-prueba' })).datos.token };
    assert.deepEqual((await pedir('GET', '/catalogo/version')).datos, { version: 0 });
    const cat = armarCatalogo(calcularEstadisticas(Array.from({ length: 8 }, (_, i) => ({ id: `j${i}`, nombre: `Jugador ${i}`, partidos: 10 + i, goles: i }))));
    assert.equal(limpiarJugadorCatalogo({ ...cat[0], id: 'mvp-x' }), null);
    assert.equal(limpiarJugadorCatalogo({ ...cat[0], tiro: 150 }), null);
    assert.equal((await pedir('POST', '/admin/catalogo', { jugadores: cat.slice(0, 5), modo: 'nuevos' })).status, 401);
    const r1 = await pedir('POST', '/admin/catalogo', { jugadores: cat.slice(0, 5), modo: 'nuevos' }, yo);
    assert.deepEqual([r1.datos.guardados, r1.datos.total], [5, 5]);
    // «Nuevos» no pisa a los que ya están; «todos» sí los actualiza
    reloj.t += 1000;
    const r2 = await pedir('POST', '/admin/catalogo', { jugadores: cat.map(j => ({ ...j, nombre: `${j.nombre}*` })), modo: 'nuevos' }, yo);
    assert.deepEqual([r2.datos.guardados, r2.datos.total], [3, 8]);
    assert.equal(repo.catalogo.get('j0').nombre, 'Jugador 0');
    await pedir('POST', '/admin/catalogo', { jugadores: [{ ...cat[0], nombre: 'Nuevo nombre' }], modo: 'todos' }, yo);
    assert.equal(repo.catalogo.get('j0').nombre, 'Nuevo nombre');
    assert.equal((await pedir('POST', '/admin/catalogo', { jugadores: Array(61).fill(cat[0]), modo: 'todos' }, yo)).status, 400);
    // Evento MVP
    assert.equal((await pedir('POST', '/admin/evento', { ...EVENTO, jugador: 'nadie' }, yo)).status, 400);
    assert.equal((await pedir('POST', '/admin/evento', { ...EVENTO, jugador: 'j3' }, yo)).status, 200);
    const v = (await pedir('GET', '/catalogo/version')).datos.version;
    const c = await pedir('GET', `/catalogo?v=${v}`);
    assert.equal(c.status, 200);
    assert.equal(c.datos.jugadores.length, 8);
    assert.deepEqual(c.datos.mvps.map(m => [m.id, m.baseId, m.mvp.categoria]), [['mvp-navidad', 'j3', 'SS']]);
    // Ya empezó: no cambia jugador ni categoría, no se borra; se termina
    assert.equal((await pedir('POST', '/admin/evento', { ...EVENTO, jugador: 'j4' }, yo)).status, 409);
    assert.equal((await pedir('POST', '/admin/evento', { ...EVENTO, jugador: 'j3', nombre: 'Otro nombre' }, yo)).status, 200);
    assert.equal((await pedir('POST', '/admin/evento/navidad/borrar', null, yo)).status, 409);
    // Sobres durante el evento: parte de las leyendas son del MVP (azar fijo en 0: todo sale leyenda y MVP)
    const fijo = worker({ aleatorio: () => 0 });
    fijo.reloj.t = reloj.t;
    await fijo.repo.guardarEventoMvp({ ...EVENTO, jugador: 'j3' });
    const cuenta = await fijo.pedir('POST', '/cuenta/crear');
    const cartas = (await fijo.pedir('POST', '/sobre/abrir', { tipo: 'diez', diamantes: 280 }, { token: cuenta.datos.token })).datos.cartas;
    assert.ok(cartas.length === 10 && cartas.every(k => k.rareza === 'leyenda' && k.mvp === 'mvp-navidad'));
    // Sin evento corriendo, ninguna carta es MVP
    fijo.reloj.t = EVENTO.fin + 1;
    assert.ok((await fijo.pedir('POST', '/sobre/abrir', { tipo: 'uno', diamantes: 30 }, { token: cuenta.datos.token })).datos.cartas.every(k => !k.mvp));
    assert.equal((await pedir('POST', '/admin/evento/navidad/terminar', null, yo)).status, 200);
    const reg = (await pedir('GET', '/admin/registro', null, yo)).datos.registro.map(x => x.accion);
    assert.ok(reg.includes('crear evento MVP') && reg.includes('terminar evento MVP') && reg.includes('catálogo: nuevos'));
});

// ---------------- Regalos del administrador (buzón)

import { limpiarRegalo, sumarRegalos, aplicarRegalo, textoRegalo, TOPE_REGALO } from '../public/js/juego/gacha/regalos.js';

test('regalos: limpiar lo que manda el administrador, sumar y aplicar', () => {
    assert.deepEqual(limpiarRegalo({ recursos: { monedas: 5000, diamantes: 0 }, mensaje: '  hola  ' }), { ok: true, recursos: { monedas: 5000 }, mensaje: 'hola' });
    assert.equal(limpiarRegalo({ recursos: {} }).ok, false);
    assert.equal(limpiarRegalo({ recursos: { oro: 5 } }).ok, false);
    assert.equal(limpiarRegalo({ recursos: { monedas: -5 } }).ok, false);
    assert.equal(limpiarRegalo({ recursos: { monedas: 1.5 } }).ok, false);
    assert.equal(limpiarRegalo({ recursos: { diamantes: TOPE_REGALO.diamantes + 1 } }).ok, false);
    assert.deepEqual(sumarRegalos([{ recursos: { monedas: 10 } }, { recursos: { monedas: 5, diamantes: 2 } }]), { monedas: 15, diamantes: 2 });
    const u = aplicarRegalo(conEquipo(), { monedas: 100, libroHabilidad: 3 });
    assert.equal(u.recursos.monedas, conEquipo().recursos.monedas + 100);
    assert.equal(u.recursos.libroHabilidad, 3);
    assert.equal(textoRegalo({ monedas: 5000, diamantes: 100 }), '5,000 monedas · 100 diamantes');
});

test('regalos: el administrador regala, el jugador cobra una vez y el sync lo deja pasar sin topes', async () => {
    const { pedir, reloj, repo } = await adminWorker();
    const yo = { token: (await pedir('POST', '/admin/entrar', { usuario: 'yatant', password: 'clave-de-prueba' })).datos.token };
    const c = await pedir('POST', '/cuenta/crear');
    const tk = { token: c.datos.token }, uid = c.datos.uid;
    // Primera subida con su equipo (para tener una versión base)
    let datos = ponerEquipoInicial(normalizarUsuario(c.datos.datos, reloj.t), IDS);
    assert.equal((await pedir('POST', '/sync', { version: 1, datos }, tk)).status, 200);
    // Regalo enorme: más que cualquier tope del día
    assert.equal((await pedir('POST', `/admin/usuario/${uid}/regalo`, { recursos: { monedas: -1 } }, yo)).status, 400);
    assert.equal((await pedir('POST', `/admin/usuario/${uid}/regalo`, { recursos: { monedas: 1000000, diamantes: 50000 }, mensaje: 'Gracias' }, yo)).status, 200);
    assert.equal((await pedir('POST', `/admin/usuario/${uid}/regalo`, { recursos: { monedas: 1 } })).status, 401);
    const b = await pedir('GET', '/buzon', null, tk);
    assert.equal(b.datos.regalos.length, 1);
    assert.equal(b.datos.regalos[0].mensaje, 'Gracias');
    // Sin cobrarlo, subir esos recursos es trampa
    reloj.t += 3 * 3600e3;
    const conRegalo = aplicarRegalo(datos, { monedas: 1000000, diamantes: 50000 });
    assert.equal((await pedir('POST', '/sync', { version: 2, datos: conRegalo }, tk)).status, 422);
    // Cobrado: entra una sola vez
    const id = b.datos.regalos[0].id;
    assert.deepEqual((await pedir('POST', '/buzon/cobrar', { id }, tk)).datos.recursos, { monedas: 1000000, diamantes: 50000 });
    assert.equal((await pedir('POST', '/buzon/cobrar', { id }, tk)).status, 404);
    assert.equal((await pedir('GET', '/buzon', null, tk)).datos.regalos.length, 0);
    assert.equal((await pedir('POST', '/sync', { version: 2, datos: conRegalo }, tk)).status, 200);
    // Ya sincronizado, no se puede volver a usar el mismo permiso
    reloj.t += 3 * 3600e3;
    const doble = aplicarRegalo(conRegalo, { monedas: 1000000 });
    assert.equal((await pedir('POST', '/sync', { version: 3, datos: doble }, tk)).status, 422);
    // Otro jugador no puede cobrar un regalo ajeno; el admin ve el regalo como cobrado y queda en el registro
    await pedir('POST', `/admin/usuario/${uid}/regalo`, { recursos: { libroHabilidad: 5 } }, yo);
    const otro = await pedir('POST', '/cuenta/crear');
    const ajeno = repo.regalos.at(-1).id;
    assert.equal((await pedir('POST', '/buzon/cobrar', { id: ajeno }, { token: otro.datos.token })).status, 404);
    const det = await pedir('GET', `/admin/usuario/${uid}`, null, yo);
    assert.deepEqual(det.datos.regalos.map(g => !!g.cobrado), [false, true]);
    assert.ok((await pedir('GET', '/admin/registro', null, yo)).datos.registro.some(r => r.accion === 'regalo' && r.detalle.includes('1,000,000 monedas')));
});

// ---------------- Regalo diario, base del jugador, fragmentos globales y artefacto con diamantes

import { regaloDiarioPendiente, cobrarRegaloDiario } from '../public/js/juego/gacha/regalos.js';
import { REGALO_DIARIO, RECURSOS, TOPES_RECURSOS_DIA } from '../public/js/juego/gacha/reglas.js';
import { topeDeBase, dentroDeBase, aceptaGlobales, motivoGlobales, usarGlobales, ASCENSOS as ASC } from '../public/js/juego/gacha/progreso.js';
import { costoArtefacto, motivoArtefacto, mejorarArtefacto, NIVEL_MAX_ARTEFACTO, articuloVigente, TIENDAS as TIENDAS2, comprar as comprar2, mejorarVarias, bonosEquipamiento as bonosEq, costoEquipo as costoEq, motivoEquipo as motivoEq, mejorarEquipo as mejorarEq } from '../public/js/juego/gacha/economia.js';
import { migrarEquipoPorJugador } from '../public/js/juego/gacha/reglas.js';
import { probMvpLeyenda } from '../public/js/juego/gacha/mvp.js';

test('regalo diario: 10,000 monedas y 3,000 diamantes una vez por día y el Worker lo deja pasar', () => {
    const u = enNivel(5);
    assert.ok(regaloDiarioPendiente(u, T0));
    assert.equal(regaloDiarioPendiente(nuevoUsuario('x', 'ABCDE12345', T0), T0), false);   // sin equipo todavía no
    const n = cobrarRegaloDiario(u, T0);
    assert.equal(n.recursos.monedas - u.recursos.monedas, REGALO_DIARIO.monedas);
    assert.equal(n.recursos.diamantes - u.recursos.diamantes, REGALO_DIARIO.diamantes);
    assert.equal(cobrarRegaloDiario(n, T0 + 3600e3), n);                  // mismo día: nada
    assert.equal(regaloDiarioPendiente(n, T0 + DIA_MS), true);            // al otro día sí
    // Validación: pasa aunque sea más que el tope de diamantes del día; dos el mismo día no
    assert.ok(validarSync(u, n, { ahora: T0, referencia: T0 }).ok);
    const doble = { ...cobrarRegaloDiario({ ...n, progreso: { ...n.progreso, regaloDiario: 'x' } }, T0) };
    assert.match(validarSync(u, doble, { ahora: T0, referencia: T0 }).motivo, /regalos diarios/);
    assert.match(validarSync(n, u, { ahora: T0, referencia: T0 }).motivo, /no pueden bajar/);
});

test('base del jugador: C a SSR llegan hasta UR con artefacto; UR llega hasta SSS', () => {
    assert.equal(topeDeBase('C'), 'UR');
    assert.equal(topeDeBase('SSR'), 'UR');
    assert.equal(topeDeBase('UR'), 'SSS');
    assert.equal(topeDeBase(undefined), 'UR');
    assert.ok(dentroDeBase('UR', 'C') && !dentroDeBase('SP', 'SSR') && dentroDeBase('SSS', 'UR'));
    // El ascenso a SP lo frena la base; a SS/SSS piden artefacto 75 y 100 (del mismo jugador)
    let u = enNivel(40);
    u = con(u, 'a', { categoria: 'UR', nivel: 80, estrellas: 7, fragmentos: 999, artefactos: { copa: 50 } });
    u = { ...u, recursos: { ...u.recursos, monedas: 1e7, materialAscenso: 999 } };
    assert.match(motivoAscenso(u, 'a', 'SR'), /Base SR: llega hasta UR/);
    assert.equal(motivoAscenso(u, 'a', 'UR'), '');
    assert.deepEqual([ASC.SS.artefacto, ASC.SSS.artefacto], [75, 100]);
    assert.match(motivoAscenso(con(u, 'a', { categoria: 'SP', nivel: 90 }), 'a', 'UR'), /artefacto nivel 75/);
    // El artefacto de otro jugador no sirve
    assert.match(motivoAscenso(con(u, 'a', { artefactos: {} }), 'a', 'UR'), /artefacto nivel 50/);
    // 7★ SSS llega a nivel 110
    assert.equal(nivelMaximoJugador({ categoria: 'SSS', estrellas: 7 }), 110);
    assert.equal(nivelMaximoJugador({ categoria: 'SS', estrellas: 7 }), 100);
    // El Worker revisa la base que le pasa el catálogo
    const previo = con(enNivel(40), 'a', { categoria: 'UR', nivel: 80, estrellas: 7 });
    const sp = con(previo, 'a', { categoria: 'SP' });
    assert.match(validarSync(previo, sp, { ahora: T0, referencia: T0 }).motivo, /base C no llega a SP/);
    assert.ok(validarSync(previo, sp, { ahora: T0, referencia: T0, bases: new Map([['a', 'UR']]) }).ok);
    // Si la base baja después, el que ya estaba arriba lo conserva
    assert.ok(validarSync(sp, sp, { ahora: T0, referencia: T0 }).ok);
});

test('fragmentos globales: sirven para base C a SSR (no UR ni MVP) y tienen tope por día', () => {
    assert.ok(RECURSOS.includes('fragmentosGlobales') && RECURSOS.includes('diamantesArtefacto'));
    let u = enNivel(5);
    u = { ...u, recursos: { ...u.recursos, fragmentosGlobales: 12 } };
    assert.ok(aceptaGlobales(u.jugadores.a, 'SSR'));
    assert.equal(aceptaGlobales(u.jugadores.a, 'UR'), false);
    assert.equal(aceptaGlobales({ ...u.jugadores.a, mvp: 'SP' }, 'C'), false);
    assert.equal(motivoGlobales(u, 'a', 'C', 10), '');
    assert.match(motivoGlobales(u, 'a', 'C', 13), /Faltan/);
    assert.match(motivoGlobales(u, 'a', 'UR', 1), /base C a SSR/);
    const n = usarGlobales(u, 'a', 10);
    assert.deepEqual([n.recursos.fragmentosGlobales, n.jugadores.a.fragmentos], [2, 10]);
    const base = enNivel(5);
    const mucho = { ...base, recursos: { ...base.recursos, fragmentosGlobales: TOPES_RECURSOS_DIA.fragmentosGlobales + 1 } };
    assert.match(validarSync(base, mucho, { ahora: T0, referencia: T0 }).motivo, /fragmentosGlobales/);
    // Las tiendas los venden
    assert.ok(TIENDAS2.general.articulos.some(a => a.da.fragmentosGlobales));
});

test('artefactos y equipamiento: de cada jugador, hasta nivel 100 y solo le suman a él', () => {
    assert.equal(NIVEL_MAX_ARTEFACTO, 100);
    for (let n = 1; n < 100; n++) assert.ok(costoArtefacto(n).diamantes >= costoArtefacto(n - 1).diamantes && costoArtefacto(n).monedas > costoArtefacto(n - 1).monedas, `nivel ${n}`);
    assert.ok(costoArtefacto(99).diamantes > costoArtefacto(0).diamantes * 20);
    let u = enNivel(25);
    u = { ...u, recursos: { ...u.recursos, monedas: 1e6, diamantesArtefacto: 0 } };
    assert.match(motivoArtefacto(u, 'a', 'copa'), /diamantes de artefacto/);
    u = { ...u, recursos: { ...u.recursos, diamantesArtefacto: 1000 } };
    assert.equal(motivoArtefacto(u, 'a', 'copa'), '');
    const n = mejorarArtefacto(u, 'a', 'copa');
    assert.deepEqual([n.jugadores.a.artefactos.copa, n.recursos.diamantesArtefacto], [1, 1000 - costoArtefacto(0).diamantes]);
    assert.equal(motivoArtefacto(con(u, 'a', { artefactos: { copa: 100 } }), 'a', 'copa'), 'Nivel máximo');
    // Equipamiento: uniforme, espinilleras y tacos; +10 sube varios niveles mientras alcance
    let e = { ...enNivel(25), recursos: { ...enNivel(25).recursos, monedas: 1e6 } };
    const r = mejorarVarias(e, x => motivoEq(x, 'a', 'tacos'), x => mejorarEq(x, 'a', 'tacos'), 10);
    assert.equal(r.subidos, 10);
    assert.equal(r.u.jugadores.a.equipamiento.tacos, 10);
    assert.equal(r.u.recursos.monedas, 1e6 - Array.from({ length: 10 }, (_, k) => costoEq(k)).reduce((t, x) => t + x, 0));
    // Solo a ese jugador
    assert.ok(bonosEq(r.u, 'a').mult.tiro > 0);
    assert.equal(bonosEq(r.u, 'b').mult.tiro || 0, 0);
    // El Worker: hasta 100, piezas conocidas
    const base = enNivel(25);
    assert.ok(validarSync(base, con(base, 'a', { artefactos: { copa: 100 }, equipamiento: { tacos: 100 } }), { ahora: T0, referencia: T0 }).ok);
    assert.equal(validarSync(base, con(base, 'a', { artefactos: { copa: 101 } }), { ahora: T0, referencia: T0 }).ok, false);
    assert.equal(validarSync(base, con(base, 'a', { equipamiento: { capa: 1 } }), { ahora: T0, referencia: T0 }).ok, false);
    assert.match(validarSync(enNivel(5), con(enNivel(5), 'a', { equipamiento: { tacos: 1 } }), { ahora: T0, referencia: T0 }).motivo, /Equipo antes de tiempo/);
});

test('migración: el equipo y los artefactos de la cuenta pasan a cada jugador con la misma fuerza', () => {
    const viejo = { ...enNivel(25), artefactos: { copa: 4 }, inventario: { ...enNivel(25).inventario, equipo: { uniforme: { nivel: 3 }, guantes: { nivel: 10 } } } };
    const m = migrarEquipoPorJugador(viejo);
    assert.deepEqual(m.artefactos, {});
    assert.deepEqual(m.inventario.equipo, {});
    for (const id of Object.keys(viejo.jugadores)) {
        assert.deepEqual(m.jugadores[id].artefactos, { copa: 20 });
        assert.deepEqual(m.jugadores[id].equipamiento, { uniforme: 30, tacos: 100 });
    }
    // El bono de un jugador queda igual que antes (copa 4 → +4 % de tiro; uniforme 3 → +3 % de velocidad)
    assert.ok(Math.abs(bonosEq(m, 'a').mult.tiro - 0.04 - 0.1) < 1e-9);
    assert.ok(Math.abs(bonosEq(m, 'a').mult.velocidad - 0.03) < 1e-9);
    // El Worker acepta la cuenta ya repartida y la versión vieja sin cambios, pero no que suba lo de la cuenta
    assert.ok(validarSync(viejo, m, { ahora: T0, referencia: T0 }).ok);
    assert.ok(validarSync(viejo, viejo, { ahora: T0, referencia: T0 }).ok);
    assert.match(validarSync(viejo, { ...viejo, artefactos: { copa: 5 } }, { ahora: T0, referencia: T0 }).motivo, /cada jugador/);
    assert.equal(normalizarUsuario(viejo, T0).jugadores.a.artefactos.copa, 20);
});

test('fragmentos MVP: SP, SS y SSS cada vez más difíciles y caros', () => {
    assert.ok(MVP.SP.reclutar < MVP.SS.reclutar && MVP.SS.reclutar < MVP.SSS.reclutar);
    assert.ok(probMvpLeyenda('SP') > probMvpLeyenda('SS') && probMvpLeyenda('SS') > probMvpLeyenda('SSS'));
    assert.equal(probMvpLeyenda(null), 0);
    const art = TIENDAS2.eventos.articulos.find(a => a.id === 'frag_evento');
    const u = { ...enNivel(14), recursos: { ...enNivel(14).recursos, fichasEvento: 10000 } };
    const sp = articuloVigente(u, 'eventos', art, T0, 'SP'), sss = articuloVigente(u, 'eventos', art, T0, 'SSS');
    assert.ok(sss.precio > sp.precio && sss.da.fragmentos < sp.da.fragmentos);
    // Cada compra sube el precio
    const r = comprar2(u, 'eventos', art, T0, { elegir: () => 'a', mvpCategoria: 'SS' });
    assert.equal(r.usuario.recursos.fichasEvento, 10000 - articuloVigente(u, 'eventos', art, T0, 'SS').precio);
    assert.ok(articuloVigente(r.usuario, 'eventos', art, T0, 'SS').precio > articuloVigente(u, 'eventos', art, T0, 'SS').precio);
    assert.equal(articuloVigente(u, 'eventos', art, T0, null), art);       // sin evento, igual que antes
});

test('admin: base de un jugador del catálogo; el juego la baja y «Guardar todos» no la borra', async () => {
    const { pedir, reloj } = await adminWorker();
    const yo = { token: (await pedir('POST', '/admin/entrar', { usuario: 'yatant', password: 'clave-de-prueba' })).datos.token };
    const cat = armarCatalogo(calcularEstadisticas(Array.from({ length: 3 }, (_, i) => ({ id: `j${i}`, nombre: `Jugador ${i}`, partidos: 10 }))));
    await pedir('POST', '/admin/catalogo', { jugadores: cat, modo: 'nuevos' }, yo);
    assert.equal((await pedir('POST', '/admin/catalogo/base', { id: 'j1', base: 'UR' })).status, 401);
    assert.equal((await pedir('POST', '/admin/catalogo/base', { id: 'j1', base: 'SSS' }, yo)).status, 400);
    assert.equal((await pedir('POST', '/admin/catalogo/base', { id: 'nadie', base: 'UR' }, yo)).status, 404);
    const v0 = (await pedir('GET', '/catalogo/version')).datos.version;
    reloj.t += 1000;
    assert.equal((await pedir('POST', '/admin/catalogo/base', { id: 'j1', base: 'UR' }, yo)).status, 200);
    reloj.t += 1000;
    await pedir('POST', '/admin/catalogo', { jugadores: cat, modo: 'todos' }, yo);
    const v = (await pedir('GET', '/catalogo/version')).datos.version;
    assert.ok(v > v0);
    const c = (await pedir('GET', `/catalogo?v=${v}`)).datos.jugadores;
    assert.deepEqual(c.map(j => j.base), ['C', 'UR', 'C']);
    assert.deepEqual((await pedir('GET', '/admin/catalogo', null, yo)).datos.jugadores.map(j => j.base), ['C', 'UR', 'C']);
    assert.ok((await pedir('GET', '/admin/registro', null, yo)).datos.registro.some(r => r.accion === 'base de jugador'));
});

// ---------------- Partido por turnos en la cancha completa

import { crearPartidoTurnos, simular as simularTurnos, resultadoTurnos, accionesDisponibles, jugar, elegirDefensa, posiciones, CANCHA as CANCHA_T, TURNOS as TURNOS_T } from '../public/js/juego/gacha/turnos.js';

const jugT = (id, t, extra = {}) => ({ id, nombre: id, tiro: t, velocidad: 60, pase: 65, defensa: 60, control: 60, porteria: 55, super: 'turbo', ...extra });
const equipoT = (p, t) => [jugT(`${p}0`, 40, { porteria: 75 }), ...[1, 2, 3, 4, 5].map(i => jugT(`${p}${i}`, t))];

test('turnos: cada equipo en su mitad y el portero en su área', () => {
    for (const eq of [0, 1]) {
        const ps = posiciones(6, '2-1-2', eq);
        assert.equal(ps.length, 6);
        for (const q of ps) assert.ok(eq === 0 ? q.x < CANCHA_T.mitad : q.x > CANCHA_T.mitad);
        assert.ok(eq === 0 ? ps[0].x < 3 : ps[0].x > CANCHA_T.largo - 3);
    }
    assert.equal(posiciones(4, '2-1-2', 0).length, 4);   // arena de 4
});

test('turnos: defensa, pase, tope de 3 pases, tiro y el balón cambia de lado', () => {
    const p = crearPartidoTurnos({ mios: equipoT('a', 70), rivales: equipoT('b', 70), semilla: 7, nivelCuenta: 1 });
    assert.equal(accionesDisponibles(p).length, 0);              // primero defiende el rival
    elegirDefensa(p, 'presion');
    const acc = accionesDisponibles(p);
    assert.ok(acc.some(a => a.tipo === 'tiro' && !a.motivo));
    assert.match(acc.find(a => a.tipo === 'jugada' && a.k === 2).motivo, /nivel 3/);   // jugada 3 cerrada en nivel 1
    assert.match(acc.find(a => a.tipo === 'super').motivo, /Furia/);
    assert.equal(jugar(p, { tipo: 'super' }), null);
    // Pases seguidos hasta el tope (si uno se corta, el balón ya es del rival)
    let pases = 0;
    while (p.eq === 0 && pases < TURNOS_T.pasesMaximos) {
        const destino = accionesDisponibles(p).find(a => a.tipo === 'pase' && !a.motivo);
        const e = jugar(p, destino);
        pases++;
        if (e.resultado === 'cortado') break;
    }
    if (p.eq === 0) {
        assert.ok(accionesDisponibles(p).filter(a => a.tipo === 'pase').every(a => a.motivo));
        const e = jugar(p, { tipo: 'tiro' });
        assert.ok(['gol', 'atajada', 'bloqueado', 'fuera'].includes(e.resultado));
    }
    assert.equal(p.eq, 1);
    assert.equal(p.posesiones[0], 1);
    assert.ok(p.defensaPendiente);
});

test('turnos: el partido termina con ganador, con premios para el torneo y es igual con la misma semilla', () => {
    const r1 = resultadoTurnos(simularTurnos(crearPartidoTurnos({ mios: equipoT('a', 70), rivales: equipoT('b', 70), semilla: 42 })));
    const r2 = resultadoTurnos(simularTurnos(crearPartidoTurnos({ mios: equipoT('a', 70), rivales: equipoT('b', 70), semilla: 42 })));
    assert.deepEqual(r1, r2);
    assert.equal(r1.turnos, true);
    assert.equal(r1.resultado.empate, false);
    assert.notEqual(r1.goles[0], r1.goles[1]);
    assert.equal(Object.values(r1.golesPor).reduce((a, b) => a + b, 0), r1.goles[0]);   // solo tus goleadores
    assert.ok(Object.keys(r1.golesPor).every(id => id.startsWith('a')));
    // Muchas partidas: siempre terminan; el más fuerte gana más y hay pocos goles por partido
    let gana = 0, goles = 0;
    for (let s = 1; s <= 150; s++) {
        const p = simularTurnos(crearPartidoTurnos({ mios: equipoT('a', 85), rivales: equipoT('b', 60), semilla: s }));
        assert.ok(p.fin);
        if (p.ganador === 0) gana++;
        goles += p.goles[0] + p.goles[1];
    }
    assert.ok(gana / 150 > 0.6, `ganó ${gana}`);
    assert.ok(goles / 150 < 8, `goles ${goles / 150}`);
});

// ---------------- Estrellas amarillas, rojas y doradas (después de las 7★)

import {
    ESTRELLAS_MAX, COSTO_ESTRELLA as COSTOS_EST, filaEstrella, bonoEstrellas, nombreEstrella, estrellasHtml,
    motivoEstrella as motivoEst, subirEstrella as subirEst, nivelMaximoJugador as nivelMaxJ,
} from '../public/js/juego/gacha/progreso.js';
import { jugadorParaPartido as paraPartido, poderJugador as poderJ } from '../public/js/juego/gacha/reglas.js';

test('estrellas de color: después de 7★ vienen 7 amarillas, 7 rojas y 7 doradas, cada vez más caras', () => {
    assert.equal(ESTRELLAS_MAX, 28);
    assert.equal(COSTOS_EST.length, 29);
    for (let e = 3; e <= 28; e++) assert.ok(COSTOS_EST[e] > COSTOS_EST[e - 1], `costo ${e}`);
    assert.deepEqual([7, 8, 14, 15, 22, 28].map(e => { const f = filaEstrella(e); return `${f.color.id}${f.n}`; }), ['normal7', 'amarilla1', 'amarilla7', 'roja1', 'dorada1', 'dorada7']);
    assert.equal(nombreEstrella(5), '5★');
    assert.equal(nombreEstrella(8), '1★ amarilla');
    assert.equal(nombreEstrella(17), '3★ rojas');
    // Bono: amarillas +1 %, rojas +2 %, doradas +3 % cada una
    assert.equal(bonoEstrellas(7), 0);
    assert.equal(bonoEstrellas(10), 0.03);
    assert.equal(bonoEstrellas(14), 0.07);
    assert.equal(bonoEstrellas(16), 0.11);
    assert.equal(bonoEstrellas(28), 0.42);
    // La carta: 3 amarillas y 4 normales
    assert.match(estrellasHtml(10), /est-amarilla">★★★<\/i><i class="est-normal">★★★★</);
    assert.match(estrellasHtml(3, true), /est-vacia">☆☆☆☆</);
});

test('estrellas de color: se suben con fragmentos del jugador, suben estadísticas y no el nivel máximo', () => {
    const j = { ...nuevoJugador(), categoria: 'SSS', nivel: 100, estrellas: 7, fragmentos: 250 };
    assert.equal(motivoEst(j, 40), '');
    const s = subirEst(j);
    assert.equal(s.estrellas, 8);
    assert.equal(s.fragmentos, 250 - COSTOS_EST[8]);
    assert.match(motivoEst(s, 40), /Faltan/);
    assert.equal(nivelMaxJ(s), nivelMaxJ(j));
    assert.match(motivoEst({ ...j, estrellas: 28, fragmentos: 99999 }, 40), /doradas/);
    const base = { id: 'x', nombre: 'X', tiro: 60, velocidad: 60, pase: 60, defensa: 60, control: 60, porteria: 60, media: 60 };
    const media = (s) => (s.tiro + s.pase) / 2;
    const sin = paraPartido(base, { ...j, nivel: 1, categoria: 'C' }, media), con = paraPartido(base, { ...j, nivel: 1, categoria: 'C', estrellas: 28 }, media);
    assert.ok(con.tiro > sin.tiro);
    assert.equal(poderJ(60, { categoria: 'C', nivel: 1, estrellas: 28 }), Math.round((60 * 1.42) ** 2));
});

test('validar sync: deja pasar las estrellas de color hasta 28 y no más', () => {
    const u = enNivel(40);
    const a = u.jugadores.a;
    const previo = con(u, 'a', { estrellas: 7 });
    assert.ok(validarSync(previo, con(previo, 'a', { estrellas: 8, fragmentos: a.fragmentos }), { ahora: T0, referencia: T0 }).ok);
    assert.match(validarSync(previo, con(previo, 'a', { estrellas: 29 }), { ahora: T0, referencia: T0 }).motivo, /Estrellas inválidas/);
});

// ---------------- Poder en millones y poder de cada nivel de la historia

import { poderHistoria, ventajaPoder, nivelHistoria as nivelH } from '../public/js/juego/gacha/historia.js';
import { crearPartidoTurnos as crearTurnos, simular as simularT } from '../public/js/juego/gacha/turnos.js';

test('historia: cada nivel trae su poder, de 20,000 a 10 millones en el 100', () => {
    assert.equal(poderHistoria(1), 20000);
    assert.equal(poderHistoria(100), 10000000);
    assert.equal(nivelH(100).poder, 10000000);
    for (let n = 2; n <= 100; n++) if (n % 10 !== 1) assert.ok(poderHistoria(n) >= poderHistoria(n - 1), `nivel ${n}`);
    assert.ok(poderHistoria(10) > poderHistoria(11));   // el jefe trae más que el siguiente
    assert.ok(poderHistoria(90) > 3e6);
});

test('poder: un equipo nuevo ronda decenas de miles y uno SSS al tope, millones', () => {
    assert.equal(poderJ(70, { categoria: 'C', nivel: 1 }), 4900);
    const tope = poderJ(90, { categoria: 'SSS', nivel: 110, estrellas: 28 });
    assert.ok(tope * 6 > 5e6, String(tope * 6));
});

test('ventaja por poder: con la mitad de poder casi no se gana', () => {
    assert.deepEqual(ventajaPoder(0, 100), [1, 1]);
    assert.deepEqual(ventajaPoder(100, 100), [1, 1]);
    const [m, r] = ventajaPoder(5e6, 1e7);
    assert.ok(m < 0.62 && r > 1.6);
    const jug = (i) => ({ id: `j${i}`, nombre: `J${i}`, tiro: 75, velocidad: 75, pase: 75, defensa: 75, control: 75, porteria: 75, media: 75 });
    const eq = Array.from({ length: 6 }, (_, i) => jug(i));
    let parejo = 0, debil = 0;
    for (let s = 1; s <= 60; s++) {
        if (simularT(crearTurnos({ mios: eq, rivales: eq, semilla: s })).ganador === 0) parejo++;
        if (simularT(crearTurnos({ mios: eq, rivales: eq, semilla: s, ventaja: ventajaPoder(5e6, 1e7) })).ganador === 0) debil++;
    }
    assert.ok(parejo >= 18, `parejo ${parejo}`);
    assert.ok(debil <= 3, `con la mitad de poder ganó ${debil} de 60`);
});

// ---------------- Simular resultado

import { simularTiempoReal, simularPenales, simularTurnos as simTurnos, ESPERA_SIMULACION } from '../public/js/juego/simulacion.js';
import { armarRivales as armarR } from '../public/js/juego/estadisticas.js';

test('simular resultado: juega el partido entero y saca un ganador (también por turnos)', () => {
    assert.equal(ESPERA_SIMULACION, 1000);
    const rs = armarR([], [], 3);
    const eventos = [];
    const p = simularTiempoReal({ miEquipo: rs[4].jugadores, rival: rs[0], nivel: 1, semilla: 9, duracion: 30, gacha: null }, (e) => eventos.push(e.tipo));
    assert.equal(p.fase, 'fin');
    assert.ok(p.resultado && Array.isArray(p.goles));
    assert.ok(eventos.length > 0);
    // Los penales: gana alguien, y el mismo azar da lo mismo
    const azarFijo = () => { let x = 1; return () => ((x = (x * 16807) % 2147483647) / 2147483647); };
    assert.equal(simularPenales(azarFijo(), rs[4].jugadores, rs[0].jugadores), simularPenales(azarFijo(), rs[4].jugadores, rs[0].jugadores));
    const r = simTurnos({ mios: rs[4].jugadores, rivales: rs[0].jugadores, semilla: 4 });
    assert.equal(r.turnos, true);
    assert.ok(r.resultado.ganador === 0 || r.resultado.ganador === 1);
    // El más fuerte gana casi siempre
    let fuerte = 0;
    for (let s = 1; s <= 40; s++) if (simTurnos({ mios: rs[4].jugadores, rivales: rs[0].jugadores, semilla: s }).resultado.ganador === 0) fuerte++;
    assert.ok(fuerte >= 24, `ganó ${fuerte} de 40`);
});

// ---------------- Energía de juego y canchas

import { ENERGIA_JUEGO, MS_ENERGIA, energiaJuego, gastarEnergia as gastarJuego, motivoEnergia, comprarEnergia, motivoCompraEnergia, motivoEnergiaSync } from '../public/js/juego/gacha/energia.js';
import { premiosPartido as premiosP } from '../public/js/juego/gacha/reglas.js';
import { CANCHAS, FORMACIONES_7, formacionDe } from '../public/js/juego/cancha.js';

test('energía: empieza llena, historia 1 y Copa 3, se recupera 1 cada 20 min hasta 30', () => {
    assert.equal(MS_ENERGIA, 20 * 60 * 1000);
    const t0 = new Date(2026, 11, 6, 10).getTime();
    let u = { recursos: { diamantes: 0 } };
    assert.equal(energiaJuego(u, t0).valor, 30);
    u = gastarJuego(u, ENERGIA_JUEGO.costo.copa, t0);
    u = gastarJuego(u, ENERGIA_JUEGO.costo.historia, t0);
    assert.equal(energiaJuego(u, t0).valor, 26);
    assert.equal(energiaJuego(u, t0 + MS_ENERGIA - 1).valor, 26);
    assert.equal(energiaJuego(u, t0 + MS_ENERGIA).valor, 27);
    assert.equal(energiaJuego(u, t0 + 100 * MS_ENERGIA).valor, 30);
    u = gastarJuego(u, 26, t0);
    assert.equal(energiaJuego(u, t0).valor, 0);
    assert.match(motivoEnergia(u, 1, t0), /Falta energía/);
    assert.equal(motivoEnergia(u, 1, t0 + MS_ENERGIA), '');
});

test('energía: se compra +10 por 100 diamantes, máximo 50 por día', () => {
    const t0 = new Date(2026, 11, 6, 10).getTime();
    let u = { recursos: { diamantes: 1000 } };
    for (let i = 0; i < 5; i++) { assert.equal(motivoCompraEnergia(u, t0), ''); u = comprarEnergia(u, t0); }
    assert.equal(energiaJuego(u, t0).valor, 80);
    assert.equal(u.recursos.diamantes, 500);
    assert.match(motivoCompraEnergia(u, t0), /máximo por día/);
    // Al otro día se puede otra vez
    const manana = new Date(2026, 11, 7, 10).getTime();
    assert.equal(motivoCompraEnergia(u, manana), '');
    assert.equal(motivoCompraEnergia({ recursos: { diamantes: 50 } }, t0), 'Faltan diamantes');
});

test('energía: el Worker no acepta energía de más, compras de más ni relojes hacia atrás', () => {
    const t0 = new Date(2026, 11, 6, 10).getTime();
    const previo = gastarJuego({ recursos: { diamantes: 1000 } }, 10, t0);
    const con = (e) => ({ progreso: { energiaJuego: { ...previo.progreso.energiaJuego, ...e } } });
    assert.equal(motivoEnergiaSync(previo, gastarJuego(previo, 1, t0), t0), '');
    assert.equal(motivoEnergiaSync(previo, comprarEnergia(previo, t0), t0), '');
    assert.match(motivoEnergiaSync(previo, con({ valor: 25 }), t0), /Demasiada/);
    assert.equal(motivoEnergiaSync(previo, con({ valor: 23 }), t0 + 3 * MS_ENERGIA), '');
    assert.match(motivoEnergiaSync(previo, con({ valor: 99, compradas: 6 }), t0), /50 de energía por día/);
    assert.match(motivoEnergiaSync(previo, con({ t: t0 - 1 }), t0), /reloj/);
    assert.match(motivoEnergiaSync(comprarEnergia(previo, t0), con({ compradas: 0 }), t0), /no pueden bajar/);
    assert.match(motivoEnergiaSync(previo, con({ valor: 1.5 }), t0), /inválida/);
});

test('Copa: da el triple de premios', () => {
    const azar = () => 0.5;
    const base = { gano: true, nivel: 3, golesFavor: 2, golesPor: { a: 1 }, equipoIds: ['a', 'b'], nivelCuenta: 60, azar };
    const uno = premiosP(base), tres = premiosP({ ...base, multiplicador: 3 });
    assert.equal(tres.monedas, uno.monedas * 3);
    assert.equal(tres.xpCuenta, uno.xpCuenta * 3);
    assert.equal(tres.xpJugadores.a, uno.xpJugadores.a * 3);
});

test('canchas: azul de 7, verde la de siempre y roja chica, con su pasto', () => {
    assert.deepEqual(Object.keys(CANCHAS), ['azul', 'verde', 'roja']);
    assert.equal(CANCHAS.azul.jugadores, 7);
    assert.equal(CANCHAS.verde.jugadores, 6);
    assert.equal(CANCHAS.roja.jugadores, 6);
    assert.equal(CANCHAS.azul.medidas, CANCHA_NORMAL);
    assert.equal(CANCHAS.roja.medidas, CANCHA_MITAD);
    assert.equal(CANCHAS.verde.pasto, null);
    assert.equal(FORMACIONES_7['2-2-2'].length, 7);
    // El séptimo tiene lugar aunque la formación sea de 6
    assert.ok(formacionDe({ formacion: ['2-1-2'] }, { eq: 0, slot: 6 }));
    assert.deepEqual(formacionDe({ formacion: ['2-2-2'] }, { eq: 0, slot: 6 }), FORMACIONES_7['2-2-2'][6]);
    // Partidos de 7 vs 7: en vivo (simulado) y por turnos
    const rs = armarR([], [], 5);
    const siete = (l) => [...l, { ...l[3], id: `${l[3].id}_7` }];
    const p = simularTiempoReal({ miEquipo: siete(rs[4].jugadores), rival: { ...rs[0], jugadores: siete(rs[0].jugadores) }, nivel: 1, semilla: 3, duracion: 30, gacha: null, cancha: CANCHA_NORMAL, formaciones: ['2-2-2', '2-2-2'] });
    assert.equal(p.jugadores.length, 14);
    assert.equal(p.fase, 'fin');
    const r = simTurnos({ mios: siete(rs[4].jugadores), rivales: siete(rs[0].jugadores), formacion: '2-2-2', formacionRival: '2-2-2', semilla: 2 });
    assert.ok(r.resultado.ganador === 0 || r.resultado.ganador === 1);
});

// ---------------- Nivel de cuenta hasta 150 y portero gigante de los jefes

import { CURVA_CUENTA } from '../public/js/juego/gacha/reglas.js';
import { PORTERO_GIGANTE, crearPartidoTurnos as crearT2, simular as simularT2 } from '../public/js/juego/gacha/turnos.js';

test('nivel de cuenta: 1-40 igual, del 41 +30 % por nivel y el 110 en ~1 año, el 150 en ~2', () => {
    assert.equal(NIVEL_CUENTA_MAXIMO, 150);
    assert.equal(XP_CUENTA[40], 25300);
    const paso = (n) => XP_CUENTA[n] - XP_CUENTA[n - 1];
    assert.equal(paso(41), Math.round(CURVA_CUENTA.paso40 * 1.3 / 100) * 100);
    for (let n = 42; n <= 50; n++) assert.ok(Math.abs(paso(n) / paso(n - 1) - 1.3) < 0.08, `nivel ${n}`);
    for (let n = 2; n <= 150; n++) assert.ok(paso(n) > 0, `nivel ${n}`);
    // Jugador constante: ~10,800 XP al día
    const dias = (n) => XP_CUENTA[n] / 10800;
    assert.ok(dias(110) > 330 && dias(110) < 400, `110 en ${dias(110)} días`);
    assert.ok(dias(150) > 660 && dias(150) < 800, `150 en ${dias(150)} días`);
    assert.equal(nivelCuentaDeXp(XP_CUENTA[150] + 1e6), 150);
    assert.equal(avanceCuenta(XP_CUENTA[150]).siguiente, null);
});

test('jefes: el portero gigante ataja más', () => {
    const rs = armarR([], [], 5);
    const goles = (gigante) => {
        let g = 0;
        const rivales = rs[2].jugadores.map((j, i) => (i === 0 && gigante ? { ...j, tamano: PORTERO_GIGANTE.tamano } : j));
        for (let s = 1; s <= 80; s++) g += simularT2(crearT2({ mios: rs[2].jugadores, rivales, semilla: s })).goles[0];
        return g;
    };
    const normal = goles(false), gigante = goles(true);
    assert.ok(gigante < normal, `gigante ${gigante} vs normal ${normal}`);
    assert.ok(gigante > normal * 0.4, 'un poco más difícil, no imposible');
});

test('pantallas: estado de las misiones y probabilidades de los sobres', () => {
    let u = { ...nuevoUsuario('m1', 'k'), nivelCuenta: 10 };
    const jugar = MISIONES.find(m => m.id === 'jugar3');
    assert.deepEqual(estadoMision(u, jugar), { valor: 0, meta: 3, pct: 0, estado: 'pendiente' });
    u = avanzarMisiones(u, { jugar3: 5 });
    assert.deepEqual(estadoMision(u, jugar), { valor: 3, meta: 3, pct: 100, estado: 'lista' });
    u = cobrarMision(u, 'jugar3');
    assert.equal(estadoMision(u, jugar).estado, 'cobrada');
    assert.deepEqual(estadoMision(u, 'todas'), { valor: 1, meta: MISIONES.length, pct: Math.round(100 / MISIONES.length), estado: 'pendiente' });
    const p = probabilidadesSobre();
    assert.deepEqual(p, { normal: 86.5, epico: 12, leyenda: 1.5 });
});

test('ranking: cuánto falta para pasar al de arriba', () => {
    const perfiles = { a: { uid: 'a', nombre: 'Ana', poderTotal: 900, nivelCuenta: 5 }, b: { uid: 'b', nombre: 'Beto', poderTotal: 500, nivelCuenta: 5 } };
    let r = ranking(perfiles, { uid: 'yo', nombre: 'Yo', poderTotal: 600, nivelCuenta: 5 });
    assert.deepEqual(faltaParaSubir(r), { lugar: 1, nombre: 'Ana', falta: 300 });
    r = ranking(perfiles, { uid: 'yo', nombre: 'Yo', poderTotal: 1000, nivelCuenta: 5 });
    assert.equal(faltaParaSubir(r), null);
});

test('barra: los diamantes se ven desde que se desbloquean o desde que tienes alguno', async () => {
    const { verDiamantes } = await import('../public/js/juego/gacha/barra.js');
    assert.equal(verDiamantes({ nivelCuenta: 1, recursos: { diamantes: 0 } }), false);
    assert.equal(verDiamantes({ nivelCuenta: 1, recursos: { diamantes: 10000 } }), true);
    assert.equal(verDiamantes({ nivelCuenta: 2, recursos: { diamantes: 0 } }), true);
});

test('ranking de jugadores: el mismo jugador de usuarios distintos cuenta aparte', () => {
    // Poder de prueba: nivel × 100 (el real es poderJugador con la media del catálogo); 'x' no está en el catálogo
    const poderDe = (id, j) => (id === 'x' ? null : j.nivel * 100);
    const perfiles = {
        a: { uid: 'a', nombre: 'Ana', alineacion: [{ id: 'messi', categoria: 'S', nivel: 9, estrellas: 3 }, { id: 'x', nivel: 50 }] },
        b: { uid: 'b', nombre: 'Beto', alineacion: [{ id: 'messi', categoria: 'B', nivel: 4 }], alineacionB: [{ id: 'messi', nivel: 4 }, { id: 'pepe', nivel: 2 }] },
    };
    const yo = { uid: 'yo', nombre: 'Yo', alineacion: [{ id: 'messi', categoria: 'A', nivel: 6 }, { id: 'pepe', nivel: 7 }] };
    const r = rankingJugadores(perfiles, yo, poderDe);
    assert.deepEqual(r.lista.map(x => `${x.lugar}:${x.id}@${x.uid}=${x.valor}`), ['1:messi@a=900', '2:pepe@yo=700', '3:messi@yo=600', '4:messi@b=400', '5:pepe@b=200']);
    assert.equal(r.total, 5);   // sin el que no está en el catálogo y sin repetir a messi en la alineación B de Beto
    assert.equal(r.mio.id, 'pepe');
    const sube = faltaParaSubir(r);   // el nombre del jugador lo pone la pantalla con el catálogo
    assert.deepEqual([sube.lugar, sube.falta], [1, 200]);
    assert.equal(r.lista[0].dueno, 'Ana');
    assert.equal(rankingJugadores({}, { uid: 'yo', alineacion: [] }, poderDe).mio, null);
    assert.equal(faltaParaSubir(rankingJugadores({}, { uid: 'yo', alineacion: [] }, poderDe)), null);
});

test('sobre ×100: 100 cartas, 1 épico seguro en cada 10, leyenda a los 60 y cartas juntas por jugador', () => {
    assert.deepEqual(SOBRES.cien, { cartas: 100, diamantes: 2800 });   // el mismo precio por carta que el de 10
    const r = sortearSobre('cien', 0, () => 0.99);   // azar que nunca da épico ni leyenda
    assert.equal(r.cartas.length, 100);
    for (let i = 0; i < 100; i += 10) assert.ok(r.cartas.slice(i, i + 10).some(k => k.rareza !== 'normal'), `bloque ${i / 10 + 1}`);
    assert.equal(r.cartas[59].rareza, 'leyenda');   // la garantía de leyenda sigue contando dentro del sobre
    assert.equal(r.contador, 40);
    const g = agruparCartas([
        { id: 'a', rareza: 'normal', cantidad: 5 }, { id: 'b', rareza: 'epico', cantidad: 10 },
        { id: 'a', rareza: 'leyenda', cantidad: 20 }, { id: 'c', rareza: 'normal', cantidad: 5 }, { id: 'c', rareza: 'normal', cantidad: 5 },
    ]);
    assert.deepEqual(g, [
        { id: 'a', rareza: 'leyenda', cantidad: 25, veces: 2 },
        { id: 'b', rareza: 'epico', cantidad: 10, veces: 1 },
        { id: 'c', rareza: 'normal', cantidad: 10, veces: 2 },
    ]);
});

// ---------------- Subasta del evento MVP (subasta.js)
import {
    SOBRE_EVENTO, OBJETIVO_CARTAS, PREMIOS_SUBASTA, sortearObjetivo, fragmentosMvpPorCartas, premioSubasta, ordenarSubasta, siguienteMinimo, textoLugares,
} from '../public/js/juego/gacha/subasta.js';
import { aplicarRegalo as aplicarRegalo2, sumarRegalos as sumarRegalos2, textoRegalo as textoRegalo2, FRAGMENTOS_REGALO } from '../public/js/juego/gacha/regalos.js';
import { repartirSubastas } from '../gacha-worker/src/manejador.js';

test('subasta: sobres del evento a 100 y 1,000 diamantes; el MVP sale entre 150 y 180 cartas', () => {
    assert.deepEqual(SOBRE_EVENTO, { uno: { cartas: 1, diamantes: 100 }, diez: { cartas: 10, diamantes: 1000 } });
    assert.deepEqual([sortearObjetivo(() => 0), sortearObjetivo(() => 0.99999)], [OBJETIVO_CARTAS.min, OBJETIVO_CARTAS.max]);
    for (const reclutar of [40, 80, 150]) {
        for (const objetivo of [150, 165, 180]) {
            // Abriendo sobres ×10, los fragmentos dados (diferencias) suman lo de reclutar justo al llegar al objetivo
            let dados = 0, cartas = 0;
            while (dados < reclutar) { cartas += 10; dados += fragmentosMvpPorCartas(cartas, reclutar, objetivo) - fragmentosMvpPorCartas(cartas - 10, reclutar, objetivo); }
            assert.ok(cartas >= objetivo && cartas < objetivo + 10, `${reclutar}/${objetivo}: ${cartas}`);
            assert.ok(fragmentosMvpPorCartas(objetivo - 1, reclutar, objetivo) < reclutar);
        }
    }
});

test('subasta: premio por lugar y, sin el mínimo de cartas, el del mejor lugar cuyo mínimo sí cumple', () => {
    assert.deepEqual(PREMIOS_SUBASTA.map(p => [textoLugares(p), p.minimo, p.parte]), [['1.º', 180, 1], ['2.º–3.º', 150, 0.75], ['4.º–10.º', 100, 0.5], ['11.º–50.º', 50, 0.25], ['51.º en adelante', 10, 0.1]]);
    const p = (lugar, cartas) => { const r = premioSubasta(lugar, cartas, 80); return r && [r.fragmentos, r.diamantes, r.bajo]; };
    assert.deepEqual(p(1, 180), [80, 5000, false]);   // el MVP completo + 5,000 diamantes
    assert.deepEqual(p(1, 170), [60, 0, true]);       // primero sin 180 cartas: premio de 2.º–3.º
    assert.deepEqual(p(2, 400), [60, 0, false]);      // con muchas cartas no sube de su lugar
    assert.deepEqual(p(5, 60), [20, 0, true]);        // 4.º–10.º pide 100: baja a 11.º–50.º (50)
    assert.deepEqual(p(1, 12), [8, 0, true]);
    assert.deepEqual(p(70, 10), [8, 0, false]);
    assert.equal(p(70, 9), null);                     // menos de 10 cartas: sin premio
    assert.deepEqual(siguienteMinimo(1, 170), { minimo: 180, faltan: 10 });
    assert.equal(siguienteMinimo(4, 100), null);
    // Orden: más cartas primero; empate, quien llegó antes
    const o = ordenarSubasta([{ uid: 'a', cartas: 20, actualizado: 5 }, { uid: 'b', cartas: 30, actualizado: 9 }, { uid: 'c', cartas: 20, actualizado: 2 }]);
    assert.deepEqual(o.map(x => `${x.lugar}${x.uid}`), ['1b', '2c', '3a']);
});

test('subasta: el premio llega al buzón con fragmentos del MVP (sin contar en los topes de recursos)', () => {
    const u = { ...conEquipo(), recursos: { ...conEquipo().recursos, diamantes: 10 } };
    const premio = { diamantes: 5000, [FRAGMENTOS_REGALO]: { 'mvp-navidad': 80 } };
    const n = aplicarRegalo2(u, premio);
    assert.equal(n.recursos.diamantes, 5010);
    assert.equal(n.inventario.fragmentos['mvp-navidad'], 80);
    assert.deepEqual(sumarRegalos2([{ recursos: premio }, { recursos: { diamantes: 5 } }]), { diamantes: 5005 });
    assert.equal(textoRegalo2(premio), '5,000 diamantes · 80 fragmentos del MVP');
});

test('Worker: sobres MVP del evento, la subasta y el reparto de premios al terminar', async () => {
    // Azar fijo en 0: objetivo de 150 cartas para todos
    const { pedir, reloj, repo } = worker({ aleatorio: () => 0 });
    const a = (await pedir('POST', '/cuenta/crear')).datos.token;
    assert.equal((await pedir('POST', '/sobre/evento', { tipo: 'diez', diamantes: 5000 }, { token: a })).status, 409);   // sin evento
    assert.deepEqual((await pedir('GET', '/subasta', null, { token: a })).datos, { evento: null });
    await repo.guardarEventoMvp(EVENTO);   // MVP SS: pide 80 fragmentos
    assert.equal((await pedir('POST', '/sobre/evento', { tipo: 'diez', diamantes: 999 }, { token: a })).status, 400);
    assert.equal((await pedir('POST', '/sobre/evento', { tipo: 'cien', diamantes: 99999 }, { token: a })).status, 400);
    let frag = 0;
    for (let i = 0; i < 15; i++) {
        reloj.t += 1000;
        const r = await pedir('POST', '/sobre/evento', { tipo: 'diez', diamantes: 1000 }, { token: a });
        assert.equal(r.status, 200);
        assert.equal(r.datos.cartas.length, 10);
        assert.ok(r.datos.cartas.every(k => !k.mvp));   // las leyendas del sobre MVP no se vuelven el MVP
        assert.equal(r.datos.mvp.id, 'mvp-navidad');
        frag += r.datos.mvp.fragmentos;
        if (i === 0) assert.deepEqual([r.datos.costo, r.datos.gastado], [1000, 1000]);
    }
    assert.equal(frag, 80);   // 150 cartas = el MVP completo
    assert.equal((await repo.obtenerSobres((await repo.filasSubasta('navidad'))[0].uid)).gastado, 15000);
    // Otra cuenta con 10 cartas (con el azar fijo, una cuenta nueva saldría con el mismo uid)
    reloj.t += 1000;
    await repo.guardarSubasta({ evento: 'navidad', uid: 'otra', nombre: 'Otra', cartas: 10, objetivo: 170, mvpFrag: 4, actualizado: reloj.t });
    const s = (await pedir('GET', '/subasta', null, { token: a })).datos;
    assert.deepEqual([s.evento.jugador, s.evento.terminado, s.reclutar, s.total], ['mvp-navidad', false, 80, 2]);
    assert.deepEqual([s.mio.lugar, s.mio.cartas, s.mio.objetivo, s.mio.mvpFrag], [1, 150, 150, 80]);
    assert.deepEqual(s.top.map(x => [x.lugar, x.cartas, x.mio]), [[1, 150, true], [2, 10, false]]);
    // Termina: al ver la subasta se reparten los premios (una sola vez)
    reloj.t = EVENTO.fin + 1000;
    assert.equal((await pedir('POST', '/sobre/evento', { tipo: 'uno', diamantes: 100 }, { token: a })).status, 409);
    const fin = (await pedir('GET', '/subasta', null, { token: a })).datos;
    assert.equal(fin.evento.terminado, true);
    assert.ok(fin.mio.premiado);
    const buzonA = (await pedir('GET', '/buzon', null, { token: a })).datos.regalos;
    const buzonB = await repo.regalosPendientes('otra');
    // 1.º sin 180 cartas: premio de 2.º–3.º (75 % = 60); 2.º con 10 cartas: premio de 51.º en adelante (10 % = 8)
    assert.deepEqual(buzonA.map(r => r.recursos), [{ [FRAGMENTOS_REGALO]: { 'mvp-navidad': 60 } }]);
    assert.match(buzonA[0].mensaje, /quedaste 1\.º con 150 cartas \(premio de 2\.º–3\.º/);
    assert.deepEqual(buzonB.map(r => r.recursos), [{ [FRAGMENTOS_REGALO]: { 'mvp-navidad': 8 } }]);
    assert.deepEqual(await repartirSubastas(repo, reloj.t), { eventos: 0, mandados: 0 });
    assert.equal((await pedir('GET', '/buzon', null, { token: a })).datos.regalos.length, 1);
    // A los 7 días ya no se muestra
    reloj.t = EVENTO.fin + 8 * DIA_MS;
    assert.deepEqual((await pedir('GET', '/subasta', null, { token: a })).datos, { evento: null });
});

test('validar sync: la apariencia del avatar se guarda limpia', () => {
    const previo = conEquipo();
    const r = validarSync(previo, { ...previo, apariencia: { peinado: 'largo', pelo: '#b91c1c', script: '<x>' } }, { ahora: T0, referencia: T0 });
    assert.ok(r.ok, r.motivo);
    assert.deepEqual(r.datos.apariencia, { pelo: '#b91c1c', peinado: 'largo' });
    const r2 = validarSync(previo, { ...previo, apariencia: { raro: 1 } }, { ahora: T0, referencia: T0 });
    assert.ok(r2.ok);
    assert.equal('apariencia' in r2.datos, false);
});
