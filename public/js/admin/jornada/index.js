// Jornada (admin/jornada): tablero de la semana de una cancha. Se edita en el navegador y se publica
// con un botón (jornadas_semanales/{semana}). Igual que JornadaScreen/JornadaViewModel de la app. Solo admin.
import { confirmar } from '../comun/dialogo.js';
import { crearPagina, guardado, guardar } from '../comun/marco.js';
import { escucharTorneosActivos, jornadaRef, onSnapshot, agregarHorarioATorneo, publicarJornada } from '../comun/liga.js';
import { DIAS, ESQUEMA, slotKey, diaDeSlot, horaDeSlot, obtenerIdSemana, diaDeJuego, horariosPasados } from '../comun/horarios.js';
import { escucharRentas, intervaloSlot, minutosDe, finDe } from '../cobros/datos.js';
import { CANCHAS, canchaDe } from '../../public-index/canchas.js';
import { fechasDeLaSemana, coloresDeTorneos } from '../../public-index/utils.js';
import { isoDia } from '../tienda/resumen.js';
import { generarJornada, avisoAutogenerar, horarioPermitido, torneosParaHorarioManual, horariosParaEquipo } from './generador.js';
import * as empalmes from './empalmes.js';
import { esCorto, bloqueadosPorCortos, conCortos, diasConPartidos, horasDelDia } from '../../public-index/torneo-corto.js';
import { porDia, textoJornada, imagenesPorDia } from './compartir.js';
import { resumenCambios, textoCambios, horariosNuevos } from './cambios.js';
import { vibrar } from '../comun/gestos.js';

const { reactive, computed, watch, ref } = Vue;
const nombreDe = (x) => (typeof x === 'string' ? x : x?.nombre) || null;
const desdeFirestore = (ps) => Object.fromEntries(Object.entries(ps || {}).filter(([, p]) => nombreDe(p?.local)).map(([k, p]) => [k, {
    local: nombreDe(p.local), visitor: nombreDe(p.visitor), torneoId: p.torneoId || '', nombreTorneo: p.nombreTorneo || '', ...(p.status ? { status: p.status } : {}),
    ...(p.corto ? { corto: p.corto } : {}), ...(p.porDefinir ? { porDefinir: true } : {}),
}]));
const aFirestore = (ps) => Object.fromEntries(Object.entries(ps).map(([k, p]) => [k, {
    local: { nombre: p.local }, visitor: p.visitor ? { nombre: p.visitor } : null, torneoId: p.torneoId, nombreTorneo: p.nombreTorneo, ...(p.status ? { status: p.status } : {}), ...(p.corto ? { corto: p.corto } : {}),
}]));
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const todasLasClaves = DIAS.flatMap(d => ESQUEMA[d].map(h => slotKey(d, h)));

