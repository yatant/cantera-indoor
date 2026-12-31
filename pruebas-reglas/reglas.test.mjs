// Pruebas de firestore.rules contra el emulador de Firestore (no toca la base real).
// Uso, desde la raíz del repo:  cd pruebas-reglas && npm install && npm test
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, arrayUnion, increment, serverTimestamp, deleteField, collection, query, where, orderBy, limit } from 'firebase/firestore';

// emulators:exec deja el puerto real en FIRESTORE_EMULATOR_HOST (por si el 8080 está ocupado).
const puerto = Number((process.env.FIRESTORE_EMULATOR_HOST || '').split(':').pop()) || 8080;
const env = await initializeTestEnvironment({
  projectId: 'demo-cantera',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: puerto },
});

let ok = 0, mal = 0;
async function caso(nombre, fn) {
  try { await fn(); ok++; console.log('  ✓', nombre); }
  catch (e) { mal++; console.log('  ✗', nombre, '\n     ', e.message.split('\n')[0]); }
}
const perfil = (rol, extra = {}) => ({ email: `${rol}@x.com`, nombre: rol, rol, activo: true, ...extra });
const db = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore();

console.log('Primer administrador');
await caso('sin sesión se lee sistema/config', () => assertSucceeds(getDoc(doc(db(null), 'sistema/config'))));
await caso('no se puede crear perfil admin sin crear config a la vez', () =>
  assertFails(setDoc(doc(db('ana'), 'usuarios/ana'), perfil('admin'))));
await caso('no se puede crear config sin el perfil admin', () =>
  assertFails(setDoc(doc(db('ana'), 'sistema/config'), { primerAdmin: 'ana' })));
await caso('no se puede reclamar como árbitro', async () => {
  const d = db('ana'); const b = writeBatch(d);
  b.set(doc(d, 'usuarios/ana'), perfil('arbitro'));
  b.set(doc(d, 'sistema/config'), { primerAdmin: 'ana' });
  await assertFails(b.commit());
});
await caso('no se puede crear el perfil de otro como primer admin', async () => {
  const d = db('ana'); const b = writeBatch(d);
  b.set(doc(d, 'usuarios/otro'), perfil('admin'));
  b.set(doc(d, 'sistema/config'), { primerAdmin: 'otro' });
  await assertFails(b.commit());
});
await caso('el primer usuario se vuelve admin (perfil + config juntos)', async () => {
  const d = db('ana'); const b = writeBatch(d);
  b.set(doc(d, 'usuarios/ana'), perfil('admin'));
  b.set(doc(d, 'sistema/config'), { primerAdmin: 'ana' });
  await assertSucceeds(b.commit());
});
await caso('un segundo usuario ya no puede reclamar', async () => {
  const d = db('beto'); const b = writeBatch(d);
  b.set(doc(d, 'usuarios/beto'), perfil('admin'));
  b.set(doc(d, 'sistema/config'), { primerAdmin: 'beto' });
  await assertFails(b.commit());
});
await caso('nadie modifica sistema/config', () => assertFails(updateDoc(doc(db('ana'), 'sistema/config'), { primerAdmin: 'x' })));

console.log('Usuarios');
await caso('el admin crea un árbitro', () => assertSucceeds(setDoc(doc(db('ana'), 'usuarios/rafa'), perfil('arbitro'))));
await caso('el admin crea otro admin', () => assertSucceeds(setDoc(doc(db('ana'), 'usuarios/luis'), perfil('admin'))));
await caso('rol inválido se rechaza', () => assertFails(setDoc(doc(db('ana'), 'usuarios/x'), perfil('dueño'))));
await caso('un usuario sin perfil no se crea perfil', () => assertFails(setDoc(doc(db('zoe'), 'usuarios/zoe'), perfil('arbitro'))));
await caso('el árbitro no crea usuarios', () => assertFails(setDoc(doc(db('rafa'), 'usuarios/y'), perfil('arbitro'))));
await caso('el árbitro lee su perfil', () => assertSucceeds(getDoc(doc(db('rafa'), 'usuarios/rafa'))));
await caso('el árbitro no lee el perfil de otro', () => assertFails(getDoc(doc(db('rafa'), 'usuarios/ana'))));
await caso('el admin lee todos', () => assertSucceeds(getDoc(doc(db('ana'), 'usuarios/rafa'))));
await caso('el árbitro cambia su nombre', () => assertSucceeds(updateDoc(doc(db('rafa'), 'usuarios/rafa'), { nombre: 'Rafael' })));
await caso('el árbitro no se sube a admin', () => assertFails(updateDoc(doc(db('rafa'), 'usuarios/rafa'), { rol: 'admin' })));
await caso('el admin no se quita su rol', () => assertFails(updateDoc(doc(db('ana'), 'usuarios/ana'), { rol: 'arbitro' })));
await caso('el admin no se desactiva', () => assertFails(updateDoc(doc(db('ana'), 'usuarios/ana'), { activo: false })));
await caso('el admin cambia su propio nombre', () => assertSucceeds(updateDoc(doc(db('ana'), 'usuarios/ana'), { nombre: 'Ana M' })));
await caso('nadie cambia el correo del perfil', () => assertFails(updateDoc(doc(db('ana'), 'usuarios/rafa'), { email: 'otro@x.com' })));
await caso('el admin degrada a otro admin', () => assertSucceeds(updateDoc(doc(db('ana'), 'usuarios/luis'), { rol: 'arbitro' })));

console.log('Datos de torneos y partidos');
await env.withSecurityRulesDisabled(async (ctx) => {
  const d = ctx.firestore();
  await setDoc(doc(d, 'torneos/t1'), { nombre: 'T1', status: 'activo', equipos: [], games: [], horariosPermitidos: [] });
  await setDoc(doc(d, 'jornadas_semanales/2026-W45'), { partidos: {} });
  await setDoc(doc(d, 'jugadores/j1'), { nombre: 'J', goles: 0 });
});
await caso('sin sesión se leen torneos', () => assertSucceeds(getDoc(doc(db(null), 'torneos/t1'))));
await caso('sin sesión no se escribe', () => assertFails(updateDoc(doc(db(null), 'torneos/t1'), { nombre: 'x' })));
await caso('el árbitro guarda un resultado (games + equipos)', () =>
  assertSucceeds(updateDoc(doc(db('rafa'), 'torneos/t1'), { games: arrayUnion({ a: 1 }), equipos: [{ nombre: 'A', jugadores: [] }] })));
await caso('el árbitro no renombra el torneo', () => assertFails(updateDoc(doc(db('rafa'), 'torneos/t1'), { nombre: 'Otro' })));
await caso('el árbitro no crea torneos', () => assertFails(setDoc(doc(db('rafa'), 'torneos/t2'), { nombre: 'T2' })));
await caso('el árbitro no borra torneos', () => assertFails(deleteDoc(doc(db('rafa'), 'torneos/t1'))));
await caso('el árbitro marca un partido finalizado', () =>
  assertSucceeds(updateDoc(doc(db('rafa'), 'jornadas_semanales/2026-W45'), { 'partidos.Lunes-15:00.status': 'finalizado' })));
await caso('el árbitro no publica jornada nueva', () => assertFails(setDoc(doc(db('rafa'), 'jornadas_semanales/2026-W46'), { partidos: {} })));
await caso('el árbitro suma estadísticas', () => assertSucceeds(updateDoc(doc(db('rafa'), 'jugadores/j1'), { goles: increment(2) })));
await caso('el árbitro crea un jugador', () => assertSucceeds(setDoc(doc(db('rafa'), 'jugadores/j2'), { nombre: 'Nuevo' })));
await caso('el árbitro no borra jugadores', () => assertFails(deleteDoc(doc(db('rafa'), 'jugadores/j1'))));
await caso('sin sesión se lee la ficha de un jugador', () => assertSucceeds(getDoc(doc(db(null), 'jugadores/j1'))));
await caso('sin sesión se buscan hasta 5 jugadores', () =>
  assertSucceeds(getDocs(query(collection(db(null), 'jugadores'), where('prefijos', 'array-contains', 'jos'), limit(5)))));
await caso('sin sesión no se buscan más de 5', () =>
  assertFails(getDocs(query(collection(db(null), 'jugadores'), where('prefijos', 'array-contains', 'jos'), limit(6)))));
await caso('sin sesión no se baja la colección completa', () => assertFails(getDocs(collection(db(null), 'jugadores'))));
await caso('el árbitro baja la colección completa', () => assertSucceeds(getDocs(collection(db('rafa'), 'jugadores'))));
await caso('sin sesión no se editan fichas', () => assertFails(updateDoc(doc(db(null), 'jugadores/j1'), { goles: 9 })));
await caso('sin sesión se leen los líderes', () => assertSucceeds(getDoc(doc(db(null), 'resumen/lideres'))));
await caso('el árbitro guarda los líderes', () =>
  assertSucceeds(setDoc(doc(db('rafa'), 'resumen/lideres'), { listas: { goles: ['j1'] }, jugadores: { j1: { nombre: 'J', goles: 1 } }, version: 1 })));
await caso('los líderes no aceptan otros campos', () =>
  assertFails(setDoc(doc(db('rafa'), 'resumen/lideres'), { listas: {}, jugadores: {}, otro: 1 })));
await caso('sin sesión no se escriben los líderes', () => assertFails(setDoc(doc(db(null), 'resumen/lideres'), { listas: {}, jugadores: {} })));
await caso('un usuario sin perfil no escribe los líderes', () => assertFails(setDoc(doc(db('zoe'), 'resumen/lideres'), { listas: {}, jugadores: {} })));
await caso('el árbitro no borra los líderes', () => assertFails(deleteDoc(doc(db('rafa'), 'resumen/lideres'))));
await caso('el árbitro lee las fichas', () => assertSucceeds(getDoc(doc(db('rafa'), 'jugadores/j1'))));
await caso('el árbitro crea un jugador y su resumen juntos', async () => {
  const d = db('rafa'); const b = writeBatch(d);
  b.set(doc(d, 'jugadores/j3'), { nombre: 'Tres' });
  // «j3» empieza con j: vive en la parte 2 (public-index/partes-jugadores.js)
  b.set(doc(d, 'resumen/jugadores_2'), { jugadores: { j3: { nombre: 'Tres', goles: 0 } } }, { merge: true });
  await assertSucceeds(b.commit());
});
await caso('el árbitro suma estadísticas en el resumen', () =>
  assertSucceeds(setDoc(doc(db('rafa'), 'resumen/jugadores_2'), { jugadores: { j3: { goles: increment(1) } } }, { merge: true })));
await caso('sin sesión se leen las partes del resumen', () => assertSucceeds(getDoc(doc(db(null), 'resumen/jugadores_0'))));
await caso('sin sesión no se escribe el resumen', () =>
  assertFails(setDoc(doc(db(null), 'resumen/jugadores_0'), { jugadores: {} })));
await caso('el resumen no acepta otros campos', () =>
  assertFails(setDoc(doc(db('rafa'), 'resumen/jugadores_3'), { jugadores: {}, otro: 1 }, { merge: true })));
await caso('el árbitro no borra una parte del resumen', () => assertFails(deleteDoc(doc(db('rafa'), 'resumen/jugadores_1'))));
await caso('no hay parte 4 del resumen', () => assertFails(setDoc(doc(db('ana'), 'resumen/jugadores_4'), { jugadores: {} })));
await caso('el documento único de antes se lee', () => assertSucceeds(getDoc(doc(db(null), 'resumen/jugadores'))));
await caso('en el documento único de antes ya nadie escribe', () =>
  assertFails(setDoc(doc(db('ana'), 'resumen/jugadores'), { jugadores: { j3: { nombre: 'Tres' } } }, { merge: true })));
