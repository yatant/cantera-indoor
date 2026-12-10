// Jornada (admin/jornada): tablero de la semana de una cancha. Se edita en el navegador y se publica
// con un botón (jornadas_semanales/{semana}). Igual que JornadaScreen/JornadaViewModel de la app. Solo admin.
import { confirmar } from '../comun/dialogo.js';
import { crearPagina, guardado, guardar } from '../comun/marco.js';
import { escucharTorneosActivos, jornadaRef, onSnapshot, setDoc, escucharLigados, guardarGrupoLigado, borrarGrupoLigado } from '../comun/liga.js';
import { DIAS, ESQUEMA, slotKey, diaDeSlot, horaDeSlot, obtenerIdSemana } from '../comun/horarios.js';
import { escucharRentas, intervaloSlot, minutosDe, finDe } from '../cobros/datos.js';
import { CANCHAS, canchaDe } from '../../public-index/canchas.js';
import { fechasDeLaSemana } from '../../public-index/utils.js';
import { isoDia } from '../tienda/resumen.js';
import { generarJornada, horarioPermitido } from './generador.js';
import * as ligados from './ligados.js';
import { porDia, textoJornada, imagenesPorDia } from './compartir.js';

const { reactive, computed, watch } = Vue;
const nombreDe = (x) => (typeof x === 'string' ? x : x?.nombre) || null;
const desdeFirestore = (ps) => Object.fromEntries(Object.entries(ps || {}).filter(([, p]) => nombreDe(p?.local)).map(([k, p]) => [k, {
    local: nombreDe(p.local), visitor: nombreDe(p.visitor), torneoId: p.torneoId || '', nombreTorneo: p.nombreTorneo || '', ...(p.status ? { status: p.status } : {}),
}]));
const aFirestore = (ps) => Object.fromEntries(Object.entries(ps).map(([k, p]) => [k, {
    local: { nombre: p.local }, visitor: p.visitor ? { nombre: p.visitor } : null, torneoId: p.torneoId, nombreTorneo: p.nombreTorneo, ...(p.status ? { status: p.status } : {}),
}]));
const igual = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

