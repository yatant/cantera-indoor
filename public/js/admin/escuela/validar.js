/**
 * Validación de los formularios de la escuelita, con el campo al que va cada error (para pintarlo junto a él).
 * Espejo en Android: data/Escuela.kt (validarAlumno, validarPago, validarCuota). Pruebas: scripts/escuela.test.mjs.
 * Cada función regresa null si todo está bien, o { campo, error }.
 */

/** [nombre] y [anio] (año de nacimiento, número) contra [anioActual]: hasta 25 años de edad. */
export function validarAlumno(nombre, anio, anioActual) {
    if (!String(nombre || '').trim()) return { campo: 'nombre', error: 'Escribe el nombre.' };
    if (!Number.isInteger(anio) || anio < anioActual - 25 || anio > anioActual)
        return { campo: 'anio', error: 'Escribe un año de nacimiento válido (por ejemplo 2016).' };
    return null;
}

/** [montoCent] del pago de un mes (null si no se pudo leer). */
export function validarPago(montoCent) {
    return !montoCent || montoCent <= 0 ? { campo: 'monto', error: 'Escribe el monto pagado.' } : null;
}

/** Cuota mensual en centavos (null si no se pudo leer) y día límite de pago (1 a 28). */
export function validarCuota(cuotaCent, dia) {
    if (cuotaCent == null || cuotaCent < 0) return { campo: 'monto', error: 'Escribe la cuota mensual.' };
    if (!Number.isInteger(dia) || dia < 1 || dia > 28) return { campo: 'dia', error: 'El día límite debe ser del 1 al 28.' };
    return null;
}