await caso('el árbitro no borra el documento único de antes', () => assertFails(deleteDoc(doc(db('rafa'), 'resumen/jugadores'))));
await caso('el admin borra el documento único de antes', () => assertSucceeds(deleteDoc(doc(db('ana'), 'resumen/jugadores'))));
await caso('otros documentos de resumen quedan cerrados', () => assertFails(setDoc(doc(db('ana'), 'resumen/otro'), { a: 1 })));

console.log('Resúmenes de torneos cerrados (salón e historial de jugadores)');
await caso('el admin guarda un torneo en el salón', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'resumen/salon'), { torneos: { t1: { n: 'Liga', camp: 'Tigres' } }, actualizado: '2026-12-12' }, { merge: true })));
await caso('el árbitro no escribe el salón', () =>
  assertFails(setDoc(doc(db('rafa'), 'resumen/salon'), { torneos: {} }, { merge: true })));
await caso('el salón no acepta otros campos', () =>
  assertFails(setDoc(doc(db('ana'), 'resumen/salon'), { torneos: {}, otro: 1 }, { merge: true })));
await caso('sin sesión se lee el salón', () => assertSucceeds(getDoc(doc(db(null), 'resumen/salon'))));
await caso('el admin guarda el historial de un jugador', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'historial_jugadores/j3'), { torneos: { t1: { n: 'Liga', eq: 'Tigres', p: [] } } }, { merge: true })));
await caso('el árbitro no escribe historiales', () =>
  assertFails(setDoc(doc(db('rafa'), 'historial_jugadores/j3'), { torneos: {} }, { merge: true })));
await caso('sin sesión no se escribe un historial', () =>
  assertFails(setDoc(doc(db(null), 'historial_jugadores/j9'), { torneos: {} })));
await caso('el historial no acepta otros campos', () =>
  assertFails(setDoc(doc(db('ana'), 'historial_jugadores/j3'), { torneos: {}, x: 1 }, { merge: true })));
await caso('sin sesión se lee un historial', () => assertSucceeds(getDoc(doc(db(null), 'historial_jugadores/j3'))));
await caso('el árbitro publica el marcador en vivo', () => assertSucceeds(setDoc(doc(db('rafa'), 'en_vivo/f7'), { status: 'live' })));
await caso('el admin edita torneos', () => assertSucceeds(updateDoc(doc(db('ana'), 'torneos/t1'), { nombre: 'Nuevo nombre' })));
await caso('un usuario sin perfil no escribe', () => assertFails(setDoc(doc(db('zoe'), 'en_vivo/partido'), { status: 'live' })));