crearPagina({
    seccion: 'jornada',
    setup({ msj, avisar, alEntrar, avisarAlSalir }) {
        const semana = obtenerIdSemana(), fechas = fechasDeLaSemana();
        const s = reactive({
            cancha: guardado('jornada-cancha', CANCHAS[0].id), todos: [], cargandoT: true, cargandoJ: true,
            remotos: {}, locales: {}, rentas: [], publicando: false, editar: null, compartir: null,
            grupos: [], otras: {}, verLigados: false, grupo: null,
        });
        let quitarJ = null, quitarOtras = [], activa = false;
        /** Lo publicado esta semana en las otras canchas, para no empalmar a los equipos ligados. */
        function escucharOtras() {
            quitarOtras.forEach(q => q()); s.otras = {};
            quitarOtras = CANCHAS.filter(c => c.id !== s.cancha).map(c => onSnapshot(jornadaRef(semana, c.id),
                (snap) => { s.otras = { ...s.otras, [c.id]: desdeFirestore(snap.get('partidos')) }; },
                (e) => avisar(`No se pudo cargar la jornada de ${c.corto}: ` + msj(e), true)));
        }
        function escucharJornada() {
            quitarJ?.(); s.cargandoJ = true;
            quitarJ = onSnapshot(jornadaRef(semana, s.cancha), (snap) => {
                const r = desdeFirestore(snap.get('partidos'));
                if (igual(s.locales, s.remotos)) s.locales = JSON.parse(JSON.stringify(r)); // sin ediciones: sigue a Firestore
                s.remotos = r; s.cargandoJ = false;
            }, (e) => { s.cargandoJ = false; avisar('Error al cargar la jornada: ' + msj(e), true); });
        }
        alEntrar(() => {
            activa = true; escucharJornada(); escucharOtras();
            return [
                escucharLigados((l) => (s.grupos = l), (e) => avisar('No se pudieron cargar los equipos ligados: ' + msj(e), true)),
                escucharTorneosActivos((l) => { s.todos = l; s.cargandoT = false; }, (e) => { s.cargandoT = false; avisar('Error al cargar torneos: ' + msj(e), true); }),
                escucharRentas(isoDia(fechas.Lunes), isoDia(fechas['Sábado']), (l) => (s.rentas = l), () => {}),
                () => { activa = false; quitarJ?.(); quitarOtras.forEach(q => q()); quitarOtras = []; },
            ];
        });
        watch(() => s.cancha, (c) => {
            guardar('jornada-cancha', c);
            s.remotos = {}; s.locales = {};
            if (activa) { escucharJornada(); escucharOtras(); }
        });
        async function cambiarCancha(c) {
            if (c === s.cancha) return;
            if (hayCambios.value && !await confirmar('Hay cambios sin publicar en esta cancha. ¿Descartarlos?', { titulo: 'Cambios sin guardar', boton: 'Descartar', peligro: true })) return;
            s.cancha = c;
        }
        avisarAlSalir(() => hayCambios.value);

        const torneos = computed(() => s.todos.filter(t => t.status !== 'inactivo' && canchaDe(t.cancha).id === s.cancha));
        const hayCambios = computed(() => !igual(s.locales, s.remotos));
        const cambiado = (k) => !igual(s.locales[k], s.remotos[k]);
        const numCambios = computed(() => new Set([...Object.keys(s.locales), ...Object.keys(s.remotos)].filter(cambiado)).size);

        const rentasPorSlot = computed(() => {
            const r = {}, activas = s.rentas.filter(x => x.canchaId === s.cancha && x.estado !== 'cancelada');
            for (const d of DIAS) {
                const f = isoDia(fechas[d]), del = activas.filter(x => x.fecha === f);
                if (!del.length) continue;
                for (const h of ESQUEMA[d]) {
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
        // ----- Equipos ligados entre canchas -----
        const ocupadosLigados = computed(() => ligados.ocupados(s.cancha, s.grupos, s.otras));
        // Empalmes con otras canchas: equipos ligados y, sin ligarlos, equipos que comparten jugadores. El autogenerador los evita y a mano se avisa
        const ocupadosTodos = computed(() => ligados.juntarOcupados(ocupadosLigados.value, ligados.ocupadosPorJugadores(s.cancha, s.todos, s.otras)));
        const choquesLigados = computed(() => ligados.choques(Object.fromEntries(Object.entries(s.locales).filter(([, p]) => p.status !== 'finalizado')), ocupadosTodos.value));
        const textoEmpalmes = (l) => (l || []).map(ligados.textoEmpalme).join('; ');
        const empalmeEquipo = (k, nombre) => (ocupadosTodos.value[k] || []).find(e => ligados.clave(e.equipo) === ligados.clave(nombre));
        const empalmesEditar = computed(() => s.editar ? ligados.empalmesDe(s.editar.destino, s.editar.local, s.editar.visitor, ocupadosTodos.value) : []);
        const sugerencias = computed(() => ligados.sugerencias(s.todos.filter(t => t.status !== 'inactivo'), s.grupos));
        const equiposPorCancha = computed(() => Object.fromEntries(CANCHAS.map(c => [c.id,
            [...new Map(s.todos.filter(t => t.status !== 'inactivo' && canchaDe(t.cancha).id === c.id).flatMap(t => (t.equipos || []).map(e => e.nombre)).map(n => [ligados.clave(n), n])).values()]
                .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase(), 'es'))])));
        const textoMiembros = (ms) => ms.map(m => `${canchaDe(m.cancha).corto}: ${m.equipo}`).join(' · ');
        function abrirGrupo(g = null, sug = null) {
            const base = g || { id: '', nombre: sug ? sug.miembros[0].equipo : '', miembros: sug ? sug.miembros : [] };
            s.grupo = { id: base.id, nombre: base.nombre, equipos: Object.fromEntries(CANCHAS.map(c => [c.id, base.miembros.find(m => m.cancha === c.id)?.equipo || ''])) };
        }
        async function guardarGrupo() {
            const g = { id: s.grupo.id, nombre: s.grupo.nombre.trim(), miembros: CANCHAS.filter(c => s.grupo.equipos[c.id]).map(c => ({ cancha: c.id, equipo: s.grupo.equipos[c.id] })) };
            const error = ligados.validar(g, s.grupos);
            if (error) { avisar(error, true); return; }
            try { await guardarGrupoLigado(g); avisar(`Equipos ligados: ${g.nombre}`); s.grupo = null; }
            catch (e) { avisar('No se pudo guardar: ' + msj(e), true); }
        }
        async function borrarGrupo(g) {
            if (!await confirmar(`Estos equipos dejarán de estar ligados: ${textoMiembros(g.miembros)}.`, { titulo: `¿Quitar «${g.nombre}»?`, boton: 'Quitar', peligro: true })) return;
            try { await borrarGrupoLigado(g.id); avisar(`Se quitó «${g.nombre}»`); }
            catch (e) { avisar('No se pudo quitar: ' + msj(e), true); }
        }

        const resumenDia = (d) => {
            const del = Object.entries(s.locales).filter(([k]) => diaDeSlot(k) === d).map(([, p]) => p);
            return { ocupados: del.length, total: ESQUEMA[d].length, alerta: del.some(p => !p.visitor) };
        };
        const equipos = computed(() => {
            const c = {};
            for (const p of Object.values(s.locales)) for (const n of [p.local, p.visitor].filter(Boolean)) { const k = `${p.torneoId}|${n.trim().toLowerCase()}`; c[k] = (c[k] || 0) + 1; }
            return torneos.value.map(t => ({ torneo: t, equipos: (t.equipos || []).map(e => ({ nombre: e.nombre, juegos: c[`${t.id}|${e.nombre.trim().toLowerCase()}`] || 0 })) }));
        });

        // ----- Editar un horario -----
        function abrir(k) {
            const p = s.locales[k];
            const t = p ? torneos.value.find(x => x.id === p.torneoId) : permitidos.value[k]?.[0];
            s.editar = { k, destino: k, torneoId: t?.id || '', local: p?.local || '', visitor: p?.visitor || '', finalizado: p?.status === 'finalizado' };
        }
        const torneoEditar = computed(() => torneos.value.find(t => t.id === s.editar?.torneoId));
        // Igual que el autogenerador: cada torneo solo en sus horarios permitidos
        const torneosParaSlot = computed(() => s.editar ? torneos.value.filter(t => horarioPermitido(t, s.editar.destino, s.locales[s.editar.k], s.editar.k)) : []);
        const libresParaMover = computed(() => DIAS.flatMap(d => ESQUEMA[d].map(h => slotKey(d, h)))
            .filter(k => (k === s.editar?.k || !s.locales[k]) && (!torneoEditar.value || horarioPermitido(torneoEditar.value, k, s.locales[s.editar.k], s.editar.k))));
        function guardarSlot() {
            const e = s.editar, t = torneoEditar.value;
            if (!t || !e.local) { avisar('Elige el torneo y el equipo local.', true); return; }
            if (!horarioPermitido(t, e.destino, s.locales[e.k], e.k)) { avisar(`${e.destino.replace('-', ' ')} no está entre los horarios de ${t.nombre}.`, true); return; }
            if (e.local === e.visitor) { avisar('Elige dos equipos distintos.', true); return; }
            const ant = s.locales[e.k];
            const mismo = ant && ant.local === e.local && ant.visitor === (e.visitor || null) && ant.torneoId === t.id;
            const p = { local: e.local, visitor: e.visitor || null, torneoId: t.id, nombreTorneo: mismo ? ant.nombreTorneo : (t.status === 'liguilla' && t.configLiguilla ? `${t.nombre} - ${t.configLiguilla.rondaActual}` : t.nombre), ...(mismo && ant.status ? { status: ant.status } : {}) };
            const n = { ...s.locales }; delete n[e.k]; n[e.destino] = p;
            const emp = ligados.empalmesDe(e.destino, p.local, p.visitor, ocupadosTodos.value);
            s.locales = n; s.editar = null;
            if (emp.length) avisar(`Ojo: ${textoEmpalmes(emp)}.`, true);
        }
        async function quitarSlot() {
            const e = s.editar;
            if (e.finalizado && !await confirmar('Este partido ya se jugó. Su resultado se queda en el torneo.', { titulo: '¿Quitarlo del tablero?', boton: 'Quitar', peligro: true })) return;
            if (s.editar !== e) return;
            const n = { ...s.locales }; delete n[e.k]; s.locales = n; s.editar = null;
        }

        function autogenerar() {
            if (!torneos.value.length) { avisar('No hay torneos cargados.', true); return; }
            const rentados = new Set(Object.keys(rentasPorSlot.value));
            const bloqueos = ligados.bloqueos(ocupadosTodos.value);
            const r = generarJornada(torneos.value, s.locales, rentados, bloqueos);
            const conRenta = [...rentados].filter(k => !s.locales[k]).length;
            s.locales = r.partidos;
            // Los que ya estaban en el tablero (a mano) pueden seguir empalmados: se avisa
            const porJugadores = Object.values(choquesLigados.value).filter(l => l.some(e => e.jugadores?.length)).length;
            const sp = r.sinPartido;
            avisar((r.agregados > 0 ? `Se agregaron ${r.agregados} partidos.` : 'No hay más cruces posibles.')
                + (sp.length === 1 ? ` Sin partido: ${sp[0]}.` : sp.length <= 4 && sp.length ? ` Sin partido: ${sp.join(', ')}.` : sp.length ? ` ${sp.length} equipos sin partido (faltan horarios o rival).` : '')
                + (conRenta ? ` Se saltaron ${conRenta} horarios con renta.` : '')
                + (Object.keys(bloqueos).length && r.agregados > 0 && !porJugadores ? ' Sin empalmes con otras canchas.' : '')
                + ligados.avisoJugadores(porJugadores) + (r.agregados > 0 ? ' Revisa y publica.' : ''), porJugadores > 0);
        }
        const limpiar = async () => {
            if (await confirmar('Se quitan todos los partidos del tablero. No se publica hasta que pulses Publicar.', { titulo: '¿Limpiar tablero?', boton: 'Limpiar', peligro: true })) s.locales = {};
        };
        const descartar = () => (s.locales = JSON.parse(JSON.stringify(s.remotos)));
        async function publicar() {
            const emp = Object.entries(choquesLigados.value);
            if (emp.length && !await confirmar(`${emp.length === 1 ? '1 partido se empalma' : emp.length + ' partidos se empalman'} con otra cancha (equipos ligados o jugadores en común):\n`
                + emp.map(([k, l]) => `• ${k.replace('-', ' ')}: ${textoEmpalmes(l)}`).join('\n'), { titulo: '¿Publicar con choques?', boton: 'Publicar de todos modos' })) return;
            s.publicando = true;
            try {
                await setDoc(jornadaRef(semana, s.cancha), { partidos: aFirestore(s.locales), ultimaActualizacion: new Date().toISOString() });
                s.remotos = JSON.parse(JSON.stringify(s.locales));
                avisar('¡Jornada publicada!');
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

        const fechaDia = (d) => fechas[d].toLocaleDateString('es-MX', { day: 'numeric', month: 'short' }).replace('.', '');
        const textoRenta = (r) => `${r.inicio}–${finDe(r)} ${r.cliente}`;

        return {
            s, semana, CANCHAS, DIAS, ESQUEMA, slotKey, horaDeSlot, torneos, hayCambios, cambiado, numCambios, rentasPorSlot, permitidos,
            resumenDia, equipos, abrir, torneoEditar, libresParaMover, guardarSlot, quitarSlot, autogenerar, limpiar, descartar, publicar,
            cambiarCancha, fechaDia, textoRenta, torneosParaSlot,
            ocupadosLigados, choquesLigados, textoEmpalmes, empalmeEquipo, empalmesEditar, sugerencias, equiposPorCancha, textoMiembros,
            abrirGrupo, guardarGrupo, borrarGrupo, motivoSugerencia: ligados.motivoSugerencia,
            abrirCompartir, cerrarCompartir, copiarTexto, descargarImagenes, compartirNativo, abrirFacebook,
        };
    },
});
