// Copa Cantera: carga Three.js (la librería 3D) desde el CDN solo cuando hace falta y revisa que el
// teléfono soporte WebGL. Si algo falla, el juego sigue con la vista clásica (2D).
// cdn.jsdelivr.net está en la lista de librerías externas del service worker: queda guardada para jugar
// sin conexión después de la primera vez.

export const URL_TRES = 'https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.min.js';
const ESPERA_MS = 12000;

let promesa = null;
let cargado = null;

/** ¿El navegador puede dibujar en 3D (WebGL)? */
export function soportaWebGL() {
    try {
        const c = document.createElement('canvas');
        return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
    } catch { return false; }
}

/** Empieza a cargar Three.js (una sola vez); regresa la librería o null si no se pudo. */
export function cargarTres() {
    if (promesa) return promesa;
    if (!soportaWebGL()) return (promesa = Promise.resolve(null));
    const espera = new Promise(res => setTimeout(() => res(null), ESPERA_MS));
    // Si tarda más que la espera se juega en 2D, pero si llega después queda lista para el siguiente partido
    const carga = import(URL_TRES).then(t => (cargado = t)).catch(() => null);
    promesa = Promise.race([carga, espera]).then(() => cargado);
    return promesa;
}

/** La librería si ya terminó de cargar (si no, null). */
export const tresCargado = () => cargado;
