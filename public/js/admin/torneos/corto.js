// Torneos · Editor de torneos cortos (eliminación directa y Mundial): sorteo, horarios propios, calendario, publicar y
// cerrar. Igual que TorneoCortoSection.kt de la app; las reglas están en public-index/torneo-corto.js (con pruebas).
import { getDoc, jornadaRef, publicarCorto } from '../comun/liga.js';
import { ESQUEMA } from '../comun/horarios.js';
import { confirmar } from '../comun/dialogo.js';
import { ocupado } from '../cobros/datos.js';
import { ocupadosCorto, textoEmpalme } from '../jornada/empalmes.js';
import { CANCHAS } from '../../public-index/canchas.js';
import { isoDia } from '../tienda/resumen.js';
import {
    TIPOS, esCorto, tipoDe, errorEquipos, gruposDe, armarPartidos, textoNecesita, programar, posibles, errorHorario, bloqueaLiga, errorMover, moverPartido,
    ajustarSorteo, tablasGrupos, resolver, clasificados, cerrarCorto, semanaDeFecha, diaDeFecha, etiquetaOrigen, renombrarCorto,
    HORAS_ELEGIR, MINUTOS_ELEGIR,
} from '../../public-index/torneo-corto.js';

const { computed, watch } = Vue;
const AYUDA = {
    liga: 'Todos contra todos y al final liguilla. Se programa cada semana en Jornada.',
    directa: 'De 4 a 8 equipos: el que pierde queda fuera. Dura una semana cuando mucho.',
    mundial: 'De 4 a 12 equipos: fase de grupos y luego eliminatorias. Dura una semana cuando mucho.',
};
const normal = (h) => h.trim().toLowerCase();
const sumar50 = (hora, veces) => { const [h, m] = hora.split(':').map(Number), t = h * 60 + m + 50 * veces; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
const ahoraTexto = () => { const d = new Date(); return `${isoDia(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

/** Parte `corto` del borrador (con los campos en orden fijo). */
export function cortoDe(t) {
    const c = t?.corto || {};
    return { sorteo: [...(c.sorteo || [])], tercerLugar: !!c.tercerLugar, horarios: [...(c.horarios || [])].sort(), partidos: (c.partidos || []).map(p => ({ ...p })), publicado: !!c.publicado, semanas: [...(c.semanas || [])] };
}

export function usarCorto({ s, torneo, hayCambios, avisar, msj, confirmarAvance }) {
    s.corto = { fecha: '', hora: '', seguidos: 1, elegido: null, revisando: false, generando: false, publicando: false };
    const c = computed(() => s.draft?.corto);
    const cortoAbierto = computed(() => !!s.draft && esCorto(s.draft));
    const games = computed(() => torneo.value?.games || []);
    const jugados = computed(() => new Set(games.value.map(g => g.corto).filter(Boolean)));
    const tipoFijo = computed(() => games.value.length > 0 || (c.value?.semanas || []).length > 0);
    const errorTipo = computed(() => (cortoAbierto.value ? errorEquipos(s.draft.tipo, s.draft.equipos.length) : null));
    /** El borrador con los resultados que van llegando. */
    const vista = computed(() => ({ id: s.draft?.id || '', nombre: s.draft?.nombre || '', tipo: s.draft?.tipo, cancha: s.draft?.canchaId, equipos: s.draft?.equipos || [], corto: c.value, games: games.value }));

    function elegirTipo(tipo) {
        if (tipo === tipoDe(s.draft)) return;
        if (tipoFijo.value) { avisar('El tipo ya no se puede cambiar: el torneo ya tiene partidos.', true); return; }
        s.draft.tipo = tipo; c.value.partidos = [];
    }
    // Si cambian los equipos (altas y bajas) el sorteo se ajusta y hay que volver a generar el calendario
    watch(() => (cortoAbierto.value ? s.draft.equipos.map(e => e.nombre).join('|') : null), () => {
        if (!cortoAbierto.value || jugados.value.size) return;
        const nuevo = ajustarSorteo(c.value.sorteo, s.draft.equipos.map(e => e.nombre));
        if (nuevo.join('|') !== c.value.sorteo.join('|')) { c.value.sorteo = nuevo; c.value.partidos = []; }
    });
    /** Con partidos jugados ya no se agregan ni quitan equipos. */
    function equiposCerrados() {
        if (!cortoAbierto.value || !jugados.value.size) return false;
        avisar('Este torneo ya tiene partidos jugados: no se pueden agregar ni quitar equipos.', true);
        return true;
    }
    const renombrarEnCorto = (actual, nuevo) => { if (c.value) s.draft.corto = renombrarCorto(c.value, (n) => (normal(n) === normal(actual) ? nuevo : n)); };

    // ----- Sorteo -----
    function sortear() {
        if (jugados.value.size) return;
        const l = [...c.value.sorteo];
        for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
        c.value.sorteo = l; c.value.partidos = []; s.corto.elegido = null;
    }
    /** Tocar un equipo y luego otro los cambia de lugar. */
    function tocarSorteo(nombre) {
        if (jugados.value.size) return;
        const e = s.corto.elegido;
        if (!e || e === nombre) { s.corto.elegido = e ? null : nombre; return; }
        c.value.sorteo = c.value.sorteo.map(n => (n === e ? nombre : n === nombre ? e : n));
        c.value.partidos = []; s.corto.elegido = null;
    }
    function cambiarTercero() { c.value.tercerLugar = !c.value.tercerLugar; c.value.partidos = []; }
    /** Todos los partidos: los del calendario o, si aún no se genera, los que habrá. */
    const previos = computed(() => (!cortoAbierto.value || errorTipo.value ? [] : c.value.partidos.length ? c.value.partidos : armarPartidos(s.draft.tipo, c.value.sorteo, c.value.tercerLugar)));
    /** Tarjetas del sorteo: los grupos del Mundial o los cruces de la primera ronda. */
    const tarjetasSorteo = computed(() => {
        if (!previos.value.length) return [];
        if (s.draft.tipo === 'mundial') return Object.entries(gruposDe(c.value.sorteo)).map(([g, equipos]) => ({ titulo: `Grupo ${g}`, equipos }));
        const primeros = previos.value.filter(p => p.dia === 0), juegan = primeros.flatMap(p => [p.local, p.visitante]);
        const pasan = c.value.sorteo.filter(n => !juegan.includes(n));
        return [...primeros.map(p => ({ titulo: `${p.ronda} · ${p.id}`, equipos: [p.local, p.visitante] })), ...(pasan.length ? [{ titulo: 'Pasan directo a semifinales', equipos: pasan }] : [])];
    });

    // ----- Horarios propios -----
    const necesita = computed(() => (previos.value.length ? textoNecesita(previos.value) : ''));
    const horariosPorDia = computed(() => {
        const r = {};
        for (const h of c.value?.horarios || []) (r[h.slice(0, 10)] ??= []).push({ h, hora: h.slice(11), quita: bloqueaLiga(h.slice(0, 10), h.slice(11), ESQUEMA), partido: c.value.partidos.find(p => `${p.fecha} ${p.hora}` === h)?.id });
        return Object.entries(r).map(([fecha, horas]) => ({ fecha, titulo: tituloFecha(fecha), horas }));
    });
    const tituloFecha = (f) => `${diaDeFecha(f)} ${Number(f.slice(8))} ${new Date(f + 'T12:00').toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')}`;
    const textoQuita = (l) => (l.length ? `Quita ${l.join(' y ')} a las ligas` : 'No quita nada a las ligas');
    const quitaNuevo = computed(() => (/^\d{4}-\d{2}-\d{2}$/.test(s.corto.fecha) && /^\d{2}:\d{2}$/.test(s.corto.hora) ? textoQuita(bloqueaLiga(s.corto.fecha, s.corto.hora, ESQUEMA)) : ''));
    /** Partidos y rentas de ese día en la cancha, sin contar los de este mismo torneo. */
    const ocupadoEse = async (fecha) => (await ocupado(s.draft.canchaId, fecha)).filter(o => !s.draft.id || o.torneoId !== s.draft.id);
    /** La hora se elige en dos listas: la hora y los minutos de 10 en 10. */
    const horaElegida = computed({ get: () => s.corto.hora.slice(0, 2), set: (h) => { s.corto.hora = `${h}:${s.corto.hora.slice(3) || '00'}`; } });
    const minutoElegido = computed({ get: () => s.corto.hora.slice(3), set: (m) => { s.corto.hora = `${horaElegida.value}:${m}`; } });
    async function agregarHorarios() {
        const x = s.corto, d = s.draft;
        const previo = errorHorario(c.value.horarios, x.fecha, x.hora, [], ahoraTexto());
        if (previo) { avisar(previo, true); return; }
        x.revisando = true;
        try {
            const ocup = await ocupadoEse(x.fecha);
            if (s.draft !== d) return;
            const n = Math.min(12, Math.max(1, Number(x.seguidos) || 1));
            let puestos = 0, error = null, hora = x.hora;
            for (let i = 0; i < n && !error; i++) {
                hora = sumar50(x.hora, i);
                error = errorHorario(c.value.horarios, x.fecha, hora, ocup, ahoraTexto());
                if (!error) { c.value.horarios = [...c.value.horarios, `${x.fecha} ${hora}`].sort(); puestos++; }
            }
            if (puestos) x.hora = '';
            if (error) avisar((puestos ? `Se agregaron ${puestos}. ` : '') + (n > 1 ? `${hora}: ` : '') + error, true);
        } catch (e) { avisar('No se pudo revisar la cancha: ' + msj(e), true); }
        finally { x.revisando = false; }
    }
    function quitarHorario(h) {
        const usado = c.value.partidos.some(p => `${p.fecha} ${p.hora}` === h);
        if (usado && jugados.value.size) { avisar('Ese horario tiene partido: primero muévelo a otro.', true); return; }
        c.value.horarios = c.value.horarios.filter(x => x !== h);
        if (usado) c.value.partidos = [];
    }

    // ----- Calendario -----
    /** Horas en las que un equipo tiene jugadores en otra cancha: { '2027-01-15 10:00': [empalmes] }. */
    async function empalmesOtras() {
        const semanas = [...new Set(c.value.horarios.map(h => semanaDeFecha(h.slice(0, 10))))];
        const otras = CANCHAS.filter(x => x.id !== s.draft.canchaId), jornadas = {};
        await Promise.all(semanas.flatMap(w => otras.map(async x => { (jornadas[w] ??= {})[x.id] = (await getDoc(jornadaRef(w, x.id))).get('partidos') || {}; })));
        return ocupadosCorto({ ...vista.value, id: s.draft.id || 'nuevo' }, s.activosTodos, jornadas);
    }
    const clavesDe = (emp) => Object.fromEntries(Object.entries(emp).map(([h, l]) => [h, l.map(e => e.equipo)]));
    async function generar() {
        if (jugados.value.size) return;
        s.corto.generando = true;
        const d = s.draft;
        try {
            const emp = clavesDe(await empalmesOtras());
            if (s.draft !== d) return;
            const libres = c.value.horarios.filter(h => h > ahoraTexto());
            const r = programar(armarPartidos(d.tipo, c.value.sorteo, c.value.tercerLugar), libres, emp);
            if (r.error) { avisar(r.error, true); return; }
            c.value.partidos = r.partidos;
            avisar((r.seguidos ? 'Calendario listo, pero a algunos equipos les pueden tocar dos partidos seguidos; con más horarios descansan.' : 'Calendario listo.') + ' Revísalo, guarda y publícalo.');
        } catch (e) { avisar('No se pudo generar: ' + msj(e), true); }
        finally { s.corto.generando = false; }
    }
    const calendario = computed(() => {
        if (!c.value?.partidos.length) return [];
        const r = {};
        for (const p of resolver(vista.value)) (r[p.fecha] ??= []).push(p);
        return Object.keys(r).sort().map(fecha => ({ fecha, titulo: tituloFecha(fecha), partidos: r[fecha].sort((a, b) => a.hora.localeCompare(b.hora)) }));
    });
    const destinos = (p) => c.value.horarios.filter(h => h === `${p.fecha} ${p.hora}` || !errorMover(c.value.partidos, p.id, h, jugados.value));
    const textoDestino = (p, h) => {
        const otro = c.value.partidos.find(x => x.id !== p.id && `${x.fecha} ${x.hora}` === h);
        return `${diaDeFecha(h.slice(0, 10)).slice(0, 3)} ${h.slice(11)}${otro ? ` (cambia con ${otro.id})` : ''}`;
    };
    async function mover(p, h) {
        const error = errorMover(c.value.partidos, p.id, h, jugados.value);
        if (error) { avisar(error, true); return; }
        c.value.partidos = moverPartido(c.value.partidos, p.id, h);
        try {
            const l = (await empalmesOtras())[h] || [], suyos = posibles(c.value.partidos, p.id).map(normal);
            const x = l.find(e => suyos.includes(normal(e.equipo)));
            if (x) avisar(`Ojo: ${textoEmpalme(x)}.`, true);
        } catch { /* el aviso es solo ayuda */ }
    }
    /** Horarios de liga que este calendario aparta: "Viernes 16:40, 17:30". */
    const efectoLigas = computed(() => {
        const usados = (c.value?.partidos || []).map(p => [p.fecha, bloqueaLiga(p.fecha, p.hora, ESQUEMA)]);
        const por = {};
        for (const [f, l] of usados) for (const h of l) (por[f] ??= new Set()).add(h);
        return Object.keys(por).sort().map(f => `${tituloFecha(f)}: ${[...por[f]].sort().join(', ')}`).join(' · ');
    });
    async function publicar() {
        const d = s.draft;
        s.corto.publicando = true;
        try {
            // Desde que se agregaron los horarios pudo apartarse una renta o publicarse la liga
            const fechas = [...new Set(c.value.partidos.map(p => p.fecha))];
            const ocup = Object.fromEntries(await Promise.all(fechas.map(async f => [f, await ocupadoEse(f)])));
            const malos = c.value.partidos.filter(p => !jugados.value.has(p.id)).map(p => [p, errorHorario([], p.fecha, p.hora, ocup[p.fecha])]).filter(([, e]) => e);
            if (malos.length) { avisar(`${malos[0][0].id} (${tituloFecha(malos[0][0].fecha)} ${malos[0][0].hora}): ${malos[0][1]} Muévelo antes de publicar.`, true); return; }
            const texto = `Se publican ${c.value.partidos.length} partidos en ${fechas.length} días. La web, la TV y Partidos los ven al instante.\n\n`
                + (efectoLigas.value ? `Las ligas de esta cancha no podrán usar: ${efectoLigas.value}.` : 'No quita horarios a las ligas.');
            if (!await confirmar(texto, { titulo: '¿Publicar calendario?', boton: 'Publicar', icono: 'fa-cloud-arrow-up' }) || s.draft !== d) return;
            const semanas = await publicarCorto(d.id);
            for (const x of [s.draft, s.original]) Object.assign(x.corto, { publicado: true, semanas: [...semanas] });
            avisar('¡Calendario publicado!');
        } catch (e) { avisar('No se pudo publicar: ' + msj(e), true); }
        finally { s.corto.publicando = false; }
    }

    // ----- Resultados -----
    const grupos = computed(() => (s.draft?.tipo === 'mundial' && c.value?.partidos.length ? tablasGrupos(vista.value) : []));
    const pasan = computed(() => new Set(grupos.value.length ? clasificados({ ...vista.value, corto: { ...c.value, publicado: true } }) : []));
    const eliminatorias = computed(() => {
        if (!c.value?.partidos.length) return [];
        const r = {};
        for (const p of resolver(vista.value)) if (!p.grupo) (r[p.ronda] ??= []).push(p);
        return Object.entries(r).map(([nombre, partidos]) => ({ nombre, partidos })).sort((a, b) => (a.nombre === 'Final') - (b.nombre === 'Final'));
    });
    const cierre = computed(() => (torneo.value && cortoAbierto.value ? cerrarCorto(torneo.value) : null));
    function prepararCierre() {
        const x = cierre.value;
        if (!x || x.error) { avisar(x?.error || 'Guarda el torneo.', true); return; }
        s.confirmar = {
            titulo: '¿Cerrar el torneo?',
            texto: `Campeón: ${x.campeon}. Se suman torneos, campeonatos y títulos de goleo a los jugadores.${x.faltaTercero ? ' Falta jugar el tercer lugar: ya no se podrá contar.' : ''}`,
            accion: () => confirmarAvance(x.config, `¡${x.campeon} es campeón! 🏆`),
        };
    }

    return {
        TIPOS, AYUDA, cortoAbierto, jugados, tipoFijo, errorTipo, elegirTipo, equiposCerrados, renombrarEnCorto, sortear, tocarSorteo, cambiarTercero, tarjetasSorteo,
        necesita, horariosPorDia, textoQuita, quitaNuevo, HORAS_ELEGIR, MINUTOS_ELEGIR, horaElegida, minutoElegido, agregarHorarios, quitarHorario, generar, calendario, destinos, textoDestino, mover, efectoLigas, publicarCalendario: publicar,
        grupos, pasan, eliminatorias, cierre, prepararCierre, etiquetaOrigen, tipoDe, hoyIso: isoDia(new Date()), hayCambios,
    };
}
