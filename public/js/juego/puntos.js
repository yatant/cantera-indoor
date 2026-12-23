// Copa Cantera: tabla de puntos del participante y cálculo de la puntuación de cada partido y del
// torneo. Lógica pura (pruebas en scripts/juego.test.mjs).
//
// Ponderación: el gol es lo que más vale; lo que lo prepara (asistencia, tiro a puerta, pase que
// avanza) vale una fracción, y lo defensivo (intercepción, robo, parada) vale lo mismo que crear
// una ocasión. Las faltas restan y jugar limpio suma al final. Al terminar cada partido todo se
// multiplica por el nivel (×1 en el primero, ×2 contra las Leyendas).

/** Puntos por acción durante el partido. */
export const PUNTOS = {
    gol: 1000,
    asistencia: 400,           // pase que termina en gol (dentro de 6 s)
    tiroPuerta: 150,           // tiro que iba a portería y lo paró el portero
    tiroPoste: 80,             // pegó en el poste o el travesaño
    tiroFuerte: 60,            // extra a tiros a portería (o goles) con potencia alta
    tiroLejano: 80,            // extra a tiros a portería (o goles) desde más de 14 m
    pase: 25,                  // pase completo a un compañero
    paseAdelante: 25,          // extra si el pase avanzó más de 7 m hacia la portería rival
    paseLargo: 25,             // extra si el pase recorrió más de 16 m
    paseFiltrado: 50,          // extra si el pase pasó entre rivales y el compañero recibió solo
    paseHueco: 40,             // extra si el pase al hueco llegó a un compañero
    pared: 60,                 // pared (1-2): el que recibe la regresa de primera
    rachaPases: 150,           // cada 5 pases seguidos sin que la toque el rival («toque, toque»)
    paseCortado: -20,          // el rival interceptó el pase
    intercepcion: 120,         // cortar un pase del rival
    robo: 100,                 // quitar el balón con una entrada limpia
    parada: 200,               // atajada del portero propio
    despeje: 40,               // el portero sale y despeja un balón suelto en su área
    falta: -150,               // entrada sucia
    golCabeza: 150,            // extra al gol de cabeza (después de un centro)
    golVaselina: 150,          // extra al gol de vaselina (globo por encima del portero)
    golTiroLibre: 200,         // extra al gol directo de tiro libre
    golRecibido: -100,
    amarilla: -100,            // tarjeta amarilla
    roja: -300,                // segunda amarilla: expulsado 30 s
    penalGol: 250,             // tanda de penales
    penalParado: 300,
    penalFallado: -50,
};

/** Puntos al terminar cada partido (antes del multiplicador del nivel). */
export const FINAL = {
    victoria: 1500,
    victoriaPenales: 900,
    porGolDiferencia: 200,     // por cada gol de diferencia al ganar (máximo 5)
    porteriaCero: 500,
    juegoLimpio: [400, 150, 0], // con 0, 1 o 2+ faltas
    sinPerderBalon: 200,       // con 3 o más pases y ninguno cortado
    campeon: 5000,             // al ganar los 5 partidos (no se multiplica)
};

/** Textos para el resumen y para los avisos flotantes durante el juego. */
export const ETIQUETAS = {
    gol: 'Gol', asistencia: 'Asistencia', tiroPuerta: 'Tiro a puerta', tiroPoste: 'Al poste',
    tiroFuerte: 'Tiro potente', tiroLejano: 'Tiro de lejos', pase: 'Pase', paseAdelante: 'Pase adelante',
    paseLargo: 'Pase largo', paseFiltrado: 'Pase filtrado', paseHueco: 'Pase al hueco', pared: 'Pared', rachaPases: 'Racha de pases', paseCortado: 'Pase cortado',
    intercepcion: 'Intercepción', robo: 'Robo de balón', parada: 'Atajada', despeje: 'Despeje',
    falta: 'Falta', golRecibido: 'Gol recibido', golCabeza: 'Gol de cabeza', golVaselina: 'Gol de vaselina',
    golTiroLibre: 'Gol de tiro libre', amarilla: 'Tarjeta amarilla', roja: 'Tarjeta roja', penalGol: 'Penal anotado', penalParado: 'Penal atajado',
    penalFallado: 'Penal fallado', victoria: 'Victoria', victoriaPenales: 'Victoria en penales',
    golDiferencia: 'Diferencia de goles', porteriaCero: 'Portería en cero', juegoLimpio: 'Juego limpio',
    sinPerderBalon: 'Sin perder el balón', multiplicador: 'Bono de nivel', campeon: 'Campeón',
};

/** Multiplicador del nivel: ×1, ×1.25, ×1.5, ×1.75 y ×2. */
export const multiplicadorNivel = (nivel) => 1 + 0.25 * (Math.max(1, Math.min(5, nivel)) - 1);

