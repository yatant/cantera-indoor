// Torneos cortos: eliminación directa y Mundial (public/js/public-index/torneo-corto.js). Mismos casos que TorneoCortoTest.kt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ESQUEMA } from '../public/js/admin/comun/horarios.js';
import { cuadroLiguilla } from '../public/js/public-index/stats-engine.js';
import { entradaSalon } from '../public/js/public-index/resumenes-torneo.js';
import { ocupados, ocupadosCorto } from '../public/js/admin/jornada/empalmes.js';
import { generarJornada } from '../public/js/admin/jornada/generador.js';
import {
    HORAS_ELEGIR, MINUTOS_ELEGIR, guardarCorto, renombrarCorto, ajustarSorteo, conCortos, errorEquipos, gruposDe, armarPartidos, programar, posibles, errorHorario, bloqueaLiga, errorMover, moverPartido, tablasGrupos, resolver, llaveDe,
    conLlave, cerrarCorto, exigeGanador, porSemana, ponerEnJornada, conservarCortos, bloqueadosPorCortos, porActualizar, clavesChocan, diasConPartidos, horasDelDia, etiquetaOrigen,
} from '../public/js/public-index/torneo-corto.js';

test('la hora de un horario propio se elige de 10 en 10 minutos', () => {
    assert.equal(HORAS_ELEGIR.length, 24);
    assert.deepEqual([HORAS_ELEGIR[0], HORAS_ELEGIR[23]], ['00', '23']);
    assert.deepEqual(MINUTOS_ELEGIR, ['00', '10', '20', '30', '40', '50']);
});

const equipos = (n) => Array.from({ length: n }, (_, i) => `EQ${String(i + 1).padStart(2, '0')}`);
// Del lunes 11 al domingo 17 de enero de 2027, seis horas por día
const HORAS = ['08:00', '09:00', '10:00', '11:00', '12:00', '13:00'];
const semana = (dias = 7) => Array.from({ length: dias }, (_, d) => HORAS.map(h => `2027-01-${11 + d} ${h}`)).flat();
const torneo = (tipo, n, tercerLugar = true) => {
    const sorteo = equipos(n), r = programar(armarPartidos(tipo, sorteo, tercerLugar), semana());
    assert.equal(r.error, undefined);
    return { id: 't', nombre: 'Copa', tipo, status: 'activo', cancha: 'rapido', equipos: sorteo.map(nombre => ({ nombre, jugadores: [] })), games: [], corto: { sorteo, tercerLugar, horarios: semana(), publicado: true, semanas: [], partidos: r.partidos } };
};
const juego = (p, gl, gv, extra = {}) => ({
    corto: p.id, timestamp: `${p.fecha}T${p.hora}:00.000Z`, local: { nombre: p.local, jugadores: gl ? [{ nombre: 'x', goles: gl }] : [] }, visitor: { nombre: p.visitante, jugadores: gv ? [{ nombre: 'y', goles: gv }] : [] }, ...extra,
});
/** Juega todo: gana siempre el de número más bajo. */
function jugar(t, hasta = () => true) {
    for (;;) {
        const p = resolver(t).find(x => x.definido && !x.jugado && hasta(x)); if (!p) return t;
        t = { ...t, games: [...t.games, p.local < p.visitante ? juego(p, 2, 0) : juego(p, 0, 2)] };
    }
}

test('partidos y días de cada formato (con tercer lugar)', () => {
    const cuenta = (tipo, n) => { const l = armarPartidos(tipo, equipos(n), true); return [l.length, new Set(l.map(p => p.dia)).size]; };
    assert.deepEqual([4, 5, 6, 7, 8].map(n => cuenta('directa', n)), [[4, 2], [5, 3], [6, 3], [7, 3], [8, 3]]);
    assert.deepEqual([4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => cuenta('mundial', n)), [[8, 4], [12, 6], [10, 5], [13, 5], [16, 5], [13, 5], [20, 6], [23, 6], [26, 6]]);
    assert.equal(errorEquipos('directa', 9), 'Eliminación directa es para 4 a 8 equipos (hay 9).');
    assert.equal(errorEquipos('liga', 30), null);
    assert.deepEqual(armarPartidos('mundial', equipos(3)), []);
    assert.deepEqual(Object.values(gruposDe(equipos(10))).map(g => g.length), [4, 3, 3]);
});

