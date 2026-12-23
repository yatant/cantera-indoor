// Pruebas de database.rules.json (marcador en vivo en Realtime Database) contra el emulador.
// Uso, desde la raíz del repo:  cd pruebas-reglas && npm install && npm test
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { ref, get, set, remove, update, serverTimestamp } from 'firebase/database';

const env = await initializeTestEnvironment({
  projectId: 'demo-cantera',
  database: { rules: readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8'), host: '127.0.0.1', port: 9000 },
});

let ok = 0, mal = 0;
async function caso(nombre, fn) {
  try { await fn(); ok++; console.log('  ✓', nombre); }
  catch (e) { mal++; console.log('  ✗', nombre, '\n     ', e.message.split('\n')[0]); }
}
const db = (uid, token) => (uid ? env.authenticatedContext(uid, token) : env.unauthenticatedContext()).database();

const vivo = (extra = {}) => ({
  status: 'live', cancha: 'rapido', desempate: 'shootouts', partidoKey: 'Lunes-15:00', torneoId: 't1', torneo: 'Liga',
  actualizado: '2026-11-09T20:00:00Z',
  local: { nombre: 'TIGRES', goles: 1, jugadores: [{ nombre: 'ANA', goles: 1, faltas: 0, amarillas: 0, rojas: 0, asistencia: true }] },
  visitor: { nombre: 'LEONES', goles: 0, jugadores: [] },
  ...extra,
});
const final = (extra = {}) => ({
  status: 'finished', cancha: 'rapido', actualizado: '2026-11-09T21:00:00Z', winner: 'TIGRES',
  local: { nombre: 'TIGRES', goles: 1 }, visitor: { nombre: 'LEONES', goles: 0 },
  mvp: { nombre: 'ANA', equipo: 'TIGRES', jugadorId: 'j1' }, ...extra,
});

console.log('Marcador en vivo (Realtime Database)');
await caso('con sesión se publica el marcador', () => assertSucceeds(set(ref(db('rafa'), 'en_vivo/partido'), vivo())));
await caso('con sesión se publica el resultado final', () => assertSucceeds(set(ref(db('rafa'), 'en_vivo/f7'), final())));
await caso('empate tras el desempate se publica', () =>
  assertSucceeds(set(ref(db('rafa'), 'en_vivo/f7'), final({ winner: 'Empate', desempate: 'penales', empate: true }))));
await caso('empate que no es booleano se rechaza', () =>
  assertFails(set(ref(db('rafa'), 'en_vivo/f7'), final({ empate: 'sí' }))));
await caso('con sesión se publica en mini6', () => assertSucceeds(set(ref(db('rafa'), 'en_vivo/mini6'), vivo())));
await caso('sin sesión se lee el marcador (TV y web)', () => assertSucceeds(get(ref(db(null), 'en_vivo/partido'))));
await caso('sin sesión no se escribe', () => assertFails(set(ref(db(null), 'en_vivo/partido'), vivo())));
await caso('una sesión anónima no escribe', () =>
  assertFails(set(ref(db('anon', { firebase: { sign_in_provider: 'anonymous' } }), 'en_vivo/partido'), vivo())));
await caso('sin sesión no se borra', () => assertFails(remove(ref(db(null), 'en_vivo/partido'))));
await caso('con sesión se borra el resultado al terminar', () => assertSucceeds(remove(ref(db('rafa'), 'en_vivo/f7'))));
await caso('no se escribe una cancha que no existe', () => assertFails(set(ref(db('rafa'), 'en_vivo/otra'), vivo())));
await caso('no se lee una cancha que no existe', () => assertFails(get(ref(db(null), 'en_vivo/otra'))));
await caso('no se lee todo en_vivo de golpe', () => assertFails(get(ref(db(null), 'en_vivo'))));
await caso('status inválido se rechaza', () => assertFails(set(ref(db('rafa'), 'en_vivo/partido'), vivo({ status: 'hackeado' }))));
await caso('sin actualizado se rechaza', () => {
  const v = vivo(); delete v.actualizado;
  return assertFails(set(ref(db('rafa'), 'en_vivo/partido'), v));
});
await caso('campos extra se rechazan', () => assertFails(set(ref(db('rafa'), 'en_vivo/partido'), vivo({ anuncio: 'spam' }))));
await caso('campos extra dentro de un equipo se rechazan', () =>
  assertFails(update(ref(db('rafa'), 'en_vivo/partido/local'), { logo: 'x' })));
await caso('un nombre de torneo enorme se rechaza', () =>
  assertFails(set(ref(db('rafa'), 'en_vivo/partido'), vivo({ torneo: 'x'.repeat(500) }))));
await caso('nada fuera de en_vivo se lee', () => assertFails(get(ref(db('rafa'), 'otra'))));
await caso('nada fuera de en_vivo se escribe', () => assertFails(set(ref(db('rafa'), 'otra'), { a: 1 })));

console.log('Versiones de la liga (versiones/{clave})');
await caso('sin sesión se lee la versión de torneos y de jornadas', async () => {
  await assertSucceeds(get(ref(db(null), 'versiones/torneos')));
  await assertSucceeds(get(ref(db(null), 'versiones/jornadas')));
});
await caso('con sesión se sube la versión con la hora del servidor', () => assertSucceeds(set(ref(db('rafa'), 'versiones/torneos'), serverTimestamp())));
await caso('una versión que no es la hora del servidor se rechaza', () => assertFails(set(ref(db('rafa'), 'versiones/torneos'), 123)));
await caso('sin sesión no se sube la versión', () => assertFails(set(ref(db(null), 'versiones/jornadas'), serverTimestamp())));
await caso('anónimo no sube la versión', () =>
  assertFails(set(ref(db('anon', { firebase: { sign_in_provider: 'anonymous' } }), 'versiones/torneos'), serverTimestamp())));
await caso('no se escribe una versión que no existe', () => assertFails(set(ref(db('rafa'), 'versiones/otra'), serverTimestamp())));
await caso('no se lee todo versiones de golpe', () => assertFails(get(ref(db(null), 'versiones'))));

await env.cleanup();
console.log(`\n${ok} correctas, ${mal} fallidas`);
process.exit(mal ? 1 : 0);
