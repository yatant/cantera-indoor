/**
 * Copa 3D del Salón de la fama (`/modelos/copa.glb`): dorada, gira sola o con el dedo, y lleva grabados en la
 * placa de la base el campeón y su torneo. Sin campeones, la placa dice «La Cantera Indoor».
 */
import { crearVisor, crearLetrero, ponerReflejos, textoAjustado } from './visor3d.js';
import { cargarModelo } from './modelo3d.js';

/** Los dos renglones de la placa. */
export function placaDe(campeon) {
    if (!campeon?.campeon) return { titulo: 'La Cantera', texto: 'Indoor' };
    const anio = campeon.fecha ? new Date(campeon.fecha).getFullYear() : '';
    return { titulo: campeon.campeon, texto: [campeon.torneo, anio].filter(Boolean).join(' · ') };
}

function pintarPlaca(c, w, h, { titulo, texto }) {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#f7d774'); g.addColorStop(0.5, '#fff0b8'); g.addColorStop(1, '#d9a321');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#3b2503';
    textoAjustado(c, titulo.toUpperCase(), w / 2, h * 0.38, w * 0.9, { tam: h * 0.46 });
    textoAjustado(c, texto.toUpperCase(), w / 2, h * 0.76, w * 0.9, { tam: h * 0.23, minimo: h * 0.13 });
}

/** Monta la copa en [caja]. Regresa { mostrar(campeon), destruir } o null si no se pudo. */
export async function montarCopa(caja, { alPerder } = {}) {
    const visor = await crearVisor(caja, { fov: 26, velocidad: 0.35, limite: 0.75, alPerder });
    if (!visor) return null;
    const { T, escena, camara, pivote } = visor;
    ponerReflejos(visor, [[0, 60, 20, 60, 40, 5], [-60, 20, 30, 30, 70, 7], [60, 10, 20, 20, 80, 4], [0, 10, -70, 90, 30, 2.5]]);
    visor.render.toneMappingExposure = 1.3;
    const luz = new T.DirectionalLight(0xfff4d6, 1.8);
    luz.position.set(-80, 160, 200);
    escena.add(luz);

    let modelo;
    try {
        modelo = await cargarModelo(T, 'copa', (rol, color) => /^(gold|plate)/.test(rol)
            ? new T.MeshStandardMaterial({ color: rol === 'gold' ? 0xf2b21b : color, metalness: 1, roughness: 0.24 })
            : new T.MeshStandardMaterial({ color, metalness: 0.1, roughness: 0.45 }));
    } catch (e) { visor.destruir(); throw e; }

    const caja3 = new T.Box3().setFromObject(modelo.grupo);
    const alto = caja3.max.y - caja3.min.y;
    modelo.grupo.position.y = -(caja3.max.y + caja3.min.y) / 2;
    pivote.add(modelo.grupo);
    const placa = modelo.pantalla && crearLetrero(T, modelo.pantalla, { alto: 192, material: (map) => new T.MeshStandardMaterial({ map, roughness: 0.55, metalness: 0.15 }) });
    if (placa) modelo.grupo.add(placa.malla);
    const encuadrar = () => {
        const mitad = Math.tan(camara.fov * Math.PI / 360);
        const ancho = Math.max(caja3.max.x - caja3.min.x, caja3.max.z - caja3.min.z);
        const lejos = Math.max(alto / 2 / mitad, ancho / 2 / mitad / Math.max(0.3, camara.aspect)) * 1.14;
        camara.position.set(0, alto * 0.12, lejos + ancho / 2);
        camara.lookAt(0, 0, 0);
        visor.pintar();
    };
    const regla = new ResizeObserver(encuadrar);
    regla.observe(caja);
    encuadrar();

    let datos = null;
    const pintar = () => { if (placa && datos) { placa.dibujar((c, w, h) => pintarPlaca(c, w, h, datos)); visor.pintar(); } };
    document.fonts?.load("italic 900 40px 'Saira Condensed'").then(pintar).catch(() => {});
    return {
        mostrar(campeon) { datos = placaDe(campeon); pintar(); },
        destruir() { regla.disconnect(); visor.destruir(); },
    };
}
