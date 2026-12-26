// Juego gacha: avatares dibujados con el futbolista 3D personalizable (personaje3d.js: un solo modelo
// base para todos, cada uno con su cara, pelo, cuerpo y uniforme). Un dibujador WebGL fuera de pantalla
// saca una imagen por jugador (cuerpo completo o busto) y la guarda en memoria. Mientras Three.js
// carga (o si el teléfono no tiene WebGL) avatar.js sigue usando el dibujo SVG de siempre; cuando
// hay imágenes nuevas avisa con el evento `avatares3d` en `document` para repintar.

import { cargarTres } from '../tres.js';
import { limpiarApariencia, claveApariencia } from './apariencia.js';

const MEDIDAS = { figura: [300, 500], busto: [192, 192] };   // pixeles de la imagen (3:5 y 1:1)
const cache = new Map();       // clave → URL de la imagen
const pendientes = new Map();  // clave → { id, tipo, portero }
let dibujador = null, programado = false, sinWebGL = false;

const clave = (id, tipo, portero, dorsal, ap, categoria) => `${tipo}|${portero ? 1 : 0}|${dorsal || ''}|${id}|${claveApariencia(ap)}|${categoria || ''}`;

/**
 * Imagen 3D del jugador si ya está lista; si no, la pide y regresa null (se avisa con `avatares3d`).
 * `categoria` (SR, SSS…) le pone el uniforme de su rareza (`aspectoDe` en personaje3d.js).
 * `apariencia` (apariencia.js) cambia lo que el usuario eligió para su avatar; lo demás sale del id.
 */
export function imagenAvatar3d(id, tipo = 'figura', portero = false, dorsal = '', apariencia = null, categoria = '') {
    if (sinWebGL || typeof document === 'undefined') return null;
    const k = clave(id, tipo, portero, tipo === 'figura' ? dorsal : '', apariencia, categoria);
    const lista = cache.get(k);
    if (lista) return lista;
    if (!pendientes.has(k)) { pendientes.set(k, { id, tipo, portero, dorsal: tipo === 'figura' ? dorsal : '', apariencia: limpiarApariencia(apariencia), categoria }); programar(); }
    return null;
}

/** Pide de antemano las imágenes de varios jugadores (p. ej. los tuyos al abrir el gacha). */
export function precargarAvatares3d(lista) {
    for (const { id, portero, dorsal, categoria } of lista) { imagenAvatar3d(id, 'figura', portero, dorsal, null, categoria); imagenAvatar3d(id, 'busto', portero, '', null, categoria); }
}

/** Uso de memoria del estudio (geometrías, texturas, materiales en caché) para revisar. */
export const infoAvatares3d = () => ({ imagenes: cache.size, ...(dibujador?.info() || {}) });

function programar() {
    if (programado) return;
    programado = true;
    setTimeout(async () => {
        try {
            if (!dibujador) {
                const T = await cargarTres();
                if (!T) { sinWebGL = true; pendientes.clear(); return; }
                dibujador = await crearDibujador(T);
            }
            // Por tandas para no congelar la pantalla si son muchos (listas largas)
            let n = 0;
            for (const [k, p] of [...pendientes]) {
                cache.set(k, dibujador.dibujar(p));
                pendientes.delete(k);
                if (++n % 12 === 0) await new Promise(r => setTimeout(r, 0));
            }
            if (n) document.dispatchEvent(new CustomEvent('avatares3d'));
        } catch (e) {
            console.warn('Avatares 3D: se queda el dibujo SVG', e);
            sinWebGL = true;
            pendientes.clear();
        } finally {
            programado = false;
            if (pendientes.size && !sinWebGL) programar();
        }
    }, 30);
}

/**
 * Estudio fuera de pantalla: un renderizador chico que se reutiliza, luces de estudio (principal
 * cálida, relleno frío, dos de contorno) y un piso que solo recibe la sombra. Cada jugador sale del
 * modelo base compartido (personaje3d.js) con su configuración; tras la foto se libera su clon.
 */