console.log('Punto de venta (POS)');
await caso('el admin crea un cajero', () => assertSucceeds(setDoc(doc(db('ana'), 'usuarios/caja'), perfil('cajero'))));
await caso('el cajero cambia su nombre', () => assertSucceeds(updateDoc(doc(db('caja'), 'usuarios/caja'), { nombre: 'Caja 1' })));
await caso('el cajero no se sube a admin', () => assertFails(updateDoc(doc(db('caja'), 'usuarios/caja'), { rol: 'admin' })));
await caso('el cajero no edita torneos', () => assertFails(updateDoc(doc(db('caja'), 'torneos/t1'), { games: [] })));
await caso('el cajero no publica marcador', () => assertFails(setDoc(doc(db('caja'), 'en_vivo/partido'), { status: 'live' })));
await caso('el cajero lee una ficha (son públicas)', () => assertSucceeds(getDoc(doc(db('caja'), 'jugadores/j1'))));
await caso('el admin crea un producto', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_productos/coca'), { nombre: 'Coca 600', precioCent: 2000, costoCent: 1200, stock: 10, activo: true })));
await caso('el cajero lee el catálogo', () => assertSucceeds(getDoc(doc(db('caja'), 'pos_productos/coca'))));
await caso('sin sesión no se lee el catálogo', () => assertFails(getDoc(doc(db(null), 'pos_productos/coca'))));
await caso('el árbitro no lee el catálogo', () => assertFails(getDoc(doc(db('rafa'), 'pos_productos/coca'))));
await caso('el cajero no crea productos', () => assertFails(setDoc(doc(db('caja'), 'pos_productos/x'), { nombre: 'x', stock: 1 })));
await caso('el cajero no cambia precios', () => assertFails(updateDoc(doc(db('caja'), 'pos_productos/coca'), { precioCent: 1 })));
await caso('el cajero no sube stock', () => assertFails(updateDoc(doc(db('caja'), 'pos_productos/coca'), { stock: increment(5) })));

const venta = (extra = {}) => ({
  fecha: serverTimestamp(), dia: '2026-11-06', mes: '2026-11', hora: 13, diaSemana: 5,
  items: [{ productoId: 'coca', nombre: 'Coca 600', cantidad: 2, precioCent: 2000, costoCent: 1200 }],
  totalCent: 4000, costoCent: 2400, unidades: 2, metodo: 'efectivo',
  cajeroId: 'caja', cajeroNombre: 'Caja 1', estado: 'ok', ...extra,
});
const suma = (ventaId) => ({ numTickets: increment(1), ventasCent: increment(4000), ultimaVenta: ventaId });
function batchVenta(uid, ventaId, { v = venta(), dia = suma(ventaId), mes = suma(ventaId), stock = true, vendidos = 0 } = {}) {
  const d = db(uid); const b = writeBatch(d);
  b.set(doc(d, `pos_ventas/${ventaId}`), v);
  if (dia) b.set(doc(d, 'pos_resumen_diario/2026-11-06'), dia, { merge: true });
  if (mes) b.set(doc(d, 'pos_resumen_mensual/2026-11'), mes, { merge: true });
  if (stock) b.update(doc(d, 'pos_productos/coca'), vendidos ? { stock: increment(-2), vendidos: increment(vendidos) } : { stock: increment(-2) });
  return b.commit();
}
await caso('el cajero registra una venta con sus resúmenes y stock', () => assertSucceeds(batchVenta('caja', 'v1')));
await caso('la venta suma a "vendidos" lo mismo que baja el stock', () => assertSucceeds(batchVenta('caja', 'v1b', { vendidos: 2 })));
await caso('la caja no infla "vendidos"', () => assertFails(batchVenta('caja', 'v1c', { vendidos: 5 })));
await caso('la caja no cambia "vendidos" sin vender', () =>
  assertFails(updateDoc(doc(db('caja'), 'pos_productos/coca'), { vendidos: increment(3) })));
await caso('una segunda venta también (los resúmenes ya existen)', () => assertSucceeds(batchVenta('caja', 'v2')));
await caso('el admin también puede cobrar', () => assertSucceeds(batchVenta('ana', 'v3', { v: venta({ cajeroId: 'ana' }) })));
await caso('venta sin resúmenes se rechaza', () => assertFails(batchVenta('caja', 'v4', { dia: null, mes: null })));
await caso('venta sin resumen mensual se rechaza', () => assertFails(batchVenta('caja', 'v5', { mes: null })));
await caso('resumen sin venta se rechaza', async () => {
  const d = db('caja');
  await assertFails(setDoc(doc(d, 'pos_resumen_diario/2026-11-06'), suma('fantasma'), { merge: true }));
});
await caso('la caja no suma dos tickets de golpe', () =>
  assertFails(batchVenta('caja', 'v6', { dia: { ...suma('v6'), numTickets: increment(2) } })));
await caso('la caja no resta tickets', () =>
  assertFails(batchVenta('caja', 'v7', { dia: { ...suma('v7'), numTickets: increment(-1) } })));
await caso('venta a nombre de otro cajero se rechaza', () => assertFails(batchVenta('caja', 'v8', { v: venta({ cajeroId: 'ana' }) })));
await caso('venta ya cancelada se rechaza', () => assertFails(batchVenta('caja', 'v9', { v: venta({ estado: 'cancelada' }) })));
await caso('venta con fecha inventada se rechaza', () => assertFails(batchVenta('caja', 'v10', { v: venta({ fecha: new Date(2020, 0, 1) }) })));
await caso('venta con mes que no corresponde al día se rechaza', () => assertFails(batchVenta('caja', 'v11', { v: venta({ mes: '2026-10' }) })));
await caso('el árbitro no registra ventas', () => assertFails(batchVenta('rafa', 'v12', { v: venta({ cajeroId: 'rafa' }) })));
await caso('el cajero lee sus propias ventas', () => assertSucceeds(getDoc(doc(db('caja'), 'pos_ventas/v1'))));
await caso('el cajero no lee ventas de otro', () => assertFails(getDoc(doc(db('caja'), 'pos_ventas/v3'))));
await caso('el cajero consulta las ventas de su turno', () =>
  assertSucceeds(getDocs(query(collection(db('caja'), 'pos_ventas'), where('turnoId', '==', 't1'), where('cajeroId', '==', 'caja')))));
await caso('el cajero no consulta ventas sin filtrar por su id', () =>
  assertFails(getDocs(query(collection(db('caja'), 'pos_ventas'), where('turnoId', '==', 't1')))));
await caso('venta con turnoId se registra', () => assertSucceeds(batchVenta('caja', 'v13', { v: venta({ turnoId: 'turno1' }) })));
await caso('turnoId que no es texto se rechaza', () => assertFails(batchVenta('caja', 'v14', { v: venta({ turnoId: 5 }) })));
await caso('el cajero no lee resúmenes', () => assertFails(getDoc(doc(db('caja'), 'pos_resumen_diario/2026-11-06'))));
await caso('el admin lee ventas y resúmenes', async () => {
  await assertSucceeds(getDoc(doc(db('ana'), 'pos_ventas/v1')));
  await assertSucceeds(getDoc(doc(db('ana'), 'pos_resumen_mensual/2026-11')));
});
await caso('el cajero no cancela ventas', () => assertFails(updateDoc(doc(db('caja'), 'pos_ventas/v1'), { estado: 'cancelada' })));
await caso('nadie borra ventas', () => assertFails(deleteDoc(doc(db('ana'), 'pos_ventas/v1'))));
await caso('el admin cancela una venta y resta del resumen', async () => {
  const d = db('ana'); const b = writeBatch(d);
  b.update(doc(d, 'pos_ventas/v1'), { estado: 'cancelada', canceladaPor: 'ana', canceladaEn: serverTimestamp() });
  b.set(doc(d, 'pos_resumen_diario/2026-11-06'), { numTickets: increment(-1), ventasCent: increment(-4000) }, { merge: true });
  b.update(doc(d, 'pos_productos/coca'), { stock: increment(2) });
  await assertSucceeds(b.commit());
});
await caso('una venta cancelada no se vuelve a cancelar', () =>
  assertFails(updateDoc(doc(db('ana'), 'pos_ventas/v1'), { estado: 'cancelada', motivoCancelacion: 'x' })));
await caso('el admin no cambia el total de una venta', () => assertFails(updateDoc(doc(db('ana'), 'pos_ventas/v2'), { totalCent: 1 })));

console.log('Cortesías con PIN de admin');
const pin = (extra = {}) => ({ nombre: 'ana', sal: '0'.repeat(32), hash: 'a'.repeat(64), iteraciones: 100000, actualizado: serverTimestamp(), ...extra });
await caso('el admin crea su PIN (solo el hash)', () => assertSucceeds(setDoc(doc(db('ana'), 'pos_pines/ana'), pin())));
await caso('el admin no crea el PIN de otro', () => assertFails(setDoc(doc(db('ana'), 'pos_pines/beto'), pin())));
await caso('el cajero no crea PIN', () => assertFails(setDoc(doc(db('caja'), 'pos_pines/caja'), pin({ nombre: 'caja' }))));
await caso('no se guarda el PIN en claro ni campos de más', () => assertFails(setDoc(doc(db('ana'), 'pos_pines/ana'), pin({ pin: '4829' }))));
await caso('el hash debe ser hexadecimal de 64', () => assertFails(setDoc(doc(db('ana'), 'pos_pines/ana'), pin({ hash: '4829' }))));
await caso('el cajero lee los PIN (hash) para revisar', () => assertSucceeds(getDoc(doc(db('caja'), 'pos_pines/ana'))));
await caso('el árbitro no lee los PIN', () => assertFails(getDoc(doc(db('rafa'), 'pos_pines/ana'))));
const cortesia = (extra = {}) => venta({ metodo: 'cortesia', totalCent: 0, autorizoId: 'ana', autorizoNombre: 'ana', motivo: 'Consumo del jefe', turnoId: 't1', ...extra });
const sumaCortesia = (id) => ({ cortesias: { tickets: increment(1), costoCent: increment(2400) }, ultimaVenta: id });
await caso('el cajero registra una cortesía autorizada por un admin con PIN', () =>
  assertSucceeds(batchVenta('caja', 'c1', { v: cortesia(), dia: sumaCortesia('c1'), mes: sumaCortesia('c1') })));
await caso('una cortesía no puede cobrar nada', () =>
  assertFails(batchVenta('caja', 'c2', { v: cortesia({ totalCent: 4000 }), dia: sumaCortesia('c2'), mes: sumaCortesia('c2') })));
await caso('una cortesía no lleva pago', () =>
  assertFails(batchVenta('caja', 'c3', { v: cortesia({ pagoConCent: 5000 }), dia: sumaCortesia('c3'), mes: sumaCortesia('c3') })));
await caso('no la autoriza quien no es admin', () =>
  assertFails(batchVenta('caja', 'c4', { v: cortesia({ autorizoId: 'caja' }), dia: sumaCortesia('c4'), mes: sumaCortesia('c4') })));
await caso('no la autoriza un admin sin PIN', async () => {
  await assertSucceeds(setDoc(doc(db('ana'), 'usuarios/beto'), perfil('admin')));
  await assertFails(batchVenta('caja', 'c5', { v: cortesia({ autorizoId: 'beto', autorizoNombre: 'beto' }), dia: sumaCortesia('c5'), mes: sumaCortesia('c5') }));
});
await caso('la cortesía no suma dos de golpe', () =>
  assertFails(batchVenta('caja', 'c6', { v: cortesia(), dia: { ...sumaCortesia('c6'), cortesias: { tickets: increment(2) } }, mes: sumaCortesia('c6') })));
await caso('un día con solo cortesías acepta después una venta normal', async () => {
  const d = db('caja');
  const dia9 = { dia: '2026-11-09', mes: '2026-11', diaSemana: 1 };
  let b = writeBatch(d);
  b.set(doc(d, 'pos_ventas/c7'), cortesia(dia9));
  b.set(doc(d, 'pos_resumen_diario/2026-11-09'), sumaCortesia('c7'), { merge: true });
  b.set(doc(d, 'pos_resumen_mensual/2026-11'), sumaCortesia('c7'), { merge: true });
  b.update(doc(d, 'pos_productos/coca'), { stock: increment(-2) });
  await assertSucceeds(b.commit());
  b = writeBatch(d);
  b.set(doc(d, 'pos_ventas/v15'), venta(dia9));
  b.set(doc(d, 'pos_resumen_diario/2026-11-09'), suma('v15'), { merge: true });
  b.set(doc(d, 'pos_resumen_mensual/2026-11'), suma('v15'), { merge: true });
  b.update(doc(d, 'pos_productos/coca'), { stock: increment(-2) });
  await assertSucceeds(b.commit());
});
await caso('el cajero no quita un PIN', () => assertFails(deleteDoc(doc(db('caja'), 'pos_pines/ana'))));
await caso('otro admin quita un PIN olvidado', () => assertSucceeds(deleteDoc(doc(db('beto'), 'pos_pines/ana'))));
await caso('sin PIN ya no se autorizan cortesías', () =>
  assertFails(batchVenta('caja', 'c8', { v: cortesia(), dia: sumaCortesia('c8'), mes: sumaCortesia('c8') })));
await caso('el admin registra una entrada de inventario', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_movimientos/m1'), { productoId: 'coca', tipo: 'entrada', cantidad: 24 })));
await caso('el cajero no registra movimientos', () =>
  assertFails(setDoc(doc(db('caja'), 'pos_movimientos/m2'), { productoId: 'coca', tipo: 'entrada', cantidad: 24 })));

const turnoPunto = () => ({ cajeroId: 'caja', cajeroNombre: 'Caja 1', fondoCent: 50000, estado: 'abierto', apertura: serverTimestamp(), aperturaLocal: '2026-11-06T09:00:00' });
console.log('Puntos de venta, existencias por punto y categorías');
await caso('el admin crea un punto de venta', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_puntos/cancha'), { nombre: 'Barra cancha', activo: true, actualizado: serverTimestamp() })));
await caso('el admin crea un punto desactivado', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_puntos/alberca'), { nombre: 'Alberca', activo: false })));
await caso('un punto sin nombre se rechaza', () => assertFails(setDoc(doc(db('ana'), 'pos_puntos/x'), { nombre: '', activo: true })));
await caso('un punto con campos de más se rechaza', () => assertFails(setDoc(doc(db('ana'), 'pos_puntos/x'), { nombre: 'X', activo: true, stock: 5 })));
await caso('el cajero lee los puntos de venta', () => assertSucceeds(getDoc(doc(db('caja'), 'pos_puntos/cancha'))));
await caso('el cajero no crea puntos de venta', () => assertFails(setDoc(doc(db('caja'), 'pos_puntos/y'), { nombre: 'Y', activo: true })));
await caso('nadie borra puntos de venta', () => assertFails(deleteDoc(doc(db('ana'), 'pos_puntos/cancha'))));

await caso('el admin da de alta un producto con existencias por punto', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_productos/agua'), { nombre: 'Agua', precioCent: 1500, costoCent: 600, existencias: { principal: 10, cancha: 5 }, vendidos: 0, activo: true })));
const ventaAgua = (extra = {}) => venta({ items: [{ productoId: 'agua', nombre: 'Agua', cantidad: 2, precioCent: 1500, costoCent: 600 }], totalCent: 3000, costoCent: 1200, puntoId: 'cancha', puntoNombre: 'Barra cancha', ...extra });
function batchVentaPunto(ventaId, cambios, v = ventaAgua()) {
  const d = db('caja'); const b = writeBatch(d);
  b.set(doc(d, `pos_ventas/${ventaId}`), v);
  b.set(doc(d, 'pos_resumen_diario/2026-11-06'), suma(ventaId), { merge: true });
  b.set(doc(d, 'pos_resumen_mensual/2026-11'), suma(ventaId), { merge: true });
  b.update(doc(d, 'pos_productos/agua'), cambios);
  return b.commit();
}
await caso('la caja baja el stock del punto de la venta', () =>
  assertSucceeds(batchVentaPunto('vp1', { 'existencias.cancha': increment(-2), vendidos: increment(2), puntoUltimaVenta: 'cancha' })));
await caso('la caja no baja el stock de otro punto que el que dice', () =>
  assertFails(batchVentaPunto('vp2', { 'existencias.principal': increment(-2), vendidos: increment(2), puntoUltimaVenta: 'cancha' })));
await caso('la caja no baja dos puntos a la vez', () =>
  assertFails(batchVentaPunto('vp3', { 'existencias.cancha': increment(-1), 'existencias.principal': increment(-1), vendidos: increment(2), puntoUltimaVenta: 'cancha' })));
await caso('la caja no sube el stock de un punto', () =>
  assertFails(batchVentaPunto('vp4', { 'existencias.cancha': increment(2), vendidos: increment(-2), puntoUltimaVenta: 'cancha' })));
await caso('«vendidos» debe subir lo mismo que baja el punto', () =>
  assertFails(batchVentaPunto('vp5', { 'existencias.cancha': increment(-2), vendidos: increment(5), puntoUltimaVenta: 'cancha' })));
await caso('la caja no cambia el precio al vender', () =>
  assertFails(batchVentaPunto('vp6', { 'existencias.cancha': increment(-2), vendidos: increment(2), puntoUltimaVenta: 'cancha', precioCent: 1 })));
await caso('vender en un punto donde no hay stock lo deja en negativo (no se bloquea la caja)', () =>
  assertSucceeds(batchVentaPunto('vp7', { 'existencias.palapa': increment(-2), vendidos: increment(2), puntoUltimaVenta: 'palapa' }, ventaAgua({ puntoId: 'palapa', puntoNombre: 'Palapa' }))));
await caso('una venta con punto que no es texto se rechaza', () =>
  assertFails(batchVentaPunto('vp8', { 'existencias.cancha': increment(-2), vendidos: increment(2), puntoUltimaVenta: 'cancha' }, ventaAgua({ puntoId: 5 }))));

await caso('el admin deja un producto de antes (solo stock)', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_productos/papas'), { nombre: 'Papas', precioCent: 2000, costoCent: 900, stock: 8, vendidos: 0, activo: true })));
function batchVentaPapas(ventaId, cambios, punto = 'principal') {
  const d = db('caja'); const b = writeBatch(d);
  b.set(doc(d, `pos_ventas/${ventaId}`), venta({ items: [{ productoId: 'papas', nombre: 'Papas', cantidad: 2, precioCent: 2000, costoCent: 900 }], puntoId: punto, puntoNombre: punto }));
  b.set(doc(d, 'pos_resumen_diario/2026-11-06'), suma(ventaId), { merge: true });
  b.set(doc(d, 'pos_resumen_mensual/2026-11'), suma(ventaId), { merge: true });
  b.update(doc(d, 'pos_productos/papas'), cambios);
  return b.commit();
}
await caso('en un producto de antes, la caja escribe el principal con lo que tenía menos lo vendido', () =>
  assertSucceeds(batchVentaPapas('vq1', { 'existencias.principal': 6, vendidos: increment(2), puntoUltimaVenta: 'principal' })));
await caso('el admin deja otro producto de antes', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_productos/papas'), { nombre: 'Papas', precioCent: 2000, costoCent: 900, stock: 8, vendidos: 0, activo: true })));
await caso('en un producto de antes no se puede inflar el principal', () =>
  assertFails(batchVentaPapas('vq2', { 'existencias.principal': 20, vendidos: increment(2), puntoUltimaVenta: 'principal' })));
await caso('en un producto de antes, vender en otro punto conserva el principal', () =>
  assertSucceeds(batchVentaPapas('vq3', { 'existencias.principal': 8, 'existencias.cancha': -2, vendidos: increment(2), puntoUltimaVenta: 'cancha' }, 'cancha')));

await caso('el admin migra y traspasa existencias', () =>
  assertSucceeds(updateDoc(doc(db('ana'), 'pos_productos/agua'), { existencias: { principal: 4, cancha: 9 } })));

await caso('el cajero abre su turno en un punto activo', () =>
  assertSucceeds(setDoc(doc(db('caja'), 'pos_turnos/tp1'), { ...turnoPunto(), puntoId: 'cancha', puntoNombre: 'Barra cancha' })));
await caso('el cajero abre su turno en el principal aunque no tenga documento', () =>
  assertSucceeds(setDoc(doc(db('caja'), 'pos_turnos/tp2'), { ...turnoPunto(), puntoId: 'principal', puntoNombre: 'Principal' })));
await caso('no se abre turno en un punto desactivado', () =>
  assertFails(setDoc(doc(db('caja'), 'pos_turnos/tp3'), { ...turnoPunto(), puntoId: 'alberca', puntoNombre: 'Alberca' })));
await caso('no se abre turno en un punto que no existe', () =>
  assertFails(setDoc(doc(db('caja'), 'pos_turnos/tp4'), { ...turnoPunto(), puntoId: 'nada', puntoNombre: 'Nada' })));

await caso('el admin agrega categorías al catálogo', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_config/categorias'), { lista: arrayUnion('Bebidas', 'Hielo') }, { merge: true })));
await caso('el admin lee el catálogo de categorías', () => assertSucceeds(getDoc(doc(db('ana'), 'pos_config/categorias'))));
await caso('el cajero no cambia las categorías', () =>
  assertFails(setDoc(doc(db('caja'), 'pos_config/categorias'), { lista: arrayUnion('Ropa') }, { merge: true })));
await caso('las categorías solo llevan la lista', () =>
  assertFails(setDoc(doc(db('ana'), 'pos_config/categorias'), { lista: ['Bebidas'], otra: 1 })));
console.log('Errores de la web');
const hoyIso = new Date().toISOString().slice(0, 10), idError = hoyIso + '_0a1b2c3d';
const errorWeb = (extra = {}) => ({ dia: hoyIso, mensaje: 'TypeError: x', origen: '/js/tv.js:20', pagina: '/tv', navegador: 'Chrome 141 · Android', version: 'abc', veces: increment(1), ultima: serverTimestamp(), ...extra });
const mandarError = (uid, id, extra) => setDoc(doc(db(uid), 'errores_web/' + id), errorWeb(extra), { merge: true });
await caso('un visitante sin sesión reporta un error', () => assertSucceeds(mandarError(null, idError)));
await caso('el mismo error suma de uno en uno', () => assertSucceeds(mandarError(null, idError, { navegador: 'Safari 26 · iOS' })));
await caso('no se suman varios de golpe', () => assertFails(mandarError(null, idError, { veces: increment(50) })));
await caso('no se cambia el texto de un error ya reportado', () => assertFails(mandarError(null, idError, { mensaje: 'otro' })));
await caso('un error nuevo no empieza en 100', () => assertFails(mandarError(null, hoyIso + '_00000001', { veces: 100 })));
await caso('no se guardan campos de más', () => assertFails(mandarError(null, hoyIso + '_00000002', { correo: 'a@b.com' })));
await caso('no se guardan textos largos', () => assertFails(mandarError(null, hoyIso + '_00000003', { mensaje: 'x'.repeat(301) })));
await caso('no se reporta con otra fecha', () => assertFails(mandarError(null, '2020-01-01_00000004', { dia: '2020-01-01' })));
await caso('el id lleva el día y la huella', () => assertFails(mandarError(null, 'cualquiera')));
await caso('un visitante no lee los errores', () => assertFails(getDoc(doc(db(null), 'errores_web/' + idError))));
await caso('el cajero no lee ni borra errores', async () => {
  await assertFails(getDoc(doc(db('caja'), 'errores_web/' + idError)));
  await assertFails(deleteDoc(doc(db('caja'), 'errores_web/' + idError)));
});
await caso('el admin lee y borra errores', async () => {
  await assertSucceeds(getDocs(query(collection(db('ana'), 'errores_web'), orderBy('ultima', 'desc'), limit(200))));
  await assertSucceeds(deleteDoc(doc(db('ana'), 'errores_web/' + idError)));
});

console.log('Promociones y descuentos');
const promo = { id: 'p1', nombre: '2x1', tipo: 'nxm', lleva: 2, paga: 1, porcentaje: 0, aplica: 'todo', valor: '', dias: [], activo: true };
await caso('el admin guarda promociones', () => assertSucceeds(setDoc(doc(db('ana'), 'pos_config/promociones'), { lista: [promo] })));
await caso('el cajero lee las promociones', () => assertSucceeds(getDoc(doc(db('caja'), 'pos_config/promociones'))));
await caso('el cajero no cambia las promociones', () => assertFails(setDoc(doc(db('caja'), 'pos_config/promociones'), { lista: [] })));
await caso('el cajero no lee las categorías', () => assertFails(getDoc(doc(db('caja'), 'pos_config/categorias'))));
await caso('el árbitro no lee las promociones', () => assertFails(getDoc(doc(db('rafa'), 'pos_config/promociones'))));
await caso('no caben más de 50 promociones', () =>
  assertFails(setDoc(doc(db('ana'), 'pos_config/promociones'), { lista: Array(51).fill(promo) })));
const conDescuento = (extra = {}) => venta({ totalCent: 3600, descuentoManualCent: 400, autorizoId: 'ana', autorizoNombre: 'ana', motivo: '', ...extra });
await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'pos_pines/ana'), { nombre: 'ana', sal: '0'.repeat(32), hash: 'a'.repeat(64), iteraciones: 100000 }));
await caso('el cajero registra una venta con descuento autorizado por un admin con PIN', () => assertSucceeds(batchVenta('caja', 'd1', { v: conDescuento() })));
await caso('el cajero no se autoriza su propio descuento', () => assertFails(batchVenta('caja', 'd2', { v: conDescuento({ autorizoId: 'caja' }) })));
await caso('un descuento sin autorizador se rechaza', () => assertFails(batchVenta('caja', 'd3', { v: venta({ descuentoManualCent: 400 }) })));
await caso('un descuento no deja el total en cero', () => assertFails(batchVenta('caja', 'd4', { v: conDescuento({ totalCent: 0 }) })));
await caso('el descuento es un entero mayor que cero', () => assertFails(batchVenta('caja', 'd5', { v: conDescuento({ descuentoManualCent: -5 }) })));

await caso('no se crean otros documentos de configuración', () =>
  assertFails(setDoc(doc(db('ana'), 'pos_config/otra'), { lista: [] })));

console.log('Escuelita');
await caso('el admin registra un alumno', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'escuela_alumnos/a1'), { nombre: 'Sofía', anioNacimiento: 2016, mesAlta: '2026-09', activo: true })));
await caso('el admin registra un pago del mes', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'escuela_pagos/2026-11'), { pagos: { a1: { montoCent: 50000 } } }, { merge: true })));
await caso('el admin lee pagos y alumnos', async () => {
  await assertSucceeds(getDoc(doc(db('ana'), 'escuela_pagos/2026-11')));
  await assertSucceeds(getDoc(doc(db('ana'), 'escuela_alumnos/a1')));
});
await caso('el admin guarda la cuota', () => assertSucceeds(setDoc(doc(db('ana'), 'escuela_config/general'), { cuotaCent: 50000, diaLimite: 10 })));
await caso('un mes con id inválido se rechaza', () => assertFails(setDoc(doc(db('ana'), 'escuela_pagos/noviembre'), { pagos: {} })));
await caso('el documento de pagos no acepta otros campos', () =>
  assertFails(setDoc(doc(db('ana'), 'escuela_pagos/2026-12'), { pagos: {}, otro: 1 })));
