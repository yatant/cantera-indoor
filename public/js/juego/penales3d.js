// Copa Cantera: tanda de penales en 3D. Usa el mismo estadio que el partido (estadio3d.js) con la
// cámara detrás del tirador viendo la portería de la derecha. penalesVista.js lleva el juego (turnos,
// controles, mira y letreros) y le pide a esto que pinte el mundo en cada cuadro.
import { crearModelos } from './modelos3d.js';
import { baseLista, crearModelosFutbolista } from './personaje3d.js';
import { crearEstadio } from './estadio3d.js';
import { X_GOL, DISTANCIA_PENAL, golAMundo, mundoAGol, balonPenal, porteroPenal } from './vista3d.js';
import { ARCO } from './cancha.js';

const FOV = 30;
const PIEL = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const PELO = ['#1f1308', '#3b2414', '#5a3a1e', '#111111', '#7a5230'];
const ESTILO_BALON = { base: '#ffffff', parches: ['#111111'] };

/** Colores del tirador (n = su número en la tanda) o del portero con el uniforme `u`. */
function colores(u, n, portero) {
    const camisa = portero ? u.portero : u.camisa;
    return {
        piel: PIEL[n % PIEL.length], pelo: PELO[(n * 3) % PELO.length], peinado: (n * 2 + (portero ? 1 : 0)) % 5,
        camisa, short: portero ? '#111827' : u.short, medias: portero ? camisa : (u.medias || u.camisa),
        franja: portero ? null : (u.franja || null), guantes: portero,
    };
}

/**
 * Crea la vista 3D de los penales sobre `canvas` (que queda arriba, transparente, para la mira y
 * los letreros). `T` = Three.js; `clima` = el del partido. Si WebGL falla, lanza un error.
 */
