// Copa Cantera: que ningún partido se quede trabado al terminar, y el reto diario en béisbol (deportes.js, turnos.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { crearPartidoTurnos, simular, resultadoTurnos, accionesDisponibles, elegirDefensa, jugar, posesionesTotales } from '../public/js/juego/gacha/turnos.js';
import { DEPORTES, DIAMANTE, ETIQUETAS_BEISBOL, JUGADAS_BEISBOL, lugarBeisbol, narrarBeisbol, vueloBeisbol } from '../public/js/juego/gacha/deportes.js';
import { ETIQUETAS } from '../public/js/juego/puntos.js';
import { nuevoHistorial, sumarPartido } from '../public/js/juego/historial.js';

const equipo = (e, extra = {}) => Array.from({ length: 6 }, (_, i) => ({ id: `${e}${i}`, nombre: `J${e}${i}`, tiro: 70, pase: 70, defensa: 70, porteria: 75, velocidad: 70, media: 70, super: 'turbo', ...extra }));
const partido = (semilla, deporte = 'beisbol', mas = {}) => crearPartidoTurnos({ mios: equipo('a'), rivales: equipo('b'), semilla, deporte, ...mas });
const leer = (r) => readFileSync(new URL(`../public/${r}`, import.meta.url), 'utf8');

test('el resultado por turnos trae los jugadores que pide el historial (antes tronaba y el partido se quedaba trabado)', () => {
    const r = resultadoTurnos(simular(partido(5, 'futbol')));
    assert.equal(r.jugadores.length, 12);
    const h = sumarPartido(nuevoHistorial(), { jugadores: r.jugadores.map(j => ({ id: j.s.id, nombre: j.nombre })), registro: r.registro, goles: r.goles });
    assert.equal(h.partidos, 1);
    assert.equal(Object.values(h.jugadores).filter(j => j.pj === 1).length, 12);
    assert.equal(Object.entries(h.jugadores).filter(([id]) => id.startsWith('a')).reduce((s, [, j]) => s + (j.goles || 0), 0), r.goles[0]);
});

test('béisbol: siempre termina con ganador, está parejo y anota lo mismo que el fútbol', () => {
    const cuenta = { futbol: 0, beisbol: 0 };
    let ganados = 0;
    for (const d of ['futbol', 'beisbol']) for (let s = 1; s <= 300; s++) {
        const p = simular(partido(s, d)), r = resultadoTurnos(p);
        assert.ok(p.fin && r.goles[0] !== r.goles[1], `${d} ${s}`);
        cuenta[d] += r.anotaciones[0];
        if (d === 'beisbol') ganados += r.resultado.ganador === 0;
    }
    assert.ok(Math.abs(ganados / 300 - 0.5) < 0.1, `gana ${ganados}`);
    assert.ok(Math.abs(cuenta.beisbol / cuenta.futbol - 1) < 0.2, JSON.stringify(cuenta));
});

test('béisbol: cada hit embasa al que batea, nadie repite turno estando en base y anotan los corredores', () => {
    let hits = 0, jonrones = 0, productores = 0;
    for (let s = 1; s <= 200; s++) {
        const p = partido(s);
        for (let k = 0; k < 400 && !p.fin; k++) {
            if (p.defensaPendiente) { elegirDefensa(p, 'presion'); continue; }
            assert.ok(!p.corredores.includes(p.portador), 'el que batea no está en base');
            assert.notEqual(p.portador, 0, 'el jardinero central no batea');
            assert.equal(p.combo, p.corredores.length);
            const acc = accionesDisponibles(p), pase = acc.find(a => a.tipo === 'pase' && !a.motivo);
            for (const a of acc) if (a.tipo === 'pase' && p.corredores.includes(a.a)) assert.ok(a.motivo);
            const antes = [...p.corredores], eq = p.eq, bat = p.portador, goles = p.goles[eq];
            const e = jugar(p, k % 3 && pase ? pase : { tipo: 'tiro' });
            assert.ok(e);
            if (e.tipo === 'pase' && e.resultado === 'completo') { hits++; assert.deepEqual(p.corredores, [...antes, bat]); }
            if (e.resultado === 'gol') {
                assert.equal(e.carreras, antes.length + (e.jonron ? 1 : 0));
                if (!p.eventos.at(-1).desempate) assert.equal(p.goles[eq], goles + e.carreras);   // el desempate suma una más
                assert.ok(e.carreras >= 1);
                if (e.jonron) jonrones++; else productores++;
            }
        }
        assert.ok(p.fin);
    }
    assert.ok(hits && jonrones && productores);
});

