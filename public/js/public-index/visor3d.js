/**
 * Visor 3D de la web pública: lo que comparten la cancha de la portada, la copa del Salón y el escudo del
 * splash. Three.js se carga aparte y solo cuando hace falta (js/juego/tres.js, la misma copia del juego).
 *
 * Cuida la batería: dibuja a 30 cuadros por segundo y se detiene si no está a la vista, si la pestaña está
 * oculta o si hay una hoja abierta encima. Con «reducir movimiento» no gira solo: solo se mueve con el dedo.
 */
import { cargarTres, soportaWebGL } from '../juego/tres.js';

const CUADRO_MS = 1000 / 30;

/** ¿Vale la pena el 3D aquí? No con ahorro de datos, conexión 2G ni teléfonos con muy poca memoria. */
export function conviene3D(nav = globalThis.navigator, webgl = soportaWebGL) {
    const red = nav?.connection;
    if (red?.saveData || /2g$/.test(red?.effectiveType || '')) return false;
    if (nav?.deviceMemory && nav.deviceMemory < 2) return false;
    return webgl();
}

/** Ángulo de giro tras arrastrar [dx] píxeles en un visor de [ancho] píxeles: de lado a lado es media vuelta. */
export const giroPorArrastre = (dx, ancho) => dx / Math.max(1, ancho) * Math.PI;

/**
 * Distancia y altura de la mira para que una caja { min, max } quepa entera aunque gire hasta ±[limite].
 * La cámara mira desde el frente (+Z) con [inclinacion] radianes hacia abajo. Regresa { distancia, y }.
 */
export function encuadre({ min, max }, { fov, aspecto, inclinacion, limite = 0, margen = 1.04 }) {
    const tv = Math.tan(fov * Math.PI / 360) / margen, th = tv * aspecto, s = Math.sin(inclinacion), c = Math.cos(inclinacion);
    const puntos = [];
    for (const giro of [-limite, -limite / 2, 0, limite / 2, limite]) for (const x of [min[0], max[0]]) for (const y of [min[1], max[1]]) for (const z of [min[2], max[2]])
        puntos.push([x * Math.cos(giro) + z * Math.sin(giro), y, z * Math.cos(giro) - x * Math.sin(giro)]);
    // Con la mira a la altura m, cada punto pide una distancia mínima; se busca la m que pide menos
    const pide = (m) => Math.max(...puntos.map(([x, y, z]) => {
        const alto = (y - m) * c - z * s, cerca = (y - m) * s + z * c;
        return cerca + Math.max(Math.abs(alto) / tv, Math.abs(x) / th);
    }));
    let a = min[1] - 100, b = max[1] + 100;
    for (let i = 0; i < 40; i++) { const p = a + (b - a) / 3, q = b - (b - a) / 3; if (pide(p) < pide(q)) b = q; else a = p; }
    const y = (a + b) / 2;
    return { distancia: pide(y), y };
}