await caso('sin sesión no se leen alumnos', () => assertFails(getDoc(doc(db(null), 'escuela_alumnos/a1'))));
await caso('el árbitro no lee alumnos', () => assertFails(getDoc(doc(db('rafa'), 'escuela_alumnos/a1'))));
await caso('el cajero no lee pagos', () => assertFails(getDoc(doc(db('caja'), 'escuela_pagos/2026-11'))));
await caso('el cajero no registra pagos', () =>
  assertFails(setDoc(doc(db('caja'), 'escuela_pagos/2026-11'), { pagos: { a1: { montoCent: 1 } } }, { merge: true })));

console.log('Turnos y corte de caja');
const turno = (extra = {}) => ({ cajeroId: 'caja', cajeroNombre: 'Caja 1', fondoCent: 50000, estado: 'abierto', apertura: serverTimestamp(), aperturaLocal: '2026-11-06T09:00:00', ...extra });
const cierre = (extra = {}) => ({
  estado: 'cerrado', cierre: serverTimestamp(), cierreLocal: '2026-11-06T18:00:00', cerradoPor: 'caja',
  contadoCent: 53500, esperadoEfectivoCent: 54000, diferenciaCent: -500,
  ventas: { tickets: 1, efectivoCent: 4000 }, conteo: { '50000': 1, '2000': 1, '1000': 1, '500': 1 }, nota: 'faltan 5', ...extra,
});
await caso('el cajero abre su turno', () => assertSucceeds(setDoc(doc(db('caja'), 'pos_turnos/t1'), turno())));
await caso('no abre un turno a nombre de otro', () => assertFails(setDoc(doc(db('caja'), 'pos_turnos/t2'), turno({ cajeroId: 'ana' }))));
await caso('no abre un turno ya cerrado', () => assertFails(setDoc(doc(db('caja'), 'pos_turnos/t3'), turno({ estado: 'cerrado' }))));
await caso('no abre con fondo negativo', () => assertFails(setDoc(doc(db('caja'), 'pos_turnos/t4'), turno({ fondoCent: -1 }))));
await caso('no abre con fecha inventada', () => assertFails(setDoc(doc(db('caja'), 'pos_turnos/t5'), turno({ apertura: new Date(2020, 0, 1) }))));
await caso('el árbitro no abre turnos', () => assertFails(setDoc(doc(db('rafa'), 'pos_turnos/t6'), turno({ cajeroId: 'rafa' }))));
await caso('el cajero lee su turno', () => assertSucceeds(getDoc(doc(db('caja'), 'pos_turnos/t1'))));
await caso('el cajero busca su turno abierto', () =>
  assertSucceeds(getDocs(query(collection(db('caja'), 'pos_turnos'), where('cajeroId', '==', 'caja'), where('estado', '==', 'abierto')))));
await caso('el admin abre su propio turno', () => assertSucceeds(setDoc(doc(db('ana'), 'pos_turnos/ta'), turno({ cajeroId: 'ana', cajeroNombre: 'Ana' }))));
await caso('el cajero no lee el turno de otro', () => assertFails(getDoc(doc(db('caja'), 'pos_turnos/ta'))));
await caso('el cajero no cierra el turno de otro', () => assertFails(updateDoc(doc(db('caja'), 'pos_turnos/ta'), cierre())));
await caso('no cierra con una diferencia mal calculada', () => assertFails(updateDoc(doc(db('caja'), 'pos_turnos/t1'), cierre({ diferenciaCent: 0 }))));
await caso('no cierra cambiando el fondo', () => assertFails(updateDoc(doc(db('caja'), 'pos_turnos/t1'), cierre({ fondoCent: 0 }))));
// Gastos (antes de cerrar t1, que sigue abierto)
const gasto = (extra = {}) => ({
  fecha: serverTimestamp(), fechaLocal: '2026-11-06T12:00:00', dia: '2026-11-06', mes: '2026-11', montoCent: 5000,
  categoria: 'insumos', descripcion: 'Hielo', pago: 'caja', turnoId: 't1', cajeroId: 'caja',
  registradoPor: 'caja', registradoNombre: 'Caja 1', estado: 'ok', ...extra,
});
const sinCajon = { pago: 'transferencia', turnoId: undefined, cajeroId: undefined };
const limpio = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
await caso('el cajero registra una salida de su turno', () => assertSucceeds(setDoc(doc(db('caja'), 'pos_gastos/g1'), gasto())));
await caso('el cajero paga arbitraje del cajón', () => assertSucceeds(setDoc(doc(db('caja'), 'pos_gastos/g2'), gasto({ categoria: 'arbitraje' }))));
await caso('el cajero no registra sueldos', () => assertFails(setDoc(doc(db('caja'), 'pos_gastos/g3'), gasto({ categoria: 'sueldos' }))));
await caso('el cajero no registra renta', () => assertFails(setDoc(doc(db('caja'), 'pos_gastos/g4'), gasto({ categoria: 'renta' }))));
await caso('el cajero no registra gastos fuera del cajón', () =>
  assertFails(setDoc(doc(db('caja'), 'pos_gastos/g5'), limpio(gasto(sinCajon)))));
