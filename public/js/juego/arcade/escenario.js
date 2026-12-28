// Copa Cantera · Arcade: el escenario que comparten los minijuegos. Pone el mundo 3D (cielo, luces, palmeras y las
// canchas del complejo), el ciclo de cuadros, los toques y teclas, el marcador, las letras que saltan, el confeti,
// la sacudida, la pausa al impacto y la cámara lenta. Cada minijuego (tiro.js, guantes.js…) exporta `crear(m)` y
// regresa { cuadro(dt), toque(fase, punto), tecla(k, abajo), hechos() }; todo lo que necesita está en `m`.
import { cargarTres } from '../tres.js';
import { construir } from '../objetos3d.js';
import { cargarModelo } from '../../public-index/modelo3d.js';
import { armarPadel, PADEL_POR_METRO } from '../../estreno/padel3d.js';
import { PISOS, materialesVivos, texturaCielo, nube } from '../complejo/colores3d.js';
import { ponerPose } from '../poses3d.js';
import { cargarBase, crearFutbolista, configDesdeId, articular } from '../personaje3d.js';

/** Unidades de las maquetas de fútbol por metro del juego. */
export const POR_METRO = 3.9;
const CONFETI = 150, ALTO_JUGADOR = 0.82;
const COLORES = ['#ff4b55', '#ffd23f', '#3ddc62', '#3fc6ff', '#ffffff', '#3478ff'];
const POSE = { x: 0, y: 0, aplasta: 1, giro: 0, ladeo: 0, inclina: 0, cabeza: 0, hombroI: 0, hombroD: 0, abreI: 0.15, abreD: 0.15, codoI: 0.3, codoD: 0.3, musloI: 0, musloD: 0, rodillaI: 0, rodillaD: 0 };

/** Pose de correr en el momento `t` (en pasos). */
export function poseCorrer(t, fuerza = 1) {
    const s = Math.sin(t * Math.PI * 2) * fuerza;
    return { y: Math.abs(Math.cos(t * Math.PI * 2)) * 0.09 * fuerza, inclina: 0.2 * fuerza, musloI: Math.max(-0.5, s) * 1.15, rodillaI: -Math.max(0.15, -s + 0.4) * 1.3 * fuerza, musloD: Math.max(-0.5, -s) * 1.15, rodillaD: -Math.max(0.15, s + 0.4) * 1.3 * fuerza, hombroI: -s, hombroD: s, codoI: 1.4, codoD: 1.4 };
}

/**
 * `caja`: el elemento del mundo; `ui`: { puntos, izq, combo, aviso, flotantes, botones } del marcador. `alTerminar({ puntos,
 * hechos })`. `gente(n)` regresa jugadores reales [{ id, nombre }] para los personajes. Null si no hay 3D.
 */