test('en cada formato todos juegan contra todo su grupo una vez y nadie juega dos veces el mismo día', () => {
    for (const [tipo, ns] of [['directa', [4, 5, 6, 7, 8]], ['mundial', [4, 5, 6, 7, 8, 9, 10, 11, 12]]]) for (const n of ns) {
        const t = jugar(torneo(tipo, n)), l = resolver(t);
        assert.ok(l.every(p => p.jugado), `${tipo} ${n}`);
        const porDia = l.flatMap(p => [`${p.fecha} ${p.local}`, `${p.fecha} ${p.visitante}`]);
        assert.equal(new Set(porDia).size, porDia.length, `${tipo} ${n} dos veces el mismo día`);
        assert.equal(new Set(l.map(p => `${p.fecha} ${p.hora}`)).size, l.length);
        for (const g of Object.values(tipo === 'mundial' ? gruposDe(t.corto.sorteo) : {})) for (const a of g) for (const b of g) if (a < b) {
            assert.equal(l.filter(p => p.grupo && [p.local, p.visitante].sort().join() === [a, b].join()).length, 1);
        }
        assert.equal(cerrarCorto(t).campeon, 'EQ01');
        // Ningún perdedor vuelve a jugar en la llave, salvo por el tercer lugar
        const fuera = new Set();
        for (const p of l.filter(x => !x.grupo).sort((a, b) => a.dia - b.dia || (a.id === 'T' ? -1 : 1))) {
            if (p.id !== 'T') assert.ok(!fuera.has(p.local) && !fuera.has(p.visitante), `${tipo} ${n} ${p.id}`);
            fuera.add(p.ganador === p.local ? p.visitante : p.local);
        }
    }
});

