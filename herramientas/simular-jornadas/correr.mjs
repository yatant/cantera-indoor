// Prueba la autogeneración de jornadas: `npm run probar:jornadas` o doble clic en probar-jornadas.command.
// Opciones: --jornadas 18 · --semilla 1 · --app (también las pruebas de Kotlin; tarda más).
// Termina con error (código 1) si se rompe una regla. Los avisos (⚠) son límites conocidos: no hacen fallar.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { temporada, finales, SLOTS, azar } from './simulador.mjs';
import { planificador } from './planificador.mjs';
import { cortos } from './cortos.mjs';

const raiz = fileURLToPath(new URL('../../', import.meta.url));
const { generarJornada } = await import('../../public/js/admin/jornada/generador.js');
const { iniciarLiguilla } = await import('../../public/js/admin/torneos/dominio.js');
const arg = (n, def) => { const i = process.argv.indexOf('--' + n); if (i < 0) return def; const v = Number(process.argv[i + 1]); if (!Number.isInteger(v) || v < 1) { console.error(`--${n} necesita un número entero mayor que 0`); process.exit(2); } return v; };
const semanas = arg('jornadas', 18), seed = arg('semilla', 1);
let fallas = 0, avisos = 0;
const regla = (ok, t) => { if (!ok) fallas++; console.log(`  ${ok ? '✅' : '❌'} ${t}`); };
const aviso = (hay, t, bien) => { if (hay) avisos++; console.log(`  ${hay ? '⚠️ ' : '✅'} ${hay ? t : bien}`); };
const suma = (l, f) => l.reduce((t, x) => t + f(x), 0);

const ESCENARIOS = [
    ['10 torneos en CADA cancha, cada jugador en 2 equipos', { modo: 'A', m: 2, holgura: null }],
    ['10 torneos en CADA cancha, cada jugador en 3 equipos', { modo: 'A', m: 3, holgura: null }],
    ['10 torneos en CADA cancha, con pocos horarios permitidos', { modo: 'A', m: 2, holgura: 2 }],
    ['10 torneos REPARTIDOS en las 3 canchas, cada jugador en 2 equipos', { modo: 'B', m: 2, holgura: null }],
];
function mostrar(titulo, cfg, gen) {
    console.log(`\n▶ ${titulo}`);
    const t = temporada({ ...cfg, seed }, semanas, gen), X = t.X, sin = X.sin.rapido + X.sin.mini6 + X.sin.f7;
    const completos = X.cruces.filter(c => !c.faltan).length, faltan = suma(X.cruces, c => c.faltan);
    console.log(`  ${semanas} jornadas · ${X.partidos} partidos · ${(X.partidos / (SLOTS.length * 3 * semanas) * 100).toFixed(1)}% de los horarios llenos`);
    regla(X.empalmes === 0, `Jugadores empalmados a la misma hora: ${X.empalmes}`);
    aviso(sin, `Equipos sin partido, sumando semanas: ${sin} (rápido ${X.sin.rapido}, 6vs6 ${X.sin.mini6}, 7vs7 ${X.sin.f7})`, 'Todos los equipos jugaron todas las semanas');
    aviso(faltan, `Todos contra todos: ${completos} de ${X.cruces.length} torneos completos; faltan ${faltan} cruces`, `Todos contra todos completo en los ${completos} torneos (el último, en la jornada ${Math.max(...X.cruces.map(c => c.completo))})`);
    console.log(`  · Lo más cargado para un jugador: ${X.maxDia} partidos en un día`);
    const F = finales(t), n = Object.keys(F.campeones).length;
    regla(n === t.ts.length && F.empalmes === 0, `Finales: ${n} de ${t.ts.length} campeones en ${F.semanas} semanas, ${F.partidos} partidos, ${F.empalmes} empalmes`);
    aviso(F.sinCupo, `Cruces de finales que se aplazaron una semana: ${F.sinCupo}`, 'Ningún cruce de finales se aplazó');
    const errs = Object.entries(X.errs);
    regla(!errs.length, errs.length ? `Reglas rotas: ${errs.map(([e, v]) => `${e} (${v})`).join(', ')}` : 'Horarios permitidos, máximo 2 por semana y cruces válidos');
}

console.log('PRUEBA DE AUTOGENERAR JORNADA');
for (const [t, c] of ESCENARIOS) mostrar(t, c);
mostrar('REFERENCIA (no es tu generador): las 3 canchas juntas y con todos los horarios llenos', { modo: 'A', m: 2, holgura: null }, planificador(true));