export async function montarEscenario({ caja, ui, calidad = () => 'alta', sonar = () => {}, vibrar = () => {}, gente = () => [], alTerminar }) {
    const T = await cargarTres();
    if (!T) return null;
    const base = await cargarBase().catch(() => null);
    const alta = calidad() !== 'baja', quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lienzo = document.createElement('canvas');
    caja.replaceChildren(lienzo);
    const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
    render.outputColorSpace = T.SRGBColorSpace;
    render.shadowMap.enabled = alta; render.shadowMap.type = T.PCFShadowMap;
    const escena = new T.Scene(), camara = new T.PerspectiveCamera(45, 2, 0.1, 400), f = construir(T);
    const liberar = [];
    const cam = { pos: new T.Vector3(0, 5, 12), mira: new T.Vector3(), ancho: 10, alto: 6, dist: 12, sacude: 0 };
    let W = 1, H = 1, puntos = 0, visto = 0, fin = false, pausado = false, congelado = 0, lento = 1, lentoT = 0, t = 0;

    // ------------------------------------------------------------ Mundo
    let sol = null;
    function cielo({ colores = ['#1c86ff', '#7fd6ff', '#e9fbff'], suelo = '#79dd58', niebla = [40, 150], sombra = 14, sobre = [0, 0, 0] } = {}) {
        escena.background = texturaCielo(T, colores);
        escena.fog = new T.Fog(colores[2], ...niebla);
        escena.add(new T.HemisphereLight('#ffffff', '#9fd08a', 1.9));
        sol = new T.DirectionalLight('#fff3d2', 2.4);
        sol.position.set(sobre[0] - 9, 18, sobre[2] + 10); sol.target.position.set(...sobre);
        if (alta) {
            sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.04;
            Object.assign(sol.shadow.camera, { left: -sombra, right: sombra, top: sombra, bottom: -sombra, near: 1, far: 60 });
        }
        escena.add(sol, sol.target);
        const piso = new T.Mesh(new T.CircleGeometry(220, 40), new T.MeshLambertMaterial({ color: suelo }));
        piso.rotation.x = -Math.PI / 2; piso.position.y = -2.1; escena.add(piso);
        const blanco = f.mat('#ffffff', { luz: 0.35, rugoso: 1 });
        for (const [x, y, z, k] of [[-30, 17, -62, 5], [-6, 22, -74, 6.5], [22, 18, -66, 5], [44, 21, -70, 6]]) { const n = nube(T, f, blanco); n.position.set(x, y, z); n.scale.setScalar(k); escena.add(n); }
    }
    const sombras = (o, da = true, recibe = false) => { o.traverse(m => { if (m.isMesh) { m.castShadow = da && !m.material.transparent; if (recibe) m.receiveShadow = true; } }); return o; };
    /** Maqueta de una cancha de fútbol, a lo largo de Z, en metros. Con `linea` esa línea de gol queda en z = 0. */
    async function cancha(id, linea = 0) {
        const { grupo, mallas } = await cargarModelo(T, `cancha-${id}`, materialesVivos(T, PISOS[id]));
        if (fin) return null;
        for (const rol of ['scoreboard', 'screen']) for (const m of mallas[rol] || []) m.visible = false;
        grupo.rotation.y = Math.PI / 2; grupo.scale.setScalar(1 / POR_METRO); grupo.position.z = linea / POR_METRO;
        escena.add(sombras(grupo, false, true));
        return { grupo, mallas };
    }
    /** Cancha de pádel a lo largo de Z, en metros; lo del fondo cercano se quita para que no tape. */
    function padel(id) {
        const g = armarPadel(T, PISOS[id][0], materialesVivos(T, PISOS[id]));
        g.rotation.y = -Math.PI / 2; g.scale.setScalar(1 / PADEL_POR_METRO);
        g.children.forEach(o => { if (o.position.x > 40 && o.position.y > 1.5) o.visible = false; });
        escena.add(sombras(g, false, true));
        return g;
    }
    function palmera(x, z, k = 1) {
        const g = new T.Group();
        g.add(f.pieza(f.cil(0.13, 0.24, 4.4, 8), '#c98b4b', [0, 2.2, 0], [0, 0, 0.05]));
        for (let i = 0; i < 7; i++) { const h = f.pieza(new T.ConeGeometry(0.42, 2.3, 5), i % 2 ? '#25c256' : '#3ddc62', [Math.cos(i * 0.9) * 0.95, 4.35, Math.sin(i * 0.9) * 0.95], [], { borde: false }); h.scale.z = 0.35; h.lookAt(Math.cos(i * 0.9) * 40, -22, Math.sin(i * 0.9) * 40); h.rotateX(Math.PI / 2); g.add(h); }
        g.position.set(x, -1.6, z); g.scale.setScalar(k);
        escena.add(sombras(g));
        return g;
    }

    // ------------------------------------------------------------ Personajes
    const personajes = [];
    /** Futbolista del juego (o un muñeco sencillo si su modelo no cargó). `pose(p)` cambia solo lo que se le pase. */
    function futbolista(id, { camisa = '#ff4757', short = '#ffffff', medias = camisa, portero = false, numero = 10, tam = 1, yaw = 0 } = {}) {
        const grupo = new T.Group(), raiz = new T.Group(), k = ALTO_JUGADOR * tam;
        grupo.add(raiz); escena.add(grupo);
        let partes = null;
        if (base) {
            const j = crearFutbolista(base, { ...configDesdeId(id, { uniforme: { camisa, short, medias, portero: camisa }, portero, numero }), pose: 'relajado' }, { sencillo: true });
            raiz.add(j.raiz); partes = articular(T, j); liberar.push(() => j.liberar());
        } else raiz.add(sombras(new T.Group().add(f.pieza(f.cil(0.32, 0.42, 1.2), camisa, [0, 0.7, 0]), f.pieza(f.bola(0.42), '#e8b48c', [0, 1.7, 0]))));
        const p = {
            grupo, yaw,
            pose(cambios = {}) {
                const q = { ...POSE, ...cambios };
                if (partes) ponerPose(partes, raiz, q, { escala: k, yaw: p.yaw });
                else { raiz.position.set(q.x * k, q.y * k, 0); raiz.scale.setScalar(k); raiz.rotation.set(q.inclina, p.yaw + q.giro, q.ladeo); }
            },
            quitar() { grupo.removeFromParent(); },
        };
        p.pose(); personajes.push(p);
        return p;
    }
    /** Letrero plano con texto (canvas). */
    function letrero(texto, w, h, { fondo = '#122a5e', tinta = '#ffffff' } = {}) {
        const c = document.createElement('canvas'); c.height = 128; c.width = Math.round(128 * w / h);
        const x = new T.CanvasTexture(c); x.colorSpace = T.SRGBColorSpace;
        const pintar = (s = texto) => {
            texto = s;
            const g = c.getContext('2d');
            g.fillStyle = fondo; g.fillRect(0, 0, c.width, 128);
            g.fillStyle = tinta; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "900 88px 'Saira Condensed', Saira, sans-serif";
            g.fillText(texto, c.width / 2, 70, c.width * 0.92); x.needsUpdate = true;
        };
        pintar();
        document.fonts?.load("900 40px 'Saira Condensed'").then(() => pintar()).catch(() => {});
        const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: x, toneMapped: false, side: T.DoubleSide }));
        m.userData.pintar = pintar;
        return m;
    }

    // ------------------------------------------------------------ Confeti, estela y letras que saltan
    const papel = new T.InstancedMesh(new T.PlaneGeometry(0.17, 0.12), new T.MeshBasicMaterial({ side: T.DoubleSide }), CONFETI);
    papel.frustumCulled = false; escena.add(papel);
    const aux = new T.Object3D(), tono = new T.Color();
    const trozos = Array.from({ length: CONFETI }, () => ({ t: 0, p: new T.Vector3(), v: new T.Vector3(), g: Math.random() * 6 }));
    for (let i = 0; i < CONFETI; i++) papel.setColorAt(i, tono.set(COLORES[i % 6]));
    function tronar(p, cuantos = 24, { colores = COLORES, fuerza = 1 } = {}) {
        if (!alta) cuantos = Math.ceil(cuantos / 2);
        trozos.forEach((q, i) => {
            if (q.t > 0 || cuantos-- <= 0) return;
            q.t = 0.7 + Math.random() * 0.8; q.p.copy(p); q.v.set((Math.random() - 0.5) * 9, 2 + Math.random() * 6, (Math.random() - 0.5) * 9).multiplyScalar(fuerza);
            papel.setColorAt(i, tono.set(colores[i % colores.length]));
        });
        papel.instanceColor.needsUpdate = true;
    }
    function moverConfeti(dt) {
        trozos.forEach((q, i) => {
            if (q.t > 0) { q.t -= dt; q.v.y -= 11 * dt; q.v.multiplyScalar(1 - dt * 1.2); q.p.addScaledVector(q.v, dt); aux.position.copy(q.p); aux.rotation.set(t * 7 + q.g, t * 5 + q.g, 0); aux.scale.setScalar(Math.min(1, Math.max(0, q.t) * 3)); } else aux.scale.setScalar(0);
            aux.updateMatrix(); papel.setMatrixAt(i, aux.matrix);
        });
        papel.instanceMatrix.needsUpdate = true;
    }
    /** Estela de una bola: bolitas que se encogen por donde pasó. */
    function estela(color = '#ffffff', n = alta ? 12 : 6, r = 0.16) {
        const m = new T.InstancedMesh(new T.SphereGeometry(r, 8, 6), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false }), n), lista = [];
        m.frustumCulled = false; escena.add(m);
        return {
            malla: m, color(c) { m.material.color.set(c); }, limpiar() { lista.length = 0; },
            poner(p, si = true) {
                if (si) lista.unshift(p.clone());
                if (lista.length > n || (!si && lista.length)) lista.pop();
                for (let i = 0; i < n; i++) { if (lista[i]) aux.position.copy(lista[i]); aux.rotation.set(0, 0, 0); aux.scale.setScalar(lista[i] ? 1 - i / n : 0); aux.updateMatrix(); m.setMatrixAt(i, aux.matrix); }
                m.instanceMatrix.needsUpdate = true;
            },
        };
    }
    const vista = new T.Vector3();
    const aPantalla = (p) => { vista.copy(p).project(camara); return { x: (vista.x + 1) / 2 * W, y: (1 - vista.y) / 2 * H }; };
    function flotante(texto, p, clase = '') {
        const q = p.isVector3 ? aPantalla(p) : p, e = document.createElement('b');
        e.className = `ar-flotante ${clase}`; e.textContent = texto;
        e.style.left = `${Math.max(50, Math.min(W - 50, q.x))}px`; e.style.top = `${Math.max(70, Math.min(H - 30, q.y))}px`;
        ui.flotantes.append(e); setTimeout(() => e.remove(), 900);
        if (ui.flotantes.childElementCount > 14) ui.flotantes.firstElementChild.remove();
    }
    let tAviso = 0;
    function aviso(texto, clase = '') {
        ui.aviso.textContent = texto; ui.aviso.className = `ar-aviso ${clase}`; void ui.aviso.offsetWidth; ui.aviso.classList.add('ver');
        clearTimeout(tAviso); tAviso = setTimeout(() => ui.aviso.classList.remove('ver'), 1100);
    }

    // ------------------------------------------------------------ Cámara
    /** Cámara en `pos` mirando a `mira`; siempre caben `ancho` × `alto` metros a la distancia de la mira. */
    function encuadrar(pos, mira, ancho, alto) { cam.pos.set(...pos); cam.mira.set(...mira); cam.ancho = ancho; cam.alto = alto; cam.dist = cam.pos.distanceTo(cam.mira); lente(); }
    function lente() {
        camara.aspect = W / H;
        camara.fov = Math.min(100, 2 * Math.atan(Math.max(cam.alto, cam.ancho / camara.aspect) / 2 / cam.dist) * 180 / Math.PI);
        camara.updateProjectionMatrix();
    }
    function ponerCamara(dt) {
        cam.sacude = Math.max(0, cam.sacude - dt * 2.6);
        const k = quieto ? 0 : cam.sacude * cam.sacude * 0.5;
        camara.position.copy(cam.pos); camara.position.x += (Math.random() - 0.5) * k; camara.position.y += (Math.random() - 0.5) * k;
        camara.lookAt(cam.mira); camara.updateMatrixWorld();
    }
    const rayo = new T.Raycaster(), raton = new T.Vector2(), plano = new T.Plane(), dado = new T.Vector3();
    /** Punto del mundo bajo el dedo en el plano `eje` ('x', 'y' o 'z') = `valor`; null si no lo cruza. */
    function enPlano(p, eje, valor) {
        raton.set(p.x / W * 2 - 1, 1 - p.y / H * 2); rayo.setFromCamera(raton, camara);
        plano.normal.set(+(eje === 'x'), +(eje === 'y'), +(eje === 'z')); plano.constant = -valor;
        return rayo.ray.intersectPlane(plano, dado) ? dado.clone() : null;
    }
    function medir() {
        const r = caja.getBoundingClientRect();
        W = Math.max(1, r.width); H = Math.max(1, r.height);
        render.setPixelRatio(Math.min(devicePixelRatio || 1, alta ? 1.75 : 1)); render.setSize(W, H, false);
        lente();
    }

    // ------------------------------------------------------------ Partida
    let juego = null, raf = 0, antes = 0, andando = false, lentos = [], tFin = 0, fallas = 0;
    const m = {
        T, f, escena, camara, cam, base, alta, quieto, sonar, vibrar, gente,
        cielo, cancha, padel, palmera, futbolista, letrero, sombras, tronar, estela, flotante, aviso, encuadrar, enPlano, aPantalla,
        get ancho() { return W; }, get alto() { return H; }, get parado() { return W < H; }, get puntosAhora() { return puntos; }, get t() { return t; },
        pieza: f.pieza,
        agregar(...o) { for (const x of o) { sombras(x); escena.add(x); } return o[0]; },
        /** Suma puntos; con `p` las letras saltan ahí. */
        puntos(n, p = null, texto = '', clase = '') {
            puntos = Math.max(0, puntos + Math.round(n));
            if (p) flotante(`${texto ? `${texto} ` : ''}${n >= 0 ? '+' : ''}${Math.round(n)}`, p, clase);
        },
        /** Lo de la izquierda del marcador: tiempo, vidas o marcador del partido (HTML propio del juego, sin datos de fuera). */
        estado(html) { if (ui.izq.dataset.v !== html) { ui.izq.dataset.v = html; ui.izq.innerHTML = html; } },
        combo(n, texto = 'racha') { ui.combo.hidden = n < 2; if (n >= 2 && ui.combo.dataset.n !== String(n)) { ui.combo.dataset.n = n; ui.combo.textContent = `×${n} ${texto}`; ui.combo.classList.remove('salta'); void ui.combo.offsetWidth; ui.combo.classList.add('salta'); } },
        sacudir(k) { cam.sacude = Math.min(1.2, Math.max(cam.sacude, k)); },
        /** Pausa de impacto: todo se congela unos milisegundos. */
        impacto(ms) { if (!quieto) congelado = Math.max(congelado, ms / 1000); },
        camaraLenta(factor, seg) { if (!quieto) { lento = factor; lentoT = seg; } },
        /** Botón de acción del minijuego (abajo a la derecha). Regresa { listo(si, avance) }. */
        boton(texto, fa, fn) {
            const b = document.createElement('button');
            b.type = 'button'; b.className = 'btn ar-accion'; b.innerHTML = `<i class="fa-solid ${fa}"></i> <span>${texto}</span>`;
            b.addEventListener('pointerdown', (e) => { e.preventDefault(); if (vivo() && !b.disabled) fn(); });
            b.addEventListener('keydown', (e) => { if (e.key === 'Enter' && vivo()) fn(); });
            ui.botones.append(b);
            return { listo(si, avance = 1) { b.disabled = !si; b.classList.toggle('cc-listo', si); b.style.setProperty('--avance', avance); } };
        },
        /** Termina la partida (con un respiro para ver qué pasó). */
        terminar(texto = '¡Tiempo!', gano = null) {
            if (fin) return;
            fin = true; aviso(texto, gano === false ? 'malo' : 'grande'); sonar(gano === false ? 'derrota' : 'final');
            tFin = setTimeout(() => { let h = {}; try { h = juego?.hechos?.() || {}; } catch (e) { console.error(e); } andando = false; alTerminar({ puntos, hechos: h }); }, 1300);
        },
        get termino() { return fin; },
    };
    function cuadro(ahora) {
        raf = 0;
        if (!andando) return;
        raf = requestAnimationFrame(cuadro);
        const real = (ahora - antes) / 1000;
        antes = ahora;
        let dt = Math.min(0.05, real);
        if (pausado || dt <= 0) return;
        // Si el teléfono va lento se baja la nitidez
        if (real < 0.2) { lentos.push(real); if (lentos.length > 90) { const p = lentos.reduce((a, b) => a + b) / lentos.length; lentos = []; if (p > 1 / 42) { render.setPixelRatio(Math.max(0.75, render.getPixelRatio() * 0.8)); render.setSize(W, H, false); } } }
        if (congelado > 0) { congelado -= dt; ponerCamara(dt); render.render(escena, camara); return; }
        if (lentoT > 0) { lentoT -= dt; dt *= lento; }
        t += dt;
        // Un error suelto no congela el juego; si se repite, se termina la partida con lo que llevas
        try { juego.cuadro(dt, fin); fallas = 0; } catch (e) { if (!fallas) console.error(e); if (++fallas === 40 && !fin) m.terminar('¡Hasta aquí!'); }
        moverConfeti(dt); ponerCamara(dt);
        if (visto !== puntos) { const d = puntos - visto; visto = Math.abs(d) < 3 ? puntos : visto + d * 0.25; ui.puntos.textContent = Math.round(visto).toLocaleString('es-MX'); }
        render.render(escena, camara);
    }
    const punto = (e) => { const r = caja.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now(), id: e.pointerId, dedo: e.pointerType === 'touch' }; };
    const vivo = () => andando && !pausado && !fin;
    const baja = (e) => { if (!vivo()) return; e.preventDefault(); try { caja.setPointerCapture(e.pointerId); } catch { /* ya se soltó */ } juego.toque?.('baja', punto(e)); };
    const mueve = (e) => { if (vivo()) juego.toque?.('mueve', punto(e)); };
    const sube = (e) => { if (vivo()) juego.toque?.('sube', punto(e)); };
    const TECLAS = new Set(['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'w', 'a', 's', 'd']);
    const tecla = (abajo) => (e) => { const k = e.key.toLowerCase(); if (!TECLAS.has(k) || !vivo() || e.target.closest?.('button, input')) return; e.preventDefault(); if (!e.repeat) juego.tecla?.({ w: 'arrowup', a: 'arrowleft', s: 'arrowdown', d: 'arrowright' }[k] || k, abajo); };
    const kb = tecla(true), ks = tecla(false);
    caja.addEventListener('pointerdown', baja); caja.addEventListener('pointermove', mueve);
    caja.addEventListener('pointerup', sube); caja.addEventListener('pointercancel', sube);
    window.addEventListener('keydown', kb); window.addEventListener('keyup', ks);
    const mide = new ResizeObserver(() => { medir(); juego?.medida?.(); if (juego && !andando) render.render(escena, camara); }); mide.observe(caja);
    medir();

    return {
        m,
        async preparar(crear) {
            juego = await crear(m);
            juego.medida?.(); ponerCamara(0); juego.cuadro(0.0001, false); moverConfeti(0); ponerCamara(0);
            render.compile(escena, camara); render.render(escena, camara);
        },
        empezar() { juego.empezar?.(); andando = true; antes = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(cuadro); },
        pausar(si) { pausado = si; if (!si) antes = performance.now(); },
        /** Suelta el 3D y los eventos. */
        destruir() {
            fin = true; andando = false; cancelAnimationFrame(raf); mide.disconnect(); clearTimeout(tAviso); clearTimeout(tFin);   // salir justo al terminar no muestra el resultado encima de otra pantalla
            caja.removeEventListener('pointerdown', baja); caja.removeEventListener('pointermove', mueve);
            caja.removeEventListener('pointerup', sube); caja.removeEventListener('pointercancel', sube);
            window.removeEventListener('keydown', kb); window.removeEventListener('keyup', ks);
            for (const g of liberar) g();
            ui.flotantes.replaceChildren(); ui.botones.replaceChildren(); ui.combo.hidden = true; ui.izq.innerHTML = ''; delete ui.izq.dataset.v; ui.aviso.classList.remove('ver');
            render.dispose(); render.forceContextLoss?.(); lienzo.remove();
        },
        info: () => ({ ...render.info.render, ...render.info.memory }),
    };
}

export const vidasHtml = (n, total, icono = 'fa-heart') => `<span class="ar-vidas" role="img" aria-label="${n} de ${total}">${Array.from({ length: total }, (_, i) => `<i class="fa-solid ${icono}${i < n ? '' : ' ido'}"></i>`).join('')}</span>`;
export const relojHtml = (s) => `<span class="ar-reloj${s <= 10 ? ' poco' : ''}"><i class="fa-solid fa-stopwatch"></i> ${Math.max(0, Math.ceil(s))}</span>`;
