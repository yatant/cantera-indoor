// Panel web y web pública: reglas puras de interacción (sin DOM, para probarlas en Node).
// Espejo de la app: domain/Interaccion.kt (mismos casos en InteraccionTest.kt y scripts/interaccion.test.mjs).

/** Una letra sin acento y en minúsculas (misma regla que `normalizar`). */
const letra = (c) => c.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Parte [texto] en tramos para resaltar lo que coincide con [busqueda], sin importar acentos ni mayúsculas.
 * Regresa [{ t, si }]: `si` es true en los tramos que coinciden. Sin búsqueda, un solo tramo sin resaltar.
 * Ejemplo: tramosCoincidencia('Íker Ramírez', 'ram') → [{t:'Íker ',si:false},{t:'Ram',si:true},{t:'írez',si:false}]
 */
export function tramosCoincidencia(texto, busqueda) {
    const t = String(texto ?? '');
    const q = [...String(busqueda ?? '').trim()].map(letra).join('');
    if (!t || !q) return t ? [{ t, si: false }] : [];
    // Texto normalizado y, por cada letra normalizada, de qué letra del original salió
    let norm = '';
    const origen = [];
    const letras = [...t];
    let pos = 0;
    letras.forEach((c) => {
        const n = letra(c);
        for (let k = 0; k < n.length; k++) { norm += n[k]; origen.push(pos); }
        pos += c.length;
    });
    const tramos = [];
    let desde = 0;      // en el original
    let i = norm.indexOf(q);
    while (i !== -1) {
        const ini = origen[i];
        const ultimo = origen[i + q.length - 1];
        const fin = ultimo + (t.codePointAt(ultimo) > 0xffff ? 2 : 1);
        if (ini > desde) tramos.push({ t: t.slice(desde, ini), si: false });
        tramos.push({ t: t.slice(ini, fin), si: true });
        desde = fin;
        i = norm.indexOf(q, i + q.length);
    }
    if (desde < t.length) tramos.push({ t: t.slice(desde), si: false });
    return tramos;
}

/** "2026-11-06" → número de días desde 1970 (sin zona horaria). */
const diaNum = (iso) => {
    const [a, m, d] = String(iso || '').slice(0, 10).split('-').map(Number);
    return a && m && d ? Date.UTC(a, m - 1, d) / 86400000 : NaN;
};

/** "Hoy", "Ayer" o "Mañana" si [dia] ("AAAA-MM-DD") cae cerca de [hoy]; si no, null (se usa la fecha normal). */
export function diaRelativo(dia, hoy) {
    const dif = diaNum(dia) - diaNum(hoy);
    if (Number.isNaN(dif)) return null;
    return dif === 0 ? 'Hoy' : dif === -1 ? 'Ayer' : dif === 1 ? 'Mañana' : null;
}

/**
 * Cuánto falta para algo, en texto corto: "en 5 min", "en 2 h", "en 1 h 30 min". "Ahora" si ya es (o pasó hace
 * menos de 1 min). null si ya pasó o falta un día o más (ahí basta la hora).
 */
export function faltaPara(minutos) {
    const m = Math.floor(Number(minutos));
    if (!Number.isFinite(m) || m < 0 || m >= 24 * 60) return null;
    if (m === 0) return 'Ahora';
    if (m < 60) return `en ${m} min`;
    const h = Math.floor(m / 60), r = m % 60;
    return r ? `en ${h} h ${r} min` : `en ${h} h`;
}

/** ¿Hay que mostrar el indicador de carga? Solo si ya pasó [retrasoMs] (300 ms): así una carga rápida no parpadea. */
export const mostrarCarga = (cargando, transcurridoMs, retrasoMs = 300) => !!cargando && transcurridoMs >= retrasoMs;

/** Nombres repetidos (sin importar acentos, mayúsculas ni espacios de más) entre [nuevos] y [existentes]. */
export function repetidos(nuevos, existentes = []) {
    const clave = (s) => [...String(s ?? '').trim().replace(/\s+/g, ' ')].map(letra).join('');
    const vistos = new Set(existentes.map(clave));
    const rep = [];
    for (const n of nuevos) {
        const k = clave(n);
        if (!k) continue;
        if (vistos.has(k)) rep.push(String(n).trim());
        vistos.add(k);
    }
    return rep;
}

/** Nombres pegados de una lista (uno por renglón, o separados por coma o punto y coma), limpios y sin vacíos. */
export const nombresPegados = (texto) => String(texto ?? '').split(/[\n,;]+/)
    .map(s => s.replace(/^\s*(\d+[.)-]|[-•*])\s*/, '').trim().replace(/\s+/g, ' ')).filter(Boolean);

/**
 * ¿El día [dia] ('2026-12-11') cae en el [rango] contado hasta [hoy]? 'hoy', 'semana' (desde el lunes) o
 * cualquier otro valor ('mes': sin filtro). Para los atajos de fecha de los historiales. Espejo de Interaccion.enRango.
 */
export function enRango(dia, rango, hoy) {
    if (!dia) return false;
    if (rango === 'hoy') return dia === hoy;
    if (rango === 'semana') {
        const h = new Date(hoy + 'T12:00'), lunes = new Date(h);
        lunes.setDate(h.getDate() - ((h.getDay() + 6) % 7));
        const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        return dia >= iso(lunes) && dia <= hoy;
    }
    return true;
}

// ---------- Accesibilidad (espejo de Interaccion.kt) ----------

/**
 * A qué elemento pasa el foco con Tab dentro de un diálogo de [n] elementos, si ahora está en [i] (-1: en
 * ninguno). Da la vuelta en las orillas para que el foco no se escape al fondo. Shift+Tab ([atras]) va al revés.
 * En la app no hace falta (AlertDialog lo hace solo); la regla vive aquí para probarla.
 */
export function focoCiclico(i, n, atras = false) {
    if (n <= 0) return -1;
    if (i < 0 || i >= n) return atras ? n - 1 : 0;
    return atras ? (i - 1 + n) % n : (i + 1) % n;
}

/**
 * Lo que dice el lector de pantalla en un botón que suma 1 (gol o falta del marcador):
 * «Sumar gol a JUAN. Lleva 2». Espejo de Interaccion.etiquetaSumar.
 */
export function etiquetaSumar(que, nombre, lleva) {
    return `Sumar ${que} a ${String(nombre ?? '').trim() || 'jugador'}. Lleva ${lleva ?? 0}`;
}

/**
 * Tarjetas de un jugador en palabras, para no depender del color: «1 amarilla», «2 amarillas y roja», «roja».
 * Vacío si no tiene. Espejo de Interaccion.textoTarjetas.
 */
export function textoTarjetas(amarillas = 0, rojas = 0) {
    const partes = [];
    if (amarillas > 0) partes.push(`${amarillas} ${amarillas === 1 ? 'amarilla' : 'amarillas'}`);
    if (rojas > 0) partes.push('roja');
    return partes.join(' y ');
}
