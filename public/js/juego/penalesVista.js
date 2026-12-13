// Copa Cantera: tanda de penales jugable, de frente a la portería y dibujada en canvas.
// Al tirar: toca (o arrastra) donde quieres tirar dentro de la portería, mantén para cargar la
// potencia (sube y baja) y suelta. Al atajar: toca hacia dónde se lanza tu portero.
// En computadora: flechas para apuntar o lanzarse y K (o espacio) para cargar y tirar.
// La lógica (resultado, máquina, marcador) está en penales.js. Con `tres` (Three.js) el mundo se
// pinta en 3D (penales3d.js) y este canvas queda encima, transparente, con la mira y los letreros.
import { crearPenales3d } from './penales3d.js';
import { crearTanda, turno, registrar, marcadorTanda, tirarPenalApuntado, apunteMaquina, lanzamientoMaquina } from './penales.js';
import { sonar, vibrar } from './sonido.js';
import { spriteFrente, aImagen, PIE_X, PIE_Y, ALTO_JUGADOR_PX, ANCHO_SPRITE, ALTO_SPRITE } from './sprite.js';

const PIEL = '#e0ac69';

/**
 * Juega la tanda en `canvas`. `tiradores(lado, ronda)` regresa al jugador que tira; `porteros` =
 * { mio, suyo }; `reflejos` = { mio, suyo }; `uniformes` = [participante, rival].
 * `alTirar(tira, resultado)` suma los puntos; `alTerminar(gano)` al decidirse.
 * `tres` (opcional) = Three.js ya cargado para verla en 3D; `clima` y `calidad` para la vista 3D.
 */
