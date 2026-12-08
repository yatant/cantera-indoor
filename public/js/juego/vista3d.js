// Copa Cantera: lógica pura de la vista 3D (sin Three.js, para poder probarla en Node).
// Pasa de metros de la cancha a coordenadas del mundo 3D, calcula la pose de cada jugador y a
// dónde va la cámara. dibujo3d.js solo pinta con esto. Pruebas en scripts/juego.test.mjs.
//
// Mundo 3D: X a lo largo de la pantalla (a la derecha ataca el participante), Y hacia arriba y Z
// hacia la cámara (la pared lejana queda en Z negativa). Igual que la vista clásica: la cancha se
// ve de lado y la cámara sigue al balón.
import { ANCHO, LARGO, ARCO, ALTO_ARCO } from './cancha.js';
import { GUANTE, defensaActiva } from './poderes.js';
import { ESCALA_COLOSO, ESCALA_BARRIDA } from './superpoderes.js';
import { festejoDe, poseFestejo } from './festejos.js';

/** Vista del partido: 'tresd' (por defecto) o 'clasica' (la de siempre, en 2D). */
export const OPCIONES_VISTA = ['tresd', 'clasica'];
export const NOMBRES_VISTA = { tresd: '3D', clasica: 'clásica (2D)' };

/** Vista que se usa: la 3D solo si el teléfono la soporta y la librería cargó. */
export function vistaQueSeUsa(config, soporta) {
    return config === 'tresd' && soporta ? 'tresd' : 'clasica';
}

/** Punto de la cancha (x lateral, y a lo largo, z altura; en metros) → [X, Y, Z] del mundo 3D. */
export function aMundo(x, y, z = 0) {
    return [LARGO / 2 - y, z, x - ANCHO / 2];
}

/**
 * Giro sobre el eje vertical para que el modelo (que mira hacia +Z) mire en la dirección `dir`
 * de la cancha. Sin dirección mira hacia donde ataca su equipo.
 */
export function rumbo(dir, eq = 0) {
    const dx = dir?.x || 0, dy = dir?.y || 0;
    if (!dx && !dy) return eq === 0 ? Math.PI / 2 : -Math.PI / 2;
    return Math.atan2(-dy, dx);
}

/**
 * Pose de un jugador para la vista 3D (espejo de la de dibujo.js):
 * - yaw: hacia dónde mira; inclina: hacia adelante (+) o atrás (−); ladeo: de lado (estirada).
 * - alzado: metros sobre el piso; escala: tamaño (guante, coloso, barrida gigante); escalaY: agachado.
 * - piernas: 'correr' | 'juntas' | 'barrida' | 'rodillas'; brazos: 'normal' | 'arriba' | 'adelante' | 'abiertos'.
 * - fase y corre: ciclo de la carrera (rad) y qué tan rápido va (0 a 1); cara: 'normal' | 'feliz' | 'grito' | 'mareado'.
 */
export function poseJugador(j, partido, reloj = 0, tGol = 0, enBanca = false) {
    const sp = partido.super?.[j.eq];
    const conS = !enBanca && sp && sp.t > 0 && sp.autor === j.i ? sp.poder : null;
    const guante = !enBanca && j.rol === 'portero' && defensaActiva(partido.defensa?.[j.eq], 'guante');
    // `s.tamano`: portero gigante de los jefes de la historia (×2)
    const escala = (guante ? GUANTE.escala : 1) * (conS === 'coloso' ? ESCALA_COLOSO : j.barridaGigante ? ESCALA_BARRIDA : 1) * (j.s?.tamano || 1);
    const rapidez = enBanca ? 0 : Math.hypot(j.vx || 0, j.vy || 0);
    const corre = Math.min(1, rapidez / 6);
    let yaw = conS === 'tornado' ? reloj * 34 : rumbo(j.dir, j.eq);
    const p = {
        yaw, inclina: corre * 0.18, ladeo: 0, alzado: 0, escala, escalaY: 1,
        piernas: 'correr', brazos: 'normal', fase: (j.carrera || 0) * 2.3, corre, cara: 'normal',
    };
    if (enBanca) { p.piernas = 'juntas'; p.inclina = 0; p.corre = 0; return p; }
    if (j.barrida > 0) {
        p.piernas = 'barrida'; p.inclina = -1.2; p.alzado = 0.18; p.cara = 'grito';
    } else if (j.estirada > 0) {
        // Se avienta hacia el lado del tiro (x de la cancha = Z del mundo), sin importar a dónde mira
        const lado = j.ladoEstirada >= 0 ? 1 : -1;
        p.ladeo = lado * 1.35 * (Math.sign(Math.sin(yaw)) || 1);
        p.alzado = 0.55; p.brazos = 'arriba'; p.piernas = 'juntas'; p.inclina = 0; p.cara = 'grito';
    } else if (j.cabeza > 0) {
        p.alzado = Math.max(0, Math.sin(j.cabeza / 0.35 * Math.PI)) * 0.55; p.inclina = 0.3; p.piernas = 'juntas'; p.cara = 'grito';
    } else if (j.aturdido > 0.45 && !j.congelado) {
        p.inclina = -1.45; p.alzado = 0.12; p.piernas = 'juntas'; p.corre = 0; p.cara = 'mareado';
    } else if (j.celebra > 0 && partido.fase === 'gol') {
        p.brazos = 'arriba'; p.cara = 'feliz';
        if (j.i === partido.autorGol) {
            const f = poseFestejo(festejoDe(j.s?.id ?? j.nombre), Math.max(0, reloj - tGol), rapidez > 1);
            const tipo = festejoDe(j.s?.id ?? j.nombre);
            p.inclina = -f.giro; p.alzado = f.alzado; p.escalaY = f.escalaY;
            p.brazos = tipo === 'avion' ? 'abiertos' : f.brazos ? 'arriba' : 'normal';
            if (tipo === 'avion') { p.ladeo = f.giro; p.inclina = 0.25; }
            if (f.piesQuietos) { p.piernas = 'rodillas'; p.escalaY = 1; }
            if (f.cambiaLado) p.yaw += Math.PI;
            if (!f.brazos && tipo !== 'avion') p.piernas = 'juntas';
        }
    } else if (j.barrera) { p.brazos = 'adelante'; p.piernas = 'juntas'; p.inclina = 0; }
    else if (j.entrando > 0) p.inclina = 0.35;
    if (j.congelado > 0) { p.corre = 0; p.inclina = 0; }
    return p;
}

