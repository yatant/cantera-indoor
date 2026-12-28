// Juego gacha: los partidos por turnos (turnos.js) se juegan de fútbol o de béisbol (reto diario, caja de bateo). Las
// reglas y los números son los mismos; aquí están los nombres de cada deporte y los textos de lo que va pasando.
// Béisbol: posesión = entrada, pase = hit (el que batea se embasa y sigue otro), tiro = batazo, gol = carreras,
// pase cortado o tiro atajado = out (se acaba tu turno al bat), portero = jardinero central.

export const DEPORTES = {
    futbol: {
        id: 'futbol', turno: 'Posesión', extra: (r) => `Prórroga ${r}`, pase: 'Pase', tiro: 'Tiro', tituloPase: 'Elige a quién pasarle', tituloTiro: 'Tirar a portería',
        defensas: null, planes: null, seCorta: 'se le gana con',
        racha: (n, max) => `${n}/${max} pases`,
        inicio: '¡A jugar!<small>Por turnos: cada equipo en su mitad</small>', ataca: (n) => `${n} tiene el balón: pase, tiro o jugada`,
        cambio: (mio, contra) => (mio ? (contra ? '¡Contragolpe!' : 'Tu turno') : 'Turno rival'),
        extraAviso: (r) => `Prórroga<small>ronda ${r}: cada tiro pega más fuerte</small>`,
    },
    beisbol: {
        id: 'beisbol', turno: 'Entrada', extra: (r) => `Extra ${r}`, pase: 'Hit', tiro: 'Batazo', tituloPase: 'Embásate y elige quién batea después', tituloTiro: 'Con todo: hit productor o jonrón',
        defensas: {
            presion: { nombre: 'Cuadro', icono: 'fa-person-running', detalle: 'Cuadro adentro: más outs a los hits' },
            bloque: { nombre: 'Línea', icono: 'fa-shield-halved', detalle: 'Guardan la línea: atrapan más batazos fuertes' },
            portero: { nombre: 'Jardín', icono: 'fa-mitten', detalle: 'El jardinero central atrapa más' },
        },
        planes: {
            toque: { nombre: 'Quiere embasarse', icono: 'fa-person-running' },
            directo: { nombre: 'Busca el batazo', icono: 'fa-baseball-bat-ball' },
            jugada: { nombre: 'Prepara jugada', icono: 'fa-bolt' },
        },
        racha: (n) => (n ? `${n} en base` : 'bases vacías'),
        inicio: '¡Playball!<small>7 entradas: gana quien haga más carreras</small>', ataca: (n) => `${n} al bat: hit para embasarte o batazo para anotar`,
        cambio: (mio, contra) => (mio ? (contra ? '¡Base por bolas!' : '¡Al bat!') : 'Batea el rival'),
        extraAviso: (r) => `Entrada extra<small>número ${r}: cada batazo pega más fuerte</small>`,
    },
};
export const deporteDe = (id) => DEPORTES[id] || DEPORTES.futbol;
/** Nombre de las jugadas 1, 2 y 3 en béisbol (en fútbol dependen del estilo del jugador). */
export const JUGADAS_BEISBOL = ['Bate y corre', 'Swing largo', 'Va por el jonrón'];

/** Renglones del resultado que en béisbol se llaman de otra forma (los demás, igual que puntos.js → ETIQUETAS). */
export const ETIQUETAS_BEISBOL = {
    gol: 'Carrera', asistencia: 'Hit que trajo carrera', tiroPuerta: 'Batazo profundo', pase: 'Hit', paseCortado: 'Out en las bases', intercepcion: 'Out a un hit',
    robo: 'Línea atrapada', parada: 'Batazo atrapado', golRecibido: 'Carrera recibida', golDiferencia: 'Diferencia de carreras', porteriaCero: 'Blanqueada', sinPerderBalon: 'Sin outs en las bases',
};

/** «1 carrera», «3 carreras». */
export const carreras = (n) => `${n} ${n === 1 ? 'carrera' : 'carreras'}`;