await caso('el cajero no usa el turno de otro', () =>
  assertFails(setDoc(doc(db('caja'), 'pos_gastos/g6'), gasto({ turnoId: 'ta', cajeroId: 'ana' }))));
await caso('salida con monto cero se rechaza', () => assertFails(setDoc(doc(db('caja'), 'pos_gastos/g7'), gasto({ montoCent: 0 }))));
await caso('salida a nombre de otro se rechaza', () => assertFails(setDoc(doc(db('caja'), 'pos_gastos/g8'), gasto({ registradoPor: 'ana' }))));
await caso('salida con fecha inventada se rechaza', () => assertFails(setDoc(doc(db('caja'), 'pos_gastos/g9'), gasto({ fecha: new Date(2020, 0, 1) }))));
await caso('salida de un turno que no existe se rechaza', () => assertFails(setDoc(doc(db('caja'), 'pos_gastos/g10'), gasto({ turnoId: 'nada' }))));
await caso('el cajero lee las salidas de su turno', () =>
  assertSucceeds(getDocs(query(collection(db('caja'), 'pos_gastos'), where('turnoId', '==', 't1'), where('cajeroId', '==', 'caja')))));
await caso('el admin paga un sueldo por transferencia', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_gastos/g11'), limpio(gasto({ ...sinCajon, categoria: 'sueldos', personalId: 'p1', personalNombre: 'Luis', registradoPor: 'ana' })))));
await caso('el admin paga un sueldo del cajón del cajero', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_gastos/g12'), gasto({ categoria: 'sueldos', personalId: 'p1', registradoPor: 'ana' }))));
await caso('el admin no liga el gasto a un cajero que no es el del turno', () =>
  assertFails(setDoc(doc(db('ana'), 'pos_gastos/g13'), gasto({ cajeroId: 'ana', registradoPor: 'ana' }))));
await caso('gasto fuera del cajón con turno se rechaza', () =>
  assertFails(setDoc(doc(db('ana'), 'pos_gastos/g14'), gasto({ pago: 'transferencia', registradoPor: 'ana' }))));
await caso('el admin anota RFC y folio fiscal de la factura del gasto', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_gastos/g15'), limpio(gasto({ ...sinCajon, registradoPor: 'ana', rfc: 'CFE370814QI0', folioFiscal: '6F9619FF-8B86-D011-B42D-00C04FC964FF' })))));
await caso('gasto con RFC mal escrito se rechaza', () =>
  assertFails(setDoc(doc(db('ana'), 'pos_gastos/g16'), limpio(gasto({ ...sinCajon, registradoPor: 'ana', rfc: 'NOESRFC' })))));
await caso('gasto con folio fiscal mal escrito se rechaza', () =>
  assertFails(setDoc(doc(db('ana'), 'pos_gastos/g17'), limpio(gasto({ ...sinCajon, registradoPor: 'ana', folioFiscal: '12345' })))));
await caso('el cajero no lee gastos del negocio', () => assertFails(getDoc(doc(db('caja'), 'pos_gastos/g11'))));
await caso('el cajero no cancela gastos', () => assertFails(updateDoc(doc(db('caja'), 'pos_gastos/g1'), { estado: 'cancelado' })));
await caso('el admin cancela un gasto', () =>
  assertSucceeds(updateDoc(doc(db('ana'), 'pos_gastos/g1'), { estado: 'cancelado', canceladoPor: 'ana', canceladoEn: serverTimestamp(), motivoCancelacion: 'duplicado' })));
await caso('el admin no cambia el monto de un gasto', () => assertFails(updateDoc(doc(db('ana'), 'pos_gastos/g2'), { montoCent: 1 })));
await caso('nadie borra gastos', () => assertFails(deleteDoc(doc(db('ana'), 'pos_gastos/g2'))));
await caso('el admin da de alta personal', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'pos_personal/p1'), { nombre: 'Luis', puesto: 'Árbitro', sueldoCent: 80000, periodicidad: 'semanal', activo: true })));
await caso('el cajero no ve al personal', () => assertFails(getDoc(doc(db('caja'), 'pos_personal/p1'))));
await caso('corte con salidas: lo esperado puede quedar debajo del fondo', () =>
  assertSucceeds(setDoc(doc(db('caja'), 'pos_turnos/t7'), turno())));
await caso('cierra un turno cuyo esperado es menor que el fondo', () =>
  assertSucceeds(updateDoc(doc(db('caja'), 'pos_turnos/t7'), cierre({ esperadoEfectivoCent: 30000, contadoCent: 30000, diferenciaCent: 0 }))));
await caso('el cajero hace el corte y cierra su turno', () => assertSucceeds(updateDoc(doc(db('caja'), 'pos_turnos/t1'), cierre())));
await caso('ya no se registran salidas en un turno cerrado', () => assertFails(setDoc(doc(db('caja'), 'pos_gastos/g15'), gasto())));
await caso('un turno cerrado ya no cambia', () => assertFails(updateDoc(doc(db('caja'), 'pos_turnos/t1'), cierre({ nota: 'otra' }))));
await caso('el admin lee todos los turnos', () => assertSucceeds(getDoc(doc(db('ana'), 'pos_turnos/t1'))));
await caso('nadie borra turnos', () => assertFails(deleteDoc(doc(db('ana'), 'pos_turnos/t1'))));

console.log('Cobros de cuotas y rentas');
await caso('el cajero abre otro turno', () => assertSucceeds(setDoc(doc(db('caja'), 'pos_turnos/t8'), turno())));
const cobro = (extra = {}) => limpio({
  tipo: 'equipo', concepto: 'arbitraje', montoCent: 30000, metodo: 'efectivo', fecha: serverTimestamp(),
  fechaLocal: '2026-11-06T20:00:00', dia: '2026-11-06', mes: '2026-11', registradoPor: 'caja', registradoNombre: 'Caja 1',
  estado: 'ok', torneoId: 't1', torneoNombre: 'T1', equipo: 'Tigres', turnoId: 't8', cajeroId: 'caja', ...extra,
});
await caso('el cajero cobra un arbitraje en su turno', () => assertSucceeds(setDoc(doc(db('caja'), 'cobros/c1'), cobro())));
await caso('el cajero no cobra sin turno', () =>
  assertFails(setDoc(doc(db('caja'), 'cobros/c2'), cobro({ turnoId: undefined, cajeroId: undefined }))));
await caso('el cajero no cobra en un turno cerrado', () => assertFails(setDoc(doc(db('caja'), 'cobros/c3'), cobro({ turnoId: 't1' }))));
await caso('el cajero no cobra a nombre de otro', () => assertFails(setDoc(doc(db('caja'), 'cobros/c4'), cobro({ registradoPor: 'ana' }))));
await caso('cobro de un torneo que no existe se rechaza', () => assertFails(setDoc(doc(db('caja'), 'cobros/c5'), cobro({ torneoId: 'nada' }))));
await caso('cobro con monto cero se rechaza', () => assertFails(setDoc(doc(db('caja'), 'cobros/c6'), cobro({ montoCent: 0 }))));
await caso('cobro con fecha inventada se rechaza', () => assertFails(setDoc(doc(db('caja'), 'cobros/c7'), cobro({ fecha: new Date(2020, 0, 1) }))));
await caso('concepto renta en un cobro de equipo se rechaza', () => assertFails(setDoc(doc(db('caja'), 'cobros/c8'), cobro({ concepto: 'renta' }))));
await caso('el admin cobra fuera de caja (transferencia)', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'cobros/c9'), cobro({ registradoPor: 'ana', metodo: 'transferencia', concepto: 'inscripcion', turnoId: undefined, cajeroId: undefined }))));
await caso('el admin no liga su cobro al turno del cajero', () =>
  assertFails(setDoc(doc(db('ana'), 'cobros/c10'), cobro({ registradoPor: 'ana', cajeroId: 'ana' }))));
await caso('el árbitro no cobra', () => assertFails(setDoc(doc(db('luis'), 'cobros/c11'), cobro({ registradoPor: 'luis', turnoId: undefined, cajeroId: undefined }))));
await caso('el cajero lee los cobros de un torneo', () =>
  assertSucceeds(getDocs(query(collection(db('caja'), 'cobros'), where('torneoId', '==', 't1')))));
await caso('sin sesión no se leen cobros', () => assertFails(getDoc(doc(db(null), 'cobros/c1'))));
await caso('el cajero no cancela cobros', () => assertFails(updateDoc(doc(db('caja'), 'cobros/c1'), { estado: 'cancelado' })));
await caso('el admin no cambia el monto de un cobro', () => assertFails(updateDoc(doc(db('ana'), 'cobros/c1'), { montoCent: 1 })));
await caso('el admin sigue el renombre de un equipo', () => assertSucceeds(updateDoc(doc(db('ana'), 'cobros/c1'), { equipo: 'Tigres FC' })));
await caso('el admin cancela un cobro', () =>
  assertSucceeds(updateDoc(doc(db('ana'), 'cobros/c9'), { estado: 'cancelado', canceladoPor: 'ana', canceladoEn: serverTimestamp(), motivoCancelacion: 'doble' })));
await caso('un cobro cancelado no se vuelve a cancelar', () =>
  assertFails(updateDoc(doc(db('ana'), 'cobros/c9'), { estado: 'cancelado', motivoCancelacion: 'otra vez' })));
await caso('nadie borra cobros', () => assertFails(deleteDoc(doc(db('ana'), 'cobros/c1'))));

const renta = (extra = {}) => limpio({
  canchaId: 'f7', fecha: '2026-11-14', inicio: '18:00', minutos: 90, cliente: 'Cumpleaños Pérez', telefono: '5512345678',
  precioCent: 120000, nota: '', estado: 'apartada', creadoPor: 'caja', creadoNombre: 'Caja 1', creado: serverTimestamp(), ...extra,
});
await caso('el cajero aparta una renta', () => assertSucceeds(setDoc(doc(db('caja'), 'rentas/r1'), renta())));
await caso('renta con hora inválida se rechaza', () => assertFails(setDoc(doc(db('caja'), 'rentas/r2'), renta({ inicio: '25:00' }))));
await caso('renta de 10 minutos se rechaza', () => assertFails(setDoc(doc(db('caja'), 'rentas/r3'), renta({ minutos: 10 }))));
await caso('renta de una cancha que no existe se rechaza', () => assertFails(setDoc(doc(db('caja'), 'rentas/r4'), renta({ canchaId: 'luna' }))));
await caso('renta a nombre de otro se rechaza', () => assertFails(setDoc(doc(db('caja'), 'rentas/r5'), renta({ creadoPor: 'ana' }))));
await caso('el árbitro no aparta rentas', () => assertFails(setDoc(doc(db('luis'), 'rentas/r6'), renta({ creadoPor: 'luis' }))));
await caso('el cajero cobra el anticipo de la renta', () =>
  assertSucceeds(setDoc(doc(db('caja'), 'cobros/c12'), cobro({
    tipo: 'renta', concepto: 'renta', torneoId: undefined, torneoNombre: undefined, equipo: undefined,
    rentaId: 'r1', rentaFecha: '2026-11-14', cliente: 'Cumpleaños Pérez', montoCent: 50000,
  }))));
await caso('cobro de una renta que no existe se rechaza', () =>
  assertFails(setDoc(doc(db('caja'), 'cobros/c13'), cobro({
    tipo: 'renta', concepto: 'renta', torneoId: undefined, equipo: undefined, rentaId: 'nada', rentaFecha: '2026-11-14',
  }))));
