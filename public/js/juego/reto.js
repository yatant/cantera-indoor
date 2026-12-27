// Copa Cantera: número del día, para lo que cambia a diario (misiones de los minijuegos). Prueba en juego.test.mjs.

/** Día como número AAAAMMDD en hora UTC. */
export function diaReto(fecha = new Date()) {
    return fecha.getUTCFullYear() * 10000 + (fecha.getUTCMonth() + 1) * 100 + fecha.getUTCDate();
}