crearPagina({
    seccion: 'jornada',
    setup({ msj, avisar, alEntrar, avisarAlSalir }) {
        const semana = obtenerIdSemana(), fechas = fechasDeLaSemana();
        const s = reactive({
            cancha: guardado('panel-cancha', CANCHAS[0].id), todos: [], cargandoT: true, cargandoJ: true,
            pedida: null,       // cancha que se tocó y aún está cargando (el tablero sigue mostrando la anterior, sin parpadeo)
            remotos: {}, locales: {}, rentas: [], publicando: false, editar: null, compartir: null,
            otras: {},
            filtro: null,       // torneo resaltado (FiltroTorneos en la app)
            dia: null,          // día abierto en el teléfono (DayStrip en la app); por omisión, hoy
            filtroEquipos: '',
            verResumen: false,  // teléfono: resumen y filtros desplegados
            previa: null,       // autogenerador: { antes, nuevos } hasta que se aplique o se descarte
            arrastrando: null,  // horario que se está arrastrando a otro
            arrastrandoEquipo: null, // equipo de la lista de Equipos que se arrastra a un horario libre
            elegirHorario: null, // equipo al que se le busca horario (tocado en la lista de Equipos)
            sobre: null,        // horario libre sobre el que está
        });
        // Los partidos de torneos cortos se ven (con candado) pero aquí no se tocan: van en su día y hora, que puede no
        // existir en el esquema (domingo, viernes en la mañana), y apartan los horarios de liga que se les enciman
        const hoy = computed(() => diaDeJuego(s.locales));
        const diaVista = computed(() => s.dia || hoy.value);
        const dias = computed(() => diasConPartidos(s.locales, DIAS));
        const horas = (d) => horasDelDia(s.locales, d, ESQUEMA);
        const apartados = computed(() => bloqueadosPorCortos(s.locales, todasLasClaves));
        const libre = (k) => !s.locales[k] && !apartados.value[k];
        const verEquipos = ref(false);
        let quitarJ = null, quitarOtras = [], activa = false;
        /** Lo publicado esta semana en las otras canchas, para no poner a un jugador en dos canchas a la misma hora. */
        function escucharOtras() {
            quitarOtras.forEach(q => q()); s.otras = {};
            quitarOtras = CANCHAS.filter(c => c.id !== s.cancha).map(c => onSnapshot(jornadaRef(semana, c.id),
                (snap) => { s.otras = { ...s.otras, [c.id]: desdeFirestore(snap.get('partidos')) }; },
                (e) => avisar(`No se pudo cargar la jornada de ${c.corto}: ` + msj(e), true)));
        }
        /**
         * Escucha la jornada de [cancha]. Al cambiar de cancha el tablero de la anterior se queda (atenuado) hasta que
         * llegan los datos de la nueva, y entonces cambia todo junto en un solo repintado: sin esqueleto ni parpadeo.
         */
        function escucharJornada(cancha = s.cancha) {
            quitarJ?.();
            let primera = true;
            quitarJ = onSnapshot(jornadaRef(semana, cancha), (snap) => {
                const r = desdeFirestore(snap.get('partidos'));
                if (primera) {
                    primera = false;
                    const cambio = cancha !== s.cancha;
                    if (cambio) { s.cancha = cancha; s.filtro = null; s.previa = null; guardar('panel-cancha', cancha); }
                    s.locales = JSON.parse(JSON.stringify(r)); s.remotos = r;
                    s.cargandoJ = false; s.pedida = null;
                    if (cambio) escucharOtras();
                    return;
                }
                // Sin ediciones sigue a Firestore; con ellas, solo los partidos de torneos cortos
                s.locales = JSON.parse(JSON.stringify(hayCambios.value ? conCortos(s.locales, r) : r));
                s.remotos = r;
            }, (e) => { s.cargandoJ = false; s.pedida = null; avisar('Error al cargar la jornada: ' + msj(e), true); });
        }
        alEntrar(() => {
            activa = true; escucharJornada(); escucharOtras();
            return [
                escucharTorneosActivos((l) => { s.todos = l; s.cargandoT = false; }, (e) => { s.cargandoT = false; avisar('Error al cargar torneos: ' + msj(e), true); }),
                escucharRentas(isoDia(fechas.Domingo), isoDia(fechas['Sábado']), (l) => (s.rentas = l), () => {}),
                () => { activa = false; quitarJ?.(); quitarOtras.forEach(q => q()); quitarOtras = []; },
            ];
        });
        async function cambiarCancha(c) {
            if (c === (s.pedida || s.cancha)) return;
            if (!s.pedida && hayCambios.value && !await confirmar('Hay cambios sin publicar en esta cancha. ¿Descartarlos?', { titulo: 'Cambios sin guardar', boton: 'Descartar', peligro: true })) return;
            // Regresar a la que ya se ve mientras otra cargaba: se cancela la carga
            if (c === s.cancha) { s.pedida = null; if (activa) escucharJornada(c); return; }
            s.pedida = c;
            if (activa) escucharJornada(c); else { s.cancha = c; guardar('panel-cancha', c); s.pedida = null; }
        }
        avisarAlSalir(() => hayCambios.value);

        const enCancha = computed(() => s.todos.filter(t => t.status !== 'inactivo' && canchaDe(t.cancha).id === s.cancha));
        // Los que se programan aquí: los torneos cortos tienen su propio calendario en Torneos
        const torneos = computed(() => enCancha.value.filter(t => !esCorto(t)));
        const hayCambios = computed(() => numCambios.value > 0);
        const cambiado = (k) => !igual(s.locales[k], s.remotos[k]);
        const numCambios = computed(() => new Set([...Object.keys(s.locales), ...Object.keys(s.remotos)].filter(cambiado)).size);

        const rentasPorSlot = computed(() => {
            const r = {}, activas = s.rentas.filter(x => x.canchaId === s.cancha && x.estado !== 'cancelada');
            for (const d of dias.value) {
                const f = isoDia(fechas[d]), del = activas.filter(x => x.fecha === f);
                if (!del.length) continue;
                for (const h of horas(d)) {
                    const [ini, fin] = intervaloSlot(d, h);
                    const ch = del.filter(x => minutosDe(x.inicio) < fin && ini < minutosDe(x.inicio) + x.minutos);
                    if (ch.length) r[slotKey(d, h)] = ch;
                }
            }
            return r;
        });
        const permitidos = computed(() => {
            const m = {};
            for (const t of torneos.value) for (const k of t.horariosPermitidos || []) (m[k] ??= []).push(t);
            return m;
        });
        // ----- Jugadores en dos canchas a la misma hora (empalmes.js): el autogenerador los evita y a mano se avisa -----
        const ocupadosOtras = computed(() => empalmes.ocupados(s.cancha, s.todos, s.otras, [...new Set([...todasLasClaves, ...Object.keys(s.locales)])]));
        const choquesOtras = computed(() => empalmes.choques(Object.fromEntries(Object.entries(s.locales).filter(([, p]) => p.status !== 'finalizado' && !p.porDefinir)), ocupadosOtras.value));
        const textoEmpalmes = (l) => (l || []).map(empalmes.textoEmpalme).join('; ');
        const empalmeEquipo = (k, nombre) => (ocupadosOtras.value[k] || []).find(e => empalmes.clave(e.equipo) === empalmes.clave(nombre));
        const empalmesEditar = computed(() => s.editar ? empalmes.empalmesDe(s.editar.destino, s.editar.local, s.editar.visitor, ocupadosOtras.value) : []);

        const resumenDia = (d) => {
            const del = Object.entries(s.locales).filter(([k]) => diaDeSlot(k) === d).map(([, p]) => p);
            return { ocupados: del.length, total: horas(d).filter(h => !apartados.value[slotKey(d, h)]).length, alerta: del.some(p => !p.visitor) };
        };
        const equipos = computed(() => {
            const c = {};
            for (const p of Object.values(s.locales)) for (const n of [p.local, p.visitor].filter(Boolean)) { const k = `${p.torneoId}|${n.trim().toLowerCase()}`; c[k] = (c[k] || 0) + 1; }
            return torneos.value.map(t => ({ torneo: t, equipos: (t.equipos || []).map(e => ({ nombre: e.nombre, juegos: c[`${t.id}|${e.nombre.trim().toLowerCase()}`] || 0 })) }));
        });

        // ----- Resumen de la semana y colores (espejo de ResumenSemana, FiltroTorneos y EquiposPanel de la app) -----
        // Mismos colores por torneo que la app: todos los torneos activos o en liguilla, por orden de id
        const colores = computed(() => coloresDeTorneos(s.todos.filter(t => t.status !== 'inactivo').map(t => t.id)));
        const colorTorneo = (id) => colores.value[id] || '#737373';
        const totalSemana = computed(() => dias.value.reduce((n, d) => n + resumenDia(d).total, 0));
        const ocupadosSemana = computed(() => Object.keys(s.locales).length);
        const avance = computed(() => totalSemana.value ? ocupadosSemana.value / totalSemana.value : 0);
        const sinRivalSemana = computed(() => Object.values(s.locales).filter(p => !p.visitor).length);
        const chocanRenta = computed(() => Object.keys(rentasPorSlot.value).filter(k => s.locales[k] && s.locales[k].status !== 'finalizado').length);
        // Primero los que aún no juegan (como la app)
        const equiposLista = computed(() => equipos.value.flatMap(g => g.equipos.map(e => ({ ...e, torneoId: g.torneo.id, nombreTorneo: g.torneo.nombre })))
            .sort((a, b) => (a.juegos > 0) - (b.juegos > 0)));
        // Avisos de la semana para la barra plegada del teléfono (igual que en la app)
        const avisosSemana = computed(() => chocanRenta.value + Object.keys(choquesOtras.value).length + sinRivalSemana.value);
        const sinPartido = computed(() => equiposLista.value.filter(e => !e.juegos).length);
        const equiposFiltrados = computed(() => {
            const q = s.filtroEquipos.trim().toLowerCase();
            return q ? equiposLista.value.filter(e => e.nombre.toLowerCase().includes(q) || e.nombreTorneo.toLowerCase().includes(q)) : equiposLista.value;
        });
        /** Lo acaba de poner el autogenerador (vista previa): lleva «Nuevo» en vez de «Sin publicar». */
        const esNuevo = (k) => !!s.previa?.nuevos.includes(k);
        /** Clases de un horario: estado (libre, ocupado, rentado, sin rival, cambiado, choque) y si el filtro lo apaga. */
        function claseSlot(k) {
            const p = s.locales[k], renta = rentasPorSlot.value[k], f = s.filtro;
            const jugado = p?.status === 'finalizado';
            const libreDelFiltro = !p && f && (permitidos.value[k] || []).some(t => t.id === f) && !apartados.value[k];
            return {
                ocupado: !!p, corto: !!p?.corto, apartado: !p && !!apartados.value[k], libre: !renta && libre(k), rentado: !p && !!renta, 'sin-rival': p && !p.visitor, jugado,
                cambiado: cambiado(k), choque: p && !jugado && (!!renta || !!choquesOtras.value[k]),
                apagado: !!f && (p ? p.torneoId !== f : !libreDelFiltro), resaltado: !!libreDelFiltro,
                nuevo: esNuevo(k),
                ...(s.arrastrando || s.arrastrandoEquipo ? { 'destino-ok': puedeSoltar(k), 'destino-no': k !== s.arrastrando && !puedeSoltar(k), 'destino-sobre': s.sobre === k, 'arrastrado': s.arrastrando === k } : {}),
            };
        }
        const colorSlot = (k) => s.locales[k] ? colorTorneo(s.locales[k].torneoId) : s.filtro && (permitidos.value[k] || []).some(t => t.id === s.filtro) ? colorTorneo(s.filtro) : 'var(--border)';
        function libreTexto(k) {
            const t = s.filtro && (permitidos.value[k] || []).find(x => x.id === s.filtro);
            return t ? `Libre para ${t.nombre}` : 'Libre';
        }

        // ----- Editar un horario -----
        function abrir(k) {
            const p = s.locales[k];
            if (p?.corto) { avisar(`${p.nombreTorneo}: su calendario se cambia en Torneos.`); return; }
            if (!p && apartados.value[k]) { avisar(textoApartado(k) + '.', true); return; }
            // Vacío: el del filtro, uno con este horario o, si ninguno lo tiene, el primero (a mano se puede cualquiera)
            const t = p ? torneos.value.find(x => x.id === p.torneoId)
                : torneos.value.find(x => x.id === s.filtro) || permitidos.value[k]?.[0] || torneos.value[0];
            s.editar = { k, destino: k, torneoId: t?.id || '', local: p?.local || '', visitor: p?.visitor || '', finalizado: p?.status === 'finalizado', agregarHorario: false };
        }

        // ----- Asignar partido desde la lista de Equipos (en la app: tocar el equipo en EquiposPanel) -----
        /** Horarios libres para el equipo elegido: primero los de su torneo (●). */
        const horariosEquipo = computed(() => {
            const e = s.elegirHorario;
            if (!e) return [];
            const t = torneos.value.find(x => x.id === e.torneoId);
            return horariosParaEquipo(t, todasLasClaves, new Set([...Object.keys(s.locales), ...Object.keys(apartados.value)]))
                .map(x => ({ ...x, renta: !!rentasPorSlot.value[x.k], otraCancha: !!empalmeEquipo(x.k, e.nombre) }));
        });
        /** Abre el editor de [k] con el torneo y el equipo ya puestos (solo falta el rival). */
        function asignarEquipo(e, k) {
            if (!libre(k)) { avisar(s.locales[k] ? 'Ese horario ya tiene partido.' : textoApartado(k) + '.', true); return; }
            s.elegirHorario = null; verEquipos.value = false;
            s.dia = diaDeSlot(k);
            s.editar = { k, destino: k, torneoId: e.torneoId, local: e.nombre, visitor: '', finalizado: false, agregarHorario: false };
        }
        function arrastrarEquipo(e, ev) {
            s.arrastrandoEquipo = e;
            ev.dataTransfer.effectAllowed = 'copy';
            ev.dataTransfer.setData('text/plain', e.nombre);
        }
        const torneoEditar = computed(() => torneos.value.find(t => t.id === s.editar?.torneoId));
        // A mano se puede cualquier torneo en cualquier horario libre (el autogenerador sí respeta los permitidos);
        // primero los que tienen este horario, y se avisa si el elegido no lo tiene
        const torneosParaSlot = computed(() => s.editar ? torneosParaHorarioManual(torneos.value, s.editar.destino, s.locales[s.editar.k], s.editar.k) : []);
        const permitidoEn = (t, k) => !!s.editar && horarioPermitido(t, k, s.locales[s.editar.k], s.editar.k);
        const fueraDeHorario = computed(() => !!torneoEditar.value && !permitidoEn(torneoEditar.value, s.editar.destino));
        const libresParaMover = computed(() => todasLasClaves.filter(k => k === s.editar?.k || libre(k)));
        function guardarSlot() {
            const e = s.editar, t = torneoEditar.value;
            if (!t || !e.local) { avisar('Elige el torneo y el equipo local.', true); return; }
            // Fuera de horario: se guarda igual; si lo pidió, el horario se agrega al torneo (eso sí se guarda al momento)
            if (fueraDeHorario.value && e.agregarHorario) {
                const texto = e.destino.replace('-', ' ');
                agregarHorarioATorneo(t.id, e.destino)
                    .then(() => avisar(`${texto} agregado a los horarios de ${t.nombre}.`))
                    .catch(err => avisar(`No se pudo agregar ${texto} a ${t.nombre}: ` + msj(err), true));
            }
            if (e.local === e.visitor) { avisar('Elige dos equipos distintos.', true); return; }
            const ant = s.locales[e.k];
            const mismo = ant && ant.local === e.local && ant.visitor === (e.visitor || null) && ant.torneoId === t.id;
            const p = { local: e.local, visitor: e.visitor || null, torneoId: t.id, nombreTorneo: mismo ? ant.nombreTorneo : (t.status === 'liguilla' && t.configLiguilla ? `${t.nombre} - ${t.configLiguilla.rondaActual}` : t.nombre), ...(mismo && ant.status ? { status: ant.status } : {}) };
            const n = { ...s.locales }; delete n[e.k]; n[e.destino] = p;
            const emp = empalmes.empalmesDe(e.destino, p.local, p.visitor, ocupadosOtras.value);
            s.locales = n; s.editar = null;
            if (emp.length) avisar(`Ojo: ${textoEmpalmes(emp)}.`, true);
        }
        async function quitarSlot() {
            const e = s.editar;
            if (e.finalizado && !await confirmar('Este partido ya se jugó. Su resultado se queda en el torneo.', { titulo: '¿Quitarlo del tablero?', boton: 'Quitar', peligro: true })) return;
            if (s.editar !== e) return;
            const quitado = s.locales[e.k];
            const n = { ...s.locales }; delete n[e.k]; s.locales = n; s.editar = null;
            // Se puede deshacer (si el horario sigue libre)
            avisar(`${quitado.local} vs ${quitado.visitor || '—'} quitado`, {
                deshacer: () => { if (!s.locales[e.k]) s.locales = { ...s.locales, [e.k]: quitado }; else avisar('Ese horario ya se ocupó.', true); },
            });
        }

        // ----- Arrastrar un partido a otro horario (en la app: «Mover a» en el editor) -----
        /** ¿Se puede soltar lo que se arrastra en [k]? Libre (a mano vale aunque el torneo no tenga ese horario: se avisa). */
        function puedeSoltar(k) {
            if (s.arrastrandoEquipo) return libre(k);
            const o = s.arrastrando, p = o && s.locales[o];
            if (!p || k === o || !libre(k)) return false;
            const t = torneos.value.find(x => x.id === p.torneoId);
            return !!t;
        }
        function alArrastrar(k, ev) {
            const p = s.locales[k];
            if (!p || p.corto || p.status === 'finalizado') { ev.preventDefault(); return; }
            s.arrastrando = k;
            ev.dataTransfer.effectAllowed = 'move';
            ev.dataTransfer.setData('text/plain', k);
        }
        function alPasar(k, ev) { if (puedeSoltar(k)) { ev.preventDefault(); ev.dataTransfer.dropEffect = s.arrastrandoEquipo ? 'copy' : 'move'; s.sobre = k; } }
        function alSoltar(k) {
            const o = s.arrastrando, eq = s.arrastrandoEquipo;
            if (eq) { s.arrastrandoEquipo = null; s.sobre = null; if (libre(k)) asignarEquipo(eq, k); return; }
            s.arrastrando = null; s.sobre = null;
            if (!o || !puedeSoltar(k)) return;
            mover(o, k);
        }
        const finArrastre = () => { s.arrastrando = null; s.arrastrandoEquipo = null; s.sobre = null; };
        /** Mueve el partido de [o] a [k], avisa si se empalma o choca con una renta y deja deshacerlo. */
        function mover(o, k) {
            const p = s.locales[o];
            const n = { ...s.locales }; delete n[o]; n[k] = p; s.locales = n;
            vibrar('ok');
            const emp = empalmes.empalmesDe(k, p.local, p.visitor, ocupadosOtras.value);
            const renta = rentasPorSlot.value[k];
            const t = torneos.value.find(x => x.id === p.torneoId);
            const aviso = emp.length ? ` Ojo: ${textoEmpalmes(emp)}.` : renta ? ' Ojo: choca con una renta.'
                : t && !horarioPermitido(t, k) ? ` Ojo: ${t.nombre} no tiene asignado este horario (agrégalo desde el editor del partido).` : '';
            avisar(`Movido a ${k.replace('-', ' ')}.${aviso}`, {
                error: !!aviso,
                deshacer: () => { if (s.locales[k] === p && !s.locales[o]) { const m = { ...s.locales }; delete m[k]; m[o] = p; s.locales = m; } },
            });
        }
        /** Vista previa al arrastrar: qué pasaría si se suelta en [k] (empalme o renta). */
        const avisoSoltar = computed(() => {
            const eq = s.arrastrandoEquipo;
            if (eq) {
                if (!s.sobre) return `Suelta a ${eq.nombre} en un horario libre`;
                const t = torneos.value.find(x => x.id === eq.torneoId);
                const extra = empalmeEquipo(s.sobre, eq.nombre) ? ' · juega en otra cancha a esa hora' : rentasPorSlot.value[s.sobre] ? ' · choca con una renta' : t && !horarioPermitido(t, s.sobre) ? ` · ${t.nombre} no tiene este horario` : '';
                return `${eq.nombre} en ${s.sobre.replace('-', ' ')}${extra}`;
            }
            const o = s.arrastrando, k = s.sobre, p = o && s.locales[o];
            if (!p || !k) return null;
            const emp = empalmes.empalmesDe(k, p.local, p.visitor, ocupadosOtras.value);
            return emp.length ? `Se empalma: ${textoEmpalmes(emp)}` : rentasPorSlot.value[k] ? 'Choca con una renta' : `Soltar en ${k.replace('-', ' ')}`;
        });

        /** Abre el primer partido con choque (renta u otra cancha): cambia al día y abre su editor. */
        function irAChoque(tipo) {
            const claves = tipo === 'renta' ? Object.keys(rentasPorSlot.value).filter(k => s.locales[k] && s.locales[k].status !== 'finalizado') : Object.keys(choquesOtras.value);
            const k = claves.sort()[0];
            if (!k) return;
            s.dia = diaDeSlot(k);
            document.getElementById('slot-' + k)?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
            abrir(k);
        }

        function autogenerar() {
            if (!torneos.value.length) { avisar('No hay torneos cargados.', true); return; }
            const rentados = new Set(Object.keys(rentasPorSlot.value));
            const bloqueos = empalmes.bloqueos(ocupadosOtras.value);
            // Si la semana cambió con la pantalla abierta, todos sus horarios ya pasaron
            const pasados = obtenerIdSemana() === semana ? horariosPasados() : new Set(todasLasClaves);
            const r = generarJornada(torneos.value, s.locales, rentados, bloqueos, { pasados, llenar: true });
            const pasadosLibres = [...pasados].filter(libre).length;
            const conRenta = [...rentados].filter(k => libre(k) && !pasados.has(k)).length;
            const conCorto = Object.keys(apartados.value).filter(k => !s.locales[k] && !pasados.has(k)).length;
            // Vista previa: los partidos nuevos salen resaltados hasta «Aplicar» o «Descartar»
            const completados = r.completados.length, hubo = r.agregados > 0 || completados > 0;
            if (hubo) s.previa = { antes: s.locales, nuevos: horariosNuevos(s.locales, r.partidos) };
            s.locales = r.partidos;
            // Los que ya estaban en el tablero (a mano) pueden seguir empalmados: se avisa
            const porJugadores = Object.keys(choquesOtras.value).length;
            const sp = r.sinPartido;
            avisar((r.agregados > 0 ? `Se agregaron ${r.agregados} partidos.` : completados ? '' : 'No hay más cruces posibles.')
                + (completados ? ` ${completados === 1 ? 'Se completó 1 horario que tenía un solo equipo' : `Se completaron ${completados} horarios que tenían un solo equipo`}.` : '')
                + (sp.length === 1 ? ` Sin partido: ${sp[0]}.` : sp.length <= 4 && sp.length ? ` Sin partido: ${sp.join(', ')}.` : sp.length ? ` ${sp.length} equipos sin partido (faltan horarios o rival).` : '')
                + avisoAutogenerar(r, pasadosLibres)
                + (conRenta ? ` Se saltaron ${conRenta} horarios con renta.` : '')
                + (conCorto ? ` Se ${conCorto === 1 ? 'respetó 1 horario apartado' : `respetaron ${conCorto} horarios apartados`} por torneos cortos.` : '')
                + (Object.keys(bloqueos).length && hubo && !porJugadores ? ' Sin empalmes con otras canchas.' : '')
                + empalmes.avisoJugadores(porJugadores) + (hubo ? ' Revisa los resaltados y aplica o descarta.' : ''), porJugadores > 0);
        }
        const aplicarPrevia = () => { s.previa = null; vibrar('ok'); };
        const descartarPrevia = () => { if (s.previa) { s.locales = s.previa.antes; s.previa = null; avisar('Se quitaron los partidos autogenerados'); } };
        // Si se edita el tablero a mano, la vista previa ya se aceptó
        watch(() => s.editar, (e) => { if (e) s.previa = null; });
        const limpiar = async () => {
            if (!await confirmar((Object.values(s.locales).some(p => p.corto) ? 'Se quitan los partidos de liga del tablero (los torneos cortos se quedan).' : 'Se quitan todos los partidos del tablero.') + ' No se publica hasta que pulses Publicar.', { titulo: '¿Limpiar tablero?', boton: 'Limpiar', peligro: true })) return;
            const antes = s.locales;
            s.locales = conCortos({}, s.locales); s.previa = null;
            avisar('Tablero limpio', { deshacer: () => { if (Object.values(s.locales).every(p => p.corto)) s.locales = antes; } });
        };
        const descartar = () => {
            const antes = s.locales;
            s.locales = JSON.parse(JSON.stringify(s.remotos)); s.previa = null;
            avisar('Cambios descartados', { deshacer: () => { s.locales = antes; } });
        };
        /** "3 nuevos, 1 movido y 1 quitado" (lo que se va a publicar). */
        const textoPublicar = computed(() => textoCambios(resumenCambios(s.remotos, s.locales)));
        async function publicar() {
            const emp = Object.entries(choquesOtras.value);
            // Mismo aviso que la app (JornadaScreen.kt): cambios, partidos que chocan con rentas y empalmes
            const ocupados = Object.keys(s.locales).length;
            const base = `Cambios: ${textoPublicar.value}.\nSe guardarán ${ocupados === 1 ? '1 partido' : ocupados + ' partidos'} para la semana ${semana}. La web, la TV y Partidos se actualizan al instante.`;
            const conRenta = Object.entries(rentasPorSlot.value).filter(([k]) => s.locales[k] && s.locales[k].status !== 'finalizado');
            const avisoRentas = conRenta.length ? `\n\n⚠ ${conRenta.length === 1 ? '1 partido choca' : conRenta.length + ' partidos chocan'} con rentas apartadas:\n`
                + conRenta.map(([k, l]) => `• ${k.replace('-', ' ')}: renta ${l.map(textoRenta).join(', ')}`).join('\n') + '\n\nMueve el partido o cambia la renta en Cobros → Rentas antes de publicar.' : '';
            const avisoEmpalmes = emp.length ? `\n\n⚠ ${emp.length === 1 ? '1 partido se empalma' : emp.length + ' partidos se empalman'} con jugadores que también juegan en otra cancha a esa hora:\n`
                + emp.map(([k, l]) => `• ${k.replace('-', ' ')}: ${textoEmpalmes(l)}`).join('\n') : '';
            const hayAvisos = !!(conRenta.length || emp.length);
            if (!await confirmar(base + avisoRentas + avisoEmpalmes, hayAvisos
                ? { titulo: '¿Publicar con choques?', boton: 'Publicar de todos modos', peligro: true }
                : { titulo: '¿Publicar jornada?', boton: 'Publicar', icono: 'fa-cloud-arrow-up' })) return;
            s.previa = null;
            s.publicando = true;
            try {
                const r = desdeFirestore(await publicarJornada(semana, s.cancha, aFirestore(s.locales)));
                s.remotos = r; s.locales = JSON.parse(JSON.stringify(r));
                avisar('¡Jornada publicada!');
                vibrar('ok');
            } catch (e) { avisar('No se pudo publicar: ' + msj(e), true); }
            finally { s.publicando = false; }
        }
        // ----- Compartir en Facebook: se comparte lo publicado (lo que ve el público) -----
        const puedeCompartirArchivos = () => { try { return !!navigator.canShare?.({ files: [new File([''], 'x.png', { type: 'image/png' })] }); } catch { return false; } };
        let aperturas = 0;
        async function abrirCompartir() {
            const datos = porDia(s.remotos, fechas);
            if (!datos.total) { avisar(hayCambios.value ? 'Publica la jornada antes de compartirla.' : 'No hay partidos publicados esta semana.', true); return; }
            const cancha = canchaDe(s.cancha);
            const id = ++aperturas;
            s.compartir = { id, texto: textoJornada(datos, cancha), imagenes: [], pendientes: hayCambios.value ? numCambios.value : 0, nativo: puedeCompartirArchivos(), copiado: false };
            const imagenes = await imagenesPorDia(datos, cancha);
            if (s.compartir?.id !== id) return;  // se cerró (o se volvió a abrir) mientras se dibujaba
            s.compartir.imagenes = imagenes.map((x, i) => ({ ...x, url: URL.createObjectURL(x.blob), nombre: `jornada-${semana}-${s.cancha}-${i + 1}-${x.dia.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()}.png` }));
        }
        function cerrarCompartir() { s.compartir?.imagenes.forEach(x => URL.revokeObjectURL(x.url)); s.compartir = null; }
        async function copiarTexto() {
            try { await navigator.clipboard.writeText(s.compartir.texto); s.compartir.copiado = true; avisar('Texto copiado: pégalo en la publicación'); return true; }
            catch { avisar('No se pudo copiar; selecciona el texto y cópialo.', true); return false; }
        }
        /** Descarga las imágenes (una por día). El navegador puede pedir permiso para descargar varias. */
        async function descargarImagenes() {
            for (const x of s.compartir.imagenes) {
                const a = document.createElement('a');
                a.href = x.url; a.download = x.nombre; a.click();
                await new Promise(r => setTimeout(r, 250));
            }
        }
        /** Celular: copia el texto y abre «Compartir» con la imagen (ahí se elige Facebook). */
        async function compartirNativo() {
            await copiarTexto();
            try { await navigator.share({ files: s.compartir.imagenes.map(x => new File([x.blob], x.nombre, { type: 'image/png' })), text: s.compartir.texto }); }
            catch (e) { if (e?.name !== 'AbortError') avisar('No se pudo compartir; descarga la imagen.', true); }
        }
        /** Computadora: copia el texto, descarga las imágenes y abre Facebook para crear la publicación. */
        async function abrirFacebook() {
            await copiarTexto();
            await descargarImagenes();
            window.open('https://www.facebook.com/', '_blank', 'noopener');
        }

        const textoApartado = (k) => `${s.locales[apartados.value[k]]?.nombreTorneo.split(' - ')[0]} juega a las ${horaDeSlot(apartados.value[k])}`;
        const fechaDia = (d) => fechas[d].toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '');
        const textoRenta = (r) => `${r.inicio}–${finDe(r)} ${r.cliente}`;

        return {
            s, semana, CANCHAS, dias, horas, apartados, textoApartado, enCancha, slotKey, horaDeSlot, torneos, hayCambios, cambiado, numCambios, rentasPorSlot, permitidos,
            resumenDia, equipos, abrir, torneoEditar, libresParaMover, guardarSlot, quitarSlot, autogenerar, limpiar, descartar, publicar,
            cambiarCancha, fechaDia, textoRenta, torneosParaSlot,
            choquesOtras, textoEmpalmes, empalmeEquipo, empalmesEditar, fueraDeHorario, permitidoEn,
            abrirCompartir, cerrarCompartir, copiarTexto, descargarImagenes, compartirNativo, abrirFacebook,
            hoy, diaVista, verEquipos, colorTorneo, totalSemana, ocupadosSemana, avance, sinRivalSemana, chocanRenta,
            horariosEquipo, asignarEquipo, arrastrarEquipo,
            equiposLista, avisosSemana, sinPartido, equiposFiltrados, claseSlot, esNuevo, colorSlot, libreTexto,
            alArrastrar, alPasar, alSoltar, finArrastre, avisoSoltar, irAChoque, aplicarPrevia, descartarPrevia, textoPublicar,
        };
    },
});
