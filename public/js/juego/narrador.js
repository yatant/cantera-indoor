// Copa Cantera: narrador. Convierte los avisos del motor (eventos 'jugada' y 'gol') en frases cortas
// con los nombres reales de los jugadores. Lógica pura (pruebas en scripts/juego.test.mjs); la
// pantalla (partida.js) las muestra como subtítulo y, si el participante quiere, las lee en voz alta.

/** "Juan Pérez López" → "Juan P." */
export function nombreCorto(nombre) {
    const partes = String(nombre || '').trim().split(/\s+/).filter(Boolean);
    if (partes.length < 2) return partes[0] || '';
    return `${partes[0]} ${partes[1][0]}.`;
}

const FRASES = {
    gol: ['¡Gooool de {n}!', '¡Golazo de {n}!', '¡La manda a guardar {n}!', '¡{n} no perdona!', '¡Adentro! Anota {n}'],
    golRival: ['Gol de {n}. Hay que reaccionar', 'Anota {n} para el rival', 'No pudimos evitarlo: gol de {n}'],
    autogol: ['¡Autogol! Qué mala suerte', '¡En propia puerta!'],
    cabeza: ['¡De cabeza, {n}! ¡Qué remate!', '¡Testarazo de {n}!'],
    vaselina: ['¡Vaselina de {n}! Por encima del portero', '¡Qué globito de {n}!'],
    libre: ['¡Tiro libre perfecto de {n}!', '¡La clava de tiro libre {n}!'],
    lejos: ['¡Desde lejos, {n}! ¡Qué disparo!', '¡Bombazo de larga distancia de {n}!'],
    fuego: ['¡Tiro de fuego de {n}! ¡Imparable!'],
    chanfle: ['¡Con chanfle, {n}! Se cerró al ángulo'],
    rayo: ['¡Rayo de {n}! El portero ni la vio'],
    fantasma: ['¡Tiro fantasma de {n}! Desapareció el balón'],
    canon: ['¡Cañonazo de {n}! Casi rompe la red'],
    hielo: ['¡Congelador de {n}! Dejó a todos helados'],
    gigante: ['¡Balón gigante de {n}! No cabía el portero', '¡{n} la mandó tamaño XXL!'],
    electrocutado: ['¡Zas! {n} quedó electrocutado', '¡{n} recibió una descarga! No se puede mover', '¡Rayo! {n} se queda temblando'],
    congelado: ['¡{n} se quedó congelado!', '¡Hielo! {n} no se mueve'],
    aplastado: ['¡El balón gigante aplastó a {n}!', '¡{n} salió volando!'],
    atajada: ['¡Qué atajada de {n}!', '¡Lo salva {n}!', '¡Manos de seda, {n}!', '¡Paradón de {n}!'],
    poste: ['¡Al poste! Casi {n}', '¡Uy! El poste le dice que no a {n}', '¡Pegó en el palo!'],
    robo: ['Recupera {n}', 'Buen quite de {n}', '{n} se la roba'],
    intercepcion: ['Corta el pase {n}', 'Bien leído por {n}'],
    falta: ['Falta de {n}', 'El árbitro marca falta de {n}'],
    amarilla: ['Amarilla para {n}', 'Tarjeta amarilla a {n}: cuidado'],
    roja: ['¡Roja! {n} se va 30 segundos a la banca', '¡Expulsado {n}! Se quedan con uno menos'],
    tiroLibre: ['Tiro libre. Se prepara {n}', 'Falta peligrosa: cobra {n}'],
    paseHueco: ['¡Qué pase al hueco de {n}!', '{n} la mete al espacio'],
    centro: ['Centro de {n}…', '{n} manda el centro'],
    cabezazo: ['¡Remate de cabeza de {n}!'],
    despejeCabeza: ['Despeja de cabeza {n}'],
    barrera: ['¡Pega en la barrera!', 'La barrera hace su trabajo'],
    bloqueo: ['¡Bloqueado por {n}!', '{n} se tira y tapa el disparo'],
    endurece: ['¡El rival se pone serio!', '¡El rival despierta! Ahora juega más rápido', 'Van perdiendo feo: el rival aprieta'],
    oro: ['¡Gol de oro! El que anote gana'],
    regresa: ['Regresa {n} a la cancha'],
    def_guante: ['¡Guante gigante! El portero ahora tapa todo', '¡{n} le da superpoderes al portero!'],
    def_iman: ['¡Imán de {n}! El balón se le pega', '¡{n} jala el balón como imán!'],
    def_viento: ['¡Ventarrón de {n}! Los rivales salen volando', '¡Qué ráfaga de {n}!'],
    def_lodo: ['¡{n} llenó la cancha de lodo!', '¡Lodazal! Ahí nadie corre'],
    def_lento: ['¡Cámara lenta! Los rivales no avanzan', '¡{n} congeló el tiempo… casi!'],
    meteoro: ['¡Meteoro de {n}! Cayó del cielo a la red', '¡{n} la bajó del espacio!'],
    muro: ['¡La muralla rechaza el disparo!', '¡Choca contra el muro!'],
    racha: ['¡Toque, toque! {k} pases seguidos', '¡Olé! Ya van {k} pases sin que la toquen', '¡Qué manera de tocarla! {k} pases'],
    ultimos: ['¡Últimos segundos! Todo o nada', '¡Se acaba el partido!', '¡Quedan segundos! Hay que apurarse'],
    super_barrida: ['¡Barrida gigante de {n}! Se llevó a todos', '¡{n} barre con todo!'],
    super_turbo: ['¡Turbo de {n}! Nadie lo alcanza', '¡{n} prende el turbo!'],
    super_tornado: ['¡Tornado de {n}! Los rivales salen volando', '¡{n} se vuelve un remolino!'],
    super_teletransporte: ['¡{n} se teletransportó!', '¡Desapareció {n}… y apareció ahí!'],
    super_muralla: ['¡{n} levanta una muralla frente a su portería!', '¡Muralla! Por ahí no pasa nada'],
    super_terremoto: ['¡Terremoto de {n}! Todos al piso', '¡Tiembla la cancha con {n}!'],
    super_meteoro: ['¡{n} llama a un meteoro!', '¡Cuidado arriba! Meteoro de {n}'],
    super_humo: ['¡Bomba de humo de {n}! Nadie ve nada', '¡{n} desaparece entre el humo!'],
    super_escudo: ['¡Escudo de {n}! No hay quien se la quite', '¡{n} se blinda!'],
    super_coloso: ['¡{n} se hizo gigante!', '¡Coloso! {n} mide el doble'],
};

