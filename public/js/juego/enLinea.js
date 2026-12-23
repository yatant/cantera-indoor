// Copa Cantera: partido contra un amigo en otro teléfono. El teléfono que crea la partida (anfitrión)
// corre el motor; el otro (invitado) manda sus controles y dibuja las fotos que le llegan. El invitado
// ve la cancha girada (él ataca a la derecha, como siempre), así que todo se "espeja" al llegar.
// Lógica pura (pruebas en scripts/juego.test.mjs); la conexión está en red.js.
import { ANCHO, LARGO } from './cancha.js';
import { PODERES, PODERES_DEFENSA } from './poderes.js';
import { SUPER } from './superpoderes.js';

/** Campos de cada jugador que viajan en cada foto (lo que se dibuja). */
const CAMPOS_J = ['x', 'y', 'vx', 'vy', 'carrera', 'barrida', 'estirada', 'ladoEstirada', 'aturdido', 'celebra', 'congelado',
    'entrando', 'fuera', 'cabeza', 'energia', 'electrocutado'];
const r2 = (v) => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 0);
const num = (v, d = 0) => (Number.isFinite(v) ? v : d);

/** Foto compacta del partido para mandarla al invitado (unas 30 por segundo). */
export function fotoRed(p) {
    const b = p.balon;
    return {
        t: r2(p.tiempo), f: p.fase, ft: r2(p.faseT), g: [...p.goles], o: p.oro ? 1 : 0,
        c: [p.controlado, p.controlado2], ag: p.autorGol,
        ct: [p.cargaTiro, p.cargaTiro2].map(v => (v === null || v === undefined ? null : r2(v))),
        cp: [p.cargaPase, p.cargaPase2].map(v => (v === null || v === undefined ? null : r2(v))),
        cd: [p.cargaDef, p.cargaDef2].map(v => (v === null || v === undefined ? null : r2(v))),
        op: [p.objetivoPase, p.objetivoPase2], sp: [p.sprint ? 1 : 0, p.sprint2 ? 1 : 0],
        j: p.jugadores.map(j => [
            ...CAMPOS_J.map(k => r2(j[k])), r2(j.dir.x), r2(j.dir.y),
            (j.controlado ? 1 : 0) | (j.barrera ? 2 : 0) | (j.barridaGigante ? 4 : 0),
            j.tarjeta ? (j.tarjeta.color === 'roja' ? 2 : 1) : 0, r2(j.tarjeta?.t),
        ]),
        b: [r2(b.x), r2(b.y), r2(b.z), r2(b.vx), r2(b.vy), b.dueno ?? -1, b.tipo || '', (b.fuego ? 1 : 0) | (b.meteoro ? 2 : 0),
            b.efecto ? b.efecto.poder : '', r2(b.efecto?.t)],
        d: p.defensa.map(d => [d.poder || '', r2(d.t), r2(d.enfriamiento), d.autor ?? -1, r2(d.x), r2(d.y)]),
        s: p.super.map(s => [r2(s.carga), s.poder || '', r2(s.t), s.autor ?? -1, r2(s.x), r2(s.y)]),
        r: [p.racha?.eq ?? 0, p.racha?.n ?? 0],
    };
}

/** Índice de un jugador del anfitrión en el partido del invitado (los equipos van al revés). */
export const indiceEspejo = (i, total = 12) => (i === null || i === undefined || i < 0 ? i : (i + total / 2) % total);
const espX = (x) => ANCHO - num(x), espY = (y) => LARGO - num(y);

/**
 * Pone la foto del anfitrión en el partido local del invitado, girada: posiciones y velocidades al
 * revés, equipos e índices cambiados. `p` es un partido creado con los equipos al revés (el del
 * invitado primero). Ignora lo que no cuadre (fotos rotas no truenan el juego).
 */
