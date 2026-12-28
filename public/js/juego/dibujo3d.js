// Copa Cantera: dibuja el partido en 3D (Three.js) con la misma interfaz que crearDibujo de
// dibujo.js, para que partida.js no note la diferencia. El mundo (cancha, estadio, jugadores,
// balón, árbitro y clima) va en un canvas WebGL debajo; encima, el canvas de siempre pinta en 2D
// los efectos y avisos (mira, flechas de pase, nombres, barras, poderes, partículas, radar…)
// proyectados con la cámara 3D. Solo lee el estado del partido; no lo cambia.
import { crearDibujo, UNIFORMES } from './dibujo.js';
import { aMundo, poseJugador, metaCamara, camaraCompleta, pixelesPorMetro } from './vista3d.js';
import { crearModelos, rasgos3d, PIEL, PELO } from './modelos3d.js';
import { baseLista, crearModelosFutbolista } from './personaje3d.js';
import { crearEstadio } from './estadio3d.js';
import { nuevoArbitro, moverArbitro } from './arbitro.js';
import { SUPER } from './superpoderes.js';
import { PODERES, ESCALA_GIGANTE } from './poderes.js';
import { LARGO } from './cancha.js';

const FOV = 30;
const ELEVACION = 0.5;            // ángulo de la cámara sobre la cancha (rad): vista desde la tribuna
const ELEVACION_REPETICION = 0.32;