/** Regresa { T, escena, camara, pivote, pintar, destruir } o null si no se pudo cargar Three.js. */
export async function crearVisor(caja, { fov = 30, velocidad = 0.25, limite = Infinity, arrastrar = true, alCuadro = null, alPerder = null } = {}) {
    const T = await cargarTres();
    if (!T || !caja.isConnected) return null;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const render = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    render.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    render.toneMapping = T.ACESFilmicToneMapping;
    const lienzo = render.domElement;
    lienzo.className = 'visor3d';
    lienzo.setAttribute('aria-hidden', 'true');
    caja.append(lienzo);

    const escena = new T.Scene(), pivote = new T.Group();
    const camara = new T.PerspectiveCamera(fov, 1, 1, 2000);
    escena.add(pivote);

    let vivo = true, aLaVista = true, id = 0, antes = 0, giro = 0, inercia = 0, sentido = 1, tomado = null, sucio = true;

    const medir = () => {
        const { clientWidth: w, clientHeight: h } = caja;
        if (!w || !h) return;
        render.setSize(w, h, false);
        camara.aspect = w / h;
        camara.updateProjectionMatrix();
        pintar();
    };
    const cuadro = (t) => {
        id = 0;
        if (!vivo || !aLaVista || document.hidden) return;
        const dt = Math.min(0.1, (t - antes) / 1000);
        if (t - antes >= CUADRO_MS - 2) {
            antes = t;
            const tapado = document.body.classList.contains('con-hoja');
            if (!tapado && !tomado && !quieto) {
                giro += (velocidad * sentido + inercia) * dt;
                inercia *= Math.exp(-3 * dt);
                if (giro > limite) { giro = limite; sentido = -1; inercia = 0; }
                if (giro < -limite) { giro = -limite; sentido = 1; inercia = 0; }
                if (velocidad || Math.abs(inercia) > 0.001) sucio = true;
            }
            if (!tapado && alCuadro?.(t / 1000, dt, quieto)) sucio = true;
            if (sucio && !tapado) { sucio = false; pivote.rotation.y = giro; render.render(escena, camara); }
        }
        // Quieto y sin nada que pintar: el ciclo se detiene hasta el siguiente cambio
        if (!quieto || sucio || tomado) id = requestAnimationFrame(cuadro);
    };
    const seguir = () => { if (vivo && !id) id = requestAnimationFrame(cuadro); };
    function pintar() { sucio = true; seguir(); }

    // Arrastre horizontal; el vertical sigue desplazando la página (touch-action: pan-y)
    const bajar = (e) => { if (e.button) return; tomado = { x: e.clientX, t: e.timeStamp }; inercia = 0; lienzo.setPointerCapture(e.pointerId); };
    const mover = (e) => {
        if (!tomado) return;
        const d = giroPorArrastre(e.clientX - tomado.x, caja.clientWidth);
        giro = Math.max(-limite, Math.min(limite, giro + d));
        inercia = Math.max(-4, Math.min(4, d / Math.max(0.008, (e.timeStamp - tomado.t) / 1000)));
        tomado = { x: e.clientX, t: e.timeStamp };
        pintar();
    };
    const soltar = () => { tomado = null; seguir(); };
    if (arrastrar) {
        lienzo.addEventListener('pointerdown', bajar);
        lienzo.addEventListener('pointermove', mover);
        lienzo.addEventListener('pointerup', soltar);
        lienzo.addEventListener('pointercancel', soltar);
    }
    const mirador = new IntersectionObserver(([e]) => { aLaVista = e.isIntersecting; if (aLaVista) pintar(); });
    mirador.observe(caja);
    const regla = new ResizeObserver(medir);
    regla.observe(caja);
    document.addEventListener('visibilitychange', pintar);

    const destruir = () => {
        if (!vivo) return;
        vivo = false;
        cancelAnimationFrame(id);
        mirador.disconnect();
        regla.disconnect();
        document.removeEventListener('visibilitychange', pintar);
        escena.traverse(o => {
            o.geometry?.dispose();
            for (const m of [o.material].flat()) { m?.map?.dispose(); m?.emissiveMap?.dispose(); m?.dispose?.(); }
        });
        escena.environment?.dispose();
        render.dispose();
        render.forceContextLoss();
        lienzo.remove();
    };
    lienzo.addEventListener('webglcontextlost', () => { if (vivo) { destruir(); alPerder?.(); } });
    medir();
    return { T, render, escena, camara, pivote, pintar, destruir };
}

/** Reflejos de estudio para los metales: cajas de luz alrededor, sin descargar ninguna imagen. */
export function ponerReflejos({ T, render, escena }, cajas) {
    const cuarto = new T.Scene();
    cuarto.background = new T.Color(0x4a3a1c);
    for (const [x, y, z, ancho, alto, fuerza] of cajas) {
        const panel = new T.Mesh(new T.PlaneGeometry(ancho, alto), new T.MeshBasicMaterial({ side: T.DoubleSide }));
        panel.material.color.setRGB(fuerza, fuerza * 0.95, fuerza * 0.85);
        panel.position.set(x, y, z);
        panel.lookAt(0, 0, 0);
        cuarto.add(panel);
    }
    const pmrem = new T.PMREMGenerator(render);
    escena.environment = pmrem.fromScene(cuarto, 0.03).texture;
    pmrem.dispose();
    cuarto.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); });
}

/** Rectángulo con un dibujo de canvas, puesto apenas delante de la pantalla o placa del modelo. */
export function crearLetrero(T, pantalla, { alto = 256, material }) {
    const lienzo = document.createElement('canvas');
    lienzo.height = alto;
    lienzo.width = Math.round(alto * pantalla.ancho / pantalla.alto);
    const textura = new T.CanvasTexture(lienzo);
    textura.colorSpace = T.SRGBColorSpace;
    textura.anisotropy = 4;
    const malla = new T.Mesh(new T.PlaneGeometry(pantalla.ancho, pantalla.alto), material(textura));
    const n = new T.Vector3(...pantalla.normal).normalize();
    malla.position.set(...pantalla.centro).addScaledVector(n, 0.15);
    malla.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), n);
    return { malla, dibujar(f) { const c = lienzo.getContext('2d'); c.clearRect(0, 0, lienzo.width, alto); f(c, lienzo.width, alto); textura.needsUpdate = true; } };
}

/** Escribe [texto] al centro, encogiéndolo para que quepa en [ancho]; si no cabe ni al mínimo, lo corta con «…». */
export function textoAjustado(c, texto, x, y, ancho, { tam, minimo = tam * 0.45, fuente = (t) => `italic 900 ${t}px 'Saira Condensed', 'Saira', sans-serif` }) {
    let t = tam, s = String(texto || '');
    c.font = fuente(t);
    while (t > minimo && c.measureText(s).width > ancho) { t = Math.max(minimo, t * 0.93); c.font = fuente(t); }
    if (c.measureText(s).width > ancho) {
        while (s.length > 1 && c.measureText(s + '…').width > ancho) s = s.slice(0, -1).trimEnd();
        s += '…';
    }
    c.fillText(s, x, y);
    return s;
}