await caso('el cajero cambia la hora de la renta', () => assertSucceeds(updateDoc(doc(db('caja'), 'rentas/r1'), { inicio: '19:00' })));
await caso('nadie cambia quién apartó la renta', () => assertFails(updateDoc(doc(db('caja'), 'rentas/r1'), { creadoPor: 'ana' })));
await caso('el cajero cancela la renta', () =>
  assertSucceeds(updateDoc(doc(db('caja'), 'rentas/r1'), { estado: 'cancelada', canceladoPor: 'caja', canceladoEn: serverTimestamp(), motivoCancelacion: 'llovió' })));
await caso('una renta cancelada ya no cambia', () => assertFails(updateDoc(doc(db('caja'), 'rentas/r1'), { estado: 'apartada' })));
await caso('nadie borra rentas', () => assertFails(deleteDoc(doc(db('ana'), 'rentas/r1'))));
await caso('el admin pone el precio por hora', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'rentas_config/general'), { precioHoraCent: { rapido: 60000, mini6: 70000, f7: 80000 } })));
await caso('el cajero lee el precio por hora', () => assertSucceeds(getDoc(doc(db('caja'), 'rentas_config/general'))));
await caso('el cajero no cambia el precio por hora', () =>
  assertFails(setDoc(doc(db('caja'), 'rentas_config/general'), { precioHoraCent: { rapido: 1 } })));

console.log('Patrocinadores (TV y web pública)');
const patro = { lista: [{ id: 'a', nombre: 'Tacos', imagenUrl: 'https://x.com/l.png', enlace: '', activo: true }], actualizado: serverTimestamp(), actualizadoPor: 'ana' };
await caso('el admin guarda los patrocinadores', () => assertSucceeds(setDoc(doc(db('ana'), 'publico/patrocinadores'), patro)));
await caso('cualquiera lee los patrocinadores, sin sesión', () => assertSucceeds(getDoc(doc(db(null), 'publico/patrocinadores'))));
await caso('el cajero no cambia los patrocinadores', () => assertFails(setDoc(doc(db('caja'), 'publico/patrocinadores'), patro)));
await caso('sin sesión no se cambian los patrocinadores', () => assertFails(setDoc(doc(db(null), 'publico/patrocinadores'), patro)));
await caso('la lista de patrocinadores tiene máximo 20', () =>
  assertFails(setDoc(doc(db('ana'), 'publico/patrocinadores'), { lista: Array.from({ length: 21 }, (_, i) => ({ id: 'p' + i })) })));
await caso('el documento de patrocinadores no acepta otros campos', () =>
  assertFails(setDoc(doc(db('ana'), 'publico/patrocinadores'), { ...patro, extra: 1 })));
console.log('WhatsApp del negocio (web pública)');
const contacto = { whatsapp: '6271234567', actualizado: serverTimestamp(), actualizadoPor: 'ana' };
await caso('el admin guarda el WhatsApp', () => assertSucceeds(setDoc(doc(db('ana'), 'publico/contacto'), contacto)));
await caso('el admin puede dejarlo vacío', () => assertSucceeds(setDoc(doc(db('ana'), 'publico/contacto'), { ...contacto, whatsapp: '' })));
await caso('cualquiera lee el WhatsApp, sin sesión', () => assertSucceeds(getDoc(doc(db(null), 'publico/contacto'))));
await caso('el cajero no cambia el WhatsApp', () => assertFails(setDoc(doc(db('caja'), 'publico/contacto'), contacto)));
await caso('sin sesión no se cambia el WhatsApp', () => assertFails(setDoc(doc(db(null), 'publico/contacto'), contacto)));
await caso('el WhatsApp debe ser de 10 dígitos', () => assertFails(setDoc(doc(db('ana'), 'publico/contacto'), { ...contacto, whatsapp: '627 123 4567' })));
await caso('el contacto no acepta otros campos', () => assertFails(setDoc(doc(db('ana'), 'publico/contacto'), { ...contacto, extra: 1 })));
await caso('no hay otros documentos públicos escribibles',() => assertFails(setDoc(doc(db('ana'), 'publico/otro'), { lista: [] })));

console.log('Versión de la app Android (el admin la publica, los usuarios activos la leen)');
const versionApp = { ultima: 5, minima: 3, nombre: '1.4.0', enlace: 'https://ejemplo.com/app.apk', actualizado: serverTimestamp(), actualizadoPor: 'ana' };
const guardaVersion = (uid, cambios = {}) => setDoc(doc(db(uid), 'sistema/app'), { ...versionApp, ...cambios });
await caso('el admin publica la versión', () => assertSucceeds(guardaVersion('ana')));
await caso('el admin la publica sin enlace y sin obligar', () => assertSucceeds(guardaVersion('ana', { enlace: '', minima: 0 })));
await caso('el árbitro y el cajero leen la versión', async () => {
  await assertSucceeds(getDoc(doc(db('rafa'), 'sistema/app')));
  await assertSucceeds(getDoc(doc(db('caja'), 'sistema/app')));
});
await caso('sin sesión no se lee la versión', () => assertFails(getDoc(doc(db(null), 'sistema/app'))));
await caso('el árbitro y el cajero no publican versión', async () => {
  await assertFails(guardaVersion('rafa', { actualizadoPor: 'rafa' }));
  await assertFails(guardaVersion('caja', { actualizadoPor: 'caja' }));
});
await caso('la mínima no puede pasar de la última', () => assertFails(guardaVersion('ana', { minima: 6 })));
await caso('el enlace de la versión debe ser https', () => assertFails(guardaVersion('ana', { enlace: 'http://ejemplo.com' })));
await caso('la versión no acepta otros campos ni a nombre de otro', async () => {
  await assertFails(guardaVersion('ana', { extra: 1 }));
  await assertFails(guardaVersion('ana', { actualizadoPor: 'rafa' }));
});

console.log('Claves de transmisión (admin las guarda, admin y árbitros las leen)');
const claves = { lista: [{ id: 'a', descripcion: 'Página de La Cantera', destino: 'Facebook', servidor: '', clave: 'FB-123' }], actualizado: serverTimestamp(), actualizadoPor: 'ana' };
await caso('el admin guarda las claves de transmisión', () => assertSucceeds(setDoc(doc(db('ana'), 'transmision/claves'), claves)));
await caso('el árbitro lee las claves de transmisión', () => assertSucceeds(getDoc(doc(db('rafa'), 'transmision/claves'))));
await caso('el árbitro no cambia las claves de transmisión', () => assertFails(setDoc(doc(db('rafa'), 'transmision/claves'), claves)));
await caso('el cajero no lee las claves de transmisión', () => assertFails(getDoc(doc(db('caja'), 'transmision/claves'))));
await caso('sin sesión no se leen las claves de transmisión', () => assertFails(getDoc(doc(db(null), 'transmision/claves'))));
await caso('caben hasta 20 claves de transmisión', () =>
  assertFails(setDoc(doc(db('ana'), 'transmision/claves'), { lista: Array.from({ length: 21 }, (_, i) => ({ id: 'c' + i })) })));
await caso('el documento de claves no acepta otros campos', () =>
  assertFails(setDoc(doc(db('ana'), 'transmision/claves'), { ...claves, extra: 1 })));
await caso('no hay otros documentos de transmisión', () => assertFails(setDoc(doc(db('ana'), 'transmision/otro'), { lista: [] })));

console.log('Pádel (solo admin)');
const horarioPadel = Object.fromEntries(['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'].map(d => [d, { abierto: true, abre: '08:00', cierra: '22:00' }]));
const apartadoPadel = { cancha: 'negra', fecha: '2026-11-14', inicio: '18:00', minutos: 60, nombre: 'Ana', telefono: '5512345678', precioCent: 30000, creadoPor: 'ana', creadoNombre: 'ana' };
await caso('el admin guarda horario y precio del pádel', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'padel_config/general'), { precioHoraCent: 30000, horario: horarioPadel })));
await caso('el precio del pádel debe ser entero', () =>
  assertFails(setDoc(doc(db('ana'), 'padel_config/general'), { precioHoraCent: 300.5, horario: horarioPadel })));
await caso('el horario del pádel solo acepta días de la semana', () =>
  assertFails(setDoc(doc(db('ana'), 'padel_config/general'), { precioHoraCent: 1, horario: { ...horarioPadel, feriado: {} } })));
await caso('el cajero no lee ni cambia el pádel', async () => {
  await assertFails(getDoc(doc(db('caja'), 'padel_config/general')));
  await assertFails(setDoc(doc(db('caja'), 'padel_config/general'), { precioHoraCent: 1, horario: horarioPadel }));
});
await caso('el admin aparta pádel en el documento del mes', () =>
  assertSucceeds(setDoc(doc(db('ana'), 'padel_apartados/2026-11'), { mes: '2026-11', apartados: { '2026-11-14_1800_negra': apartadoPadel } }, { merge: true })));
await caso('el admin lee los apartados del mes', () => assertSucceeds(getDoc(doc(db('ana'), 'padel_apartados/2026-11'))));
await caso('el id del documento de pádel es el mes', () =>
  assertFails(setDoc(doc(db('ana'), 'padel_apartados/2026-11-14'), { mes: '2026-11-14', apartados: {} })));
await caso('el campo mes coincide con el documento', () =>
  assertFails(setDoc(doc(db('ana'), 'padel_apartados/2026-12'), { mes: '2026-11', apartados: {} })));
await caso('el cajero y el árbitro no apartan ni leen pádel', async () => {
  await assertFails(getDoc(doc(db('caja'), 'padel_apartados/2026-11')));
  await assertFails(getDoc(doc(db('rafa'), 'padel_apartados/2026-11')));
  await assertFails(setDoc(doc(db('caja'), 'padel_apartados/2026-11'), { mes: '2026-11', apartados: {} }, { merge: true }));
});
const cobroPadel = (extra = {}) => cobro({
  tipo: 'padel', concepto: 'padel', torneoId: undefined, torneoNombre: undefined, equipo: undefined,
  padelId: '2026-11-14_1800_negra', padelClave: 'ab12cd34', rentaFecha: '2026-11-14', cliente: 'Ana', montoCent: 30000,
  registradoPor: 'ana', registradoNombre: 'Ana', turnoId: undefined, cajeroId: undefined, ...extra,
});
await caso('el admin cobra un apartado de pádel', () => assertSucceeds(setDoc(doc(db('ana'), 'cobros/p1'), cobroPadel())));
await caso('cobro de pádel de un apartado que no existe se rechaza', () =>
  assertFails(setDoc(doc(db('ana'), 'cobros/p2'), cobroPadel({ padelId: '2026-11-14_1900_negra' }))));
await caso('cobro de pádel con fecha distinta a la del apartado se rechaza', () =>
  assertFails(setDoc(doc(db('ana'), 'cobros/p3'), cobroPadel({ rentaFecha: '2026-11-15' }))));
await caso('concepto pádel en un cobro de renta se rechaza', () =>
  assertFails(setDoc(doc(db('ana'), 'cobros/p4'), cobroPadel({ tipo: 'renta' }))));
await caso('el cajero no cobra pádel', () =>
  assertFails(setDoc(doc(db('caja'), 'cobros/p5'), cobroPadel({ registradoPor: 'caja', registradoNombre: 'Caja 1', turnoId: 't8', cajeroId: 'caja' }))));
await caso('el admin libera una hora de pádel', () =>
  assertSucceeds(updateDoc(doc(db('ana'), 'padel_apartados/2026-11'), { 'apartados.2026-11-14_1800_negra': deleteField() })));
await caso('nadie borra el documento del mes de pádel', () => assertFails(deleteDoc(doc(db('ana'), 'padel_apartados/2026-11'))));