/** Oscurece un color #rrggbb (short del portero, como en la vista clásica). */
function oscurecer(hex, f) {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return hex;
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.round(v * f).toString(16).padStart(2, '0');
    return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

/**
 * Colores de un jugador. Piel, pelo y peinado salen de su id (`rasgos3d`), así se ve igual que su
 * avatar del gacha; si no tiene id, de su lugar en el equipo.
 */
export function coloresJugador(j, u) {
    const portero = j.rol === 'portero';
    const camisa = portero ? u.portero : u.camisa;
    const r = j.s?.id ? rasgos3d(j.s.id) : { piel: PIEL[(j.slot + j.eq * 2) % PIEL.length], pelo: PELO[(j.slot * 3 + j.eq) % PELO.length], peinado: (j.slot * 2 + j.eq) % 5 };
    return {
        id: j.s?.id || null, numero: j.dorsal ?? '',
        piel: r.piel, pelo: r.pelo, peinado: r.peinado, camisa, short: portero ? oscurecer(camisa, 0.55) : u.short,
        medias: portero ? camisa : u.medias, franja: portero ? null : (u.franja || null), guantes: portero,
    };
}

/**
 * Crea el dibujo 3D sobre `canvas` (el 2D del partido). `T` = la librería Three.js ya cargada.
 * Si WebGL falla al crearse, lanza un error (partida.js entonces usa la vista clásica).
 */
export function crearDibujo3d(canvas, T) {
    // Canvas WebGL debajo del 2D (el 2D sigue recibiendo los toques)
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
    render.outputColorSpace = T.SRGBColorSpace;
    render.shadowMap.enabled = true;
    render.shadowMap.type = T.PCFSoftShadowMap;

    const escena = new T.Scene();
    const camara = new T.PerspectiveCamera(FOV, 16 / 9, 0.5, 260);
    const modelos = crearModelos(T);
    let alta = true;
    const estadio = crearEstadio(T, escena, modelos, alta);
    const cam = { x: 0, z: 0, distancia: 25, elevacion: ELEVACION, zoom: 1, zoomCamara: 1, iniciada: false };
    let ancho = 0, alto = 0;

    // Proyección de la cámara 3D para la capa 2D (en pixeles CSS del canvas)
    const v = new T.Vector3(), adelante = new T.Vector3();
    const capa = {
        proyectar(x, y, z = 0) {
            const [X, Y, Z] = aMundo(x, y, z);
            v.set(X, Y, Z);
            const prof = v.clone().sub(camara.position).dot(adelante);
            if (prof < 0.3) return { x: -9999, y: -9999, k: 1 };
            v.project(camara);
            return { x: (v.x + 1) / 2 * ancho, y: (1 - v.y) / 2 * alto, k: pixelesPorMetro(alto, prof, FOV) };
        },
        escala() { return pixelesPorMetro(alto, cam.distancia, FOV); },
    };
    // En localhost: la escena a la mano en la consola para revisar (como window.copaDepuracion)
    if (location.hostname === 'localhost') window.copa3d = { render, escena, camara, T };
    const capa2d = crearDibujo(canvas, capa);
    const est = capa2d.estado;

    // Jugadores, árbitro y balón (se arman en el primer cuadro, cuando se conocen los uniformes)
    let figuras = [];
    let arbitro = null;
    const datosArbitro = nuevoArbitro();
    const balon = modelos.balon();
    escena.add(balon.grupo, balon.sombra);

    // En el gacha juegan los mismos futbolistas de los avatares (personaje3d.js) si su modelo ya cargó;
    // en el torneo normal (o si todavía no carga) sigue el muñeco de siempre.
    let futbolistas = null;
    const fabDe = (m) => (m?.nuevo ? futbolistas : modelos);
    function armar(partido, uniformes) {
        for (const f of figuras) { escena.remove(f.raiz, f.sombra); f.liberar?.(); }
        const b = partido.gacha || partido.futbolistas ? baseLista() : null;
        if (b && !futbolistas) futbolistas = crearModelosFutbolista(modelos, b);
        const fab = b ? futbolistas : modelos;
        figuras = partido.jugadores.map(j => {
            const m = fab.jugador(coloresJugador(j, uniformes[j.eq] || UNIFORMES[0]));
            escena.add(m.raiz, m.sombra);
            cabeza(m);
            return m;
        });
        if (!arbitro) {
            arbitro = fab.jugador({ id: 'arbitro-cantera', arbitro: true, piel: PIEL[2], pelo: PELO[3], peinado: 3, camisa: '#facc15', short: '#111111', medias: '#111111', franja: '#111111', guantes: false });
            escena.add(arbitro.raiz, arbitro.sombra);
        }
        sombrasReales(alta);
    }

    const cabeza = (m) => { const c = m.futbolista?.huesos.cabeza; if (c && cabezon !== 1) { c.userData.escala ??= c.scale.x; c.scale.setScalar(c.userData.escala * cabezon); } };
    let cabezon = 1;          // en el gacha, la cabeza un poco más grande (caricatura)
    /** Con gráficos altos: sombras de verdad; con ligeros: sombras redondas (más baratas). */
    function sombrasReales(si) {
        render.shadowMap.enabled = si;
        for (const f of [...figuras, arbitro].filter(Boolean)) {
            f.sombra.visible = !si;
            f.raiz.traverse(o => { if (o.isMesh) o.castShadow = si; });
        }
        estadio.calidad(si);
        render.setPixelRatio(Math.min(window.devicePixelRatio || 1, si ? 2 : 1.25));
        if (ancho) render.setSize(ancho, alto, false);
    }

    function ajustar() {
        capa2d.ajustar();
        const r = canvas.getBoundingClientRect();
        ancho = r.width; alto = r.height;
        render.setPixelRatio(Math.min(window.devicePixelRatio || 1, alta ? 2 : 1.25));
        render.setSize(ancho, alto, false);
        camara.aspect = ancho / Math.max(1, alto);
        camara.updateProjectionMatrix();
    }

    function moverCamara(partido, dt) {
        const b = partido.balon;
        const cercaArco = Math.min(b.y, LARGO - b.y) < 11 && partido.fase !== 'saque';
        const zoomMeta = partido.repeticion ? 1.35 : partido.fase === 'gol' ? 1.25 : cercaArco ? 1.1 : 1;
        cam.zoom += (zoomMeta - cam.zoom) * Math.min(1, dt * 3);
        if (est.completa) cam.zoom = 1;
        const meta = est.completa ? camaraCompleta(camara.aspect, FOV, ELEVACION) : metaCamara(partido, cam.zoom * est.zoomCamara, camara.aspect, FOV);
        const f = cam.iniciada ? Math.min(1, dt * 5) : 1;
        cam.iniciada = true;
        cam.x += (meta.x - cam.x) * f;
        cam.z += (meta.z - cam.z) * Math.min(1, f * 0.8);
        cam.distancia += (meta.distancia - cam.distancia) * Math.min(1, dt * 3);
        const elevMeta = partido.repeticion ? ELEVACION_REPETICION : ELEVACION;
        cam.elevacion += (elevMeta - cam.elevacion) * Math.min(1, dt * 2);
        let sx = 0, sy = 0;
        if (est.sacudida > 0) {
            est.sacudida -= dt;
            sx = (Math.random() - 0.5) * 0.5 * est.sacudida;
            sy = (Math.random() - 0.5) * 0.5 * est.sacudida;
        }
        camara.position.set(cam.x + sx, cam.distancia * Math.sin(cam.elevacion) + 0.6 + sy, cam.z + cam.distancia * Math.cos(cam.elevacion));
        camara.lookAt(cam.x + sx, 1.4, cam.z);
        camara.updateMatrixWorld();
        camara.getWorldDirection(adelante);
    }

    function ponerJugadores(partido, uniformes, reloj) {
        partido.jugadores.forEach((j, i) => {
            const m = figuras[i];
            if (!m) return;
            fabDe(m).vestir(m, coloresJugador(j, uniformes[j.eq] || UNIFORMES[0]));
            const enBanca = j.fuera > 0;
            const pose = poseJugador(j, partido, reloj, est.tGol, enBanca);
            fabDe(m).posar(m, pose, j.electrocutado > 0 && !enBanca);
            const [X, , Z] = aMundo(j.x, j.y);
            m.raiz.position.set(X, 0, Z);
            m.sombra.position.set(X, 0.012, Z);
            m.sombra.scale.setScalar(0.95 * pose.escala);
            m.sombra.material.opacity = Math.max(0.2, 1 - pose.alzado);
        });
    }

    function ponerArbitro(partido, dt) {
        if (!arbitro) return;
        const a = moverArbitro(datosArbitro, partido.balon, dt);
        const amonestado = partido.jugadores.find(j => j.tarjeta && j.tarjeta.t > 1);
        const rapidez = Math.hypot(a.vx, a.vy);
        const dir = amonestado ? { x: amonestado.x - a.x, y: amonestado.y - a.y } : rapidez > 0.3 ? { x: a.vx, y: a.vy } : { x: partido.balon.x - a.x, y: partido.balon.y - a.y };
        const pose = poseJugador({ ...a, dir, eq: 0, i: -1, rol: 'arbitro', carrera: amonestado ? 0 : a.carrera }, { super: [] }, est.reloj);
        if (amonestado) { pose.corre = 0; pose.brazos = 'normal'; }
        fabDe(arbitro).posar(arbitro, pose);
        // Levanta la tarjeta con el brazo derecho
        const tarjeta = arbitro.partes.tarjeta;
        tarjeta.visible = !!amonestado;
        if (amonestado) {
            arbitro.partes.brazoD.hombro.rotation.set(-Math.PI * 0.95, 0, -0.15);
            arbitro.partes.brazoD.codo.rotation.x = 0;
            tarjeta.material = modelos.mat(amonestado.tarjeta.color === 'roja' ? '#ef4444' : '#facc15');
        }
        const [X, , Z] = aMundo(a.x, a.y);
        arbitro.raiz.position.set(X, 0, Z);
        arbitro.sombra.position.set(X, 0.012, Z);
    }

    function ponerBalon(b, dt) {
        const efecto = b.efecto || (b.fuego ? { poder: 'fuego', t: 0 } : b.meteoro && b.tipo === 'tiro' ? { poder: 'meteoro', t: 0 } : null);
        const escala = efecto && efecto.poder === 'gigante' ? 1 + (ESCALA_GIGANTE - 1) * Math.min(1, efecto.t / 0.15) : 1;
        const [X, Y, Z] = aMundo(b.x, b.y, (b.z || 0) + 0.22 * escala);
        balon.grupo.position.set(X, Y, Z);
        balon.grupo.scale.setScalar(escala);
        balon.estilo(est.balonEstilo);
        // Gira rodando hacia donde va (en la repetición también, con su velocidad guardada)
        const vX = -(b.vy || 0), vZ = b.vx || 0, rapidez = Math.hypot(vX, vZ);
        if (rapidez > 0.05) {
            const eje = new T.Vector3(vZ, 0, -vX).normalize();
            balon.giro.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(eje, rapidez * dt / (0.22 * escala)));
        }
        const fantasma = efecto && efecto.poder === 'fantasma' && efecto.t > 0.08 && efecto.t < 0.5;
        balon.opacidad(fantasma ? 0.12 : 1);
        if (efecto && !fantasma) {
            const color = efecto.poder === 'meteoro' ? SUPER.meteoro.color : (PODERES[efecto.poder] || PODERES.fuego).color;
            balon.brillo.visible = true;
            balon.brillo.material.color.set(color);
            balon.brillo.scale.setScalar((1.1 + 0.15 * Math.sin(est.reloj * 20)) * (escala > 1.2 ? 1.6 : 1));
        } else balon.brillo.visible = false;
        const altura = Math.min(1, (b.z || 0) / 3);
        balon.sombra.position.set(X, 0.014, Z);
        balon.sombra.scale.setScalar((0.6 - altura * 0.25) * escala);
        balon.sombra.material.opacity = 1 - altura * 0.5;
    }

    // Fútbol Loco: cajas sorpresa que giran sobre la cancha (loco.js)
    let cajas = null;
    function ponerCajas(partido) {
        if (!partido.loco) return;
        if (!cajas) {
            cajas = [];
            import('./objetos3d.js').then(o => { const f = o.construir(T); for (let i = 0; i < 3; i++) { const c = f.crear('pregunta'); c.scale.setScalar(0.42); c.traverse(m => { if (m.isMesh) m.castShadow = true; }); c.visible = false; escena.add(c); cajas.push(c); } }).catch(() => {});
        }
        cajas.forEach((c, i) => {
            const q = partido.loco.cajas[i]; c.visible = !!q; if (!q) return;
            const cae = Math.min(1, q.t / 0.5), [X, , Z] = aMundo(q.x, q.y);
            c.position.set(X, 0.75 + (1 - cae) * (1 - cae) * 9 + Math.sin(est.reloj * 4 + i) * 0.12, Z); c.rotation.y = est.reloj * 2.2 + i;
        });
    }

    function dibujar(partido, dt, uniformes) {
        if (!ancho) ajustar();
        if (figuras.length !== partido.jugadores.length) armar(partido, uniformes);
        if (partido.clima) est.clima = partido.clima;
        estadio.clima(est.clima, alta);
        moverCamara(partido, dt);
        ponerJugadores(partido, uniformes, est.reloj);
        ponerArbitro(partido, dt);
        ponerBalon(partido.balon, dt);
        ponerCajas(partido);
        estadio.actualizar({ dt, reloj: est.reloj, euforia: est.euforia, red: est.red, partido, centroX: cam.x, alta });
        render.render(escena, camara);
        // Encima: efectos y avisos en 2D con la misma cámara
        capa2d.dibujar(partido, dt, uniformes);
    }

    return {
        ...capa2d,
        ajustar,
        /** Estadio de día con colores de juguete y jugadores cabezones (juego gacha). */
        fiesta() {
            cabezon = 1.28;
            for (const f of figuras) cabeza(f);
            import('./objetos3d.js').then(o => estadio.fiesta(o.construir(T))).catch((e) => console.warn('Estadio sin decorado', e));
        },
        pasto(colores = null) { capa2d.pasto(colores); estadio.pasto(colores); },
        calidad(c) {
            capa2d.calidad(c);
            const nueva = c !== 'baja';
            if (nueva === alta) return;
            alta = nueva;
            sombrasReales(alta);
        },
        centrar(partido) {
            capa2d.centrar(partido);
            Object.assign(datosArbitro, nuevoArbitro());
            cam.iniciada = false;
            if (partido.clima) est.clima = partido.clima;
        },
        dibujar,
        /** Quita el canvas 3D y libera la memoria de la tarjeta de video. */
        destruir() {
            for (const f of [...figuras, arbitro]) f?.liberar?.();
            render.dispose();
            render.forceContextLoss?.();
            lienzo.remove();
            const ctx = canvas.getContext('2d');
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        },
        tresd: true,
    };
}
