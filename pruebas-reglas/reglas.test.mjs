// Pruebas de firestore.rules contra el emulador de Firestore (no toca la base real).
// Uso, desde la raíz del repo:  cd pruebas-reglas && npm install && npm test
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, writeBatch, arrayUnion, increment } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-cantera',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 },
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
await caso('sin sesión no se leen las fichas de jugadores', () => assertFails(getDoc(doc(db(null), 'jugadores/j1'))));
await caso('un usuario sin perfil no lee las fichas', () => assertFails(getDoc(doc(db('zoe'), 'jugadores/j1'))));
await caso('el árbitro lee las fichas', () => assertSucceeds(getDoc(doc(db('rafa'), 'jugadores/j1'))));
await caso('el árbitro crea un jugador y su resumen juntos', async () => {
  const d = db('rafa'); const b = writeBatch(d);
  b.set(doc(d, 'jugadores/j3'), { nombre: 'Tres' });
  b.set(doc(d, 'resumen/jugadores'), { jugadores: { j3: { nombre: 'Tres', goles: 0 } } }, { merge: true });
  await assertSucceeds(b.commit());
});
await caso('el árbitro suma estadísticas en el resumen', () =>
  assertSucceeds(setDoc(doc(db('rafa'), 'resumen/jugadores'), { jugadores: { j3: { goles: increment(1) } } }, { merge: true })));
await caso('sin sesión se lee el resumen', () => assertSucceeds(getDoc(doc(db(null), 'resumen/jugadores'))));
await caso('sin sesión no se escribe el resumen', () =>
  assertFails(setDoc(doc(db(null), 'resumen/jugadores'), { jugadores: {} })));
await caso('el resumen no acepta otros campos', () =>
  assertFails(setDoc(doc(db('rafa'), 'resumen/jugadores'), { jugadores: {}, otro: 1 }, { merge: true })));
await caso('el árbitro no borra el resumen', () => assertFails(deleteDoc(doc(db('rafa'), 'resumen/jugadores'))));
await caso('otros documentos de resumen quedan cerrados', () => assertFails(setDoc(doc(db('ana'), 'resumen/otro'), { a: 1 })));
await caso('el árbitro publica el marcador en vivo', () => assertSucceeds(setDoc(doc(db('rafa'), 'en_vivo/f7'), { status: 'live' })));
await caso('el admin edita torneos', () => assertSucceeds(updateDoc(doc(db('ana'), 'torneos/t1'), { nombre: 'Nuevo nombre' })));
await caso('un usuario sin perfil no escribe', () => assertFails(setDoc(doc(db('zoe'), 'en_vivo/partido'), { status: 'live' })));

console.log('Cuenta desactivada');
await caso('el admin desactiva al árbitro', () => assertSucceeds(updateDoc(doc(db('ana'), 'usuarios/rafa'), { activo: false })));
await caso('el árbitro desactivado ya no escribe', () => assertFails(setDoc(doc(db('rafa'), 'en_vivo/partido'), { status: 'live' })));
await caso('el árbitro desactivado no cambia su nombre', () => assertFails(updateDoc(doc(db('rafa'), 'usuarios/rafa'), { nombre: 'x' })));
await caso('la colección antigua admins queda cerrada', () => assertFails(setDoc(doc(db('ana'), 'admins/ana'), { nombre: 'a' })));

await env.cleanup();
console.log(`\n${ok} correctas, ${mal} fallidas`);
process.exit(mal ? 1 : 0);
