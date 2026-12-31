// Panel web · Inicio (/admin/): lo primero que ve cada usuario al entrar. Igual que InicioScreen.kt de la app.
// Solo usa datos que ya existen y lo que el rol puede leer:
// - admin y árbitro: la jornada de la semana de la cancha elegida (1 lectura, la misma que Partidos), los torneos
//   activos (la misma escucha de Jornada; con la copia local solo cobra lo que cambió) y el marcador en vivo de
//   las canchas (Realtime Database, se cierra con la pestaña oculta);
// - admin: resúmenes de la tienda de hoy, del mes y del mes anterior (3 lecturas, una vez), turnos abiertos y
//   compras pendientes. De los resúmenes salen ganancia, lo más vendido, métodos, hora pico, cancelaciones,
//   cortesías, ventas por día y la comparación con el mes pasado; de los torneos, su estado y las figuras de la semana;
// - cajero: su turno abierto (la misma consulta que Caja).
// Los cálculos van en inicio-calc.js (con pruebas en scripts/inicio.test.mjs).
import { crearPagina, guardado, guardar, seccionesPara } from './comun/marco.js';
import { rtdb } from './comun/firebase.js';
import { jornadaRef, onSnapshot, escucharTorneosActivos } from './comun/liga.js';
import { obtenerIdSemana, diaDeJuego } from './comun/horarios.js';
import { saludo, colorSeccion } from './comun/visual.js';
import { CANCHAS, canchaDe, enVivoId } from '../public-index/canchas.js';
import { coloresDeTorneos } from '../public-index/utils.js';
import { esCorto } from '../public-index/torneo-corto.js';
import { leerResumenes, escucharTurnosAbiertos, escucharComprasPendientes, escucharMiTurno } from './tienda/datos.js';
import { cuentasPorPagar } from './tienda/compras-calc.js';
import { dinero, isoDia, isoMes } from './tienda/resumen.js';
import { mesAnterior } from './tienda/pedido-calc.js';
import {
    resumenDelDia, actividadTorneos, avisosInicio, accesosPara, porcentaje, minutosDe, suspendidosHoy,
    tiendaInicio, textoHora, estadoTorneos, figurasSemana, lunesDe,
} from './inicio-calc.js';
import { ref, onValue } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-database.js';

const { reactive, computed, watch } = Vue;

/** Partidos próximos que se ven en la tarjeta (los demás, en Partidos). */
const MAX_PROXIMOS = 4;

