// Juego gacha: el duelo contra el portero dentro del partido por turnos. Se ve la portería como la ve el que tira:
// - Tu tiro: el portero se carga hacia un lado (pista) y la bolita cruza la barra. Tocas la esquina y, con ese mismo
//   toque, se para la bolita: en el centro sale perfecto.
// - El tiro del rival: el balón apunta a un lado (pista) y tocas a dónde se lanza tu portero antes de que se acabe el tiempo.
// Las reglas (qué lado es, qué tan ancha es la zona) están en turnos.js → prepararDuelo y calidadPulso.

const LADOS = ['Izquierda', 'Centro', 'Derecha'];
const CALIDAD = { perfecto: '¡Perfecto!', bien: 'Bien', mal: 'Mal pulso' };
/** Segundos para elegir y lo que tarda la bolita en cruzar la barra (más rápido contra rivales más listos). */
export const TIEMPO_DUELO = Object.freeze({ tirar: 9, atajar: 3.4, atajarMenos: 0.2, cruce: 1.1, cruceMenos: 0.07 });
/** Lugar de la bolita (−1 a 1) a los `seg` segundos: va y viene a velocidad pareja. */
export function lugarPulso(seg, cruce = TIEMPO_DUELO.cruce) {
    const k = ((seg / cruce) % 2 + 2) % 2;
    return k < 1 ? -1 + 2 * k : 3 - 2 * k;
}

const leer = (k) => { try { return Number(localStorage.getItem(k)) || 0; } catch { return 0; } };
const guardar = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* sin almacenamiento */ } };

const PORTERO = `<svg viewBox="0 0 80 90" aria-hidden="true"><path class="cuerpo" d="M26 40h28l5 26H21z"/><path class="brazo" d="M28 44 8 24M52 44l20-20"/><circle class="guante" cx="8" cy="22" r="8"/><circle class="guante" cx="72" cy="22" r="8"/><path class="pierna" d="M32 66 26 86M48 66l6 20"/><circle class="cabeza" cx="40" cy="26" r="12"/></svg>`;