export function aplicarFoto(p, foto) {
    if (!foto || !Array.isArray(foto.j) || foto.j.length !== p.jugadores.length) return false;
    const n = p.jugadores.length;
    const idx = (i) => { const k = indiceEspejo(i, n); return Number.isInteger(k) && k >= 0 && k < n ? k : null; };
    p.tiempo = num(foto.t); p.fase = String(foto.f || 'juego'); p.faseT = num(foto.ft);
    p.goles = [num(foto.g?.[1]), num(foto.g?.[0])]; p.oro = !!foto.o;
    p.controlado = idx(foto.c?.[1]); p.controlado2 = idx(foto.c?.[0]);
    p.autorGol = foto.ag === null || foto.ag === undefined ? null : idx(foto.ag);
    const par = (a) => [a?.[1] ?? null, a?.[0] ?? null];
    [p.cargaTiro, p.cargaTiro2] = par(foto.ct);
    [p.cargaPase, p.cargaPase2] = par(foto.cp);
    [p.cargaDef, p.cargaDef2] = par(foto.cd);
    p.objetivoPase = foto.op?.[1] === null || foto.op?.[1] === undefined ? null : idx(foto.op[1]);
    p.objetivoPase2 = foto.op?.[0] === null || foto.op?.[0] === undefined ? null : idx(foto.op[0]);
    p.sprint = !!foto.sp?.[1]; p.sprint2 = !!foto.sp?.[0];
    if (Array.isArray(foto.r)) p.racha = { eq: num(foto.r[0]) === 0 ? 1 : 0, n: Math.max(0, Math.floor(num(foto.r[1]))) };
    foto.j.forEach((v, i) => {
        const j = p.jugadores[indiceEspejo(i, n)];
        if (!Array.isArray(v)) return;
        CAMPOS_J.forEach((k, c) => { j[k] = num(v[c]); });
        j.x = espX(j.x); j.y = espY(j.y); j.vx = -j.vx; j.vy = -j.vy;
        const base = CAMPOS_J.length;
        j.dir = { x: -num(v[base]), y: -num(v[base + 1], 1) };
        const banderas = num(v[base + 2]);
        j.controlado = !!(banderas & 1); j.barrera = !!(banderas & 2); j.barridaGigante = !!(banderas & 4);
        j.tarjeta = v[base + 3] ? { color: v[base + 3] === 2 ? 'roja' : 'amarilla', t: num(v[base + 4]) } : null;
    });
    const b = p.balon, fb = Array.isArray(foto.b) ? foto.b : [];
    b.x = espX(fb[0]); b.y = espY(fb[1]); b.z = num(fb[2]); b.vx = -num(fb[3]); b.vy = -num(fb[4]);
    b.dueno = num(fb[5], -1) < 0 ? null : idx(fb[5]);
    b.tipo = ['tiro', 'pase'].includes(fb[6]) ? fb[6] : null;
    b.fuego = !!(num(fb[7]) & 1); b.meteoro = !!(num(fb[7]) & 2);
    b.efecto = PODERES[fb[8]] ? { poder: fb[8], t: num(fb[9]) } : null;
    const lista = (arr, i) => (Array.isArray(arr) ? arr[i] : null);
    [1, 0].forEach((deAnfitrion, eq) => {
        const d = lista(foto.d, deAnfitrion), s = lista(foto.s, deAnfitrion);
        if (Array.isArray(d)) Object.assign(p.defensa[eq], {
            poder: PODERES_DEFENSA[d[0]] ? d[0] : null, t: num(d[1]), enfriamiento: num(d[2]), autor: num(d[3], -1) < 0 ? null : idx(d[3]),
            x: espX(d[4]), y: espY(d[5]),
        });
        if (Array.isArray(s)) Object.assign(p.super[eq], {
            carga: num(s[0]), poder: SUPER[s[1]] ? s[1] : null, t: num(s[2]), autor: num(s[3], -1) < 0 ? null : idx(s[3]),
            x: espX(s[4]), y: espY(s[5]),
        });
    });
    return true;
}

/** Mezcla dos fotos ya aplicadas: mueve suave las posiciones entre la anterior y la nueva (`f` 0..1). */
export function interpolar(antes, despues, f) {
    const k = Math.max(0, Math.min(1, f));
    return antes + (despues - antes) * k;
}