test('los primeros cruces del Mundial nunca repiten rival del grupo, gane quien gane', () => {
    let azar = 7; const dado = () => (azar = (azar * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let v = 0; v < 400; v++) for (const n of [6, 7, 8, 9, 10, 11, 12]) {
        let t = torneo('mundial', n);
        t = { ...t, games: t.corto.partidos.filter(p => p.grupo).map(p => { const a = Math.floor(dado() * 5), b = Math.floor(dado() * 5); return juego(p, a, b, a === b ? { ganadorShootouts: p.local } : {}); }) };
        const grupo = Object.fromEntries(Object.entries(gruposDe(t.corto.sorteo)).flatMap(([g, l]) => l.map(e => [e, g])));
        const primeros = resolver(t).filter(p => !p.grupo && p.definido);
        assert.equal(primeros.length, n < 10 ? 2 : 4);
        for (const p of primeros) assert.notEqual(grupo[p.local], grupo[p.visitante]);
        const l = primeros.flatMap(p => [p.local, p.visitante]);
        assert.equal(new Set(l).size, l.length);
        assert.ok(Object.keys(gruposDe(t.corto.sorteo)).every(g => tablasGrupos(t).find(x => x.grupo === g).tabla.slice(0, n === 9 ? 1 : 2).every(f => l.includes(f.nombre))));
    }
});

test('Mundial de 4 o 5: un solo grupo y la final es entre 1º y 2º', () => {
    for (const n of [4, 5]) {
        const t = torneo('mundial', n), antes = resolver(t).find(p => p.id === 'F');
        assert.deepEqual([antes.textoLocal, antes.textoVisitante, antes.definido], ['1º A', '2º A', false]);
        const j = jugar(t, p => !!p.grupo), r = resolver(j), de = (id) => { const p = r.find(x => x.id === id); return [p.local, p.visitante]; };
        assert.deepEqual([de('F'), de('T')], [['EQ01', 'EQ02'], ['EQ03', 'EQ04']]);
        assert.deepEqual([conLlave(j).status, llaveDe(j).rondaActual, llaveDe(j).equiposClasificados], ['liguilla', 'Final', ['EQ01', 'EQ02']]);
        assert.equal(posibles(t.corto.partidos, 'T').length, n);
    }
});

test('los mejores terceros se comparan por partido jugado', () => {
    const t = torneo('mundial', 10);
    // En todos los grupos gana el de número más bajo: el 3º de A (4 equipos) ganó 1 de 3; los de B y C, 0 de 2
    const j = jugar(t, p => !!p.grupo), r = resolver(j);
    assert.ok(r.find(p => p.id === 'C1').visitante !== r.find(p => p.id === 'C3').visitante);
    const terceros = [r.find(p => p.id === 'C1').visitante, r.find(p => p.id === 'C3').visitante];
    assert.ok(terceros.includes('EQ07'));
});

test('programar: una ronda por día, en orden, y dice cuánto falta', () => {
    const l = armarPartidos('directa', equipos(8), true);
    const r = programar(l, semana(3)).partidos;
    assert.deepEqual(r.map(p => [p.id, p.fecha.slice(8), p.hora]), [
        ['C1', '11', '08:00'], ['C2', '11', '09:00'], ['C3', '11', '10:00'], ['C4', '11', '11:00'],
        ['S1', '12', '08:00'], ['S2', '12', '09:00'], ['T', '13', '08:00'], ['F', '13', '09:00']]);
    assert.equal(programar(l, semana(2)).error, 'Faltan horarios: se necesitan 3 días con 4, 2 y 2 partidos, en ese orden.');
    // Un día con pocos horarios se salta
    assert.deepEqual([...new Set(programar(l, ['2027-01-10 08:00', ...semana(3)]).partidos.map(p => p.fecha.slice(8)))], ['11', '12', '13']);
});

test('el Mundial cabe en 3 o en 2 días: rondas en orden, con descanso si alcanzan los horarios', () => {
    const horas = (dias, n) => Array.from({ length: dias }, (_, d) => Array.from({ length: n }, (_, i) => { const m = 480 + 50 * i; return `2027-01-${11 + d} ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; })).flat();
    const min = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
    const revisar = (l, descanso) => {
        assert.equal(new Set(l.map(p => `${p.fecha} ${p.hora}`)).size, l.length);
        for (const a of l) for (const b of l) if (a.dia < b.dia) {
            assert.ok(`${a.fecha} ${a.hora}` < `${b.fecha} ${b.hora}`, `${a.id} antes de ${b.id}`);
            if (descanso && a.fecha === b.fecha && posibles(l, a.id).some(e => posibles(l, b.id).includes(e))) assert.ok(min(b.hora) - min(a.hora) >= 100, `${a.id} y ${b.id} sin descanso`);
        }
    };
    for (let n = 4; n <= 12; n++) {
        const l = armarPartidos('mundial', equipos(n), true), rondas = Math.max(...l.map(p => p.dia)) + 1;
        const tres = programar(l, horas(3, 15)), dos = programar(l, horas(2, 17)), justo = programar(l, horas(2, Math.ceil(l.length / 2)));
        assert.equal(tres.seguidos, false); revisar(tres.partidos, true);
        assert.equal(Math.max(...['11', '12', '13'].map(d => new Set(tres.partidos.filter(p => p.fecha.endsWith(d)).map(p => p.dia)).size)), 2);
        assert.equal(dos.seguidos, false); revisar(dos.partidos, true);
        assert.equal(justo.error, undefined); revisar(justo.partidos, false);
        // Con días de sobra sigue siendo una ronda por día
        assert.equal(new Set(programar(l, horas(7, 6)).partidos.map(p => p.fecha)).size, rondas);
        assert.equal(programar(l, horas(1, 18)).error, `Faltan horarios: se necesitan ${l.length} horarios en 2 días o más.`);
    }
    // Mover: el mismo día sí, pero no antes de la ronda anterior
    const l = programar(armarPartidos('mundial', equipos(8), true), horas(2, 17)).partidos, s2 = l.find(p => p.id === 'S2'), g = l.filter(p => p.grupo).at(-1);
    assert.equal(errorMover(l, 'S2', `${s2.fecha} 23:00`), 'Ahí no se puede: cada ronda va después de la anterior.');
    assert.equal(errorMover(l, g.id, `${g.fecha} 21:20`), null);
});

test('programar no empalma a los jugadores que a esa hora juegan en otra cancha, aunque falte definir el rival', () => {
    const l = armarPartidos('directa', equipos(4));
    const oc = { '2027-01-11 08:00': ['EQ01'], '2027-01-12 08:00': ['eq03'] };
    const r = programar(l, semana(2), oc).partidos;
    assert.equal(r.find(p => p.id === 'S1').hora, '09:00');
    assert.equal(r.find(p => p.id === 'S2').hora, '08:00');
    assert.equal(r.find(p => p.id === 'F').hora, '09:00'); // EQ03 podría llegar a la final
    assert.deepEqual(posibles(l, 'F').sort(), equipos(4));
    assert.match(programar(l, ['2027-01-11 08:00', '2027-01-11 09:00', '2027-01-12 08:00'], oc).error, /otra cancha a esa hora/);
});

test('horarios propios: cualquier día y hora, sin encimarse', () => {
    assert.equal(errorHorario([], '2027-01-17', '08:00'), null); // domingo
    assert.equal(errorHorario(['2027-01-15 10:00'], '2027-01-15', '10:49'), 'Choca con tu horario de las 10:00: cada juego dura 50 minutos.');
    assert.equal(errorHorario(['2027-01-15 10:00'], '2027-01-15', '10:50'), null);
    assert.equal(errorHorario([], '2027-01-15', '23:30'), 'El partido terminaría después de medianoche.');
    assert.equal(errorHorario([], '2027-01-15', '12:30', [{ ini: 780, fin: 840, texto: 'renta de Juan' }]), 'Choca con renta de Juan.');
    assert.equal(errorHorario([], '2027-01-15', '09:00', [], '2027-01-15 09:30'), 'Ese horario ya pasó.');
    assert.equal(errorHorario(['2027-01-08 10:00'], '2027-01-15', '10:00'), 'Estos torneos duran una semana cuando mucho.');
    assert.equal(errorHorario(['2027-01-09 10:00'], '2027-01-15', '10:00'), null);
    assert.equal(errorHorario([], '2027-01-15', '9:00'), 'Escribe una hora.');
    assert.deepEqual(['10:00', '14:30', '17:00', '17:30'].map(h => bloqueaLiga('2027-01-15', h, ESQUEMA)), [[], ['15:00'], ['16:40', '17:30'], ['17:30']]);
    assert.deepEqual(bloqueaLiga('2027-01-17', '18:00', ESQUEMA), []);
});

test('mover un partido respeta el orden de las rondas', () => {
    const l = programar(armarPartidos('directa', equipos(8)), semana(3)).partidos;
    assert.equal(errorMover(l, 'C1', '2027-01-11 13:00'), null);
    assert.equal(errorMover(l, 'C1', '2027-01-12 13:00'), 'Ahí no se puede: cada ronda va después de la anterior.');
    // Con otro de la misma ronda se intercambian; con uno ya jugado, no
    assert.equal(errorMover(l, 'C1', '2027-01-11 09:00'), null);
    assert.deepEqual(moverPartido(l, 'C1', '2027-01-11 09:00').slice(0, 2).map(p => p.hora), ['09:00', '08:00']);
    assert.equal(errorMover(l, 'C1', '2027-01-11 09:00', new Set(['C2'])), 'Ese horario ya tiene partido.');
    assert.equal(errorMover(l, 'C1', '2027-01-11 13:00', new Set(['C1'])), 'Ese partido ya se jugó.');
    assert.equal(moverPartido(l, 'C1', '2027-01-11 13:00')[0].hora, '13:00');
});

test('la llave sale de los resultados y la leen la web y el Salón', () => {
    let t = torneo('mundial', 12);
    assert.equal(conLlave(t).status, 'activo');
    assert.equal(llaveDe(t), null);
    t = jugar(t, p => !!p.grupo);
    const c = conLlave(t);
    assert.equal(c.status, 'liguilla');
    assert.equal(c.configLiguilla.rondaActual, 'Cuartos de Final');
    assert.equal(c.configLiguilla.equiposClasificados.length, 8);
    assert.deepEqual(c.configLiguilla.rondas.Semifinales[0], { local: 'Ganador C1', visitante: 'Ganador C2', ganador: null });
    t = jugar(t);
    const cierre = cerrarCorto(t);
    assert.equal(cierre.faltaTercero, false);
    const fin = { ...t, configLiguilla: cierre.config };
    assert.equal(conLlave(fin), fin);
    assert.deepEqual(cuadroLiguilla(fin).map(r => [r.nombre, r.cruces.length, r.cruces.every(x => x.ganador && x.marcador)]), [['Cuartos de Final', 4, true], ['Semifinales', 2, true], ['Final', 1, true]]);
    assert.ok(entradaSalon(fin));
    assert.equal(cerrarCorto(fin).error, 'El torneo ya terminó. Campeón: EQ01');
    // Directa: la llave existe desde que se publica
    assert.equal(conLlave(torneo('directa', 6)).status, 'liguilla');
    const sin = torneo('directa', 6); sin.corto.publicado = false;
    assert.equal(conLlave(sin).configLiguilla, null);
    assert.equal(cerrarCorto(torneo('directa', 6)).error, 'Falta jugar la final.');
});

test('solo en grupos se puede quedar empatados', () => {
    assert.deepEqual(['GA1', 'C1', 'S1', 'T', 'F', undefined].map(exigeGanador), [false, true, true, true, true, false]);
    assert.deepEqual(['1A', 'G:C1', 'P:S1', 'T1', 'M2', undefined].map(etiquetaOrigen), ['1º A', 'Ganador C1', 'Perdedor S1', 'Mejor 3º', 'Mejor 2º', 'Por definir']);
});

test('jornadas: se reparte por semana (domingo es la siguiente) y se llena con los resultados', () => {
    let t = torneo('directa', 8);
    t.corto.partidos = programar(armarPartidos('directa', t.corto.sorteo, true), ['15', '16', '17'].flatMap(d => HORAS.map(h => `2027-01-${d} ${h}`))).partidos;
    const s = porSemana(t);
    assert.deepEqual(Object.keys(s).map(k => Object.keys(s[k])), [['Viernes-08:00', 'Viernes-09:00', 'Viernes-10:00', 'Viernes-11:00', 'Sábado-08:00', 'Sábado-09:00'], ['Domingo-08:00', 'Domingo-09:00']]);
    const [viernes, domingo] = Object.values(s);
    assert.deepEqual(domingo['Domingo-09:00'], { local: { nombre: 'Ganador S1' }, visitor: { nombre: 'Ganador S2' }, torneoId: 't', nombreTorneo: 'Copa - Final', corto: 'F', porDefinir: true });
    t = jugar(t, p => p.dia === 0);
    const cambios = porActualizar(viernes, t);
    assert.deepEqual(cambios.map(([k, p]) => [k, p.local.nombre, p.visitor.nombre, p.porDefinir]), [['Sábado-08:00', 'EQ01', 'EQ04', false], ['Sábado-09:00', 'EQ02', 'EQ03', false]]);
    assert.deepEqual(porActualizar({ ...viernes, ...Object.fromEntries(cambios) }, t), []);
});

test('Jornada nunca borra ni pisa los partidos de un torneo corto', () => {
    const corto = { local: { nombre: 'A' }, visitor: { nombre: 'B' }, torneoId: 't', corto: 'F', nombreTorneo: 'Copa - Final' };
    const liga = { local: 'C', visitor: 'D', torneoId: 'l' };
    assert.deepEqual(conservarCortos({}, { 'Viernes-10:00': corto }), { 'Viernes-10:00': corto });
    // El tablero trae una copia vieja: manda el servidor
    assert.deepEqual(conservarCortos({ 'Viernes-10:00': { ...corto, status: 'viejo' }, 'Lunes-15:00': liga }, { 'Viernes-11:00': corto }), { 'Lunes-15:00': liga, 'Viernes-11:00': corto });
    assert.throws(() => conservarCortos({ 'Viernes-16:40': liga }, { 'Viernes-17:00': corto }), /ya está apartado por Copa - Final/);
    assert.throws(() => ponerEnJornada({ 'Viernes-16:40': liga }, { 'Viernes-17:00': corto }, 't'), /choca con otro partido/);
    assert.deepEqual(ponerEnJornada({ 'Viernes-10:00': corto, 'Lunes-15:00': liga }, { 'Viernes-17:00': corto }, 't'), { 'Lunes-15:00': liga, 'Viernes-17:00': corto });
    assert.deepEqual(bloqueadosPorCortos({ 'Viernes-17:00': corto, 'Lunes-15:00': liga }, ['Viernes-15:50', 'Viernes-16:40', 'Viernes-17:30', 'Lunes-15:00']), { 'Viernes-16:40': 'Viernes-17:00', 'Viernes-17:30': 'Viernes-17:00' });
    assert.ok(clavesChocan('Viernes-17:00', 'Viernes-17:49') && !clavesChocan('Viernes-17:00', 'Viernes-17:50') && !clavesChocan('Viernes-17:00', 'Sábado-17:00'));
    assert.deepEqual(diasConPartidos({ 'Domingo-08:00': corto }, ['Lunes']), ['Domingo', 'Lunes']);
    assert.deepEqual(horasDelDia({ 'Viernes-10:00': corto }, 'Viernes', { Viernes: ['15:00'] }), ['10:00', '15:00']);
});

test('guardar: con partidos jugados el sorteo no cambia y los jugados conservan su horario', () => {
    const t = torneo('directa', 8), c = t.corto, j = jugar(t, p => p.id === 'C1').games;
    assert.equal(guardarCorto(c, c).publicado, true);
    const movido = { ...c, partidos: moverPartido(c.partidos, 'C1', '2027-01-11 13:00') };
    assert.equal(guardarCorto(c, movido).publicado, false);
    assert.equal(guardarCorto(c, movido, j).partidos[0].hora, '08:00');
    assert.throws(() => guardarCorto(c, { ...c, partidos: armarPartidos('directa', [...c.sorteo].reverse(), true) }, j), /ya tiene partidos jugados/);
    assert.equal(guardarCorto(null, c).publicado, false);
    const r = renombrarCorto(c, n => (n === 'EQ01' ? 'NUEVO' : n));
    assert.equal(r.sorteo[0], 'NUEVO');
    assert.equal(r.partidos[0].local, 'NUEVO');
    assert.deepEqual(ajustarSorteo(['C', 'A', 'B'], ['A', 'B', 'D']), ['A', 'B', 'D']);
});

test('jugadores en otra cancha: por horas que se enciman y por quien podría llegar al partido', () => {
    const eq = (nombre, id) => ({ nombre, jugadores: [{ nombre: id, jugadorId: id }] });
    const corto = { ...torneo('directa', 4), id: 'c', equipos: ['EQ01', 'EQ02', 'EQ03', 'EQ04'].map((n, i) => eq(n, `j${i + 1}`)) };
    corto.corto.partidos = corto.corto.partidos.map(p => ({ ...p }));
    const liga = { id: 'l', status: 'activo', cancha: 'mini6', equipos: [eq('OSOS', 'j3'), eq('PUMAS', 'x')] };
    // La final (sin definir) aparta a los cuatro en las otras canchas, de 49 minutos antes a 49 después
    const o = ocupados('mini6', [corto, liga], { rapido: { 'Viernes-17:00': { local: 'Ganador S1', visitor: 'Ganador S2', torneoId: 'c', corto: 'F', porDefinir: true } } }, ['Viernes-16:40', 'Viernes-17:30', 'Viernes-18:20']);
    assert.deepEqual(Object.keys(o).sort(), ['Viernes-16:40', 'Viernes-17:00', 'Viernes-17:30']);
    assert.equal(o['Viernes-16:40'][0].equipo, 'OSOS');
    // Y al revés: el torneo no pone a EQ03 mientras OSOS juega
    corto.corto.horarios = ['2027-01-15 17:00', '2027-01-15 18:20'];
    const c = ocupadosCorto(corto, [liga], { '2027-W3': { mini6: { 'Viernes-17:30': { local: 'OSOS', visitor: 'PUMAS', torneoId: 'l' } } } });
    assert.deepEqual(Object.fromEntries(Object.entries(c).map(([h, l]) => [h, l.map(e => e.equipo)])), { '2027-01-15 17:00': ['EQ03'] });
    // Igual con los partidos tal como están guardados
    assert.deepEqual(ocupadosCorto(corto, [liga], { '2027-W3': { mini6: { 'Viernes-17:30': { local: { nombre: 'OSOS' }, visitor: { nombre: 'PUMAS' }, torneoId: 'l' } } } }), c);
});

test('el autogenerador no programa torneos cortos ni usa los horarios que apartan', () => {
    const nombres = equipos(8), liga = { id: 'l', nombre: 'Liga', status: 'activo', cancha: 'rapido', games: [], equipos: nombres.map(nombre => ({ nombre, jugadores: [] })), horariosPermitidos: ESQUEMA.Viernes.map(h => `Viernes-${h}`) };
    const corto = { local: 'EQ01', visitor: 'EQ02', torneoId: 't', corto: 'C1', nombreTorneo: 'Copa - Cuartos' };
    const r = generarJornada([liga, { ...torneo('directa', 8), horariosPermitidos: ['Lunes-15:00'] }], { 'Viernes-17:00': corto }, new Set(), {}, { llenar: true });
    assert.deepEqual(r.partidos['Viernes-17:00'], corto);
    assert.ok(!r.partidos['Viernes-16:40'] && !r.partidos['Viernes-17:30'] && !r.partidos['Lunes-15:00']);
    assert.equal(r.agregados, ESQUEMA.Viernes.length - 2);
    assert.deepEqual(r.sinPartido, []);
    assert.deepEqual(conCortos({ 'Lunes-15:00': { local: 'A' }, 'Viernes-10:00': { corto: 'F' } }, { 'Viernes-11:00': { corto: 'F' }, 'Martes-15:30': { local: 'B' } }), { 'Lunes-15:00': { local: 'A' }, 'Viernes-11:00': { corto: 'F' } });
});
