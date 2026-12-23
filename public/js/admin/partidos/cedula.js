// Cédula arbitral para imprimir: las dos plantillas del partido (con los suspendidos marcados), casillas para
// asistencia, goles, faltas y tarjetas, renglones para refuerzos, marcador final, MVP y firmas. Sale del
// torneo que el marcador ya leyó (0 lecturas). Función pura: el mismo HTML que domain/Cedula.kt de la app
// (pruebas: scripts/cedula.test.mjs ↔ CedulaTest.kt).
import { fechaLarga } from '../comun/recordatorios.js';

/** Renglones vacíos por equipo para anotar refuerzos a mano. */
export const RENGLONES_EXTRA = 3;

const escapar = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function tablaEquipo(equipo) {
    const filas = (equipo.jugadores || []).map((j, i) => {
        const susp = j.suspension ? ` <span class="s">${escapar(j.suspension.toUpperCase())}</span>` : '';
        return `<tr${j.suspension ? ' class="x"' : ''}><td>${i + 1}</td><td>${escapar(j.nombre)}${susp}</td><td></td><td></td><td></td><td></td><td></td></tr>`;
    });
    const n = filas.length;
    for (let k = 1; k <= RENGLONES_EXTRA; k++) filas.push(`<tr><td>${n + k}</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`);
    return `<h2>${escapar(equipo.nombre)}</h2><table><thead><tr><th>#</th><th>Jugador</th><th>Asistió</th><th>Goles</th><th>Faltas</th><th>Amar.</th><th>Roja</th></tr></thead><tbody>${filas.join('')}</tbody></table>`;
}

/**
 * HTML de la cédula. [fecha]: "2026-12-21". [local] y [visitor]: { nombre, jugadores: [{ nombre, suspension }] }
 * ([suspension]: el motivo, o null). [visitor] puede faltar (partido sin rival): sale «Por definir».
 */
export function cedulaHtml({ torneo, cancha, fecha, hora, local, visitor }) {
    const vis = visitor?.nombre ? visitor : { nombre: 'Por definir', jugadores: [] };
    return '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cédula arbitral</title><style>'
        + '@page{size:letter;margin:12mm}body{font:12px/1.35 Arial,Helvetica,sans-serif;color:#000;margin:0}'
        + 'h1{font-size:18px;margin:0}h2{font-size:14px;margin:12px 0 4px}p{margin:2px 0}'
        + 'table{width:100%;border-collapse:collapse}th,td{border:1px solid #000;padding:3px 5px;height:16px;text-align:center}'
        + 'td:nth-child(2),th:nth-child(2){text-align:left;width:46%}.x td{background:#eee}.s{font-size:10px;font-weight:bold}'
        + '.firmas{display:flex;gap:16px;margin-top:28px}.firmas div{flex:1;border-top:1px solid #000;text-align:center;padding-top:4px}'
        + '.linea{margin-top:10px}</style></head><body>'
        + `<h1>Cédula arbitral · La Cantera Indoor</h1><p><b>${escapar(torneo)}</b> · ${escapar(cancha)}</p>`
        + `<p>${escapar(fechaLarga(fecha))} · ${escapar(hora)} · <b>${escapar(local.nombre)}</b> vs <b>${escapar(vis.nombre)}</b></p>`
        + tablaEquipo(local) + tablaEquipo(vis)
        + `<p class="linea">Marcador final: ${escapar(local.nombre)} ______ – ______ ${escapar(vis.nombre)}</p>`
        + '<p class="linea">Desempate (si hubo): ____________________ · Jugador del partido (MVP): ____________________</p>'
        + '<p class="linea">Observaciones: ______________________________________________________________________</p>'
        + '<div class="firmas"><div>Árbitro</div><div>Capitán local</div><div>Capitán visitante</div></div>'
        + '</body></html>';
}