/** Eventos que viajan del anfitrión al invitado (los demás, como los puntos, son solo del anfitrión). */
const TIPOS_EVENTO = new Set(['jugada', 'sonido', 'texto', 'polvo', 'gol', 'poder', 'poderDef', 'super', 'superListo', 'efecto', 'fin', 'vibrar', 'racha']);
const limpio = (t) => String(t ?? '').replace(/[<>&"'`]/g, '').slice(0, 60);

/**
 * Evento del anfitrión para el invitado: girado (posiciones, equipo, índice) y con los textos
 * limpios (llegan de otro teléfono y algunos se muestran como HTML). null si no se manda o no sirve.
 */
export function eventoParaInvitado(e, total = 12) {
    if (!e || !TIPOS_EVENTO.has(e.tipo)) return null;
    if (e.tipo === 'poder' && !PODERES[e.poder]) return null;
    if (e.tipo === 'poderDef' && !PODERES_DEFENSA[e.poder]) return null;
    if (e.tipo === 'super' && !SUPER[e.poder]) return null;
    const out = {};
    for (const [k, v] of Object.entries(e)) {
        if (typeof v === 'string') out[k] = limpio(v);
        else if (typeof v === 'number' || typeof v === 'boolean' || v === null) out[k] = v;
        else if (Array.isArray(v)) out[k] = v.map(x => (typeof x === 'number' ? x : 0)).slice(0, 4);
    }
    if (out.eq === 0 || out.eq === 1) out.eq = 1 - out.eq;
    if (Array.isArray(out.goles)) out.goles = [out.goles[1], out.goles[0]];
    for (const [kx, ky] of [['x', 'y'], ['x2', 'y2']]) {
        if (typeof out[kx] === 'number') out[kx] = espX(out[kx]);
        if (typeof out[ky] === 'number') out[ky] = espY(out[ky]);
    }
    if (typeof out.i === 'number') out.i = indiceEspejo(out.i, total);
    if (out.tipo === 'jugada') out.humano = out.eq === 0;
    if (out.tipo === 'sonido' && (out.nombre === 'gol' || out.nombre === 'golContra')) out.nombre = out.eq === 1 ? 'golContra' : out.nombre;
    return out;
}

/** Controles del invitado para el anfitrión: la cancha del invitado está girada, así que la dirección va al revés. */
export function entradaParaAnfitrion(e) {
    return {
        mx: -num(e.mx), my: -num(e.my), a: !!e.a, aSuelto: !!e.aSuelto, aSostenido: !!e.aSostenido,
        b: !!e.b, bSuelto: !!e.bSuelto, bSostenido: !!e.bSostenido, correr: !!e.correr, d: !!e.d,
    };
}

/**
 * Controles remotos (los del invitado en el teléfono del anfitrión): `recibir` junta lo que llega
 * (los toques no se pierden aunque lleguen dos mensajes en un cuadro) y `leer` funciona como los
 * controles normales.
 */
export function crearControlesRemotos() {
    let actual = { mx: 0, my: 0, aSostenido: false, bSostenido: false, correr: false };
    let toques = { a: false, aSuelto: false, b: false, bSuelto: false, d: false };
    return {
        recibir(e) {
            const v = entradaParaAnfitrion(e);
            actual = { mx: v.mx, my: v.my, aSostenido: v.aSostenido, bSostenido: v.bSostenido, correr: v.correr };
            for (const k of Object.keys(toques)) toques[k] = toques[k] || v[k];
        },
        leer() {
            const e = { ...actual, ...toques };
            toques = { a: false, aSuelto: false, b: false, bSuelto: false, d: false };
            return e;
        },
        reiniciar() { toques = { a: false, aSuelto: false, b: false, bSuelto: false, d: false }; },
        destruir() {},
        teclado() {},
    };
}

/** Datos mínimos de un jugador para armar el partido en el otro teléfono (con textos limpios). */
export function jugadorParaRed(j) {
    const s = {};
    for (const k of ['id', 'nombre', 'poder', 'poderDef', 'super']) s[k] = limpio(j[k]);
    for (const k of ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria', 'media']) s[k] = Math.max(1, Math.min(99, Math.round(num(j[k], 50))));
    return s;
}

/** Revisa un equipo que llegó por la red: 6 jugadores con estadísticas válidas, o null. */
export function equipoDeRed(lista) {
    if (!Array.isArray(lista) || lista.length !== 6) return null;
    return lista.map(j => ({ ...jugadorParaRed(j || {}), registros: {} }));
}
