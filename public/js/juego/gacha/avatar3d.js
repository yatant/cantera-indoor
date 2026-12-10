// Juego gacha: avatares dibujados con el MISMO modelo 3D del partido (modelos3d.js), para que el
// jugador se vea igual en el home, las listas y la cancha. Un dibujador WebGL fuera de pantalla
// saca una imagen por jugador (cuerpo completo o busto) y la guarda en memoria. Mientras Three.js
// carga (o si el teléfono no tiene WebGL) avatar.js sigue usando el dibujo SVG de siempre; cuando
// hay imágenes nuevas avisa con el evento `avatares3d` en `document` para repintar.

import { cargarTres } from '../tres.js';

const MEDIDAS = { figura: [240, 400], busto: [160, 160] };   // pixeles de la imagen (3:5 y 1:1)
const cache = new Map();       // clave → URL de la imagen
const pendientes = new Map();  // clave → { id, tipo, portero }
let dibujador = null, programado = false, sinWebGL = false;

const clave = (id, tipo, portero) => `${tipo}|${portero ? 1 : 0}|${id}`;

/** Imagen 3D del jugador si ya está lista; si no, la pide y regresa null (se avisa con `avatares3d`). */
export function imagenAvatar3d(id, tipo = 'figura', portero = false) {
    if (sinWebGL || typeof document === 'undefined') return null;
    const k = clave(id, tipo, portero);
    const lista = cache.get(k);
    if (lista) return lista;
    if (!pendientes.has(k)) { pendientes.set(k, { id, tipo, portero }); programar(); }
    return null;
}

/** Pide de antemano las imágenes de varios jugadores (p. ej. los tuyos al abrir el gacha). */
export function precargarAvatares3d(lista) {
    for (const { id, portero } of lista) { imagenAvatar3d(id, 'figura', portero); imagenAvatar3d(id, 'busto', portero); }
}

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

/** Escena de estudio con las mismas luces del estadio y un renderizador chico que se reutiliza. */
async function crearDibujador(T) {
    const [{ crearModelos }, { coloresJugador }, { UNIFORMES }] = await Promise.all([
        import('../modelos3d.js'), import('../dibujo3d.js'), import('../dibujo.js'),
    ]);
    const lienzo = document.createElement('canvas');
    const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, preserveDrawingBuffer: true });
    render.outputColorSpace = T.SRGBColorSpace;
    render.setPixelRatio(1);
    render.setClearColor(0x000000, 0);
    render.shadowMap.enabled = true;
    render.shadowMap.type = T.PCFSoftShadowMap;

    const escena = new T.Scene();
    escena.add(new T.HemisphereLight('#dbe7ff', '#1d3b22', 1.1));
    const luz = new T.DirectionalLight('#fff8e7', 2.2);
    luz.position.set(3, 8, 5);
    luz.castShadow = true;
    luz.shadow.mapSize.set(512, 512);
    Object.assign(luz.shadow.camera, { left: -2, right: 2, top: 3, bottom: -1, near: 1, far: 20 });
    escena.add(luz, luz.target);
    // Piso invisible que solo recibe la sombra del jugador
    const piso = new T.Mesh(new T.PlaneGeometry(4, 4), new T.ShadowMaterial({ opacity: 0.35 }));
    piso.rotation.x = -Math.PI / 2;
    piso.receiveShadow = true;
    escena.add(piso);

    const camara = new T.PerspectiveCamera(24, 1, 0.1, 50);
    const modelos = crearModelos(T);
    const POSE = { yaw: 0.35, inclina: 0, ladeo: 0, alzado: 0, escala: 1, escalaY: 1, piernas: 'parado', brazos: 'normal', fase: 0, corre: 0, cara: 'normal' };

    return {
        dibujar({ id, tipo, portero }) {
            const [w, h] = MEDIDAS[tipo] || MEDIDAS.figura;
            render.setSize(w, h, false);
            camara.aspect = w / h;
            // Cuerpo completo: de los botines al pelo; busto: cabeza y hombros
            if (tipo === 'busto') { camara.position.set(0.25, 1.76, 2.6); camara.lookAt(0, 1.7, 0); camara.fov = 19; }
            else { camara.position.set(0, 1.1, 6.1); camara.lookAt(0, 0.99, 0); camara.fov = 19; }
            camara.updateProjectionMatrix();
            piso.visible = tipo !== 'busto';
            const m = modelos.jugador(coloresJugador({ rol: portero ? 'portero' : 'campo', s: { id }, slot: 0, eq: 0 }, UNIFORMES[0]));
            m.raiz.traverse(o => { if (o.isMesh) o.castShadow = true; });
            modelos.posar(m, POSE);
            escena.add(m.raiz);
            render.render(escena, camara);
            escena.remove(m.raiz);
            const formato = lienzo.toDataURL('image/webp', 0.9);
            return formato.startsWith('data:image/webp') ? formato : lienzo.toDataURL('image/png');
        },
    };
}
