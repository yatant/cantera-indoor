// Partidos · Marcador (admin/partidos/marcador?c=cancha&k=Lunes-20:00): goles, faltas, tarjetas, asistencia,
// refuerzos, TV en vivo y finalizar con desempate y MVP. Reglas de MatchViewModel.kt: 3 faltas → amarilla,
// 6 faltas → roja, 2 amarillas → roja. Admin y árbitro. Los expulsados en el partido anterior de su equipo
// llegan suspendidos (suspensiones.js): no se pueden marcar presentes salvo que un admin lo autorice.
import { crearPagina } from '../comun/marco.js';
import { expandirTorneo } from '../../public-index/partidos-compactos.js';
import { jornadaRef, torneosRef, escucharJugadores, escucharTorneosActivos, crearJugador, registrarEnBitacora, getDoc, doc, coincide } from '../comun/liga.js';
import { normalizarNombre, limpiarNombre } from '../comun/nombres.js';
import { obtenerIdSemana, diaDeSlot, horaDeSlot } from '../comun/horarios.js';
import { fechasDeLaSemana } from '../../public-index/utils.js';
import { cedulaHtml } from './cedula.js';
import { imprimirHtml } from '../comun/imprimir.js';
import { exigeGanador } from '../../public-index/torneo-corto.js';
import { canchaDe } from '../../public-index/canchas.js';
import { isoDia } from '../tienda/resumen.js';
import { elegibilidad, avisoTamano } from '../torneos/dominio.js';
import { suspendidosPendientes, buscarSuspendido, motivoSuspension } from './suspensiones.js';
import { guardarResultado, PartidoYaFinalizado, localEnVivo, publicarEnVivo, finalizarEnVivo } from './datos.js';
import { conexion, esSinConexion, alVolverConexion } from '../comun/conexion.js';
import { mantenerPantalla, vibrar } from '../comun/gestos.js';
import { sugerirMvp, ladoGanador } from './mvp.js';
import { etiquetaSumar, textoTarjetas } from '../comun/interaccion.js';

const { reactive, computed } = Vue;
const ESPERA_TV_MS = 1200;
const mismo = (a, b) => a != null && b != null && a.trim().toLowerCase() === b.trim().toLowerCase();
const nombreDe = (x) => (typeof x === 'string' ? x : x?.nombre) || null;
const copiaListas = (s) => JSON.parse(JSON.stringify([s.local, s.visitor]));

