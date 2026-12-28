// Juego gacha: apariencia del avatar de la cuenta (Perfil y ajustes → pestaña Avatar).
// El usuario elige piel, expresión, pelo, peinado, cejas, ojos, nariz, cuerpo, estatura, botas y accesorios; lo
// que no elige sale de su uid (personaje3d.configDesdeId). Se guarda en `usuario.apariencia`, sube a
// la nube y va en el perfil público para que los demás lo vean igual en rankings, arena y club.
// Sin Three.js: lo importan también reglas.js y el Worker. Los nombres de peinados, cejas, narices,
// cuerpos y accesorios son los del modelo (personaje3d.js); scripts/apariencia.test.mjs lo revisa.

export const OPCIONES_APARIENCIA = Object.freeze({
    piel: ['#f3d2b3', '#e8b48c', '#d6996b', '#c9875a', '#a96e45', '#8a5634', '#6b4026'],
    pelo: ['#1b120c', '#3b2414', '#5a3a1e', '#8a5a2b', '#c99a55', '#e6c77a', '#6b6b6b', '#b91c1c', '#2563eb'],
    peinado: ['corto', 'copete', 'puntas', 'rizado', 'largo', 'despeinado', 'rapado', 'fleco', 'melena', 'afro', 'cresta', 'trenzas', 'rastas', 'chongo', 'coleta', 'hongo'],
    expresion: ['alegre', 'picara', 'campeon', 'seria', 'grito'],
    ceja: ['gruesa', 'arqueada', 'fina', 'enojada'],
    ojos: ['normal', 'grandes', 'chicos', 'almendrados'],
    iris: ['#5b3a1e', '#3a2412', '#69452b', '#2f5d3a', '#3b6aa0', '#7a5a2b'],
    nariz: ['normal', 'grande', 'respingada', 'ancha', 'aguilena'],
    cuerpo: ['delgado', 'atletico', 'robusto'],
    estatura: [0.94, 1, 1.06],
    botas: ['#111827', '#f8fafc', '#1d4ed8', '#16a34a', '#f59e0b', '#db2777'],   // valores guardados (los valida el Worker): no los cambies, usa colorBota
    accesorios: ['munequera', 'cinta', 'capitan', 'punos', 'lentes', 'diadema', 'aretes', 'gorra', 'barba', 'bigote', 'candado'],
});

/** Color con que se ve cada bota: el valor guardado es el de siempre, para no perder lo que ya eligieron. */
const BOTAS_VISIBLES = { '#f59e0b': '#facc15', '#db2777': '#dc2626' };
export const colorBota = (v) => BOTAS_VISIBLES[v] || v;

/** Textos de la pantalla (las opciones de color no llevan texto: se ve la muestra). */
export const NOMBRES_APARIENCIA = Object.freeze({
    piel: 'Piel', pelo: 'Color de pelo', peinado: 'Peinado', expresion: 'Expresión', ceja: 'Cejas', ojos: 'Ojos', iris: 'Color de ojos',
    nariz: 'Nariz', cuerpo: 'Cuerpo', estatura: 'Estatura', botas: 'Botas', accesorios: 'Accesorios',
});
export const ETIQUETAS_APARIENCIA = Object.freeze({
    corto: 'Corto', copete: 'Copete', puntas: 'Puntas', rizado: 'Rizado', largo: 'Largo', despeinado: 'Despeinado', rapado: 'Rapado',
    fleco: 'Fleco', melena: 'Melena', afro: 'Afro', cresta: 'Cresta', trenzas: 'Trenzas', rastas: 'Rastas', chongo: 'Chongo', coleta: 'Coleta', hongo: 'Hongo',
    alegre: 'Alegre', picara: 'Pícara', campeon: 'De campeón', seria: 'Seria', grito: 'Grito de gol',
    gruesa: 'Gruesas', arqueada: 'Arqueadas', fina: 'Finas', enojada: 'Enojadas',
    normal: 'Normal', grandes: 'Grandes', chicos: 'Chicos', almendrados: 'Almendrados',
    grande: 'Grande', respingada: 'Respingada', ancha: 'Ancha', aguilena: 'Aguileña',
    delgado: 'Delgado', atletico: 'Atlético', robusto: 'Robusto',
    0.94: 'Bajo', 1: 'Normal', 1.06: 'Alto',
    munequera: 'Muñequera', cinta: 'Cinta', capitan: 'Gafete de capitán', punos: 'Puños', lentes: 'Lentes', diadema: 'Diadema', aretes: 'Aretes', gorra: 'Gorra', barba: 'Barba', bigote: 'Bigote', candado: 'Candado',
});

/**
 * Solo las claves y valores permitidos (lo demás se tira): sirve para lo que llega de la nube o de otro
 * teléfono. Regresa null si no queda nada elegido.
 */
export function limpiarApariencia(a) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
    const r = {};
    for (const [k, lista] of Object.entries(OPCIONES_APARIENCIA)) {
        if (!(k in a)) continue;
        if (k === 'accesorios') {
            if (Array.isArray(a.accesorios)) r.accesorios = lista.filter(x => a.accesorios.includes(x));
        } else if (lista.includes(a[k])) r[k] = a[k];
    }
    return Object.keys(r).length ? r : null;
}

// Extras que no van juntos (ocupan el mismo lugar): al poner uno se quitan los otros de su grupo
const CHOCAN = [['cinta', 'diadema', 'gorra'], ['barba', 'bigote', 'candado'], ['munequera', 'punos']];
/** Pone o quita un accesorio; al ponerlo quita los que chocan con él. */
export function alternarAccesorio(lista, v) {
    if (lista.includes(v)) return lista.filter(x => x !== v);
    const fuera = CHOCAN.filter(g => g.includes(v)).flat();
    return [...lista.filter(x => !fuera.includes(x)), v];
}

/** Apariencia al azar (botón «Al azar»): `aleatorio` () → 0..1. */
export function aparienciaAlAzar(aleatorio = Math.random) {
    const r = {};
    for (const [k, lista] of Object.entries(OPCIONES_APARIENCIA)) {
        r[k] = k === 'accesorios' ? lista.filter(() => aleatorio() < 0.13).reduce(alternarAccesorio, []).sort((a, b) => lista.indexOf(a) - lista.indexOf(b)) : lista[Math.floor(aleatorio() * lista.length) % lista.length];
    }
    return r;
}

/** Clave corta y estable de una apariencia (para la caché de imágenes del avatar). */
export function claveApariencia(a) {
    const l = limpiarApariencia(a);
    if (!l) return '';
    return Object.keys(OPCIONES_APARIENCIA).filter(k => k in l).map(k => `${k}=${Array.isArray(l[k]) ? l[k].join('+') : l[k]}`).join(';');
}
