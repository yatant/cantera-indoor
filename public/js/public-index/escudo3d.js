/**
 * Escudo 3D del splash (`/modelos/escudo.glb`): da una vuelta y queda de frente. Lo pide js/splash.js; si no
 * alcanza a llegar antes de que el splash termine, se queda el logo plano.
 */
import { crearVisor } from './visor3d.js';
import { bajarModelo, cargarModelo } from './modelo3d.js';

export const VUELTA_S = 1.1;

/** Giro del escudo a los [s] segundos: una vuelta que frena y termina de frente (0). */
export const giroEscudo = (s) => { const k = Math.min(1, Math.max(0, s / VUELTA_S)); return -2 * Math.PI * (1 - k) ** 3; };

export async function montarEscudo(caja) {
    let inicio = null, grupo = null;
    bajarModelo('escudo').catch(() => {});                  // a la par de Three.js: aquí cada décima cuenta
    const visor = await crearVisor(caja, {
        fov: 24, velocidad: 0, arrastrar: false,
        alCuadro(t) {
            if (!grupo || inicio === null) return false;
            const antes = grupo.rotation.y;
            grupo.rotation.y = giroEscudo(t - inicio);
            return grupo.rotation.y !== antes;
        },
    });
    if (!visor) return null;
    const { T, escena, camara, pivote } = visor;
    try {
        // Solo luces (sin reflejos de estudio, que tardan más en prepararse)
        const luz = new T.DirectionalLight(0xffffff, 2.6);
        luz.position.set(-60, 90, 160);
        escena.add(luz, new T.HemisphereLight(0xffffff, 0x55555f, 2.2));
        const modelo = await cargarModelo(T, 'escudo', (rol, color) => new T.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0 }));
        const b = new T.Box3().setFromObject(modelo.grupo), centro = b.getCenter(new T.Vector3());
        modelo.grupo.position.sub(centro);
        grupo = new T.Group();
        grupo.add(modelo.grupo);
        pivote.add(grupo);
        const mayor = Math.max(b.max.x - b.min.x, b.max.y - b.min.y);
        camara.position.set(0, 0, mayor / 2 / Math.tan(camara.fov * Math.PI / 360) * 1.12);
        visor.pintar();
    } catch (e) { visor.destruir(); throw e; }
    return { girar() { inicio = performance.now() / 1000; visor.pintar(); }, destruir: visor.destruir };
}