crearPagina({
    seccion: 'inicio',
    setup({ ses, msj, avisar, alEntrar }) {
        const s = reactive({
            cancha: guardado('panel-cancha', CANCHAS[0].id),
            partidos: {}, cargandoJornada: true,
            torneos: [],
            vivos: {},              // cancha → datos de en_vivo
            resumenes: null, errorVentas: '',   // { diario, mensual, anterior } de la tienda
            turnosAbiertos: [], compras: null,
            miTurno: undefined,     // undefined: no se sabe aún; null: sin turno
            ahora: new Date(),
        });
        const rol = computed(() => ses.usuario?.rol || '');
        const esAdmin = computed(() => rol.value === 'admin');
        const esCajero = computed(() => rol.value === 'cajero');
        const veLiga = computed(() => rol.value === 'admin' || rol.value === 'arbitro');
        const puedeMarcador = veLiga;
        const nombre = computed(() => ses.usuario?.nombre || '');

        // El domingo sin partidos se muestra el lunes (igual que diaDeJuego en Partidos)
        const esDomingo = computed(() => s.ahora.getDay() === 0 && dia.value !== 'Domingo');
        const dia = computed(() => diaDeJuego(s.partidos, s.ahora));
        const semanaId = obtenerIdSemana();
        const ahoraMin = computed(() => (esDomingo.value ? null : s.ahora.getHours() * 60 + s.ahora.getMinutes()));

        let activa = false, quitarJornada = null;
        const escucharJornada = () => {
            quitarJornada?.(); s.cargandoJornada = true;
            quitarJornada = onSnapshot(jornadaRef(semanaId, s.cancha), (snap) => { s.partidos = snap.get('partidos') || {}; s.cargandoJornada = false; },
                (e) => { s.cargandoJornada = false; avisar('Error al cargar la jornada: ' + msj(e), true); });
        };
        watch(() => s.cancha, (c) => { guardar('panel-cancha', c); if (activa && veLiga.value) escucharJornada(); });

        // Marcador en vivo de las tres canchas. Una conexión para todas; se cierra con la pestaña oculta.
        let quitarVivos = [];
        const cerrarVivos = () => { quitarVivos.forEach(f => f()); quitarVivos = []; };
        const abrirVivos = () => {
            cerrarVivos();
            quitarVivos = CANCHAS.map(c => onValue(ref(rtdb, `en_vivo/${enVivoId(c.id)}`), (snap) => { s.vivos[c.id] = snap.val(); }, () => { s.vivos[c.id] = null; }));
        };
        const alCambiarVisibilidad = () => { if (!activa || !veLiga.value) return; document.hidden ? cerrarVivos() : abrirVivos(); };

        async function leerVentas() {
            s.errorVentas = '';
            const hoy = new Date(), mes = isoMes(hoy), antes = mesAnterior(mes);
            try {
                // El mes anterior va en la misma consulta que el actual (2 documentos)
                const [d, m] = await Promise.all([leerResumenes('diario', isoDia(hoy), isoDia(hoy)), leerResumenes('mensual', antes, mes)]);
                s.resumenes = { diario: d[0] || null, mensual: m.find(x => x.id === mes) || null, anterior: m.find(x => x.id === antes) || null };
            } catch (e) { s.errorVentas = 'No se pudo leer: ' + msj(e); }
        }

        alEntrar((u) => {
            activa = true;
            const fin = [() => { activa = false; }];
            // La hora avanza sola (siguiente partido, atrasados) sin volver a leer nada
            const reloj = setInterval(() => (s.ahora = new Date()), 60000);
            fin.push(() => clearInterval(reloj));
            if (u.rol === 'admin' || u.rol === 'arbitro') {
                escucharJornada();
                fin.push(() => quitarJornada?.());
                fin.push(escucharTorneosActivos((l) => (s.torneos = l), () => {}));
                if (!document.hidden) abrirVivos();
                document.addEventListener('visibilitychange', alCambiarVisibilidad);
                fin.push(() => { document.removeEventListener('visibilitychange', alCambiarVisibilidad); cerrarVivos(); });
            }
            if (u.rol === 'admin') {
                leerVentas();
                fin.push(escucharTurnosAbiertos((l) => (s.turnosAbiertos = l), () => {}));
                fin.push(escucharComprasPendientes((l) => (s.compras = l), () => {}));
            }
            if (u.rol === 'cajero') fin.push(escucharMiTurno(u.uid, (t) => (s.miTurno = t), () => (s.miTurno = undefined)));
            return fin;
        });

        // El partido que la TV de esta cancha transmite (no se cuenta como atrasado ni como «siguiente»)
        const enVivoKey = computed(() => (s.vivos[s.cancha]?.status === 'live' ? s.vivos[s.cancha].partidoKey : null));
        const hoy = computed(() => resumenDelDia(s.partidos, dia.value, ahoraMin.value, esDomingo.value ? null : enVivoKey.value));
        const torneosSemana = computed(() => actividadTorneos(s.partidos).map(t => ({ ...t, pct: porcentaje(t.jugados, t.programados) })));
        const semana = computed(() => {
            const programados = torneosSemana.value.reduce((a, t) => a + t.programados, 0);
            const jugados = torneosSemana.value.reduce((a, t) => a + t.jugados, 0);
            return { programados, jugados, pct: porcentaje(jugados, programados) };
        });
        // Mismos colores que Jornada: por orden de id entre todos los torneos activos
        const colores = computed(() => coloresDeTorneos(s.torneos.map(t => t.id)));
        const colorTorneo = (id) => colores.value[id] || 'var(--text-3)';
        const estadoTorneo = (id) => { const t = s.torneos.find(x => x.id === id); return !t ? '' : esCorto(t) ? (t.configLiguilla?.campeon ? 'Terminado' : t.status === 'liguilla' ? 'Eliminatorias' : 'Fase de grupos') : t.status === 'liguilla' ? 'Liguilla' : 'Fase regular'; };

        const enVivo = computed(() => CANCHAS.map(c => ({ c, v: s.vivos[c.id] })).filter(x => x.v?.status === 'live').map(({ c, v }) => ({
            cancha: c.id, partidoKey: v.partidoKey, torneo: v.torneo,
            local: v.local?.nombre || 'Local', visitor: v.visitor?.nombre || 'Visitante', golesLocal: v.local?.goles ?? 0, golesVisitor: v.visitor?.goles ?? 0,
        })));

        // Tienda con los resúmenes ya leídos (sin lecturas extra al moverse la hora)
        const tienda = computed(() => (s.resumenes ? tiendaInicio({ ...s.resumenes, hoy: isoDia(s.ahora) }) : null));
        const maxHora = computed(() => Math.max(1, ...(tienda.value?.porHora || []).map(h => h.cent)));
        const maxDia = computed(() => Math.max(1, ...(tienda.value?.porDia || []).map(d => d.cent)));
        const mesAnteriorTxt = computed(() => { const d = new Date(s.ahora); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toLocaleDateString('es-MX', { month: 'long' }); });
        // Liga con los torneos activos que ya llegan
        const estados = computed(() => estadoTorneos(s.torneos));
        const figuras = computed(() => figurasSemana(s.torneos, lunesDe(s.ahora).getTime()));

        const cuentas = computed(() => (s.compras ? cuentasPorPagar(s.compras, isoDia(s.ahora)) : null));
        const diaAviso = computed(() => (veLiga.value && !s.cargandoJornada && !esDomingo.value ? hoy.value : null));
        const avisos = computed(() => avisosInicio({
            rol: rol.value, dia: diaAviso.value,
            turnosAbiertos: s.turnosAbiertos, cuentas: cuentas.value, miTurno: s.miTurno,
            suspendidos: suspendidosHoy(diaAviso.value, s.torneos),
            tienda: tienda.value,
        }));
        const accesos = computed(() => accesosPara(seccionesPara(rol.value)));

        const saludoTxt = computed(() => saludo(s.ahora.getHours()));
        const fechaTxt = computed(() => { const t = s.ahora.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); });
        const mesTxt = computed(() => s.ahora.toLocaleDateString('es-MX', { month: 'long' }));
        const diaTxt = computed(() => (esDomingo.value ? 'el lunes' : 'hoy'));
        const cargandoAlgo = computed(() => (veLiga.value && s.cargandoJornada) || (esAdmin.value && !s.resumenes && !s.errorVentas));
        const nombreCancha = (id) => canchaDe(id).corto;
        const urlMarcador = (cancha, key) => `/admin/partidos/marcador?c=${encodeURIComponent(cancha)}&k=${encodeURIComponent(key)}`;
        // "2026-12-14T17:30:05" → "17:30"
        const horaDe = (txt) => (txt || '').slice(11, 16) || '—';

        return {
            s, CANCHAS, MAX_PROXIMOS, rol, esAdmin, esCajero, veLiga, puedeMarcador, nombre, esDomingo, hoy, torneosSemana, semana,
            colorTorneo, estadoTorneo, enVivo, avisos, accesos, saludoTxt, fechaTxt, mesTxt, diaTxt, cargandoAlgo,
            nombreCancha, urlMarcador, horaDe, dinero, colorSeccion, minutosDe,
            tienda, maxHora, maxDia, mesAnteriorTxt, textoHora, estados, figuras,
        };
    },
});