console.log('\n▶ Casos especiales');
const T = (n, h = SLOTS, x = {}) => ({ id: 't', nombre: 't', status: 'activo', cancha: 'rapido', games: [], horariosPermitidos: h, equipos: Array.from({ length: n }, (_, i) => ({ nombre: `E${i + 1}`, jugadores: [] })), ...x });
{
    let mal = 0;
    for (let s = 1; s <= 1000; s++) {
        const r = azar(s), n = 3 + Math.floor(r() * 10), j = {}, cuenta = ps => { const v = {}; for (const p of Object.values(ps)) for (const q of [p.local, p.visitor]) if (q) v[q] = (v[q] || 0) + 1; return v; };
        for (let i = 0; i < 6; i++) { const a = 1 + Math.floor(r() * n), b = 1 + Math.floor(r() * n); if (a !== b && r() < .5) j[SLOTS[i]] = { local: `E${a}`, visitor: r() < .3 ? null : `E${b}`, torneoId: 't' }; }
        const x = generarJornada([T(n)], j).partidos, antes = cuenta(j);
        if (Object.entries(cuenta(x)).some(([e, c]) => c > 2 && c > (antes[e] || 0)) || Object.entries(j).some(([k, p]) => x[k]?.local !== p.local || (p.visitor && x[k].visitor !== p.visitor))) mal++;
    }
    regla(!mal, `No mueve lo puesto a mano ni pasa de 2 por semana (1000 tableros al azar, ${mal} con falla)`);
}
{
    let casos = 0, evitables = 0;
    for (let s = 1; s <= 1500; s++) {
        const r = azar(s), n = 4 + Math.floor(r() * 8), h = SLOTS.slice(0, Math.ceil(n / 2) + Math.floor(r() * 3)), t = T(n, h);
        const o = Object.fromEntries(h.map(k => [k, new Set(t.equipos.filter(() => r() < .35).map(e => e.nombre))])), x = generarJornada([t], {}, new Set(), o);
        if (x.sinPartido.length < 2) continue;
        casos++;
        if (h.some(k => !x.partidos[k] && x.sinPartido.filter(e => !o[k].has(e)).length >= 2)) evitables++;
    }
    regla(!evitables, `Equipos sin partido que sí cabían en un horario libre: ${evitables} de ${casos} tableros con muchos empalmes`);
}
regla(generarJornada([T(4)], {}, new Set(), {}, { llenar: true }).agregados === 4, 'Llena los horarios libres con segundos partidos');
{
    const pasados = new Set(SLOTS.slice(0, 30)), r = generarJornada([T(10)], {}, new Set(), {}, { pasados, llenar: true });
    regla(r.agregados === 10 && !Object.keys(r.partidos).some(k => pasados.has(k)), 'No usa horarios que ya pasaron');
}
{
    const t = T(4, SLOTS, { status: 'liguilla' }); t.configLiguilla = iniciarLiguilla(t, 4);
    const r = generarJornada([t], { 'Lunes-15:00': { local: 'E1', visitor: 'E2', torneoId: 't', status: 'finalizado' } });
    regla(r.agregados === 2, `Finales que inician a media semana: programa ${r.agregados} de 2 cruces aunque un equipo ya haya jugado`);
}

console.log('\n▶ Torneos cortos (eliminación directa de 4 a 8 y Mundial de 4 a 12) junto con las ligas');
{
    const X = cortos(6, seed), errs = Object.entries(X.errs);
    console.log(`  ${X.torneos} torneos · ${X.partidos} partidos · la mitad publicados antes que las ligas y la mitad después`);
    regla(X.empalmes === 0, `Jugadores de un torneo corto empalmados con su liga: ${X.empalmes}`);
    regla(!errs.length, errs.length ? `Reglas rotas: ${errs.map(([e, v]) => `${e} (${v})`).join(', ')}` : 'Autogenerar no toca su calendario, cada quien descansa entre partidos (en eliminación directa, uno por día), el que pierde sale y siempre hay campeón');
    aviso(X.sinLugar, `Calendarios que pidieron más horarios: ${X.sinLugar} de ${X.torneos} (sus jugadores ya jugaban en otra cancha)`, 'Todos los calendarios cupieron en sus horarios');
}

if (process.argv.includes('--app')) {
    console.log('\n▶ Pruebas de la app (Kotlin)');
    const p = 'com.blacklabs.cantera.admin.domain.';
    const r = spawnSync('./gradlew', [':app:testDebugUnitTest', ...['JornadaGeneratorTest', 'EmpalmesTest', 'LiguillaTest', 'SimulacionTorneosTest', 'TorneoCortoTest'].flatMap(c => ['--tests', p + c])], { cwd: raiz + 'CanteraAndroid', stdio: 'inherit' });
    regla(r.status === 0, 'Generador, empalmes, liguilla, torneos cortos y temporada en Kotlin');
}
console.log(`\n${fallas ? `❌ ${fallas} REGLAS ROTAS: revisa tu último cambio` : '✅ NINGUNA REGLA ROTA'} · ${avisos} avisos`);
process.exitCode = fallas ? 1 : 0;