test('béisbol: si el rival ya va ganando no batea en la última entrada', () => {
    let vistos = 0;
    for (let s = 1; s <= 300; s++) {
        const p = simular(partido(s)), [a, b] = p.posesiones;
        assert.ok(a === posesionesTotales(p) && (b === a || (b === a - 1 && p.ganador === 1)));
        if (b < a) vistos++;
    }
    assert.ok(vistos > 0);
});

test('el fútbol por turnos no cambia: mismas jugadas, sin corredores ni carreras', () => {
    const p = simular(partido(9, 'futbol'));
    assert.deepEqual(p.corredores, []);
    assert.ok(p.eventos.every(e => !('jonron' in e)));
    const q = partido(9, 'futbol'); elegirDefensa(q, 'bloque');
    assert.ok(accionesDisponibles(q).filter(a => a.tipo === 'jugada').every(a => !JUGADAS_BEISBOL.includes(a.nombre)));
});

test('deportes: textos de béisbol completos y sin palabras de fútbol', () => {
    const n = (eq, i) => `J${eq}${i}`, textos = [];
    for (let s = 1; s <= 80; s++) for (const e of simular(partido(s)).eventos) { const t = narrarBeisbol(e, n); if (['pase', 'tiro', 'jugada'].includes(e.tipo)) assert.ok(t && !/undefined/.test(t)); textos.push(t); }
    const todo = [...textos, ...Object.values(ETIQUETAS_BEISBOL), ...['defensas', 'planes'].flatMap(k => Object.values(DEPORTES.beisbol[k]).flatMap(x => [x.nombre, x.detalle])), ...['pase', 'tiro', 'tituloPase', 'tituloTiro', 'inicio'].map(k => DEPORTES.beisbol[k]), DEPORTES.beisbol.ataca('Ana'), DEPORTES.beisbol.extraAviso(1)].join(' ');
    assert.equal(todo.match(/\bgol(es)?\b|portero|portería|bal[oó]n|\btiros?\b/i), null);
    for (const k of Object.keys(ETIQUETAS_BEISBOL)) assert.ok(ETIQUETAS[k], k);
    for (const k of ['turno', 'extra', 'pase', 'tiro', 'racha', 'inicio', 'ataca', 'cambio', 'extraAviso']) assert.equal(typeof DEPORTES.futbol[k], typeof DEPORTES.beisbol[k]);
});

test('deportes: los corredores ocupan bases distintas y los vuelos caen donde deben', () => {
    const f = { eq: 0, portador: 4, corredores: [1, 2, 3], defensa: 'bloque', central: 0 };
    const [a, b, c] = [1, 2, 3].map(i => lugarBeisbol(f, 0, i));
    assert.deepEqual([a, b, c], [DIAMANTE.bases[2], DIAMANTE.bases[1], DIAMANTE.bases[0]]);   // el primero en embasarse va más adelante
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) for (const eq of [0, 1]) { const x = lugarBeisbol(f, eq, i), y = lugarBeisbol(f, eq, j); assert.ok(Math.hypot(x.x - y.x, x.y - y.y) > 1, `${eq} ${i} ${j}`); }
    const lejos = (e) => { const v = vueloBeisbol(e, 1); return Math.hypot(v.x, v.y); };
    assert.ok(lejos({ tipo: 'tiro', resultado: 'gol', jonron: true }) > DIAMANTE.barda);
    assert.ok(lejos({ tipo: 'tiro', resultado: 'gol', jonron: false }) < DIAMANTE.barda);
    assert.ok(lejos({ tipo: 'tiro', resultado: 'atajada' }) < DIAMANTE.barda);
});

test('finales: hay red de seguridad y los botones siempre se alcanzan', () => {
    const juego = leer('js/juego/juego.js'), parte = leer('js/juego/partida.js'), css = leer('css/juego-complejo.css') + leer('css/juego-sistema.css');
    assert.match(juego, /const cerrarPartido = [^\n]*catch \(e\) \{ alFallar\(e\); \}/);
    assert.match(parte, /partido\.eventos\.splice\(0\)/, 'un evento que falla no se repite en cada cuadro');
    assert.match(parte, /clearTimeout\(tFin\)/);
    assert.match(css, /\.modal \.caja \{ max-height: calc\(100dvh - 24px\); overflow-y: auto/);
    assert.match(css, /#p-gacha-fin \.fin \{ overflow-y: auto/);
    assert.match(leer('juego.html'), /<div class="modal-pie">\s*<button[^>]*id="btn-dos-menu"/);
    assert.match(leer('js/juego/gacha/pantallas.js'), /titulo: 'Reto diario', opciones: \{ deporte: 'beisbol' \}/);
});