console.log('Bitácora');
const entrada = (uid, extra = {}) => limpio({
  fecha: serverTimestamp(), uid, nombre: uid, accion: 'venta_cancelada', detalle: 'Ticket abc', ref: 'pos_ventas/abc', ...extra,
});
await caso('el admin escribe en la bitácora junto con la cancelación', async () => {
  const d = db('ana'); const b = writeBatch(d);
  b.update(doc(d, 'cobros/c12'), { estado: 'cancelado', canceladoPor: 'ana', canceladoEn: serverTimestamp(), motivoCancelacion: '' });
  b.set(doc(d, 'bitacora/b1'), entrada('ana', { accion: 'cobro_cancelado' }));
  await assertSucceeds(b.commit());
});
await caso('el cajero escribe en la bitácora a su nombre', () => assertSucceeds(setDoc(doc(db('caja'), 'bitacora/b2'), entrada('caja'))));
await caso('nadie escribe en la bitácora a nombre de otro', () => assertFails(setDoc(doc(db('caja'), 'bitacora/b3'), entrada('ana'))));
await caso('la bitácora exige la hora del servidor', () =>
  assertFails(setDoc(doc(db('ana'), 'bitacora/b4'), entrada('ana', { fecha: new Date(2020, 0, 1) }))));
await caso('la bitácora no acepta otros campos', () => assertFails(setDoc(doc(db('ana'), 'bitacora/b5'), entrada('ana', { extra: 1 }))));
await caso('sin sesión no se escribe en la bitácora', () => assertFails(setDoc(doc(db(null), 'bitacora/b6'), entrada('x'))));
await caso('el admin lee la bitácora', () => assertSucceeds(getDoc(doc(db('ana'), 'bitacora/b1'))));
await caso('el cajero no lee la bitácora', () => assertFails(getDoc(doc(db('caja'), 'bitacora/b1'))));
await caso('nadie edita la bitácora', () => assertFails(updateDoc(doc(db('ana'), 'bitacora/b1'), { detalle: 'otro' })));
await caso('nadie borra la bitácora', () => assertFails(deleteDoc(doc(db('ana'), 'bitacora/b1'))));
await caso('el admin agrega cuotas y límite de refuerzos al torneo', () =>
  assertSucceeds(updateDoc(doc(db('ana'), 'torneos/t1'), { cuotas: { inscripcionCent: 150000, arbitrajeCent: 30000 }, limiteRefuerzos: '2026-12-01' })));
await caso('el árbitro no cambia las cuotas', () =>
  assertFails(updateDoc(doc(db('rafa'), 'torneos/t1'), { cuotas: { inscripcionCent: 0, arbitrajeCent: 0 } })));

console.log('Compras a proveedores y cuentas por pagar');
const proveedor = (extra = {}) => ({ nombre: 'Refrescos del Bajío', rfc: 'RBA010101AB1', contacto: 'Juan', telefono: '', diasCredito: 15, nota: '', activo: true, ...extra });
const compra = (extra = {}) => ({
  proveedorId: 'pv1', proveedorNombre: 'Refrescos del Bajío', proveedorRfc: '', folio: 'A-1', nota: '',
  items: [{ productoId: 'coca', nombre: 'Coca 600', cantidad: 24, costoCent: 1200 }], totalCent: 28800,
  fecha: serverTimestamp(), fechaLocal: '2026-11-06T10:00:00', dia: '2026-11-06', mes: '2026-11',
  credito: true, vence: '2026-11-21', pagadoCent: 0, estado: 'pendiente', registradoPor: 'ana', registradoNombre: 'Ana', ...extra,
});
const contado = { credito: false, vence: '2026-11-06', pagadoCent: 28800, estado: 'pagada' };
const pagoProv = (extra = {}) => limpio({
  compraId: 'cp1', proveedorId: 'pv1', proveedorNombre: 'Refrescos del Bajío', folio: 'A-1', montoCent: 10000, pago: 'transferencia',
  fecha: serverTimestamp(), fechaLocal: '2026-11-07T10:00:00', dia: '2026-11-07', mes: '2026-11',
  registradoPor: 'ana', registradoNombre: 'Ana', estado: 'ok', ...extra,
});
await caso('el admin da de alta un proveedor', () => assertSucceeds(setDoc(doc(db('ana'), 'pos_proveedores/pv1'), proveedor())));
await caso('proveedor sin nombre se rechaza', () => assertFails(setDoc(doc(db('ana'), 'pos_proveedores/pv2'), proveedor({ nombre: '' }))));
await caso('días de crédito negativos se rechazan', () => assertFails(setDoc(doc(db('ana'), 'pos_proveedores/pv3'), proveedor({ diasCredito: -1 }))));
await caso('el cajero no ve proveedores', () => assertFails(getDoc(doc(db('caja'), 'pos_proveedores/pv1'))));
await caso('el cajero no da de alta proveedores', () => assertFails(setDoc(doc(db('caja'), 'pos_proveedores/pv4'), proveedor())));
await caso('nadie borra proveedores', () => assertFails(deleteDoc(doc(db('ana'), 'pos_proveedores/pv1'))));
await caso('el admin registra una compra a crédito con su entrada de stock', async () => {
  const d = db('ana'); const b = writeBatch(d);
  b.set(doc(d, 'pos_compras/cp1'), compra());
  b.update(doc(d, 'pos_productos/coca'), { stock: increment(24), costoCent: 1200 });
  b.set(doc(d, 'pos_movimientos/mc1'), { productoId: 'coca', tipo: 'entrada', cantidad: 24, compraId: 'cp1', fecha: serverTimestamp() });
  await assertSucceeds(b.commit());
});
await caso('compra de un proveedor que no existe se rechaza', () => assertFails(setDoc(doc(db('ana'), 'pos_compras/cp2'), compra({ proveedorId: 'nada' }))));
await caso('compra sin productos se rechaza', () => assertFails(setDoc(doc(db('ana'), 'pos_compras/cp3'), compra({ items: [] }))));
await caso('compra a crédito que nace con pagos se rechaza', () => assertFails(setDoc(doc(db('ana'), 'pos_compras/cp4'), compra({ pagadoCent: 100 }))));
await caso('compra que vence antes de hacerse se rechaza', () => assertFails(setDoc(doc(db('ana'), 'pos_compras/cp5'), compra({ vence: '2026-11-01' }))));
await caso('compra de contado sin pagar completa se rechaza', () =>
  assertFails(setDoc(doc(db('ana'), 'pos_compras/cp6'), compra({ ...contado, pagadoCent: 100 }))));
await caso('compra con fecha inventada se rechaza', () => assertFails(setDoc(doc(db('ana'), 'pos_compras/cp7'), compra({ fecha: new Date(2020, 0, 1) }))));
await caso('el cajero no registra compras', () => assertFails(setDoc(doc(db('caja'), 'pos_compras/cp8'), compra({ registradoPor: 'caja' }))));
await caso('el cajero no lee compras', () => assertFails(getDoc(doc(db('caja'), 'pos_compras/cp1'))));
await caso('el admin registra una compra de contado con su pago', async () => {
  const d = db('ana'); const b = writeBatch(d);
  b.set(doc(d, 'pos_compras/cp9'), compra(contado));
  b.set(doc(d, 'pos_pagos_proveedor/pp9'), pagoProv({ compraId: 'cp9', montoCent: 28800 }));
  await assertSucceeds(b.commit());
});
await caso('el admin abona a la compra a crédito', async () => {
  const d = db('ana'); const b = writeBatch(d);
  b.update(doc(d, 'pos_compras/cp1'), { pagadoCent: 10000, estado: 'pendiente' });
  b.set(doc(d, 'pos_pagos_proveedor/pp1'), pagoProv());
  await assertSucceeds(b.commit());
});
await caso('no se paga más de lo que se debe', () => assertFails(updateDoc(doc(db('ana'), 'pos_compras/cp1'), { pagadoCent: 30000, estado: 'pagada' })));
await caso('liquidada debe quedar pagada', () => assertFails(updateDoc(doc(db('ana'), 'pos_compras/cp1'), { pagadoCent: 28800, estado: 'pendiente' })));
await caso('no se cambia el total de una compra', () => assertFails(updateDoc(doc(db('ana'), 'pos_compras/cp1'), { totalCent: 1 })));
await caso('pago a un proveedor distinto al de la compra se rechaza', () =>
  assertFails(setDoc(doc(db('ana'), 'pos_pagos_proveedor/pp2'), pagoProv({ proveedorId: 'otro' }))));
await caso('el cajero abre un turno para pagar al proveedor', () => assertSucceeds(setDoc(doc(db('caja'), 'pos_turnos/tp'), turno())));
await caso('el admin abona del cajón del turno abierto', async () => {
  const d = db('ana'); const b = writeBatch(d);
  b.update(doc(d, 'pos_compras/cp1'), { pagadoCent: 15000, estado: 'pendiente' });
  b.set(doc(d, 'pos_pagos_proveedor/pp3'), pagoProv({ montoCent: 5000, pago: 'caja', turnoId: 'tp', cajeroId: 'caja' }));
  await assertSucceeds(b.commit());
});
await caso('pago del cajón ligado a otro cajero se rechaza', () =>
  assertFails(setDoc(doc(db('ana'), 'pos_pagos_proveedor/pp4'), pagoProv({ pago: 'caja', turnoId: 'tp', cajeroId: 'ana' }))));
await caso('pago del cajón sin turno se rechaza', () => assertFails(setDoc(doc(db('ana'), 'pos_pagos_proveedor/pp5'), pagoProv({ pago: 'caja' }))));
await caso('el cajero lee los pagos del cajón de su turno (para el corte)', () =>
  assertSucceeds(getDocs(query(collection(db('caja'), 'pos_pagos_proveedor'), where('turnoId', '==', 'tp'), where('cajeroId', '==', 'caja')))));
await caso('el cajero no lee pagos por transferencia', () => assertFails(getDoc(doc(db('caja'), 'pos_pagos_proveedor/pp1'))));
await caso('el cajero no registra pagos a proveedores', () =>
  assertFails(setDoc(doc(db('caja'), 'pos_pagos_proveedor/pp6'), pagoProv({ pago: 'caja', turnoId: 'tp', cajeroId: 'caja', registradoPor: 'caja' }))));
await caso('el admin cancela un abono y la compra vuelve a deberlo', async () => {
  const d = db('ana'); const b = writeBatch(d);
  b.update(doc(d, 'pos_pagos_proveedor/pp1'), { estado: 'cancelado', canceladoPor: 'ana', canceladoEn: serverTimestamp(), motivoCancelacion: 'error' });
  b.update(doc(d, 'pos_compras/cp1'), { pagadoCent: 5000, estado: 'pendiente' });
  await assertSucceeds(b.commit());
});
await caso('no se cambia el monto de un pago', () => assertFails(updateDoc(doc(db('ana'), 'pos_pagos_proveedor/pp3'), { montoCent: 1 })));
await caso('nadie borra pagos a proveedores', () => assertFails(deleteDoc(doc(db('ana'), 'pos_pagos_proveedor/pp3'))));
await caso('el admin cancela la compra', () =>
  assertSucceeds(updateDoc(doc(db('ana'), 'pos_compras/cp1'), { estado: 'cancelada', canceladoPor: 'ana', canceladoEn: serverTimestamp(), motivoCancelacion: 'duplicada' })));
await caso('una compra cancelada ya no cambia', () => assertFails(updateDoc(doc(db('ana'), 'pos_compras/cp1'), { pagadoCent: 0, estado: 'pendiente' })));
await caso('no se abona a una compra cancelada', () => assertFails(setDoc(doc(db('ana'), 'pos_pagos_proveedor/pp7'), pagoProv())));
await caso('nadie borra compras', () => assertFails(deleteDoc(doc(db('ana'), 'pos_compras/cp9'))));