/** Lo que dice el narrador de un evento de turnos.js en béisbol. `n(eq, i)` = nombre del jugador. */
export function narrarBeisbol(e, n) {
    if (e.tipo === 'jugada') return `${n(e.eq, e.de)} avisa: ${e.nombre}`;
    if (e.tipo === 'pase') return e.resultado === 'cortado' ? `¡Out! ${n(1 - e.eq, e.por)} saca a ${n(e.eq, e.de)}` : `Hit de ${n(e.eq, e.de)}. Al bat, ${n(e.eq, e.a)}`;
    if (e.tipo !== 'tiro') return '';
    const quien = n(e.eq, e.de);
    if (e.resultado === 'gol') return e.jonron ? `¡Jonrón de ${quien}! ${carreras(e.carreras)}` : `¡Hit productor de ${quien}! ${carreras(e.carreras)}`;
    if (e.resultado === 'atajada') return `Batazo de ${quien}… ¡lo atrapa ${n(1 - e.eq, 0)}!`;
    if (e.resultado === 'bloqueado') return `¡Línea de ${quien} atrapada por ${n(1 - e.eq, e.por)}!`;
    return `Batazo de ${quien}… ¡elevado de foul y out!`;
}

// ---------------------------------------------------------------- El campo (metros; home en 0,0 y el jardín hacia −y)

export const DIAMANTE = Object.freeze({ home: { x: 0, y: 0 }, bases: [{ x: 9, y: -9 }, { x: 0, y: -18 }, { x: -9, y: -9 }], loma: { x: 0, y: -9.2 }, barda: 33 });
/** Lugar de cada uno a la defensiva: jardinero central, pitcher, primera, parador en corto, tercera y catcher. */
const DEFENSA = [{ x: 0, y: -25 }, { x: 0, y: -9.2 }, { x: 7.6, y: -11.2 }, { x: -4.6, y: -16 }, { x: -7.6, y: -11.2 }, { x: 0, y: 1.7 }];
export const PITCHER = 1;

/**
 * Dónde se para el jugador `i` del equipo `eq` con lo que se ve en pantalla: `f` = { eq (al bat), portador, corredores,
 * defensa, central (−1, 0 o 1: hacia dónde se carga el jardinero) }.
 */
export function lugarBeisbol(f, eq, i) {
    if (eq !== f.eq) {
        const d = DEFENSA[i] || { x: 5, y: -19 };
        if (i === 0) return { x: (f.central || 0) * 8.5, y: d.y };
        const cuadro = i !== PITCHER && i !== 5;
        return { x: d.x, y: d.y + (cuadro ? { presion: 2.2, bloque: -2 }[f.defensa] || 0 : 0) };
    }
    if (i === f.portador) return { x: -1.3, y: 0.15 };
    const k = f.corredores.indexOf(i);
    if (k >= 0) { const b = DIAMANTE.bases[Math.min(2, f.corredores.length - 1 - k)]; return { x: b.x, y: b.y }; }
    return { x: (eq === 0 ? -1 : 1) * (8.5 + (i % 3) * 1.4), y: 0.6 - Math.floor(i / 3) * 1.7 };   // la banca
}

/** A dónde va la pelota según lo que pasó (y qué tan alto y cuántos segundos tarda). `lado` = −1 izquierda, 0 centro, 1 derecha. */
export function vueloBeisbol(e, lado = 0) {
    if (e.tipo === 'pase') { const x = [-6.5, 6.5, -2.5, 3][(e.a + e.de) % 4]; return { x, y: -20, z: 0.15, arco: 1.6, seg: 0.75 }; }
    if (e.resultado === 'gol') return e.jonron ? { x: lado * 17, y: -40 + Math.abs(lado) * 5, z: 3.5, arco: 13, seg: 1.7 } : { x: lado * 13 || 4.5, y: -28.5 + Math.abs(lado) * 4, z: 0.15, arco: 3.4, seg: 1.1 };
    if (e.resultado === 'atajada') return { x: lado * 8.5, y: -25, z: 1.6, arco: 7, seg: 1.25 };
    return { x: (lado || 1) * 15, y: -1, z: 0.15, arco: 9, seg: 1.2 };   // foul
}
