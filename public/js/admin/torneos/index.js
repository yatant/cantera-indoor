// Torneos (admin/torneos): lista de torneos de una cancha y editor (equipos y plantillas, horarios,
// cobranza, liguilla). Igual que TorneosScreen/TorneoEditor de la app. Solo admin.
import { confirmar } from '../comun/dialogo.js';
import { nombresPegados, repetidos } from '../comun/interaccion.js';
import { crearPagina, guardado, guardar } from '../comun/marco.js';
import {
    escucharTorneosActivos, escucharJugadores, crearJugador, torneosInactivos, crearTorneo, actualizarTorneo, eliminarTorneo,
    iniciarLiguillaEn, actualizarLiguilla, cerrarLiguilla, archivarTorneo, registrarEnBitacora, esDuplicado, recalcularResumenes,
} from '../comun/liga.js';
import { AVISO_SALON_BYTES } from '../../public-index/resumenes-torneo.js';
import { coincide, normalizarNombre, limpiarNombre } from '../comun/nombres.js';
import { DIAS, ESQUEMA, slotKey } from '../comun/horarios.js';
import { CANCHAS, canchaDe } from '../../public-index/canchas.js';
import { dinero, parseCentavos, centavosATexto, isoDia } from '../tienda/resumen.js';
import {
    tablaPosiciones, descripcionLiguilla, iniciarLiguilla, avanzarLiguilla, estadisticasAlCerrar, ganadorDelCruce, partidosDe,
    equiposEsperando, estadosDisponibles, elegibilidad, registrarRenombre, estimarTamano, avisoTamano, MIN_EQUIPOS, MAX_EQUIPOS,
} from './dominio.js';
import { usarCorto, cortoDe } from './corto.js';
import { esCorto, tipoDe, guardarCorto } from '../../public-index/torneo-corto.js';
import { juegoLimpioEquipos, juegoLimpioJugadores } from './juego-limpio.js';

const { reactive, computed, watch } = Vue;
const ESTADOS = { activo: 'Activo', liguilla: 'Liguilla', inactivo: 'Inactivo' };
const ATAJOS = [
    ['Toda la semana', () => true], ['Lun a Vie', (d) => d !== 'Sábado'], ['Solo sábado', (d) => d === 'Sábado'], ['Desde 18:00', (_, h) => h >= '18:00'],
];
const copia = (x) => JSON.parse(JSON.stringify(x));
const draftDe = (t) => ({
    id: t.id, nombre: t.nombre || '', canchaId: canchaDe(t.cancha).id, tipo: tipoDe(t), corto: cortoDe(t),
    // La fase de un torneo corto se calcula sola: aquí solo está activo o inactivo hasta que tiene campeón
    status: esCorto(t) && t.status !== 'inactivo' && !t.configLiguilla?.campeon ? 'activo' : t.status || 'activo',
    equipos: (t.equipos || []).map(e => ({ nombre: e.nombre, jugadores: (e.jugadores || []).map(j => (typeof j === 'string' ? { nombre: j } : { nombre: j.nombre, ...(j.jugadorId ? { jugadorId: j.jugadorId } : {}) })) })),
    horarios: [...(t.horariosPermitidos || [])].sort(), renombres: {},
    cuotas: { inscripcionCent: t.cuotas?.inscripcionCent || 0, arbitrajeCent: t.cuotas?.arbitrajeCent || 0 },
    limiteRefuerzos: /^\d{4}-\d{2}-\d{2}$/.test(t.limiteRefuerzos || '') ? t.limiteRefuerzos : null,
});
// Lista pegada: uno por renglón o separados por coma; quita números y viñetas ("1. Tigres", "- Pumas")
const separarNombres = (t) => [...new Set(nombresPegados(t).map(x => x.toUpperCase()))];
/** ¿[n] ya está en [nombres] sin importar acentos ni espacios? ("ATLÉTICO" = "ATLETICO"). Espejo de la app. */
const yaExiste = (n, nombres) => repetidos([n], nombres).length > 0;