async function crearDibujador(T) {
    const [p3d, { UNIFORMES }] = await Promise.all([import('../personaje3d.js'), import('../dibujo.js')]);
    const b = await p3d.cargarBase();
    const lienzo = document.createElement('canvas');
    const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, preserveDrawingBuffer: true });
    render.outputColorSpace = T.SRGBColorSpace;
    render.toneMapping = T.ACESFilmicToneMapping;
    render.toneMappingExposure = 1.05;
    render.setPixelRatio(1);
    render.setClearColor(0x000000, 0);
    render.shadowMap.enabled = true;
    render.shadowMap.type = T.PCFSoftShadowMap;

    const escena = new T.Scene();
    escena.add(new T.HemisphereLight('#eef3ff', '#4a3426', 0.9));
    const principal = new T.DirectionalLight('#fff1dc', 2.6);
    principal.position.set(2.2, 4.2, 4);
    principal.castShadow = true;
    principal.shadow.mapSize.set(1024, 1024);
    principal.shadow.radius = 4;
    principal.shadow.bias = -0.0004;
    principal.shadow.normalBias = 0.02;
    Object.assign(principal.shadow.camera, { left: -1.2, right: 1.2, top: 2.2, bottom: -0.3, near: 0.5, far: 12 });
    const relleno = new T.DirectionalLight('#bcd2ff', 0.7);
    relleno.position.set(-3, 2, 3);
    const contornoA = new T.DirectionalLight('#ffffff', 1.6);
    contornoA.position.set(-2, 3, -4);
    const contornoB = new T.DirectionalLight('#ffe7c4', 1.1);
    contornoB.position.set(2.5, 2, -3);
    escena.add(principal, principal.target, relleno, contornoA, contornoB);
    const piso = new T.Mesh(new T.PlaneGeometry(4, 4), new T.ShadowMaterial({ opacity: 0.32 }));
    piso.rotation.x = -Math.PI / 2;
    piso.receiveShadow = true;
    escena.add(piso);
    const camara = new T.PerspectiveCamera(20, 1, 0.1, 50);
    const cabeza = new T.Vector3();

    return {
        dibujar({ id, tipo, portero, dorsal, apariencia, categoria }) {
            const [w, h] = MEDIDAS[tipo] || MEDIDAS.figura;
            render.setSize(w, h, false);
            camara.aspect = w / h;
            const cfg = p3d.conAspecto(p3d.configDesdeId(id, { uniforme: UNIFORMES[0], portero, numero: dorsal || '' }), p3d.aspectoDe(categoria));
            const j = p3d.crearFutbolista(b, { ...cfg, ...(apariencia || {}) });
            j.raiz.rotation.y = 0.32;              // tres cuartos, como la referencia
            escena.add(j.raiz);
            j.raiz.updateMatrixWorld(true);
            if (tipo === 'busto') {
                j.huesos.cabeza.getWorldPosition(cabeza);
                cabeza.y += 0.32 * j.cfg.estatura;   // con aire para la corona y los peinados altos
                camara.fov = 27;
                camara.position.set(cabeza.x + 0.18, cabeza.y + 0.05, cabeza.z + 2.0);
                camara.lookAt(cabeza.x, cabeza.y - 0.04, cabeza.z);
            } else {
                camara.fov = 22.5;
                camara.position.set(0, 1.18, 6.6);
                camara.lookAt(0, 1.16, 0);
            }
            camara.updateProjectionMatrix();
            piso.visible = tipo !== 'busto';
            render.render(escena, camara);
            j.liberar();
            const formato = lienzo.toDataURL('image/webp', 0.9);
            return formato.startsWith('data:image/webp') ? formato : lienzo.toDataURL('image/png');
        },
        info: () => ({ ...render.info.memory, programas: render.info.programs?.length || 0, materiales: b.materiales.size, texturas: b.texturas.size }),
    };
}
