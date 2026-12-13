// Panel web: cuándo volver a leer el perfil (`usuarios/{uid}`) si Firestore corta la escucha.
// Sin imports para poder probarlo en Node (scripts/sesion.test.mjs). Igual que data/ReintentoPerfil.kt en la app.
//
// Las reglas siempre dejan leer el propio perfil, pero un rechazo pasajero (el token de sesión se renueva
// justo cuando la conexión se reabre, p. ej. al despertar la compu) corta la escucha para siempre. Antes de
// mostrar «Sin acceso» se renueva el token y se vuelve a escuchar unas veces.

/** Veces que se vuelve a intentar seguidas antes de dar el error por bueno. */
export const REINTENTOS_PERFIL = 2;

/** Errores que pueden ser pasajeros y valen otro intento. */
const PASAJEROS = ['permission-denied', 'unauthenticated', 'unavailable'];

/** ¿Se vuelve a escuchar el perfil después del error [codigo]? [fallos] = intentos fallidos seguidos hasta ahora. */
export const debeReintentarPerfil = (codigo, fallos) => PASAJEROS.includes(codigo) && fallos < REINTENTOS_PERFIL;

/** Milisegundos que se espera antes del intento número [fallos] (0, 1…): 1.5 s y luego 3 s. */
export const esperaReintentoPerfil = (fallos) => 1500 * (fallos + 1);