/**
 * Ángulos de las extremidades (rad) a partir de la pose: muslo y rodilla de cada pierna, hombro y
 * codo de cada brazo, y el rebote del cuerpo al correr. Positivo = hacia adelante.
 */
export function extremidades(p) {
    const s = Math.sin(p.fase), c = Math.cos(p.fase);
    const r = { musloI: 0, musloD: 0, rodillaI: 0, rodillaD: 0, hombroI: 0, hombroD: 0, abreI: 0.08, abreD: 0.08, codoI: 0.25, codoD: 0.25, rebote: 0 };
    if (p.piernas === 'correr' && p.corre > 0.05) {
        const a = 0.9 * p.corre;
        r.musloI = s * a; r.musloD = -s * a;
        r.rodillaI = -Math.max(0, -c) * 1.3 * p.corre - 0.1; r.rodillaD = -Math.max(0, c) * 1.3 * p.corre - 0.1;
        r.hombroI = -s * a * 0.9; r.hombroD = s * a * 0.9;
        r.codoI = 0.3 + 0.9 * p.corre; r.codoD = 0.3 + 0.9 * p.corre;
        r.rebote = Math.abs(s) * 0.07 * p.corre;
    } else if (p.piernas === 'barrida') {
        r.musloI = 1.45; r.rodillaI = 0; r.musloD = 0.9; r.rodillaD = -0.9;
    } else if (p.piernas === 'rodillas') {
        r.musloI = 0.15; r.musloD = 0.15; r.rodillaI = -1.55; r.rodillaD = -1.55;
    }
    if (p.brazos === 'arriba') { r.hombroI = r.hombroD = Math.PI * 0.92; r.abreI = r.abreD = 0.35; r.codoI = r.codoD = 0.1; }
    else if (p.brazos === 'adelante') { r.hombroI = r.hombroD = 1.2; r.abreI = r.abreD = -0.2; r.codoI = r.codoD = 0.9; }
    else if (p.brazos === 'abiertos') { r.hombroI = r.hombroD = 0; r.abreI = r.abreD = 1.45; r.codoI = r.codoD = 0; }
    else if (p.piernas === 'barrida') { r.hombroI = -0.6; r.hombroD = 0.4; r.abreI = r.abreD = 0.6; }
    return r;
}

/** Distancia de la cámara (m) con zoom 1: más zoom, más cerca. */
export const DISTANCIA_CAMARA = 25;

/**
 * A dónde mira la cámara (X, Z del mundo) y qué tan lejos está: sigue al balón (o al que anotó en
 * el festejo) adelantándose un poco a su velocidad, sin mostrar de más afuera de la cancha.
 * `aspecto` = ancho/alto de la pantalla (en pantallas angostas se aleja para que quepa) y `fov` =
 * campo de visión vertical de la cámara (grados).
 */
export function metaCamara(partido, zoom = 1, aspecto = 16 / 9, fov = 30) {
    const autor = partido.fase === 'gol' && partido.autorGol !== null && partido.autorGol !== undefined
        ? partido.jugadores[partido.autorGol] : null;
    const b = autor ? { x: autor.x, y: autor.y, vx: 0, vy: 0 } : partido.balon;
    const [bx, , bz] = aMundo(b.x, b.y + (b.vy ? b.vy * 0.12 : 0));
    const ajuste = Math.max(1, 1.6 / Math.max(0.5, aspecto));
    const distancia = DISTANCIA_CAMARA * ajuste / Math.max(0.3, zoom);
    // Media pantalla a lo largo, en metros: con eso se limita para no mostrar de más afuera
    const mitad = distancia * Math.tan(fov * Math.PI / 360) * aspecto;
    const tope = Math.max(0, LARGO / 2 + 3 - mitad);
    return { x: Math.max(-tope, Math.min(tope, bx)), z: bz * 0.45, distancia };
}