console.log('Copa Cantera (juego público)');
await env.withSecurityRulesDisabled(async (ctx) => {
  // Los g… viven en la parte 2; A1 en la 0, H1 en la 1 y z1 en la 3
  await setDoc(doc(ctx.firestore(), 'resumen/jugadores_2'), { jugadores: { g1: { nombre: 'Uno' }, g2: { nombre: 'Dos' }, g3: { nombre: 'Tres' }, g4: { nombre: 'Cuatro' }, g5: { nombre: 'Cinco' }, g6: { nombre: 'Seis' }, g7: { nombre: 'Siete' } } }, { merge: true });
  await setDoc(doc(ctx.firestore(), 'resumen/jugadores_0'), { jugadores: { A1: { nombre: 'Ana' } } }, { merge: true });
  await setDoc(doc(ctx.firestore(), 'resumen/jugadores_1'), { jugadores: { H1: { nombre: 'Hugo' } } }, { merge: true });
  await setDoc(doc(ctx.firestore(), 'resumen/jugadores_3'), { jugadores: { z1: { nombre: 'Zoe' } } }, { merge: true });
});
const seis = (ids, ultimos = ids) => ({ veces: Object.fromEntries(ids.map(id => [id, increment(1)])), ultimos });
await caso('sin sesión se leen las veces elegidas', () => assertSucceeds(getDoc(doc(db(null), 'juego/elecciones'))));
await caso('sin sesión se crean las veces con 6 jugadores', () =>
  assertSucceeds(setDoc(doc(db(null), 'juego/elecciones'), seis(['g1', 'g2', 'g3', 'g4', 'g5', 'g6']), { merge: true })));
await caso('sin sesión se suma 1 a otros 6', () =>
  assertSucceeds(setDoc(doc(db(null), 'juego/elecciones'), seis(['g1', 'g2', 'g3', 'g4', 'g5', 'g7']), { merge: true })));
await caso('se suma a jugadores de las 4 partes del resumen', () =>
  assertSucceeds(setDoc(doc(db(null), 'juego/elecciones'), seis(['A1', 'H1', 'g1', 'z1']), { merge: true })));
await caso('no se suma a un id que no está en su parte del resumen', () =>
  assertFails(setDoc(doc(db(null), 'juego/elecciones'), seis(['A2']), { merge: true })));
await caso('no se suman 7 a la vez', () =>
  assertFails(setDoc(doc(db(null), 'juego/elecciones'), seis(['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g7']), { merge: true })));
await caso('no se suma a quien no viene en la lista', () =>
  assertFails(setDoc(doc(db(null), 'juego/elecciones'), seis(['g1', 'g2'], ['g1']), { merge: true })));
await caso('la lista no repite jugadores', () =>
  assertFails(setDoc(doc(db(null), 'juego/elecciones'), seis(['g1'], ['g1', 'g1']), { merge: true })));
await caso('no se suma más de 1', () =>
  assertFails(setDoc(doc(db(null), 'juego/elecciones'), { veces: { g1: increment(2) }, ultimos: ['g1'] }, { merge: true })));
await caso('no se resta', () =>
  assertFails(setDoc(doc(db(null), 'juego/elecciones'), { veces: { g1: increment(-1) }, ultimos: ['g1'] }, { merge: true })));
await caso('no se pone un número a mano', () =>
  assertFails(setDoc(doc(db(null), 'juego/elecciones'), { veces: { g2: 999 }, ultimos: ['g2'] }, { merge: true })));
await caso('no se suma a un jugador que no existe', () =>
  assertFails(setDoc(doc(db(null), 'juego/elecciones'), { veces: { inventado: increment(1) }, ultimos: ['inventado'] }, { merge: true })));
await caso('no se borra un jugador de las veces', () =>
  assertFails(updateDoc(doc(db(null), 'juego/elecciones'), { 'veces.g1': deleteField(), ultimos: ['g1'] })));
await caso('no se agregan otros campos', () =>
  assertFails(setDoc(doc(db(null), 'juego/elecciones'), { veces: { g3: increment(1) }, ultimos: ['g3'], otro: 1 }, { merge: true })));
await caso('sin sesión no se borran las veces', () => assertFails(deleteDoc(doc(db(null), 'juego/elecciones'))));

const goles = (mapa, ultimos = Object.keys(mapa)) => ({ goles: Object.fromEntries(Object.entries(mapa).map(([id, n]) => [id, increment(n)])), ultimos });
await caso('sin sesión se leen los goleadores', () => assertSucceeds(getDoc(doc(db(null), 'juego/goleadores'))));
await caso('sin sesión se suman goles de un partido', () =>
  assertSucceeds(setDoc(doc(db(null), 'juego/goleadores'), goles({ g1: 2, g2: 1 }), { merge: true })));
await caso('se suman otra vez (hasta 60 por jugador: un torneo completo)', () =>
  assertSucceeds(setDoc(doc(db(null), 'juego/goleadores'), goles({ g1: 60 }), { merge: true })));
await caso('más de 60 goles de un jugador en una escritura se rechaza', () =>
  assertFails(setDoc(doc(db(null), 'juego/goleadores'), goles({ g1: 61 }), { merge: true })));
await caso('restar goles se rechaza', () => assertFails(setDoc(doc(db(null), 'juego/goleadores'), goles({ g1: -1 }), { merge: true })));
await caso('sumar a alguien fuera de ultimos se rechaza', () =>
  assertFails(setDoc(doc(db(null), 'juego/goleadores'), goles({ g1: 1, g2: 1 }, ['g1']), { merge: true })));
await caso('sumar a un jugador que no existe se rechaza', () =>
  assertFails(setDoc(doc(db(null), 'juego/goleadores'), goles({ inventado: 1 }), { merge: true })));
await caso('poner un número a mano se rechaza', () =>
  assertFails(setDoc(doc(db(null), 'juego/goleadores'), { goles: { g3: 500 }, ultimos: ['g3'] }, { merge: true })));
await caso('campos extra en goleadores se rechazan', () =>
  assertFails(setDoc(doc(db(null), 'juego/goleadores'), { ...goles({ g3: 1 }), otro: 1 }, { merge: true })));
await caso('sin sesión no se borran los goleadores', () => assertFails(deleteDoc(doc(db(null), 'juego/goleadores'))));

const puntuacion = (extra = {}) => ({ nombre: 'Toño', puntos: 45000, ganados: 3, campeon: false, equipo: 'Uno · Dos', marcadores: ['2-0', '3-1', '1-0', '0-2'], goles: 6, fecha: serverTimestamp(), ...extra });
const campeon = { ganados: 5, campeon: true, puntos: 120000, marcadores: ['2-0', '2-1', '3-1', '1-0', '2-1'], goles: 10 };
await caso('sin sesión se lee el top 10', () =>
  assertSucceeds(getDocs(query(collection(db(null), 'juego_puntuaciones'), orderBy('puntos', 'desc'), limit(10)))));
await caso('sin sesión se guarda una puntuación', () => assertSucceeds(setDoc(doc(db(null), 'juego_puntuaciones/p1'), puntuacion())));
await caso('campeón con 5 ganados', () =>
  assertSucceeds(setDoc(doc(db(null), 'juego_puntuaciones/p2'), puntuacion(campeon))));
await caso('campeón sin 5 ganados se rechaza', () =>
  assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p3'), puntuacion({ ganados: 4, campeon: true }))));
await caso('puntos de más para los ganados se rechazan', () =>
  assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p4'), puntuacion({ ganados: 0, puntos: 90000 }))));
await caso('goles que no cuadran con los marcadores se rechazan', () => assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p10'), puntuacion({ goles: 9 }))));
await caso('marcadores que no cuadran con los ganados se rechazan', () => assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p11'), puntuacion({ marcadores: ['2-0', '3-1'], goles: 5 }))));
await caso('marcador con formato raro se rechaza', () => assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p12'), puntuacion({ marcadores: ['2-0', '3-1', '1-0', 'x'], goles: 6 }))));
await caso('más puntos de los que dan los goles se rechazan', () => assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p13'), puntuacion({ marcadores: ['0-0', '0-0', '0-0', '0-1'], goles: 0, puntos: 61000 }))));
await caso('sin marcadores se rechaza', () => assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p14'), (({ marcadores, goles, ...r }) => r)(puntuacion()))));
await caso('puntos no enteros se rechazan', () => assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p5'), puntuacion({ puntos: 10.5 }))));
await caso('nombre vacío se rechaza', () => assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p6'), puntuacion({ nombre: '' }))));
await caso('nombre largo se rechaza', () => assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p7'), puntuacion({ nombre: 'x'.repeat(17) }))));
await caso('fecha inventada se rechaza', () => assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p8'), puntuacion({ fecha: new Date(2020, 0, 1) }))));
await caso('campos extra se rechazan', () => assertFails(setDoc(doc(db(null), 'juego_puntuaciones/p9'), puntuacion({ uid: 'x' }))));
await caso('nadie cambia una puntuación', () => assertFails(updateDoc(doc(db(null), 'juego_puntuaciones/p1'), { puntos: 59000 })));
await caso('sin sesión no se borra una puntuación', () => assertFails(deleteDoc(doc(db(null), 'juego_puntuaciones/p1'))));
await caso('el árbitro no borra puntuaciones', () => assertFails(deleteDoc(doc(db('rafa'), 'juego_puntuaciones/p1'))));
await caso('el admin borra una puntuación falsa', () => assertSucceeds(deleteDoc(doc(db('ana'), 'juego_puntuaciones/p1'))));

const ahora = new Date();
const hoy = ahora.getUTCFullYear() * 10000 + (ahora.getUTCMonth() + 1) * 100 + ahora.getUTCDate();
const reto = (extra = {}) => ({ nombre: 'Toño', puntos: 20000, goles: 2, marcador: '2-1', dia: hoy, fecha: serverTimestamp(), ...extra });
await caso('sin sesión se lee el top del reto del día', () =>
  assertSucceeds(getDocs(query(collection(db(null), 'juego_reto'), where('dia', '==', hoy), orderBy('puntos', 'desc'), limit(10)))));
await caso('sin sesión se guarda el reto de hoy', () => assertSucceeds(setDoc(doc(db(null), 'juego_reto/r1'), reto())));
await caso('reto de otro día se rechaza', () => assertFails(setDoc(doc(db(null), 'juego_reto/r2'), reto({ dia: hoy - 1 }))));
await caso('reto con goles que no cuadran se rechaza', () => assertFails(setDoc(doc(db(null), 'juego_reto/r3'), reto({ goles: 5 }))));
await caso('reto con puntos de más se rechaza', () => assertFails(setDoc(doc(db(null), 'juego_reto/r4'), reto({ puntos: 26000 }))));
await caso('reto con campos extra se rechaza', () => assertFails(setDoc(doc(db(null), 'juego_reto/r5'), reto({ uid: 'x' }))));
await caso('nadie cambia un reto', () => assertFails(updateDoc(doc(db(null), 'juego_reto/r1'), { puntos: 1 })));
await caso('el admin borra un reto', () => assertSucceeds(deleteDoc(doc(db('ana'), 'juego_reto/r1'))));

console.log('Cuenta desactivada');
await caso('el admin desactiva al árbitro', () => assertSucceeds(updateDoc(doc(db('ana'), 'usuarios/rafa'), { activo: false })));
await caso('el árbitro desactivado ya no escribe', () => assertFails(setDoc(doc(db('rafa'), 'en_vivo/partido'), { status: 'live' })));
await caso('el árbitro desactivado no cambia su nombre', () => assertFails(updateDoc(doc(db('rafa'), 'usuarios/rafa'), { nombre: 'x' })));
await caso('la colección antigua admins queda cerrada', () => assertFails(setDoc(doc(db('ana'), 'admins/ana'), { nombre: 'a' })));

await env.cleanup();
console.log(`\n${ok} correctas, ${mal} fallidas`);
process.exit(mal ? 1 : 0);