crearPagina({
    seccion: 'torneos',
    setup({ msj, avisar, alEntrar, usuario, avisarAlSalir }) {
        const s = reactive({
            cancha: guardado('panel-cancha', CANCHAS[0].id), cargando: true, activos: [], inactivos: [], mostrarInactivos: false, cargandoInactivos: false,
            jugadores: [], abierto: null, draft: null, original: null, guardando: false,
            nuevoEquipo: '', arrastraEquipo: null, sobreEquipo: null, dialogo: null, plantilla: null, forzar: null, confirmar: null, liguilla: null,
            cuotaInsc: '', cuotaArb: '', activosTodos: [], recalculando: false,
        });

        alEntrar(() => [
            escucharTorneosActivos((l) => { s.activosTodos = l; s.cargando = false; }, (e) => { s.cargando = false; avisar('Error al cargar torneos: ' + msj(e), true); }),
            escucharJugadores((l) => (s.jugadores = l), () => {}),
        ]);
        const activos = computed(() => s.activosTodos.filter(t => canchaDe(t.cancha).id === s.cancha));
        const torneos = computed(() => [...activos.value, ...s.inactivos.filter(i => !activos.value.some(a => a.id === i.id))]
            .sort((a, b) => a.nombre.toLowerCase().localeCompare(b.nombre.toLowerCase(), 'es')));
        const visibles = computed(() => (s.mostrarInactivos ? torneos.value : activos.value));
        const torneo = computed(() => (s.draft?.id ? torneos.value.find(t => t.id === s.draft.id) : null));
        const hayCambios = computed(() => s.draft && JSON.stringify(s.draft) !== JSON.stringify(s.original));
        watch(() => s.cancha, (c) => { guardar('panel-cancha', c); s.inactivos = []; if (s.mostrarInactivos) cargarInactivos(); });

        async function cargarInactivos() {
            s.cargandoInactivos = true;
            try { s.inactivos = await torneosInactivos(s.cancha); } catch (e) { avisar('No se pudieron cargar los inactivos: ' + msj(e), true); }
            finally { s.cargandoInactivos = false; }
        }
        const toggleInactivos = () => { s.mostrarInactivos = !s.mostrarInactivos; if (s.mostrarInactivos) cargarInactivos(); };

        // Avisar antes de salir con cambios sin guardar
        avisarAlSalir(() => hayCambios.value);

        async function abrir(t) {
            if (hayCambios.value && !await confirmar('Tienes cambios sin guardar. ¿Descartarlos?', { titulo: 'Cambios sin guardar', boton: 'Descartar', peligro: true })) return;
            const d = t ? draftDe(t) : draftDe({ cancha: s.cancha });
            s.draft = d; s.original = copia(d);
            s.cuotaInsc = centavosATexto(d.cuotas.inscripcionCent); s.cuotaArb = centavosATexto(d.cuotas.arbitrajeCent);
            scrollTo({ top: 0, behavior: 'smooth' });
        }
        async function cerrar() {
            if (hayCambios.value && !await confirmar('Tienes cambios sin guardar. ¿Descartarlos?', { titulo: 'Cambios sin guardar', boton: 'Descartar', peligro: true })) return;
            s.draft = null; s.original = null;
        }
        /** Cambiar de cancha cierra el torneo abierto: pregunta antes si tiene cambios (espejo de conAviso en AdminApp.kt). */
        async function elegirCancha(id) {
            if (id === s.cancha) return;
            await cerrar();
            if (!s.draft) s.cancha = id;
        }
        const descartar = () => { s.draft = copia(s.original); s.cuotaInsc = centavosATexto(s.draft.cuotas.inscripcionCent); s.cuotaArb = centavosATexto(s.draft.cuotas.arbitrajeCent); };
        watch(() => [s.cuotaInsc, s.cuotaArb], () => {
            if (!s.draft) return;
            const i = parseCentavos(s.cuotaInsc || '0'), a = parseCentavos(s.cuotaArb || '0');
            if (i != null) s.draft.cuotas.inscripcionCent = i;
            if (a != null) s.draft.cuotas.arbitrajeCent = a;
        });

        // ----- Equipos -----
        function agregarEquipo() {
            const n = s.nuevoEquipo.trim().toUpperCase(); if (!n || corto.equiposCerrados()) return;
            if (yaExiste(n, s.draft.equipos.map(e => e.nombre))) { avisar(`Ya existe un equipo llamado ${n}`, true); return; }
            s.draft.equipos.push({ nombre: n, jugadores: [] }); s.nuevoEquipo = '';
        }
        const abrirVarios = () => corto.equiposCerrados() || (s.dialogo = { tipo: 'varios', texto: '' });
        const abrirRenombrar = (i) => (s.dialogo = { tipo: 'renombrar', i, texto: s.draft.equipos[i].nombre });
        function aceptarDialogo() {
            const d = s.dialogo;
            if (d.tipo === 'varios') {
                const ex = s.draft.equipos.map(e => e.nombre), todos = separarNombres(d.texto);
                const nuevos = [];
                for (const n of todos) if (!yaExiste(n, [...ex, ...nuevos])) nuevos.push(n);
                nuevos.forEach(n => s.draft.equipos.push({ nombre: n, jugadores: [] }));
                const omitidos = todos.length - nuevos.length;
                avisar((nuevos.length ? `${nuevos.length === 1 ? '1 equipo agregado' : nuevos.length + ' equipos agregados'}` : 'No había equipos nuevos') + (omitidos ? ` (${omitidos} ya estaban)` : ''));
            } else {
                const n = d.texto.trim().toUpperCase(); if (!n) return;
                if (yaExiste(n, s.draft.equipos.filter((e, j) => j !== d.i).map(e => e.nombre))) { avisar(`Ya existe un equipo llamado ${n}`, true); return; }
                const actual = s.draft.equipos[d.i].nombre;
                s.draft.renombres = registrarRenombre(s.draft.renombres, new Set(s.original.equipos.map(e => e.nombre)), actual, n);
                s.draft.equipos[d.i].nombre = n;
                corto.renombrarEnCorto(actual, n);
            }
            s.dialogo = null;
        }
        async function quitarEquipo(i) {
            const e = s.draft.equipos[i];
            if (corto.equiposCerrados()) return;
            if (!await confirmar('Sus partidos jugados se conservan en el historial.', { titulo: `¿Quitar ${e.nombre}?`, boton: 'Quitar', peligro: true })) return;
            if (s.draft?.equipos[i] !== e) return;  // la lista cambió mientras se preguntaba
            s.draft.equipos.splice(i, 1);
            s.draft.renombres = Object.fromEntries(Object.entries(s.draft.renombres).filter(([, v]) => v !== e.nombre));
        }
        // Arrastrar un equipo a otro lugar (las flechas siguen sirviendo; la app usa las flechas)
        function soltarEquipo(j) {
            const i = s.arrastraEquipo; s.arrastraEquipo = s.sobreEquipo = null;
            if (i == null || i === j || !s.draft.equipos[i]) return;
            const [e] = s.draft.equipos.splice(i, 1); s.draft.equipos.splice(j, 0, e);
        }
        // Pasos para poder jugar (mismos que EncabezadoTorneo en la app)
        const pasos = computed(() => {
            const d = s.draft; if (!d) return [];
            if (esCorto(d)) return [
                { nombre: 'Nombre', id: 't-nombre', ok: !!d.nombre.trim() },
                { nombre: 'Equipos', id: 't-equipos', ok: !corto.errorTipo.value },
                { nombre: 'Plantillas', id: 't-equipos', ok: d.equipos.length > 0 && d.equipos.every(e => e.jugadores.length > 0) },
                { nombre: 'Calendario', id: 't-calendario', ok: d.corto.partidos.length > 0 },
                { nombre: 'Publicado', id: 't-calendario', ok: d.corto.publicado },
            ];
            return [
                { nombre: 'Nombre', id: 't-nombre', ok: !!d.nombre.trim() },
                { nombre: 'Horarios', id: 't-horarios', ok: d.horarios.length > 0 },
                { nombre: '2+ equipos', id: 't-equipos', ok: d.equipos.length >= 2 },
                { nombre: 'Plantillas', id: 't-equipos', ok: d.equipos.length > 0 && d.equipos.every(e => e.jugadores.length > 0) },
            ];
        });
        const pasosListos = computed(() => pasos.value.filter(p => p.ok).length);
        function irASeccion(id) {
            const el = document.getElementById(id); if (!el) return;
            el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
            el.querySelector('input, button')?.focus({ preventScroll: true });
        }
        const moverEquipo = (i, d) => { const j = i + d; if (j < 0 || j >= s.draft.equipos.length) return; const [e] = s.draft.equipos.splice(i, 1); s.draft.equipos.splice(j, 0, e); };

        // ----- Plantilla -----
        const abrirPlantilla = (i) => (s.plantilla = { i, busqueda: '', vincular: null, anio: '' });
        const equipoPlantilla = computed(() => (s.plantilla ? s.draft.equipos[s.plantilla.i] : null));
        const resultados = computed(() => {
            const q = s.plantilla?.busqueda?.trim(); if (!q) return [];
            return s.jugadores.filter(j => coincide(j.nombre, q)).slice(0, 12).map(j => ({ ...j, en: s.draft.equipos.find(e => e.jugadores.some(x => x.jugadorId === j.id))?.nombre || null }));
        });
        const hoy = isoDia(new Date());
        /** true si se agregó; si no cumple la elegibilidad queda pendiente de autorizar. */
        function intentar(i, jugador, vincularIdx = null) {
            const eq = s.draft.equipos[i];
            if (eq.jugadores.some(j => j.jugadorId === jugador.id)) { avisar(`${jugador.nombre} ya está en ${eq.nombre}`, true); return; }
            const equipos = vincularIdx == null ? s.draft.equipos : s.draft.equipos.map((e, k) => (k === i ? { ...e, jugadores: e.jugadores.filter((_, j) => j !== vincularIdx) } : e));
            const motivos = elegibilidad(equipos, eq.nombre, jugador.id, jugador.nombre, vincularIdx == null && s.draft.id ? s.draft.limiteRefuerzos : null, hoy);
            if (motivos.length) { s.forzar = { i, jugador, vincularIdx, texto: `${jugador.nombre} ${motivos.join(' y ')}` }; return; }
            aplicar(i, jugador, vincularIdx);
        }
        function aplicar(i, jugador, vincularIdx) {
            const nuevo = { nombre: jugador.nombre, jugadorId: jugador.id };
            if (vincularIdx == null) s.draft.equipos[i].jugadores.push(nuevo); else s.draft.equipos[i].jugadores.splice(vincularIdx, 1, nuevo);
            if (s.plantilla) { s.plantilla.busqueda = ''; s.plantilla.vincular = null; }
        }
        async function forzar() {
            const p = s.forzar, d = s.draft; s.forzar = null;
            aplicar(p.i, p.jugador, p.vincularIdx);
            try { await registrarEnBitacora(usuario(), 'elegibilidad_forzada', `${d.nombre} · ${d.equipos[p.i].nombre}: ${p.texto}`, d.id ? `torneos/${d.id}` : ''); } catch { /* sin bitácora */ }
        }
        async function crearYAgregar() {
            const p = s.plantilla, nombre = limpiarNombre(p.busqueda), anio = Number(p.anio), anioActual = new Date().getFullYear();
            if (!nombre) return;
            if (!Number.isInteger(anio) || anio < 1930 || anio > anioActual) { avisar(`Escribe el año de nacimiento (1930 a ${anioActual}).`, true); return; }
            const existente = s.jugadores.find(j => normalizarNombre(j.nombre) === normalizarNombre(nombre) && j.anioNacimiento === anio);
            try {
                const j = existente || await crearJugador(nombre, anio);
                intentar(p.i, j, p.vincular);
                p.anio = '';
            } catch (e) { avisar('No se pudo crear el jugador: ' + msj(e), true); }
        }
        const quitarJugador = (i, j) => s.draft.equipos[i].jugadores.splice(j, 1);

        // ----- Horarios -----
        const tieneHorario = (k) => s.draft.horarios.includes(k);
        const toggleHorario = (k) => { s.draft.horarios = tieneHorario(k) ? s.draft.horarios.filter(x => x !== k) : [...s.draft.horarios, k].sort(); };
        function toggleDia(dia) {
            const ks = ESQUEMA[dia].map(h => slotKey(dia, h)), todos = ks.every(tieneHorario);
            s.draft.horarios = todos ? s.draft.horarios.filter(k => !ks.includes(k)) : [...new Set([...s.draft.horarios, ...ks])].sort();
        }
        const atajo = (f) => (s.draft.horarios = DIAS.flatMap(d => ESQUEMA[d].filter(h => f(d, h)).map(h => slotKey(d, h))).sort());
        function copiarDe(id) {
            const t = torneos.value.find(x => x.id === id); if (!t) return;
            s.draft.horarios = [...(t.horariosPermitidos || [])].sort(); avisar(`Horarios copiados de ${t.nombre}`);
        }

        // ----- Guardar / eliminar -----
        async function guardarDraft() {
            const d = s.draft;
            if (!d.nombre.trim()) { avisar('El torneo necesita un nombre', true); return; }
            const cuotasAntes = s.original.cuotas;
            s.guardando = true;
            try {
                const datos = { ...copia(d), nombre: d.nombre.trim(), horarios: [...d.horarios].sort() };
                let id = d.id, res = { equipos: datos.equipos, bytes: 0 };
                if (!id) id = await crearTorneo(datos);
                else {
                    res = await actualizarTorneo(id, datos, s.original.equipos);
                    if (JSON.stringify(cuotasAntes) !== JSON.stringify(d.cuotas)) {
                        registrarEnBitacora(usuario(), 'cuotas_cambiadas', `${datos.nombre}: inscripción ${dinero(cuotasAntes.inscripcionCent)} → ${dinero(d.cuotas.inscripcionCent)}, arbitraje ${dinero(cuotasAntes.arbitrajeCent)} → ${dinero(d.cuotas.arbitrajeCent)}`, `torneos/${id}`).catch(() => {});
                    }
                }
                const g = { ...datos, id, equipos: res.equipos, renombres: {}, corto: esCorto(datos) ? cortoDe({ corto: res.corto || guardarCorto(null, datos.corto) }) : datos.corto };
                s.draft = g; s.original = copia(g);
                if (s.mostrarInactivos || d.status === 'inactivo') cargarInactivos();
                const aviso = avisoTamano(g.nombre, res.bytes);
                avisar(aviso ? `Cambios guardados. ${aviso}` : 'Cambios guardados');
            } catch (e) { avisar('No se pudo guardar: ' + msj(e), true); }
            finally { s.guardando = false; }
        }
        async function eliminar() {
            const d = s.draft;
            if (!await confirmar(`Se borran los equipos y partidos de ${d.nombre}. No se puede deshacer.`, { titulo: '¿Eliminar torneo?', boton: 'Eliminar', peligro: true })) return;
            try { await eliminarTorneo(d.id, d.nombre, usuario()); s.draft = null; s.original = null; avisar('Torneo eliminado'); }
            catch (e) { avisar('No se pudo eliminar: ' + msj(e), true); }
        }

        // ----- Liguilla -----
        const estados = computed(() => (!s.draft || !esCorto(s.draft) ? estadosDisponibles(torneo.value, s.draft?.status) : [s.draft.status === 'liguilla' ? 'liguilla' : 'activo', 'inactivo']));
        const nombreEstado = (k, t) => (esCorto(t) && k === 'liguilla' ? (t.configLiguilla?.campeon ? 'Terminado' : 'Eliminatorias') : ESTADOS[k]);
        const tabla = computed(() => (torneo.value && !esCorto(torneo.value) ? tablaPosiciones(torneo.value) : []));
        // Juego limpio con los partidos del torneo abierto (0 lecturas). Igual que JuegoLimpioSection en la app.
        const limpio = computed(() => (torneo.value ? { equipos: juegoLimpioEquipos(torneo.value), jugadores: juegoLimpioJugadores(torneo.value) } : null));
        const abrirLiguilla = () => (s.liguilla = { cantidad: Math.min(8, Math.max(MIN_EQUIPOS, torneo.value.equipos.length)) });
        async function confirmarIniciar() {
            const n = Number(s.liguilla.cantidad);
            let config;
            try { config = iniciarLiguilla(torneo.value, n); } catch (e) { avisar(e.message, true); return; }
            s.liguilla = null;
            try {
                await iniciarLiguillaEn(torneo.value.id, config);
                s.draft.status = 'liguilla'; s.original.status = 'liguilla';
                avisar('Liguilla iniciada 🏆');
            } catch (e) { avisar('Error: ' + msj(e), true); }
        }
        let avanzando = false;
        function prepararAvance() {
            const a = avanzarLiguilla(torneo.value);
            if (a.error) { avisar(a.error, true); return; }
            s.confirmar = a.campeon
                ? { titulo: '¿Cerrar la liguilla?', texto: `Campeón: ${a.campeon}. Se suman torneos, campeonatos y títulos de goleo a los jugadores.`, accion: () => confirmarAvance(a.config, `¡${a.campeon} es campeón! 🏆`) }
                : { titulo: `¿Avanzar a ${a.siguiente}?`, texto: partidosDe(a.config.rondas[a.siguiente]).map(c => `${c.local} vs ${c.visitante}`).join(' · '), accion: () => confirmarAvance(a.config, `Avanzó a ${a.siguiente}`) };
        }
        async function confirmarAvance(config, exito) {
            if (avanzando) return; avanzando = true;
            const t = torneo.value;
            try {
                if (!config.campeon) { await actualizarLiguilla(t.id, config); avisar(exito); }
                else {
                    const c = estadisticasAlCerrar(t, config.campeon);
                    const r = await cerrarLiguilla(t.id, config, c.stats);
                    if (esCorto(t) && s.draft?.id === t.id) s.draft.status = s.original.status = 'liguilla';
                    avisar(c.goleadores.length ? `${exito} · Goleador: ${c.goleadores.join(', ')} (${c.golesGoleador})` : exito);
                    avisoSalon(r);
                }
            } catch (e) { avisar('Error: ' + msj(e), true); }
            finally { avanzando = false; }
        }
        /** Avisa si resumen/salon (Salón de la fama de la web) se acerca a 1 MiB o ya no cupo el torneo. */
        function avisoSalon(r) {
            if (!r) return;
            const kb = Math.round(r.bytes / 1024);
            if (!r.cabe) avisar(`El Salón de la fama ya está lleno (${kb} KB): este torneo no se agregó. Usa «Recalcular resúmenes» para dejar los más recientes.`, true);
            else if (r.bytes > AVISO_SALON_BYTES) avisar(`El Salón de la fama ocupa ${kb} KB de 1,024: se acerca al límite.`, true);
        }
        function pedirRecalculo() {
            s.confirmar = {
                titulo: '¿Recalcular resúmenes?',
                texto: 'Lee una vez todos los torneos con campeón (1 lectura por torneo) y rehace el Salón de la fama y el historial de los jugadores que usa la web pública.',
                accion: recalcular,
            };
        }
        async function recalcular() {
            if (s.recalculando) return;
            s.recalculando = true;
            try {
                const r = await recalcularResumenes();
                avisar(`Resúmenes listos: ${r.torneos} torneos y ${r.jugadores} jugadores (${Math.round(r.bytes / 1024)} KB)`
                    + (r.omitidos ? ` · ${r.omitidos} torneos viejos no cupieron` : ''), !!r.omitidos);
            } catch (e) { avisar('No se pudieron recalcular: ' + msj(e), true); }
            finally { s.recalculando = false; }
        }
        function prepararArchivo() {
            const t = torneo.value;
            s.confirmar = { titulo: `¿Archivar ${t.nombre}?`, texto: 'Pasa a inactivo: se conservan equipos, partidos, cuotas y el campeón. También se borran jornadas viejas de esta cancha sin torneos activos.', accion: archivar };
        }
        async function archivar() {
            const t = torneo.value;
            try {
                const n = await archivarTorneo(t.id, usuario());
                s.draft = null; s.original = null;
                if (s.mostrarInactivos) cargarInactivos();
                avisar(n > 0 ? `${t.nombre} archivado · ${n} jornadas viejas borradas` : `${t.nombre} archivado`);
            } catch (e) { avisar('No se pudo archivar: ' + msj(e), true); }
        }
        const corto = usarCorto({ s, torneo, hayCambios, avisar, msj, confirmarAvance });
        const ejecutarConfirmar = () => { const a = s.confirmar.accion; s.confirmar = null; a(); };
        const avisoEspacio = computed(() => (torneo.value ? avisoTamano(torneo.value.nombre, estimarTamano(torneo.value, torneo.value.id)) : null));
        const totalJugadores = (t) => (t.equipos || []).reduce((n, e) => n + (e.jugadores || []).length, 0);

        return { pedirRecalculo, ...corto, nombreEstado,
            s, CANCHAS, canchaDe, ESTADOS, estados, DIAS, ESQUEMA, ATAJOS, slotKey, visibles, torneos, torneo, hayCambios, toggleInactivos, abrir, cerrar, elegirCancha, descartar,
            agregarEquipo, soltarEquipo, pasos, pasosListos, irASeccion, abrirVarios, abrirRenombrar, aceptarDialogo, quitarEquipo, moverEquipo,
            abrirPlantilla, equipoPlantilla, resultados, intentar, forzar, crearYAgregar, quitarJugador,
            tieneHorario, toggleHorario, toggleDia, atajo, copiarDe, guardarDraft, eliminar,
            tabla, limpio, abrirLiguilla, confirmarIniciar, prepararAvance, prepararArchivo, ejecutarConfirmar, ganadorDelCruce, partidosDe, equiposEsperando,
            descripcionLiguilla, MIN_EQUIPOS, MAX_EQUIPOS, avisoEspacio, totalJugadores, dinero,
        };
    },
});