/**
 * Cámara fija que muestra la cancha completa (partido por turnos del gacha): mira al centro y se
 * aleja lo necesario para que quepan el largo (con las porterías) y el ancho inclinado `elevacion`.
 */
export function camaraCompleta(aspecto = 16 / 9, fov = 30, elevacion = 0.5) {
    const t = Math.tan(fov * Math.PI / 360);
    const porLargo = (LARGO / 2 + 2.5) / (t * Math.max(0.3, aspecto));
    const porAncho = (ANCHO * Math.sin(elevacion) + 4) / (2 * t * 0.62);
    return { x: 0, z: 0, distancia: Math.max(porLargo, porAncho) };
}

/** Escala de pixeles por metro aproximada a la distancia `d` con un campo de visión vertical `fov` (grados). */
export function pixelesPorMetro(altoPantalla, d, fov) {
    return altoPantalla / (2 * Math.max(0.01, d) * Math.tan(fov * Math.PI / 360));
}

// ---------------------------------------------------------------- Penales en 3D
// La tanda se ve desde atrás del tirador hacia la portería de la derecha (y = 0 de la cancha).
// En la portería: gx de -1 a 1 entre postes (a la derecha en pantalla = +Z del mundo) y gy de 0
// (piso) a 1 (travesaño), igual que penales.js.

/** Distancia del punto penal a la línea de gol (m), la misma que pinta la cancha. */
export const DISTANCIA_PENAL = 5;
/** X del mundo de la línea de gol donde se tiran los penales. */
export const X_GOL = LARGO / 2;

/** Punto de la portería (gx, gy) → [X, Y, Z] del mundo. */
export function golAMundo(gx, gy) {
    return [X_GOL, gy * ALTO_ARCO, gx * ARCO / 2];
}

/** Punto del mundo sobre la línea de gol → coordenadas de la portería (para apuntar tocando). */
export function mundoAGol(Y, Z) {
    return { x: Z / (ARCO / 2), y: Y / ALTO_ARCO };
}

/**
 * Dónde va el balón del penal a los `t` segundos del tiro: del punto penal al punto final de la
 * portería con un poco de curva hacia arriba; después, según el resultado, se mete a la red, sale
 * rebotado del portero o se va por fuera. `tiro` = { hasta: {x, y}, dura, resultado }.
 */
export function balonPenal(tiro, t) {
    const R = 0.22;
    const inicio = [X_GOL - DISTANCIA_PENAL, R, 0];
    if (!tiro) return inicio;
    const f = Math.min(1, t / tiro.dura);
    const [gX, gY, gZ] = golAMundo(tiro.hasta.x, Math.max(0, tiro.hasta.y));
    const fin = [gX, Math.max(R, gY), gZ];
    if (f < 1) {
        return [inicio[0] + (fin[0] - inicio[0]) * f, inicio[1] + (fin[1] - inicio[1]) * f + Math.sin(f * Math.PI) * 0.5, inicio[2] + (fin[2] - inicio[2]) * f];
    }
    const e = t - tiro.dura;
    const caida = (y0, v) => Math.max(R, y0 + v * e - 4.9 * e * e);
    if (tiro.resultado === 'gol') return [Math.min(X_GOL + 1.4, fin[0] + e * 7), caida(fin[1], 0), fin[2]];
    if (tiro.resultado === 'atajado') {
        const lado = Math.sign(tiro.hasta.x) || 1;
        return [fin[0] - e * 5, Math.max(R, fin[1] + 2.2 * e - 4.9 * e * e + Math.abs(Math.sin(e * 6)) * 0.3 * Math.max(0, 1 - e)), fin[2] + lado * e * 3];
    }
    return [fin[0] + e * 14, fin[1] + e * 3, fin[2] * (1 + e * 2)];
}

/**
 * Pose del portero en el penal (mira hacia el tirador, −X): se lanza hacia `lanzamiento` (−1 a 1)
 * según el avance del tiro (0 a 1). Regresa la pose para modelos3d.posar y su lugar en Z.
 */
export function porteroPenal(lanzamiento, avance) {
    const t = Math.min(1, avance * 1.4);
    const lejos = Math.abs(lanzamiento) > 0.3;
    const lado = Math.sign(lanzamiento);
    return {
        z: lanzamiento * 0.78 * (ARCO / 2) * t,
        pose: {
            yaw: -Math.PI / 2, inclina: 0, ladeo: lejos ? -lado * 1.35 * t : 0,
            alzado: Math.sin(t * Math.PI) * (lejos ? 0.6 : 0.25), escala: 1, escalaY: 1,
            piernas: lejos ? 'juntas' : 'correr', brazos: t > 0.2 ? 'arriba' : 'adelante', fase: 0, corre: 0,
            cara: t > 0.2 ? 'grito' : 'normal',
        },
    };
}