export function crearPenales3d(canvas, T, { clima = 'despejado', calidad = 'alta', gacha = false } = {}) {
    const lienzo = document.createElement('canvas');
    lienzo.className = 'cancha-3d';
    lienzo.setAttribute('aria-hidden', 'true');
    canvas.parentNode.insertBefore(lienzo, canvas);
    let render;
    try {
        render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
        lienzo.remove();
        throw e;
    }
    const alta = calidad !== 'baja';
    render.outputColorSpace = T.SRGBColorSpace;
    render.shadowMap.enabled = alta;
    render.shadowMap.type = T.PCFSoftShadowMap;
    const escena = new T.Scene();
    const camara = new T.PerspectiveCamera(FOV, 16 / 9, 0.3, 260);
    const modelos = crearModelos(T);
    const estadio = crearEstadio(T, escena, modelos, alta);
    // En el gacha: los futbolistas de los avatares (si su modelo ya cargó); si no, el muñeco de siempre
    const bFut = gacha ? baseLista() : null;
    const futbolistas = bFut ? crearModelosFutbolista(modelos, bFut) : null;
    const fab = futbolistas || modelos;
    estadio.clima(clima, alta);

    const balon = modelos.balon();
    balon.estilo(ESTILO_BALON);
    escena.add(balon.grupo, balon.sombra);
    let tirador = null, portero = null, claveTirador = '', clavePortero = '';
    let ancho = 0, alto = 0, euforia = 0, red = null, empujon = 0;
    const PUNTO_X = X_GOL - DISTANCIA_PENAL;

    function figura(actual, clave, nueva, crear) {
        if (actual && clave === nueva) return actual;
        if (actual) { escena.remove(actual.raiz, actual.sombra); actual.liberar?.(); }
        const m = crear();
        m.sombra.visible = !alta;
        m.raiz.traverse(o => { if (o.isMesh) o.castShadow = alta; });
        escena.add(m.raiz, m.sombra);
        return m;
    }

    function ajustar() {
        const r = canvas.getBoundingClientRect();
        ancho = r.width; alto = r.height;
        render.setPixelRatio(Math.min(window.devicePixelRatio || 1, alta ? 2 : 1.25));
        render.setSize(ancho, alto, false);
        camara.aspect = ancho / Math.max(1, alto);
        camara.updateProjectionMatrix();
    }

    /** Cámara detrás del punto penal: la portería ocupa cerca del 60 % del ancho de la pantalla. */
    function ponerCamara(dt, conTiro) {
        empujon += ((conTiro ? 1 : 0) - empujon) * Math.min(1, dt * 1.5);
        const d = (ARCO / 0.6) / (2 * Math.tan(FOV * Math.PI / 360) * Math.max(0.8, camara.aspect)) - empujon * 1.2;
        // Un poco alta y a la derecha para ver por encima del tirador (que se para a la izquierda)
        camara.position.set(X_GOL - d, 3.1 - empujon * 0.3, 0.8 - empujon * 0.4);
        camara.lookAt(X_GOL, 0.95, 0);
        camara.updateMatrixWorld();
    }

    /**
     * Pinta un cuadro. `e` = { dt, reloj, tiraYo, avance (0 a 1), tiro (o null), uniformes, ronda }.
     */
    function dibujar(e) {
        if (!ancho) ajustar();
        const { dt, reloj, tiraYo, tiro, uniformes, ronda } = e;
        const uT = uniformes[tiraYo ? 0 : 1], uP = uniformes[tiraYo ? 1 : 0];
        const nT = ronda * 2 + (tiraYo ? 0 : 1);
        const kT = `${uT.camisa}|${nT}|${e.idTirador || ''}`, kP = `${uP.portero}|${e.idPortero || ''}`;
        tirador = figura(tirador, claveTirador, kT, () => fab.jugador({ ...colores(uT, nT, false), id: e.idTirador, numero: '' }));
        claveTirador = kT;
        portero = figura(portero, clavePortero, kP, () => fab.jugador({ ...colores(uP, tiraYo ? 1 : 0, true), id: e.idPortero, numero: 1 }));
        clavePortero = kP;
        const t = tiro ? tiro.t : 0;
        // Tirador: espera atrás del balón, corre dos pasos y patea
        const carrera = Math.min(1, t / 0.12);
        const tx = PUNTO_X - 1.5 + carrera * 1.15, tz = -0.75 + carrera * 0.3;
        fab.posar(tirador, {
            yaw: Math.PI / 2, inclina: tiro ? 0.12 : 0, ladeo: 0, alzado: 0, escala: 1, escalaY: 1,
            piernas: 'correr', brazos: 'normal', fase: tiro ? t * 18 : reloj * 2, corre: tiro && t < 0.15 ? 1 : 0.06, cara: 'normal',
        });
        if (tiro && t >= 0.08 && t < 0.6) {
            // La patada: la pierna derecha va hacia adelante y el brazo contrario abre
            const f = Math.min(1, (t - 0.08) / 0.12);
            tirador.partes.piernaD.cadera.rotation.x = -1.3 * f;
            tirador.partes.piernaD.rodilla.rotation.x = 0.4 * (1 - f);
            tirador.partes.brazoI.hombro.rotation.z = 0.9 * f;
        }
        tirador.raiz.position.set(tx, 0, tz);
        tirador.sombra.position.set(tx, 0.012, tz);
        // Portero: brinquitos en la línea antes del tiro; luego se lanza
        const pp = porteroPenal(tiro ? tiro.lanzamiento : 0, e.avance);
        if (!tiro) { pp.pose.alzado = Math.abs(Math.sin(reloj * 4)) * 0.06; pp.pose.brazos = 'abiertos'; }
        fab.posar(portero, pp.pose);
        const px = X_GOL - 0.3;
        portero.raiz.position.set(px, 0, pp.z);
        portero.sombra.position.set(px, 0.012, pp.z);
        // Balón (rueda mientras vuela)
        const [bx, by, bz] = balonPenal(tiro, t);
        const antes = balon.grupo.position.clone();
        balon.grupo.position.set(bx, by, bz);
        balon.sombra.position.set(bx, 0.014, bz);
        balon.sombra.scale.setScalar(0.6 - Math.min(1, by / 3) * 0.25);
        const mov = balon.grupo.position.clone().sub(antes);
        mov.y = 0;
        if (tiro && mov.length() > 0.001) {
            const eje = new T.Vector3(mov.z, 0, -mov.x).normalize();
            balon.giro.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(eje, mov.length() / 0.22));
        }
        // Gol: la red se infla y el público brinca (más si es tuyo)
        if (tiro && t >= tiro.dura && tiro.resultado === 'gol' && !tiro.redHecha) {
            tiro.redHecha = true;
            red = { y: 0, t: 0.7 };
            euforia = tiraYo ? 3 : 1;
        }
        if (red && (red.t -= dt) <= 0) red = null;
        euforia = Math.max(0, euforia - dt);
        ponerCamara(dt, !!tiro);
        estadio.actualizar({ dt, reloj, euforia, red, partido: { super: [] }, centroX: X_GOL - 6, alta });
        render.render(escena, camara);
    }

    const v = new T.Vector3();
    /** Punto de la portería (gx, gy) → pixeles de la pantalla (para la mira). */
    function aPantalla(gx, gy) {
        v.set(...golAMundo(gx, gy)).project(camara);
        return { x: (v.x + 1) / 2 * ancho, y: (1 - v.y) / 2 * alto };
    }
    /** Pixeles de la pantalla → punto de la portería (donde el rayo de la cámara cruza la línea de gol). */
    const rayo = new T.Raycaster(), ndc = new T.Vector2();
    function desdePantalla(px, py) {
        ndc.set(px / ancho * 2 - 1, -(py / alto) * 2 + 1);
        rayo.setFromCamera(ndc, camara);
        const { origin: o, direction: d } = rayo.ray;
        const k = Math.abs(d.x) > 1e-6 ? (X_GOL - o.x) / d.x : 0;
        return mundoAGol(o.y + d.y * k, o.z + d.z * k);
    }

    function destruir() {
        tirador?.liberar?.(); portero?.liberar?.();
        render.dispose();
        render.forceContextLoss?.();
        lienzo.remove();
    }

    // En localhost: la escena a la mano en la consola para revisar
    if (location.hostname === 'localhost') window.copaPenales3d = { render, escena, camara, balon, aPantalla };
    ajustar();
    ponerCamara(1, false);
    return { ajustar, dibujar, aPantalla, desdePantalla, destruir };
}
