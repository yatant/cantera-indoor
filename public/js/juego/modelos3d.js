// Copa Cantera: modelos 3D hechos con figuras simples (sin archivos de modelos): jugador articulado
// estilo "gordito" (cabeza grande, cuerpo chaparrito) con los mismos peinados que los sprites 2D,
// balón con sus 12 gajos y sombras redondas. Recibe la librería Three.js como parámetro.
import { extremidades } from './vista3d.js';
import { PENTAGONOS } from './dibujo.js';

const ALTO_CADERA = 0.8;

/** Colores de piel y pelo de los jugadores 3D (los mismos en el partido y en los avatares del gacha). */
export const PIEL = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
export const PELO = ['#1f1308', '#3b2414', '#5a3a1e', '#111111', '#7a5230'];

/** Número estable 0..n-1 a partir de un texto. */
function hashTexto(texto, n, sal = 0) {
    let h = 2166136261 ^ sal;
    for (const c of String(texto)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return Math.abs(h) % n;
}

/** Piel, pelo y peinado de un jugador sacados de su id: siempre los mismos en el partido y en su avatar. */
export function rasgos3d(id) {
    return { piel: PIEL[hashTexto(id, PIEL.length, 11)], pelo: PELO[hashTexto(id, PELO.length, 12)], peinado: hashTexto(id, 5, 13) };
}

/** Fábrica de modelos para una escena: comparte geometrías y materiales (uno por color). */
export function crearModelos(T) {
    const materiales = new Map();
    const mat = (color) => {
        let m = materiales.get(color);
        if (!m) { m = new T.MeshLambertMaterial({ color }); materiales.set(color, m); }
        return m;
    };
    const geo = {
        cabeza: new T.SphereGeometry(0.2, 18, 14),
        cuello: new T.CylinderGeometry(0.07, 0.08, 0.1, 10),
        torso: new T.CapsuleGeometry(0.21, 0.2, 4, 12),
        franja: new T.CylinderGeometry(0.215, 0.215, 0.07, 14),
        short: new T.CapsuleGeometry(0.2, 0.06, 4, 12),
        muslo: new T.CapsuleGeometry(0.085, 0.24, 3, 10),
        espinilla: new T.CapsuleGeometry(0.07, 0.24, 3, 10),
        zapato: new T.BoxGeometry(0.13, 0.09, 0.26),
        manga: new T.CapsuleGeometry(0.075, 0.12, 3, 10),
        antebrazo: new T.CapsuleGeometry(0.06, 0.16, 3, 10),
        mano: new T.SphereGeometry(0.065, 10, 8),
        guante: new T.SphereGeometry(0.1, 10, 8),
        ojo: new T.SphereGeometry(0.028, 8, 6),
        boca: new T.BoxGeometry(0.08, 0.02, 0.02),
        // Peinados: corto, parado, largo, rapado y esponjado (mismo orden que sprite.js)
        peloCorto: new T.SphereGeometry(0.215, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
        peloRapado: new T.SphereGeometry(0.205, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.4),
        punta: new T.ConeGeometry(0.05, 0.14, 6),
        peloLargo: new T.BoxGeometry(0.36, 0.3, 0.12),
        afro: new T.SphereGeometry(0.27, 16, 12),
        tarjeta: new T.BoxGeometry(0.16, 0.22, 0.01),
        balon: new T.SphereGeometry(0.22, 24, 16),
        gajo: new T.CircleGeometry(0.082, 5),
        sombra: new T.PlaneGeometry(1, 1),
    };
    geo.sombra.rotateX(-Math.PI / 2);

    // Sombra redonda difuminada (para gráficos ligeros y debajo del balón)
    const texSombra = (() => {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const t = c.getContext('2d');
        const g = t.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.6, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        t.fillStyle = g; t.fillRect(0, 0, 64, 64);
        return new T.CanvasTexture(c);
    })();
    const matSombra = new T.MeshBasicMaterial({ map: texSombra, transparent: true, depthWrite: false });

    function sombra(tam = 1) {
        const m = new T.Mesh(geo.sombra, matSombra.clone());
        m.scale.set(tam, 1, tam);
        m.position.y = 0.012;
        m.renderOrder = 1;
        return m;
    }

    /** Une una pieza a su padre, en su lugar. */
    function pieza(padre, geometria, color, x = 0, y = 0, z = 0) {
        const m = new T.Mesh(geometria, mat(color));
        m.position.set(x, y, z);
        m.castShadow = true;
        padre.add(m);
        return m;
    }
    function pivote(padre, x, y, z) {
        const g = new T.Group();
        g.position.set(x, y, z);
        padre.add(g);
        return g;
    }

    /**
     * Jugador (o árbitro) armado con articulaciones. `colores`: piel, pelo, camisa, short, medias,
     * franja (o null), guantes (portero) y peinado (0 a 4). Mira hacia +Z con los pies en y = 0.
     */
    function jugador(colores) {
        const raiz = new T.Group();
        const cuerpo = pivote(raiz, 0, ALTO_CADERA, 0);
        const partes = {};
        // Cadera y piernas
        partes.short = pieza(cuerpo, geo.short, colores.short, 0, 0.05, 0);
        partes.short.scale.set(1.05, 1, 0.75);
        const pierna = (lado) => {
            const cadera = pivote(cuerpo, lado * 0.11, 0, 0);
            pieza(cadera, geo.muslo, colores.short, 0, -0.17, 0).name = 'muslo';
            const rodilla = pivote(cadera, 0, -0.38, 0);
            pieza(rodilla, geo.espinilla, colores.medias, 0, -0.17, 0).name = 'media';
            pieza(rodilla, geo.zapato, '#111111', 0, -0.37, 0.05);
            return { cadera, rodilla };
        };
        partes.piernaI = pierna(1);
        partes.piernaD = pierna(-1);
        // Torso, franja y brazos
        partes.torso = pieza(cuerpo, geo.torso, colores.camisa, 0, 0.42, 0);
        partes.torso.scale.set(1.12, 1, 0.78);
        partes.franja = pieza(cuerpo, geo.franja, colores.franja || colores.camisa, 0, 0.47, 0);
        partes.franja.scale.set(1.13, 1, 0.8);
        partes.franja.visible = !!colores.franja;
        const brazo = (lado) => {
            const hombro = pivote(cuerpo, lado * 0.29, 0.6, 0);
            pieza(hombro, geo.manga, colores.camisa, 0, -0.1, 0).name = 'manga';
            const codo = pivote(hombro, 0, -0.22, 0);
            pieza(codo, geo.antebrazo, colores.piel, 0, -0.12, 0);
            const mano = pieza(codo, colores.guantes ? geo.guante : geo.mano, colores.guantes ? '#f8fafc' : colores.piel, 0, -0.27, 0);
            return { hombro, codo, mano };
        };
        partes.brazoI = brazo(1);
        partes.brazoD = brazo(-1);
        // Tarjeta en la mano derecha (solo el árbitro la enseña)
        partes.tarjeta = pieza(partes.brazoD.mano, geo.tarjeta, '#facc15', 0, -0.12, 0.05);
        partes.tarjeta.visible = false;
        // Cabeza grande con cara y peinado
        pieza(cuerpo, geo.cuello, colores.piel, 0, 0.72, 0);
        const cabeza = pivote(cuerpo, 0, 0.92, 0);
        partes.cabeza = cabeza;
        const craneo = pieza(cabeza, geo.cabeza, colores.piel);
        craneo.scale.set(1.05, 1, 1);
        partes.ojos = [pieza(cabeza, geo.ojo, '#111111', 0.075, 0.03, 0.18), pieza(cabeza, geo.ojo, '#111111', -0.075, 0.03, 0.18)];
        partes.boca = pieza(cabeza, geo.boca, '#7f1d1d', 0, -0.08, 0.185);
        const pelo = colores.pelo;
        const peinado = colores.peinado % 5;
        if (peinado === 0 || peinado === 2) {
            const c = pieza(cabeza, geo.peloCorto, pelo, 0, 0.01, -0.01);
            c.rotation.x = -0.25;
            if (peinado === 2) pieza(cabeza, geo.peloLargo, pelo, 0, -0.1, -0.12);
        } else if (peinado === 1) {
            const c = pieza(cabeza, geo.peloRapado, pelo, 0, 0.02, 0);
            c.rotation.x = -0.2;
            for (let n = 0; n < 5; n++) {
                const p = pieza(cabeza, geo.punta, pelo, (n - 2) * 0.07, 0.2, -0.02 - Math.abs(n - 2) * 0.02);
                p.rotation.z = -(n - 2) * 0.25;
            }
        } else if (peinado === 3) {
            const c = pieza(cabeza, geo.peloRapado, pelo, 0, 0.01, -0.01);
            c.rotation.x = -0.35;
        } else {
            const a = pieza(cabeza, geo.afro, pelo, 0, 0.08, -0.05);
            a.scale.set(1, 0.85, 1);
        }
        const s = sombra(0.95);
        return { raiz, cuerpo, partes, sombra: s, colores: { ...colores } };
    }

    /** Pone un jugador en la pose de vista3d.poseJugador. */
    function posar(m, pose, electro = false) {
        const e = extremidades(pose);
        const p = m.partes;
        m.raiz.rotation.y = pose.yaw;
        m.raiz.scale.setScalar(pose.escala);
        // Altura de la cadera: baja al acostarse o hincarse y sube al saltar
        const tumbado = Math.max(0.25, Math.cos(pose.inclina) * Math.cos(pose.ladeo));
        const base = pose.piernas === 'rodillas' ? 0.42 : ALTO_CADERA * tumbado * pose.escalaY;
        m.cuerpo.position.y = base + pose.alzado + e.rebote;
        m.cuerpo.rotation.set(pose.inclina, 0, pose.ladeo);
        m.cuerpo.scale.y = pose.piernas === 'rodillas' ? 1 : pose.escalaY;
        if (electro) { m.cuerpo.position.x = (Math.random() - 0.5) * 0.08; m.cuerpo.position.z = (Math.random() - 0.5) * 0.08; }
        else { m.cuerpo.position.x = 0; m.cuerpo.position.z = 0; }
        p.piernaI.cadera.rotation.x = -e.musloI; p.piernaI.rodilla.rotation.x = -e.rodillaI;
        p.piernaD.cadera.rotation.x = -e.musloD; p.piernaD.rodilla.rotation.x = -e.rodillaD;
        p.brazoI.hombro.rotation.set(-e.hombroI, 0, e.abreI);
        p.brazoD.hombro.rotation.set(-e.hombroD, 0, -e.abreD);
        p.brazoI.codo.rotation.x = -e.codoI; p.brazoD.codo.rotation.x = -e.codoD;
        // Cara: ojos cerrados al festejar, en X al estar mareado y boca abierta al gritar
        const [oI, oD] = p.ojos;
        const ojoY = pose.cara === 'feliz' ? 0.3 : pose.cara === 'mareado' ? 0.55 : 1;
        oI.scale.set(1, ojoY, 1); oD.scale.set(1, ojoY, 1);
        p.boca.scale.set(pose.cara === 'feliz' ? 1.4 : 1, pose.cara === 'grito' ? 3.5 : pose.cara === 'feliz' ? 2 : 1, 1);
        p.cabeza.rotation.z = pose.cara === 'mareado' ? Math.sin(Date.now() / 120) * 0.25 : 0;
    }

    /** Cambia los colores del uniforme si son otros (portero, otro rival). */
    function vestir(m, colores) {
        const a = m.colores;
        if (a.camisa === colores.camisa && a.short === colores.short && a.medias === colores.medias && a.franja === colores.franja) return;
        m.partes.torso.material = mat(colores.camisa);
        m.partes.short.material = mat(colores.short);
        m.partes.franja.material = mat(colores.franja || colores.camisa);
        m.partes.franja.visible = !!colores.franja;
        m.raiz.traverse(o => {
            if (o.name === 'manga') o.material = mat(colores.camisa);
            if (o.name === 'muslo') o.material = mat(colores.short);
            if (o.name === 'media') o.material = mat(colores.medias);
        });
        Object.assign(m.colores, colores);
    }

    /** Balón con 12 gajos (los mismos pentágonos que la vista clásica) y su sombra. */
    function balon() {
        const grupo = new T.Group();
        const giro = new T.Group();
        grupo.add(giro);
        const base = new T.MeshLambertMaterial({ color: '#ffffff', transparent: true });
        const esfera = new T.Mesh(geo.balon, base);
        esfera.castShadow = true;
        giro.add(esfera);
        const gajos = PENTAGONOS.map((pg) => {
            const m = new T.Mesh(geo.gajo, new T.MeshLambertMaterial({ color: '#111111', transparent: true, side: T.DoubleSide }));
            const [x, y, z] = pg.centro;
            m.position.set(x * 0.2215, y * 0.2215, z * 0.2215);
            m.lookAt(x, y, z);
            giro.add(m);
            return m;
        });
        // Brillo del poder alrededor del balón (fuego, rayo, gigante…)
        const texBrillo = (() => {
            const c = document.createElement('canvas');
            c.width = c.height = 64;
            const t = c.getContext('2d');
            const g = t.createRadialGradient(32, 32, 0, 32, 32, 32);
            g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
            t.fillStyle = g; t.fillRect(0, 0, 64, 64);
            return new T.CanvasTexture(c);
        })();
        const brillo = new T.Sprite(new T.SpriteMaterial({ map: texBrillo, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
        brillo.scale.setScalar(1.3);
        brillo.visible = false;
        grupo.add(brillo);
        const s = sombra(0.6);
        let estiloActual = '';
        return {
            grupo, giro, sombra: s, brillo,
            estilo(e) {
                const clave = JSON.stringify(e);
                if (clave === estiloActual) return;
                estiloActual = clave;
                base.color.set(e.base);
                gajos.forEach((g, n) => g.material.color.set(e.parches[n % e.parches.length]));
            },
            opacidad(a) {
                base.opacity = a;
                for (const g of gajos) g.material.opacity = a;
            },
        };
    }

    return { jugador, posar, vestir, balon, sombra, mat, geo };
}
