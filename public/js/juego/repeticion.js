// Copa Cantera: repetición del gol. Guarda los últimos segundos del partido (posiciones y poses) y
// arma una "vista" que dibujo.js pinta igual que el partido. Lógica pura (pruebas en juego.test.mjs).

const CAMPOS = ['x', 'y', 'vx', 'vy', 'carrera', 'barrida', 'estirada', 'ladoEstirada', 'aturdido', 'celebra',
    'congelado', 'controlado', 'entrando', 'fuera', 'barrera', 'cabeza', 'energia', 'electrocutado'];

/** Foto de un instante del partido (solo lo que se dibuja). */
export function fotografia(partido) {
    const b = partido.balon;
    return {
        t: partido.tiempo,
        fase: partido.fase,
        j: partido.jugadores.map(j => {
            const f = { dir: { x: j.dir.x, y: j.dir.y } };
            for (const k of CAMPOS) f[k] = j[k];
            return f;
        }),
        b: {
            x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, fuego: b.fuego, dueno: b.dueno,
            efecto: b.efecto ? { poder: b.efecto.poder, t: b.efecto.t } : null,
        },
    };
}

/**
 * Graba fotos a `fps` cuadros por segundo de juego y guarda solo los últimos `segundos`.
 * `grabar(partido, dt)` se llama en cada cuadro con los segundos de juego que pasaron.
 */
export function crearGrabadora(segundos = 3.6, fps = 30) {
    const max = Math.ceil(segundos * fps);
    let fotos = [], acumulado = 0;
    return {
        grabar(partido, dt) {
            acumulado += dt;
            if (acumulado < 1 / fps && fotos.length) return;
            acumulado = 0;
            fotos.push(fotografia(partido));
            if (fotos.length > max) fotos.shift();
        },
        /** Copia de lo grabado (de la foto más vieja a la más nueva). */
        clip() { return fotos.slice(); },
        reiniciar() { fotos = []; acumulado = 0; },
        get fps() { return fps; },
    };
}

/** Índice de la foto donde entró el gol (la primera con fase 'gol'), o la última si no hay. */
export function indiceGol(fotos) {
    const i = fotos.findIndex(f => f.fase === 'gol');
    return i < 0 ? fotos.length - 1 : i;
}

/**
 * Velocidad de reproducción en la foto `i`: cámara lenta cerca del gol (desde `antes` fotos antes
 * hasta `despues` fotos después) y normal en lo demás.
 */
export function velocidadEn(i, gol, antes = 36, despues = 10) {
    return i >= gol - antes && i <= gol + despues ? 0.45 : 1;
}

/** Vista para dibujar: los datos fijos de cada jugador (nombre, uniforme, rol) con la pose de la foto. */
export function vistaDe(partido, foto) {
    return {
        jugadores: partido.jugadores.map((j, k) => ({ ...j, ...foto.j[k], tarjeta: null })),
        balon: { ...foto.b, efecto: foto.b.efecto ? { ...foto.b.efecto } : null },
        fase: foto.fase, cargaTiro: null, cargaPase: null, objetivoPase: null, controlado: null,
        autorGol: partido.autorGol, sprint: false, repeticion: true,
    };
}