export function jugarTanda({ canvas, rnd, tiradores, porteros, reflejos, uniformes, alTirar, alCambio, alTerminar, tres = null, clima, calidad, gacha = false }) {
    const ctx = canvas.getContext('2d');
    let vista3d = null;
    if (tres) {
        try { vista3d = crearPenales3d(canvas, tres, { clima, calidad, gacha }); } catch (e) { console.warn('Copa Cantera: penales sin 3D', e); }
    }
    const tanda = crearTanda();
    let ronda = 0;
    let ancho = 0, alto = 0, dpr = 1;
    const est = {
        apunte: { x: 0.55, y: 0.45 }, cargando: false, tCarga: 0, potencia: 0,
        tiro: null,          // { desde, hasta: {x,y}, t, dura, resultado, lanzamiento }
        mensaje: '', tMensaje: 0, raf: 0, ultimo: performance.now(), espera: 0, terminado: false, reloj: 0,
    };

    function ajustar() {
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        const r = canvas.getBoundingClientRect();
        ancho = r.width; alto = r.height;
        canvas.width = Math.round(ancho * dpr); canvas.height = Math.round(alto * dpr);
        vista3d?.ajustar();
    }

    /** Medidas de la portería en pantalla. */
    function geo() {
        const gw = Math.min(ancho * 0.6, alto * 1.45);
        const gh = gw / 3.33 * 1.25;
        const cx = ancho / 2, base = alto * 0.2 + gh;
        return { gw, gh, cx, base, izq: cx - gw / 2, der: cx + gw / 2, arriba: base - gh, punto: { x: cx, y: alto * 0.9 } };
    }
    const aPantalla = (g, x, y) => vista3d ? vista3d.aPantalla(x, y) : { x: g.cx + x * g.gw / 2, y: g.base - y * g.gh };
    const desdePantalla = (g, px, py) => vista3d ? vista3d.desdePantalla(px, py) : { x: (px - g.cx) / (g.gw / 2), y: (g.base - py) / g.gh };

    const tira = () => turno(tanda) === 'mio';

    function dibujarFondo(g) {
        const cielo = ctx.createLinearGradient(0, 0, 0, g.base);
        cielo.addColorStop(0, '#05070c'); cielo.addColorStop(1, '#1b2130');
        ctx.fillStyle = cielo; ctx.fillRect(0, 0, ancho, g.base);
        // Público
        for (let fila = 0; fila < 6; fila++) {
            for (let i = 0; i < 60; i++) {
                const x = (i + (fila % 2) * 0.5) / 60 * ancho;
                const y = g.arriba - 18 - fila * 12 + Math.sin(est.reloj * 3 + i + fila) * 1.2;
                ctx.fillStyle = ['#d22a2d', '#ffffff', '#facc15', '#2563eb', '#16a34a'][(i * 7 + fila * 3) % 5];
                ctx.fillRect(x, y, 6, 8);
                ctx.fillStyle = PIEL;
                ctx.beginPath(); ctx.arc(x + 3, y - 3, 3, 0, Math.PI * 2); ctx.fill();
            }
        }
        // Pared con publicidad
        ctx.fillStyle = '#1b1f2a'; ctx.fillRect(0, g.arriba - 6, ancho, g.gh * 0.35);
        ctx.fillStyle = '#d22a2d'; ctx.fillRect(0, g.arriba - 6, ancho, 4);
        // Pasto
        const pasto = ctx.createLinearGradient(0, g.base, 0, alto);
        pasto.addColorStop(0, '#2b8a37'); pasto.addColorStop(1, '#35a043');
        ctx.fillStyle = pasto; ctx.fillRect(0, g.base - g.gh * 0.65, ancho, alto);
        for (let i = 0; i < 8; i++) {
            if (i % 2) continue;
            ctx.fillStyle = 'rgba(255,255,255,.04)';
            const y0 = g.base + (alto - g.base) * (i / 8) ** 1.6, y1 = g.base + (alto - g.base) * ((i + 1) / 8) ** 1.6;
            ctx.fillRect(0, y0, ancho, y1 - y0);
        }
        // Líneas: línea de gol, área y punto penal
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, g.base); ctx.lineTo(ancho, g.base); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(g.cx, g.base, g.gw * 0.95, (alto - g.base) * 0.75, 0, 0, Math.PI); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.ellipse(g.punto.x, g.punto.y + 6, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
    }

    function dibujarPorteria(g) {
        // Red
        ctx.fillStyle = 'rgba(255,255,255,.08)';
        ctx.fillRect(g.izq, g.arriba, g.gw, g.gh);
        ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
        const temblor = est.tiro && est.tiro.t >= est.tiro.dura && est.tiro.resultado === 'gol' ? Math.sin(est.reloj * 40) * 3 : 0;
        for (let i = 1; i < 16; i++) { const x = g.izq + g.gw * i / 16; ctx.beginPath(); ctx.moveTo(x + temblor, g.arriba); ctx.lineTo(x - temblor, g.base); ctx.stroke(); }
        for (let i = 1; i < 6; i++) { const y = g.arriba + g.gh * i / 6; ctx.beginPath(); ctx.moveTo(g.izq, y + temblor); ctx.lineTo(g.der, y + temblor); ctx.stroke(); }
        // Postes con volumen
        for (const [w, c] of [[11, '#94a3b8'], [7, '#ffffff']]) {
            ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(g.izq, g.base); ctx.lineTo(g.izq, g.arriba); ctx.lineTo(g.der, g.arriba); ctx.lineTo(g.der, g.base); ctx.stroke();
        }
    }

    // Sprites estilo 16 bits gorditos y suavizados (sprite.js), guardados por colores y pose
    const sprites = new Map();
    function sprite(o) {
        const clave = Object.values(o).join('|');
        if (!sprites.has(clave)) sprites.set(clave, aImagen(spriteFrente(o)));
        return sprites.get(clave);
    }

    function pintar(img, x, y, alto, giro = 0) {
        const esc = alto / ALTO_JUGADOR_PX;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(giro);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.scale(esc, esc);
        ctx.drawImage(img, -PIE_X, -PIE_Y, ANCHO_SPRITE, ALTO_SPRITE);
        ctx.restore();
    }

    function dibujarPortero(g, u, lanzamiento, avance) {
        // Se lanza hacia `lanzamiento` (-1..1) según el avance del tiro (0..1)
        const h = g.gh * 0.78;
        const meta = aPantalla(g, lanzamiento * 0.78, 0);
        const t = Math.min(1, avance * 1.4);
        const x = g.cx + (meta.x - g.cx) * t;
        const giro = lanzamiento === 0 ? 0 : Math.sign(lanzamiento) * t * 1.2;
        const salto = Math.sin(t * Math.PI) * h * (Math.abs(lanzamiento) > 0.3 ? 0.35 : 0.15);
        ctx.fillStyle = 'rgba(0,0,0,.25)';
        ctx.beginPath(); ctx.ellipse(x, g.base + 4, h * 0.25, h * 0.05, 0, 0, Math.PI * 2); ctx.fill();
        const img = sprite({ piel: PIEL, pelo: '#1f1308', camisa: u.portero, short: '#111827', medias: u.portero, guantes: true, brazos: t > 0.2 ? 1 : 0.35 });
        pintar(img, x, g.base - salto, h, giro);
    }

    function dibujarTirador(g, u, avance) {
        // De espaldas, junto al balón; patea al empezar el tiro
        const h = alto * 0.32;
        const x = g.punto.x - h * 0.28 + Math.min(1, avance * 3) * h * 0.18, y = alto + h * 0.25;
        const img = sprite({ piel: PIEL, pelo: '#1f1308', camisa: u.camisa, short: u.short, medias: u.medias || u.camisa,
            franja: u.franja || null, numero: u.numero, espaldas: true, patada: avance > 0 && avance < 0.4 });
        pintar(img, x, y, h);
    }

    function dibujarBalon(g) {
        let x = g.punto.x, y = g.punto.y, r = Math.max(9, alto * 0.035);
        if (est.tiro) {
            const t = Math.min(1, est.tiro.t / est.tiro.dura);
            const fin = aPantalla(g, est.tiro.hasta.x, Math.max(0, est.tiro.hasta.y));
            const curva = Math.sin(t * Math.PI) * alto * 0.06;
            x = g.punto.x + (fin.x - g.punto.x) * t;
            y = g.punto.y + (fin.y - g.punto.y) * t - curva;
            r = r * (1 - 0.55 * t);
            if (t >= 1 && est.tiro.resultado === 'atajado') { x += (est.tiro.t - est.tiro.dura) * 180 * Math.sign(est.tiro.hasta.x || 1); y += (est.tiro.t - est.tiro.dura) * 220; }
        }
        ctx.fillStyle = 'rgba(0,0,0,.3)';
        ctx.beginPath(); ctx.ellipse(x, Math.max(y, g.base) + r * 0.8, r, r * 0.35, 0, 0, Math.PI * 2); ctx.fill();
        const grad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
        grad.addColorStop(0, '#fff'); grad.addColorStop(1, '#c9d2de');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath(); ctx.arc(x + r * 0.2, y - r * 0.1, r * 0.35, 0, Math.PI * 2); ctx.fill();
    }

    function dibujarMira(g) {
        if (!tira() || est.tiro || est.terminado) return;
        const p = aPantalla(g, est.apunte.x, est.apunte.y);
        const r = 14 + Math.sin(est.reloj * 6) * 2;
        ctx.strokeStyle = '#facc15'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p.x - r - 6, p.y); ctx.lineTo(p.x - r + 6, p.y); ctx.moveTo(p.x + r - 6, p.y); ctx.lineTo(p.x + r + 6, p.y);
        ctx.moveTo(p.x, p.y - r - 6); ctx.lineTo(p.x, p.y - r + 6); ctx.moveTo(p.x, p.y + r - 6); ctx.lineTo(p.x, p.y + r + 6); ctx.stroke();
        // Barra de potencia
        const bw = Math.min(260, ancho * 0.4), bh = 14, bx = ancho / 2 - bw / 2, by = alto - 30;
        ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(bx - 2, by - 2, bw + 4, bh + 4);
        const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
        grad.addColorStop(0, '#4ade80'); grad.addColorStop(0.7, '#facc15'); grad.addColorStop(1, '#ef4444');
        ctx.fillStyle = grad; ctx.fillRect(bx, by, bw * (est.cargando ? est.potencia : 0), bh);
    }

    function dibujarMensaje() {
        if (est.tMensaje <= 0) return;
        ctx.save();
        ctx.globalAlpha = Math.min(1, est.tMensaje * 3);
        ctx.font = `italic 900 ${Math.round(alto * 0.16)}px 'Saira Condensed', Saira, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(0,0,0,.6)';
        ctx.strokeText(est.mensaje, ancho / 2, alto * 0.5);
        ctx.fillStyle = est.mensaje === '¡GOL!' ? '#facc15' : '#ffffff';
        ctx.fillText(est.mensaje, ancho / 2, alto * 0.5);
        ctx.restore();
    }

    function cuadro(ahora) {
        est.raf = requestAnimationFrame(cuadro);
        const dt = Math.min(0.05, (ahora - est.ultimo) / 1000);
        est.ultimo = ahora;
        est.reloj += dt;
        if (!ancho) ajustar();
        if (est.cargando) {
            est.tCarga += dt;
            const f = (est.tCarga / 1.1) % 2;
            est.potencia = f < 1 ? f : 2 - f;     // sube y baja
        }
        if (est.tiro) {
            est.tiro.t += dt;
            if (est.tiro.t >= est.tiro.dura && !est.tiro.anunciado) anunciar();
        }
        if (est.tMensaje > 0) est.tMensaje -= dt;
        if (est.espera > 0 && (est.espera -= dt) <= 0) siguiente();

        const g = geo();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, ancho, alto);
        const tiraYo = est.tiro ? est.tiro.tiraYo : tira();
        const avance = est.tiro ? Math.min(1, est.tiro.t / est.tiro.dura) : 0;
        if (vista3d) {
            // Quién tira y quién ataja (en el gacha se ven los futbolistas de sus avatares)
            const idT = tiradores(tiraYo ? 'mio' : 'suyo', ronda)?.id, idP = (tiraYo ? porteros.suyo : porteros.mio)?.id;
            vista3d.dibujar({ dt, reloj: est.reloj, tiraYo, avance, tiro: est.tiro, uniformes, ronda, idTirador: idT, idPortero: idP });
        }
        else {
            dibujarFondo(g);
            dibujarPorteria(g);
            dibujarPortero(g, uniformes[tiraYo ? 1 : 0], est.tiro ? est.tiro.lanzamiento : 0, avance);
            dibujarBalon(g);
            dibujarTirador(g, uniformes[tiraYo ? 0 : 1], est.tiro ? est.tiro.t : 0);
        }
        dibujarMira(g);
        dibujarMensaje();
    }

    function patear(apunte, potencia, lanzamiento) {
        const tiraYo = tira();
        const tirador = tiradores(tiraYo ? 'mio' : 'suyo', ronda);
        const portero = tiraYo ? porteros.suyo : porteros.mio;
        const r = tirarPenalApuntado(rnd, tirador, portero, tiraYo ? reflejos.suyo : reflejos.mio, apunte, potencia, lanzamiento);
        est.tiro = { tiraYo, hasta: { x: r.x, y: r.y }, t: 0, dura: 0.5 - potencia * 0.18, resultado: r.resultado, lanzamiento, anunciado: false };
        sonar('tiro');
        vibrar(25);
    }

    function anunciar() {
        const t = est.tiro;
        t.anunciado = true;
        est.mensaje = { gol: '¡GOL!', atajado: '¡ATAJADO!', fuera: '¡FUERA!' }[t.resultado];
        est.tMensaje = 1.3;
        sonar(t.resultado === 'gol' ? (t.tiraYo ? 'gol' : 'golContra') : (t.tiraYo ? 'golContra' : 'atajada'));
        alTirar(t.tiraYo, t.resultado);
        if (!t.tiraYo) ronda++;
        registrar(tanda, t.resultado);
        alCambio?.(tanda, ronda);
        est.espera = 1.5;
    }

    function siguiente() {
        est.tiro = null;
        est.apunte = { x: 0.55 * (Math.random() < 0.5 ? -1 : 1), y: 0.45 };
        if (tanda.terminado) {
            est.terminado = true;
            detener();
            alTerminar(tanda.gano);
            return;
        }
        alCambio?.(tanda, ronda);
    }

    // ---------- Controles
    const g0 = () => geo();
    function alBajar(e) {
        if (est.tiro || est.terminado) return;
        canvas.setPointerCapture?.(e.pointerId);
        const r = canvas.getBoundingClientRect();
        const p = desdePantalla(g0(), e.clientX - r.left, e.clientY - r.top);
        if (tira()) {
            est.apunte = { x: Math.max(-1.3, Math.min(1.3, p.x)), y: Math.max(0, Math.min(1.3, p.y)) };
            est.cargando = true; est.tCarga = 0; est.potencia = 0;
        } else {
            est.lanzarA = Math.max(-1, Math.min(1, p.x));
        }
    }
    function alMover(e) {
        if (!est.cargando) return;
        const r = canvas.getBoundingClientRect();
        const p = desdePantalla(g0(), e.clientX - r.left, e.clientY - r.top);
        est.apunte = { x: Math.max(-1.3, Math.min(1.3, p.x)), y: Math.max(0, Math.min(1.3, p.y)) };
    }
    function alSoltar() {
        if (est.tiro || est.terminado) return;
        if (tira() && est.cargando) {
            est.cargando = false;
            patear(est.apunte, Math.max(0.15, est.potencia), lanzamientoMaquina(rnd, reflejos.suyo, est.apunte));
        } else if (!tira() && est.lanzarA !== undefined) {
            const a = apunteMaquina(rnd);
            patear(a, a.potencia, Math.abs(est.lanzarA) < 0.25 ? 0 : est.lanzarA);
            est.lanzarA = undefined;
        }
    }
    function tecla(e) {
        if (est.tiro || est.terminado) return;
        const k = e.key.toLowerCase();
        if (tira()) {
            const paso = 0.12;
            if (k === 'arrowleft' || k === 'a') est.apunte.x = Math.max(-1.2, est.apunte.x - paso);
            if (k === 'arrowright' || k === 'd') est.apunte.x = Math.min(1.2, est.apunte.x + paso);
            if (k === 'arrowup' || k === 'w') est.apunte.y = Math.min(1.2, est.apunte.y + paso);
            if (k === 'arrowdown' || k === 's') est.apunte.y = Math.max(0, est.apunte.y - paso);
            if ((k === 'k' || k === ' ') && !e.repeat && !est.cargando) { est.cargando = true; est.tCarga = 0; }
        } else {
            const lado = { arrowleft: -0.75, a: -0.75, arrowright: 0.75, d: 0.75, arrowdown: 0, s: 0, arrowup: 0, w: 0 }[k];
            if (lado !== undefined) { est.lanzarA = lado; alSoltar(); }
        }
        if (k.startsWith('arrow') || k === ' ') e.preventDefault();
    }
    function teclaArriba(e) {
        const k = e.key.toLowerCase();
        if ((k === 'k' || k === ' ') && est.cargando) alSoltar();
    }

    canvas.addEventListener('pointerdown', alBajar);
    canvas.addEventListener('pointermove', alMover);
    canvas.addEventListener('pointerup', alSoltar);
    window.addEventListener('keydown', tecla);
    window.addEventListener('keyup', teclaArriba);
    window.addEventListener('resize', ajustar);
    ajustar();
    alCambio?.(tanda, ronda);
    est.raf = requestAnimationFrame(cuadro);

    function detener() {
        cancelAnimationFrame(est.raf);
        vista3d?.destruir();
        vista3d = null;
        canvas.removeEventListener('pointerdown', alBajar);
        canvas.removeEventListener('pointermove', alMover);
        canvas.removeEventListener('pointerup', alSoltar);
        window.removeEventListener('keydown', tecla);
        window.removeEventListener('keyup', teclaArriba);
        window.removeEventListener('resize', ajustar);
    }

    return { tanda, detener, marcador: () => marcadorTanda(tanda), get ronda() { return ronda; } };
}