/** `caja`: el elemento #duelo-turnos. `porteria()`: promesa de la portería 3D (porteria3d.js) o null. */
export function crearDuelo(caja, { esc, sonar, vibrar, porteria = null, deporte = 'futbol' }) {
    // Béisbol: se ve el campo detrás; el guante marca hacia dónde se carga el jardinero
    const beis = deporte === 'beisbol';
    let actual = null;   // { tipo, seg, limite, cruce, resolver, calidad, fijo }

    function abrir(tipo, { duelo, nivel = 1, nombre, detalle, calidad = null, portero = {} }) {
        const clave = tipo === 'tirar' ? 'copaGachaDueloTiro' : 'copaGachaDueloAtaja';
        const veces = leer(clave);
        if (veces < 4) guardar(clave, veces + 1);
        const tirar = tipo === 'tirar';
        const ayuda = beis ? (tirar ? 'Batea al jardín que deja libre el guante, cuando la bolita pase por lo verde' : 'Manda a tu jardinero hacia donde va la pelota') : tirar ? 'Toca la esquina que deja libre el portero cuando la bolita pase por lo verde' : 'Toca hacia dónde va el balón';
        const pct = (v) => `${(v * 100).toFixed(1)}%`;
        caja.innerHTML = `<div class="duelo-caja ${tipo}${beis ? ' beisbol' : ''}">
            <p class="duelo-titulo"><b>${beis ? (tirar ? 'Batea' : 'Atrapa el batazo de') : tirar ? 'Tira' : 'Ataja a'} ${esc(nombre)}</b>${detalle ? `<span>${esc(detalle)}</span>` : ''}</p>
            <div class="duelo-porteria pista-${duelo.pista}">
                ${beis ? (tirar ? '<span class="duelo-guante"><i class="fa-solid fa-mitten"></i></span>' : '') : `<span class="duelo-portero">${PORTERO}</span>`}
                ${tirar ? '' : `<span class="duelo-balon"><i class="fa-solid ${beis ? 'fa-baseball' : 'fa-futbol'}"></i></span>`}
                ${LADOS.map((l, k) => `<button type="button" class="duelo-zona" data-zona="${k}" aria-label="${beis ? `Jardín ${['izquierdo', 'central', 'derecho'][k]}` : l}"><i class="fa-solid ${tirar ? 'fa-crosshairs' : beis ? 'fa-mitten' : 'fa-hand'}"></i></button>`).join('')}
            </div>
            ${tirar ? `<div class="duelo-barra" style="--perfecto:${pct(duelo.perfecto)};--bien:${pct(duelo.bien)}"><i class="bien"></i><i class="perfecto"></i><b class="bolita"></b></div>` : '<div class="duelo-tiempo"><i></i></div>'}
            <p class="duelo-ayuda">${veces < 4 || beis ? ayuda : tirar ? 'Esquina y pulso' : 'Elige un lado'}</p></div>`;
        caja.hidden = false;
        return new Promise((resolver) => {
            const mio = actual = {
                duelo, vivo: null,
                tipo, seg: 0, resolver, calidad, fijo: false,
                limite: tirar ? TIEMPO_DUELO.tirar : TIEMPO_DUELO.atajar - TIEMPO_DUELO.atajarMenos * (nivel - 1),
                cruce: TIEMPO_DUELO.cruce - TIEMPO_DUELO.cruceMenos * (nivel - 1),
                bolita: caja.querySelector('.bolita'), tiempo: caja.querySelector('.duelo-tiempo i'),
            };
            porteria?.()?.then((p) => { if (p && actual === mio && !mio.fijo) mio.vivo = p.poner(caja.querySelector('.duelo-porteria'), { tipo, pista: duelo.pista, portero }); }).catch(() => {});
        });
    }
    function terminar(r) {
        const a = actual;
        actual = null;
        a?.vivo?.quitar();
        caja.hidden = true;
        caja.innerHTML = '';
        a?.resolver(r);
    }
    function elegir(k) {
        const a = actual;
        // Un instante de gracia para que el toque que abrió el duelo no elija solo
        if (!a || a.fijo || a.seg < 0.18) return;
        a.fijo = true;
        const btn = caja.querySelector(`[data-zona="${k}"]`);
        btn?.classList.add('elegida');
        vibrar(15);
        if (a.tipo === 'atajar') { sonar('boton'); a.resultado = { lance: k }; }
        else {
            const cal = a.calidad(lugarPulso(a.seg, a.cruce));
            a.resultado = { zona: k, calidad: cal };
            sonar(cal === 'perfecto' ? 'superListo' : 'boton');
            const t = caja.querySelector('.duelo-ayuda');
            t.textContent = CALIDAD[cal];
            t.className = `duelo-ayuda ver ${cal}`;
        }
        // En 3D se alcanza a ver el lance y el balón entrando
        if (a.tipo === 'tirar') a.vivo?.elegir(k, a.duelo.lado); else a.vivo?.elegir(a.duelo.lado, k);
        a.cierre = a.seg + (a.vivo ? 0.55 : 0.32);
    }
    const tocar = (e) => {
        const b = e.target.closest('[data-zona]');
        if (!b) return;
        e.preventDefault(); e.stopPropagation();
        elegir(Number(b.dataset.zona));
    };
    // Con teclado o lector de pantalla el clic no trae puntero
    const clic = (e) => { const b = e.target.closest('[data-zona]'); if (b && e.detail === 0) elegir(Number(b.dataset.zona)); };
    caja.addEventListener('pointerdown', tocar);
    caja.addEventListener('click', clic);

    return {
        get abierto() { return !!actual; },
        /** Regresa { zona, calidad }, o null si se acabó el tiempo o se cerró. */
        tirar: (o) => abrir('tirar', o),
        /** Regresa { lance }, o null. */
        atajar: (o) => abrir('atajar', o),
        /** Lo llama el partido en cada cuadro (no corre en pausa). */
        avanzar(dt) {
            const a = actual;
            if (!a) return;
            a.seg += dt;
            if (a.fijo) { if (a.seg >= a.cierre) terminar(a.resultado); return; }
            if (a.bolita) a.bolita.style.left = `${(lugarPulso(a.seg, a.cruce) + 1) * 50}%`;
            if (a.tiempo) a.tiempo.style.transform = `scaleX(${Math.max(0, 1 - a.seg / a.limite)})`;
            if (a.seg >= a.limite) terminar(null);
        },
        tecla(e) {
            const k = { ArrowLeft: 0, ArrowUp: 1, ArrowDown: 1, ArrowRight: 2, 1: 0, 2: 1, 3: 2 }[e.key];
            if (k === undefined || e.repeat) return;
            e.preventDefault();
            elegir(k);
        },
        cerrar() { if (actual) terminar(null); },
        destruir() {
            caja.removeEventListener('pointerdown', tocar);
            caja.removeEventListener('click', clic);
            if (actual) terminar(null);
        },
    };
}
