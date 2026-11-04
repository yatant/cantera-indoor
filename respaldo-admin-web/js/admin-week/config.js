
export function obtenerIdSemana() {
    const ahora = new Date();
    const primeroDEnero = new Date(ahora.getFullYear(), 0, 1);
    const diasPasados = Math.floor((ahora - primeroDEnero) / (24 * 60 * 60 * 1000));
    const semana = Math.ceil((diasPasados + primeroDEnero.getDay() + 1) / 7);
    return `${ahora.getFullYear()}-W${semana}`;
}