crearPagina({
    seccion: 'partidos', sub: 'marcador',
    setup({ msj, avisar, alEntrar, usuario, avisarAlSalir }) {
        const params = new URLSearchParams(location.search);
        const canchaId = canchaDe(params.get('c')).id, key = params.get('k') || '';
        const semana = obtenerIdSemana();
        const s = reactive({
            cargando: true, error: '', partido: null, torneo: null, local: [], visitor: [], enVivo: false, guardando: false, terminado: false,
            /** El resultado no se pudo guardar por falta de internet: se reintenta solo al volver (igual que la app). */
            pendienteSinConexion: false,
            jugadores: [], historial: [], abierto: null, refuerzo: null, bloqueado: null, suspendido: null, desempate: false, ganadorDesempate: null, empate: false, mvp: null,
        });
        let torneosActivos = [];

        alEntrar(() => {
            abrir();
            // La pantalla no se apaga mientras el marcador está abierto (en la app, MantenerPantallaEncendida)
            return [escucharJugadores((l) => (s.jugadores = l), () => {}), escucharTorneosActivos((l) => (torneosActivos = l), () => {}), mantenerPantalla()];
        });

        async function buscarTorneo(p) {
            if (p.torneoId) { const t = await getDoc(doc(torneosRef, p.torneoId)); if (t.exists()) return expandirTorneo({ id: t.id, ...t.data() }); }
            return torneosActivos.find(t => mismo(t.nombre, (p.nombreTorneo || '').split(' - ')[0]))
                || torneosActivos.find(t => (t.equipos || []).some(e => mismo(e.nombre, p.local)) && (t.equipos || []).some(e => mismo(e.nombre, p.visitor))) || null;
        }
        async function abrir() {
            try {
                const js = await getDoc(jornadaRef(semana, canchaId));
                const raw = js.get('partidos')?.[key];
                if (!raw) throw new Error('El partido ya no existe en la jornada');
                const p = { key, local: nombreDe(raw.local), visitor: nombreDe(raw.visitor), torneoId: raw.torneoId || '', nombreTorneo: raw.nombreTorneo || '', status: raw.status, corto: raw.corto || null };
                if (raw.porDefinir) throw new Error('Este partido todavía no tiene a sus dos equipos: faltan resultados de la ronda anterior.');
                const t = await buscarTorneo(p);
                if (!t) throw new Error('No se encontró el torneo de este partido');
                p.torneoId = t.id;
                // Nadie cuenta como presente hasta que se marca (o anota o comete falta).
                // Los expulsados en el partido anterior del equipo llegan suspendidos.
                const plantilla = (n) => {
                    const expulsados = n ? suspendidosPendientes(t.games, n) : [];
                    return ((t.equipos || []).find(e => mismo(e.nombre, n))?.jugadores || []).map(j => {
                        const exp = buscarSuspendido(expulsados, j?.jugadorId || null, nombreDe(j));
                        return { nombre: nombreDe(j), jugadorId: j?.jugadorId || null, goles: 0, faltas: 0, amarillas: 0, rojas: 0, asistencia: false, refuerzo: false, suspension: exp ? motivoSuspension(exp) : null };
                    });
                };
                Object.assign(s, { partido: p, torneo: t, local: plantilla(p.local), visitor: plantilla(p.visitor), cargando: false, terminado: p.status === 'finalizado' });
                localEnVivo(canchaId).then(l => { if (l && mismo(l, p.local)) s.enVivo = true; }).catch(() => {});
            } catch (e) { s.cargando = false; s.error = msj(e); }
        }

        const goles = (lado) => s[lado].reduce((t, j) => t + j.goles, 0);
        const faltas = (lado) => s[lado].reduce((t, j) => t + j.faltas, 0);
        const presentes = (lado) => s[lado].filter(j => j.asistencia).length;

        function editar(lado, i, f) {
            const antes = JSON.stringify(s[lado][i]), nuevo = f({ ...s[lado][i] });
            if (JSON.stringify(nuevo) === antes) return;
            s.historial.push(copiaListas(s)); if (s.historial.length > 50) s.historial.shift();
            s[lado][i] = nuevo;
            sincronizarTV();
        }
        function deshacer() {
            const h = s.historial.pop(); if (!h) return;
            [s.local, s.visitor] = h; sincronizarTV();
        }
        /** Un suspendido no se marca presente (ni sumando gol o falta): se pide la autorización del admin. */
        function bloqueadoPorSuspension(lado, i) {
            const j = s[lado][i];
            if (!j || j.asistencia || !j.suspension) return false;
            s.suspendido = { lado, i, nombre: j.nombre, motivo: j.suspension, texto: `${j.nombre} no puede jugar este partido (${j.suspension.replace('Suspendido: ', '')})` };
            return true;
        }
        /** Solo admin: deja jugar al suspendido (queda presente) y lo registra en la bitácora. */
        function forzarSuspendido() {
            const b = s.suspendido; s.suspendido = null;
            if (!b || !esAdmin()) return;
            editar(b.lado, b.i, (j) => ({ ...j, suspension: null, asistencia: true }));
            const equipo = b.lado === 'local' ? s.partido.local : s.partido.visitor;
            registrarEnBitacora(usuario(), 'elegibilidad_forzada', `${s.torneo.nombre} · ${equipo}: ${b.nombre} jugó suspendido (${b.motivo.replace('Suspendido: ', '')})`, `torneos/${s.torneo.id}`).catch(() => {});
        }
        const cambiarStat = (lado, i, stat, d) => (d > 0 && bloqueadoPorSuspension(lado, i)) || sumarStat(lado, i, stat, d);
        const sumarStat = (lado, i, stat, d) => editar(lado, i, (j) => {
            if (!j.asistencia && d > 0) j.asistencia = true;
            j[stat] = Math.max(0, j[stat] + d);
            if (d > 0) vibrar(stat === 'goles' ? 'ok' : 'toque');
            if (stat === 'faltas') { if (j.faltas === 3 && j.amarillas < 1) j.amarillas = 1; if (j.faltas >= 6) j.rojas = 1; }
            return j;
        });
        const agregarTarjeta = (lado, i, t) => editar(lado, i, (j) => {
            if (!j.asistencia) return j;
            if (t === 'roja') j.rojas = 1; else if (j.amarillas + 1 >= 2) { j.amarillas = 0; j.rojas = 1; } else j.amarillas++;
            vibrar(j.rojas ? 'error' : 'toque');
            return j;
        });
        const quitarTarjeta = (lado, i, t) => editar(lado, i, (j) => { if (t === 'amarilla') j.amarillas = Math.max(0, j.amarillas - 1); else j.rojas = 0; return j; });
        const toggleAsistencia = (lado, i) => bloqueadoPorSuspension(lado, i) || editar(lado, i, (j) => (j.asistencia ? { ...j, asistencia: false, goles: 0, faltas: 0, amarillas: 0, rojas: 0 } : { ...j, asistencia: true }));

        // ----- Refuerzos -----
        const abrirRefuerzo = (lado) => (s.refuerzo = { lado, busqueda: '', anio: '' });
        const ocupados = computed(() => {
            const m = {};
            for (const lado of ['local', 'visitor']) for (const j of s[lado]) if (j.jugadorId) m[j.jugadorId] = lado === 'local' ? s.partido?.local : s.partido?.visitor;
            return m;
        });
        const resultados = computed(() => {
            const q = s.refuerzo?.busqueda?.trim(); if (!q) return [];
            return s.jugadores.filter(j => coincide(j.nombre, q)).slice(0, 10);
        });
        function agregarRefuerzo(jugador) {
            const lado = s.refuerzo.lado;
            if (ocupados.value[jugador.id]) { avisar(`${jugador.nombre} ya juega con ${ocupados.value[jugador.id]}`, true); return; }
            const equipo = lado === 'local' ? s.partido.local : s.partido.visitor;
            const motivos = elegibilidad(s.torneo.equipos || [], equipo, jugador.id, jugador.nombre, s.torneo.limiteRefuerzos || null, isoDia(new Date()))
                .filter(m => m !== `ya está en ${equipo}`);
            if (motivos.length) { s.bloqueado = { lado, jugador, texto: `${jugador.nombre} ${motivos.join(' y ')}` }; return; }
            agregarSinRevisar(lado, jugador);
        }
        function agregarSinRevisar(lado, jugador) {
            s.historial.push(copiaListas(s));
            s[lado].push({ nombre: jugador.nombre, jugadorId: jugador.id, goles: 0, faltas: 0, amarillas: 0, rojas: 0, asistencia: true, refuerzo: true });
            s.refuerzo = null; sincronizarTV();
        }
        async function crearRefuerzo() {
            const r = s.refuerzo, nombre = limpiarNombre(r.busqueda), anio = Number(r.anio), actual = new Date().getFullYear();
            if (!nombre) return;
            if (!Number.isInteger(anio) || anio < 1930 || anio > actual) { avisar(`Escribe el año de nacimiento (1930 a ${actual}).`, true); return; }
            try {
                const j = s.jugadores.find(x => normalizarNombre(x.nombre) === normalizarNombre(nombre) && x.anioNacimiento === anio) || await crearJugador(nombre, anio);
                agregarRefuerzo(j);
            } catch (e) { avisar('No se pudo crear el jugador: ' + msj(e), true); }
        }
        const esAdmin = () => usuario()?.rol === 'admin';
        async function forzarRefuerzo() {
            const b = s.bloqueado; s.bloqueado = null;
            if (!esAdmin()) return;
            agregarSinRevisar(b.lado, b.jugador);
            const equipo = b.lado === 'local' ? s.partido.local : s.partido.visitor;
            registrarEnBitacora(usuario(), 'elegibilidad_forzada', `${s.torneo.nombre} · ${equipo} (refuerzo en partido): ${b.texto}`, `torneos/${s.torneo.id}`).catch(() => {});
        }

        // ----- TV -----
        let tvTimer = null;
        function sincronizarTV() {
            if (!s.partido || !s.enVivo) return;
            clearTimeout(tvTimer);
            tvTimer = setTimeout(() => {
                if (!s.enVivo || s.terminado || s.guardando) return;
                publicarEnVivo(canchaId, s.partido, s.local, s.visitor).catch(e => avisar('No se pudo actualizar la TV: ' + msj(e), true));
            }, ESPERA_TV_MS);
        }
        const iniciarTV = () => { s.enVivo = true; sincronizarTV(); avisar('El partido se ve en la TV de la cancha'); };

        // ----- Finalizar -----
        /** Abre el último paso con el MVP sugerido ya elegido (el que más goles metió; mvp.js ↔ SugerenciaMvp.kt). */
        function abrirMvp() {
            const sug = sugerirMvp(s.local, s.visitor, ladoGanador(goles('local'), goles('visitor'), s.ganadorDesempate, s.partido.local));
            s.mvp = { sel: sug, sugerido: sug };
        }
        function empezarFinalizar() {
            if (!s.partido.visitor) { avisar('El partido no tiene rival.', true); return; }
            s.ganadorDesempate = null; s.empate = false;
            if (goles('local') === goles('visitor')) s.desempate = true; else abrirMvp();
        }
        const elegirDesempate = (equipo) => { s.ganadorDesempate = equipo; s.empate = false; s.desempate = false; abrirMvp(); };
        /** Presentes de los dos equipos, los que anotaron primero (como MvpDialog en la app). */
        const candidatosMvp = computed(() => ['local', 'visitor'].flatMap(lado => s[lado].map((j, i) => ({ lado, i, j })).filter(x => x.j.asistencia))
            .sort((a, b) => b.j.goles - a.j.goles));
        const esSugerido = (lado, i) => s.mvp?.sugerido?.lado === lado && s.mvp?.sugerido?.i === i;
        /** "Se guardará el resultado 3 - 1 (gana X en penales) y el partido quedará cerrado." (mismo texto que la app) */
        const textoFinalizar = computed(() => `Se guardará el resultado ${goles('local')} - ${goles('visitor')}`
            + (s.ganadorDesempate ? ` (gana ${s.ganadorDesempate} en ${canchaDe(canchaId).desempate})` : s.empate ? ` (empate tras ${canchaDe(canchaId).desempate}: 2 puntos cada uno)` : '')
            + ' y el partido quedará cerrado. Elige al mejor jugador (opcional).');
        /** Siguieron empatados después del desempate: 2 puntos a cada equipo. En liguilla no se permite. */
        const enLiguilla = () => (s.partido?.corto ? exigeGanador(s.partido.corto) : s.torneo?.status === 'liguilla' && !!s.torneo?.configLiguilla);
        const empatarDesempate = () => { if (enLiguilla()) return; s.ganadorDesempate = null; s.empate = true; s.desempate = false; abrirMvp(); };
        async function finalizar() {
            const p = s.partido, sel = s.mvp?.sel, des = s.ganadorDesempate, empate = s.empate && !enLiguilla() && !des;
            if (s.guardando || s.terminado) return;
            const gl = goles('local'), gv = goles('visitor');
            if (gl === gv && !des && !empate) { s.mvp = null; s.desempate = true; return; }
            const j = sel ? s[sel.lado][sel.i] : null;
            const mvp = j?.asistencia ? { nombre: j.nombre, equipo: sel.lado === 'local' ? p.local : p.visitor, ...(j.jugadorId ? { jugadorId: j.jugadorId } : {}) } : null;
            s.guardando = true; s.mvp = null; clearTimeout(tvTimer);
            const intento = () => guardarFinal(p, des, empate, mvp, gl, gv);
            if (!conexion.enLinea) { s.guardando = false; return dejarPendiente(intento); }
            await intento();
        }

        /** Sin internet el resultado se queda en esta pantalla y se guarda solo en cuanto regresa la conexión. */
        let quitarReintento = null;
        function dejarPendiente(intento) {
            s.pendienteSinConexion = true;
            avisar('Sin conexión: el resultado se guardará solo en cuanto vuelva internet. No cierres el marcador.', true);
            quitarReintento?.();
            quitarReintento = alVolverConexion(() => {
                if (s.terminado || s.guardando) return;
                quitarReintento?.(); quitarReintento = null;
                s.guardando = true;
                intento();
            });
        }

        async function guardarFinal(p, des, empate, mvp, gl, gv) {
            try {
                const procesar = (l) => l.filter(x => x.asistencia || x.goles > 0).map(x => ({ nombre: x.nombre, ...(x.goles ? { goles: x.goles } : {}), ...(x.faltas ? { faltas: x.faltas } : {}), ...(x.rojas ? { rojas: x.rojas } : {}), ...(x.jugadorId ? { jugadorId: x.jugadorId } : {}) }));
                const game = { timestamp: new Date().toISOString(), local: { nombre: p.local, jugadores: procesar(s.local) }, visitor: { nombre: p.visitor, jugadores: procesar(s.visitor) }, ...(des ? { ganadorShootouts: des } : {}), ...(mvp ? { mvp } : {}), ...(empate ? { empateDesempate: true } : {}), ...(p.corto ? { corto: p.corto } : {}) };
                const stats = {};
                for (const x of [...s.local, ...s.visitor]) if (x.asistencia && x.jugadorId) stats[x.jugadorId] = { partidos: 1, goles: x.goles, faltas: x.faltas };
                if (mvp?.jugadorId && stats[mvp.jugadorId]) stats[mvp.jugadorId].mvp = 1;
                const refL = s.local.filter(x => x.refuerzo).map(x => ({ nombre: x.nombre, ...(x.jugadorId ? { jugadorId: x.jugadorId } : {}) }));
                const refV = s.visitor.filter(x => x.refuerzo).map(x => ({ nombre: x.nombre, ...(x.jugadorId ? { jugadorId: x.jugadorId } : {}) }));
                const bytes = await guardarResultado(p, canchaId, semana, game, stats, (equipos) => equipos.map(e =>
                    mismo(e.nombre, p.local) ? { ...e, jugadores: [...(e.jugadores || []), ...refL] } : mismo(e.nombre, p.visitor) ? { ...e, jugadores: [...(e.jugadores || []), ...refV] } : e));
                if (s.enVivo) {
                    const winner = des || (empate ? 'Empate' : gl > gv ? p.local : p.visitor);
                    await Promise.race([finalizarEnVivo(canchaId, { winner, local: p.local, golesLocal: gl, visitor: p.visitor, golesVisitor: gv, porDesempate: !!des || empate, mvp, empate }).catch(() => {}), new Promise(r => setTimeout(r, 5000))]);
                }
                s.terminado = true; s.pendienteSinConexion = false;
                const aviso = avisoTamano(s.torneo.nombre, bytes);
                avisar(aviso ? `Resultado guardado. ${aviso}` : 'Resultado guardado');
            } catch (e) {
                if (e instanceof PartidoYaFinalizado) { s.terminado = true; s.pendienteSinConexion = false; avisar(e.message); }
                else if (esSinConexion(e)) { s.guardando = false; dejarPendiente(() => guardarFinal(p, des, empate, mvp, gl, gv)); }
                else avisar('No se pudo guardar: ' + msj(e), true);
            } finally { s.guardando = false; }
        }

        /** Cédula arbitral para imprimir con las plantillas de este partido (igual que Imprimir cédula en la app). */
        function imprimirCedula() {
            const p = s.partido; if (!p) return;
            const dia = diaDeSlot(p.key), f = fechasDeLaSemana()[dia];
            const equipo = (nombre, lista) => ({ nombre, jugadores: lista.map(j => ({ nombre: j.nombre, suspension: j.suspension || null })) });
            imprimirHtml(cedulaHtml({
                torneo: s.torneo?.nombre || p.nombreTorneo, cancha: canchaDe(canchaId).nombre, fecha: f ? isoDia(f) : '', hora: horaDeSlot(p.key),
                local: equipo(p.local, s.local), visitor: p.visitor ? equipo(p.visitor, s.visitor) : null,
            }));
        }
        const abrirJugador = (lado, i) => (s.abierto = { lado, i });
        const jugadorAbierto = computed(() => (s.abierto ? s[s.abierto.lado][s.abierto.i] : null));
        const desempateTexto = canchaDe(canchaId).desempate === 'penales' ? '¿Quién ganó los penales?' : '¿Quién ganó los shootouts?';
        avisarAlSalir(() => !s.terminado && [...s.local, ...s.visitor].some(j => j.asistencia));

        return {
            s, canchaId, goles, faltas, presentes, cambiarStat, agregarTarjeta, quitarTarjeta, toggleAsistencia, deshacer,
            abrirRefuerzo, resultados, ocupados, agregarRefuerzo, crearRefuerzo, forzarRefuerzo, forzarSuspendido, esAdmin, iniciarTV,
            empezarFinalizar, elegirDesempate, empatarDesempate, enLiguilla, finalizar, abrirJugador, jugadorAbierto, desempateTexto, canchaDe,
            candidatosMvp, esSugerido, textoFinalizar, etiquetaSumar, textoTarjetas, imprimirCedula,
        };
    },
});
