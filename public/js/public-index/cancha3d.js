/**
 * Cancha 3D de la portada: una maqueta por cancha (`/modelos/cancha-<id>.glb`) con tablero. Con partido en
 * vivo se encienden las lámparas y el tablero lleva el marcador; al caer un gol, las luces parpadean.
 * No lee nada de Firestore: recibe el mismo marcador que ya usa la portada.
 */
import { crearVisor, crearLetrero, encuadre, textoAjustado } from './visor3d.js';
import { cargarModelo } from './modelo3d.js';

const LIMITE = 0.6, FOV = 26, INCLINACION = 0.56;

/** Lo que muestra el tablero: { vivo, local, visitor, goles: [l, v] } o el nombre de la cancha. */
export function tableroDe(vivo, nombreCancha) {
    if (!vivo) return { vivo: false, titulo: 'La Cantera', texto: nombreCancha || '' };
    return {
        vivo: true, local: vivo.local?.nombre || 'Local', visitor: vivo.visitor?.nombre || 'Visitante',
        goles: [Number(vivo.local?.goles) || 0, Number(vivo.visitor?.goles) || 0],
    };
}

/** ¿Subió el marcador del mismo partido? */
export const huboGol = (antes, ahora) => !!(antes?.vivo && ahora?.vivo && antes.local === ahora.local && antes.visitor === ahora.visitor
    && ahora.goles[0] + ahora.goles[1] > antes.goles[0] + antes.goles[1]);

function pintarTablero(c, w, h, t) {
    c.fillStyle = '#0b0f14'; c.fillRect(0, 0, w, h);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (!t.vivo) {
        c.fillStyle = '#fff'; textoAjustado(c, t.titulo.toUpperCase(), w / 2, h * 0.38, w * 0.88, { tam: h * 0.44 });
        c.fillStyle = '#fcd34d'; textoAjustado(c, t.texto.toUpperCase(), w / 2, h * 0.76, w * 0.88, { tam: h * 0.24 });
        return;
    }
    c.fillStyle = '#fcd34d'; c.font = `italic 900 ${h * 0.62}px 'Saira Condensed', 'Saira', sans-serif`;
    c.fillText(t.goles[0], w * 0.27, h * 0.62); c.fillText(t.goles[1], w * 0.73, h * 0.62);
    c.fillStyle = 'rgba(255,255,255,.5)'; c.fillText(':', w / 2, h * 0.58);
    c.fillStyle = '#fff';
    textoAjustado(c, t.local.toUpperCase(), w * 0.26, h * 0.16, w * 0.44, { tam: h * 0.2 });
    textoAjustado(c, t.visitor.toUpperCase(), w * 0.74, h * 0.16, w * 0.44, { tam: h * 0.2 });
}

/** Monta la cancha en [caja]. Regresa { mostrar(cancha, vivo), destruir } o null si no se pudo. */
export async function montarCancha(caja, { alPerder } = {}) {
    const lamparas = [];
    let luces = 0, meta = 0, golHasta = 0, actual = null, turno = 0, tablero = null, pedido = null, medidas = null;

    const visor = await crearVisor(caja, {
        fov: FOV, velocidad: 0.12, limite: LIMITE, alPerder,
        alCuadro(t, dt, quieto) {
            const parpadeo = !quieto && t < golHasta ? 0.45 + 0.55 * Math.abs(Math.sin(t * 9)) : 1;
            const antes = luces;
            luces += (meta * parpadeo - luces) * Math.min(1, dt * (golHasta > t ? 18 : 3));
            if (Math.abs(luces - antes) < 0.002) return false;
            aplicarLuces();
            return true;
        },
    });
    if (!visor) return null;
    const { T, escena, camara, pivote } = visor;

    const cielo = new T.HemisphereLight(0xffffff, 0x40464d, 1.6);
    const sol = new T.DirectionalLight(0xffffff, 2);
    sol.position.set(-120, 220, 160);
    const reflector = new T.PointLight(0xfff1c9, 0, 0, 1);
    reflector.position.set(0, 90, 0);
    escena.add(cielo, sol, reflector);

    function aplicarLuces() {
        cielo.intensity = 1.6 - luces * 0.55;
        sol.intensity = 2 - luces * 0.9;
        reflector.intensity = luces * 190;
        for (const m of lamparas) m.emissiveIntensity = 0.15 + luces * 2.6;
    }
    const materialDe = (rol, color) => {
        const m = new T.MeshStandardMaterial({ color, roughness: rol === 'floor' ? 0.95 : 0.6, metalness: rol === 'mast' ? 0.35 : 0 });
        if (rol === 'net' || rol === 'glass') { m.transparent = true; m.opacity = rol === 'net' ? 0.5 : 0.3; m.depthWrite = false; }
        if (rol === 'lamp') { m.emissive.set(0xffe9ad); lamparas.push(m); }
        return m;
    };
    // La cámara se acerca o aleja para que la cancha quepa en cualquier forma de caja
    const encuadrar = () => {
        if (!medidas || !caja.clientHeight) return;
        const { distancia, y } = encuadre(medidas, { fov: FOV, aspecto: caja.clientWidth / caja.clientHeight, inclinacion: INCLINACION, limite: LIMITE });
        camara.position.set(0, y + distancia * Math.sin(INCLINACION), distancia * Math.cos(INCLINACION));
        camara.lookAt(0, y, 0);
        visor.pintar();
    };
    const regla = new ResizeObserver(encuadrar);
    regla.observe(caja);

    const pintar = (nuevo) => {
        if (!tablero) return;
        tablero.dibujar((c, w, h) => pintarTablero(c, w, h, nuevo));
        meta = nuevo.vivo ? 1 : 0;
        visor.pintar();
    };
    // Si la letra llega después del primer dibujo, el tablero se vuelve a pintar con ella
    document.fonts?.load("italic 900 40px 'Saira Condensed'").then(() => { if (pedido) pintar(pedido); }).catch(() => {});

    return {
        async mostrar(cancha, vivo) {
            const nuevo = tableroDe(vivo, cancha.nombre);
            if (huboGol(pedido, nuevo)) golHasta = performance.now() / 1000 + 2.4;
            pedido = nuevo;
            if (actual === cancha.id) turno++;              // volvió a la que ya se ve: lo que venga en camino se descarta
            else {
                const mio = ++turno;
                const nuevas = lamparas.length;
                const modelo = await cargarModelo(T, `cancha-${cancha.id}`, materialDe);
                if (mio !== turno) return false;            // ya se pidió otra cancha: todavía no hay nada que enseñar
                lamparas.splice(0, nuevas);
                pivote.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
                pivote.clear();
                pivote.add(modelo.grupo);
                tablero = modelo.pantalla && crearLetrero(T, modelo.pantalla, { material: (map) => new T.MeshBasicMaterial({ map, toneMapped: false }) });
                if (tablero) modelo.grupo.add(tablero.malla);
                actual = cancha.id;
                const b = new T.Box3().setFromObject(modelo.grupo);
                medidas = { min: b.min.toArray(), max: b.max.toArray() };
                encuadrar();
                aplicarLuces();
            }
            pintar(pedido);
            return true;
        },
        destruir() { turno++; regla.disconnect(); visor.destruir(); },
    };
}