/** Lleva la cuenta de acciones (cuántas veces) y puntos de un partido. */
export function nuevoMarcadorPuntos() {
    return { conteo: {}, puntos: 0 };
}

/** Suma una acción; regresa los puntos que dio (para el aviso flotante). */
export function anotar(marcador, accion, veces = 1) {
    const valor = PUNTOS[accion];
    if (valor === undefined) throw new Error(`Acción sin puntos: ${accion}`);
    marcador.conteo[accion] = (marcador.conteo[accion] || 0) + veces;
    marcador.puntos += valor * veces;
    return valor * veces;
}

/**
 * Puntuación final de un partido.
 * @param marcador  acciones del partido (nuevoMarcadorPuntos + anotar)
 * @param resultado { golesFavor, golesContra, ganoPenales }
 * @param nivel     1..5
 * @returns { lineas: [{clave, veces, puntos}], subtotal, multiplicador, total, gano }
 */
export function puntuarPartido(marcador, resultado, nivel) {
    const { golesFavor: gf, golesContra: gc, ganoPenales = false } = resultado;
    const c = marcador.conteo;
    const lineas = Object.keys(PUNTOS)
        .filter(k => c[k])
        .map(k => ({ clave: k, veces: c[k], puntos: PUNTOS[k] * c[k] }));

    const gano = gf > gc || (gf === gc && ganoPenales);
    if (gf > gc) {
        lineas.push({ clave: 'victoria', veces: 1, puntos: FINAL.victoria });
        const dif = Math.min(5, gf - gc);
        lineas.push({ clave: 'golDiferencia', veces: dif, puntos: dif * FINAL.porGolDiferencia });
    } else if (gano) {
        lineas.push({ clave: 'victoriaPenales', veces: 1, puntos: FINAL.victoriaPenales });
    }
    if (gc === 0) lineas.push({ clave: 'porteriaCero', veces: 1, puntos: FINAL.porteriaCero });
    const faltas = c.falta || 0;
    const limpio = FINAL.juegoLimpio[Math.min(faltas, 2)];
    if (limpio) lineas.push({ clave: 'juegoLimpio', veces: 1, puntos: limpio });
    if ((c.pase || 0) >= 3 && !c.paseCortado) lineas.push({ clave: 'sinPerderBalon', veces: 1, puntos: FINAL.sinPerderBalon });

    const subtotal = lineas.reduce((t, l) => t + l.puntos, 0);
    const multiplicador = multiplicadorNivel(nivel);
    // El bono de nivel solo multiplica lo positivo: perder no te hunde más en niveles altos.
    const total = Math.round(subtotal > 0 ? subtotal * multiplicador : subtotal);
    if (total !== subtotal) lineas.push({ clave: 'multiplicador', veces: multiplicador, puntos: total - subtotal });
    return { lineas, subtotal, multiplicador, total, gano };
}

/** Total del torneo: suma de partidos (nunca negativa) más el bono de campeón. */
export function totalTorneo(partidos, campeon) {
    const suma = partidos.reduce((t, p) => t + p.total, 0) + (campeon ? FINAL.campeon : 0);
    return Math.max(0, Math.round(suma));
}

/** Máximo que aceptan las reglas de Firestore (ver juego_puntuaciones en firestore.rules). */
export const PUNTOS_MAXIMOS = 500000;

/**
 * Tope de puntos según los goles anotados y los partidos ganados (el mismo que revisan las reglas
 * de Firestore): 5,000 por gol, 15,000 por partido jugado y el bono de campeón.
 */
export function puntosMaximos(goles, ganados, campeon) {
    return Math.min(PUNTOS_MAXIMOS, goles * 5000 + (ganados + 1) * 15000 + (campeon ? FINAL.campeon : 0));
}

/** Goles a favor de una lista de marcadores "gf-gc". */
export const golesDeMarcadores = (marcadores) => marcadores.reduce((t, m) => t + (Number(String(m).split('-')[0]) || 0), 0);

/** ¿La puntuación entra en el top 10? (lista ordenada de mayor a menor). */
export function entraEnTop(puntos, top, lugares = 10) {
    if (puntos <= 0) return false;
    if (top.length < lugares) return true;
    return puntos > top[lugares - 1].puntos;
}

/** Lugar (1..10) que ocuparía la puntuación, o null si no entra. */
export function lugarEnTop(puntos, top, lugares = 10) {
    if (!entraEnTop(puntos, top, lugares)) return null;
    return top.filter(t => t.puntos >= puntos).length + 1;
}

/** Limpia el nombre que escribe el participante para la tabla (1..16 caracteres). */
export function limpiarNombreJugador(texto) {
    return String(texto || '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
}