/** Qué tanto importa cada jugada: más prioridad interrumpe a la frase anterior. */
export const PRIORIDAD = {
    gol: 3, roja: 2, endurece: 2, oro: 2, electrocutado: 2, congelado: 2, aplastado: 1, atajada: 1, poste: 1, tiroLibre: 1, amarilla: 1, cabezazo: 1,
    vaselina: 1, paseHueco: 1, barrera: 1, regresa: 1,
    def_guante: 2, def_iman: 2, def_viento: 2, def_lodo: 2, def_lento: 2, muro: 1, racha: 1, ultimos: 2,
    super_barrida: 2, super_turbo: 2, super_tornado: 2, super_teletransporte: 2, super_muralla: 2,
    super_terremoto: 2, super_meteoro: 2, super_humo: 2, super_escudo: 2, super_coloso: 2,
};

/** Jugadas comunes que solo se narran a veces (para no saturar). */
const A_VECES = { robo: 0.35, intercepcion: 0.25, falta: 0.6, bloqueo: 0.6, centro: 0.7, despejeCabeza: 0.6 };

const elegir = (lista, rnd) => lista[Math.floor(rnd() * lista.length) % lista.length];

/**
 * Frase para un evento del motor, o null si no se narra.
 * @returns {{ texto: string, prioridad: number, clave: string } | null}
 */
export function narrar(evento, rnd = Math.random) {
    if (!evento) return null;
    let clave, nombre = evento.nombre;
    if (evento.tipo === 'gol') {
        nombre = evento.autor;
        if (evento.autogol) clave = 'autogol';
        else if (evento.forma && FRASES[evento.forma]) clave = evento.forma;
        else clave = evento.eq === 0 ? 'gol' : 'golRival';
        const texto = elegir(FRASES[clave], rnd).replace('{n}', nombreCorto(nombre) || 'el delantero');
        return { texto, prioridad: PRIORIDAD.gol, clave: 'gol' };
    }
    if (evento.tipo !== 'jugada') return null;
    clave = evento.clave;
    const frases = clave === 'vaselina' ? ['¡Intenta la vaselina {n}!'] : FRASES[clave];
    if (!frases) return null;
    if (A_VECES[clave] !== undefined && rnd() >= A_VECES[clave]) return null;
    const texto = elegir(frases, rnd).replace('{n}', nombreCorto(nombre) || 'el jugador').replace('{k}', String(evento.n ?? ''));
    return { texto, prioridad: PRIORIDAD[clave] || 0, clave };
}

/** ¿La frase nueva entra ya? Si es más importante, o si la anterior lleva al menos `pausa` segundos. */
export function puedeHablar(nueva, actual, segundosDesdeActual, pausa = 1.8) {
    if (!nueva) return false;
    if (!actual) return true;
    return nueva.prioridad > actual.prioridad || segundosDesdeActual >= pausa;
}
