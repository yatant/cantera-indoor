// Jugadores · Posibles duplicados: parejas de fichas que pueden ser la misma persona. Lógica pura.
// Sale de la lista que ya se descargó (resumen/jugadores): no cuesta lecturas extra.
// Espejo de domain/DuplicadosJugadores.kt (mismos casos en scripts/jugadores.test.mjs y DuplicadosJugadoresTest.kt).
//
// Reglas (la primera que aplica):
//  1. Mismo nombre (sin acentos ni espacios de más).
//  2. Las mismas palabras en otro orden («PEREZ JUAN» / «JUAN PEREZ»).
//  3. Un nombre completa al otro («JUAN PEREZ» / «JUAN PEREZ LOPEZ»), con al menos 2 palabras en común.
//  4. Nombre casi igual (1 letra distinta; 2 si el nombre es largo): un error al escribirlo.
// Salvo la regla 1, los años deben ser compatibles (iguales, a 1 de distancia, o alguno sin año).
// Fuerza: 3 = muy probable, 2 = probable, 1 = revisar (p. ej. mismo nombre pero años lejanos: padre e hijo).
import { normalizarNombre } from '../comun/nombres.js';

export const FUERZAS = { 3: 'Muy probable', 2: 'Probable', 1: 'Revisar' };

/** Distancia de edición (Levenshtein); deja de contar en cuanto pasa de [max]. */
export function distancia(a, b, max = Infinity) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const fila = [i];
        let menor = i;
        for (let k = 1; k <= b.length; k++) {
            fila[k] = Math.min(prev[k] + 1, fila[k - 1] + 1, prev[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
            if (fila[k] < menor) menor = fila[k];
        }
        if (menor > max) return max + 1;
        prev = fila;
    }
    return prev[b.length];
}

/** Orden de texto simple (igual que String.compareTo de Kotlin) para que la lista salga igual en la app. */
const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
const palabras = (n) => n.split(' ').filter(Boolean);
const sinAnio = (a) => !Number.isInteger(a);

/** Motivo y fuerza si [a] y [b] pueden ser la misma persona; null si no. */
export function compararJugadores(a, b) {
    const na = normalizarNombre(a.nombre), nb = normalizarNombre(b.nombre);
    if (!na || !nb) return null;
    const ya = a.anioNacimiento, yb = b.anioNacimiento;
    const faltaAnio = sinAnio(ya) || sinAnio(yb);
    const dif = faltaAnio ? 0 : Math.abs(ya - yb);
    const compatible = faltaAnio || dif <= 1;

    if (na === nb) {
        if (faltaAnio) return { motivo: 'Mismo nombre; uno no tiene año', fuerza: 3 };
        if (dif === 0) return { motivo: 'Mismo nombre y año', fuerza: 3 };
        if (dif === 1) return { motivo: 'Mismo nombre; el año cambia por 1', fuerza: 3 };
        return { motivo: `Mismo nombre; años distintos (${Math.min(ya, yb)} y ${Math.max(ya, yb)})`, fuerza: 1 };
    }
    if (!compatible) return null;
    const pa = palabras(na), pb = palabras(nb);
    if (pa.length === pb.length && [...pa].sort().join(' ') === [...pb].sort().join(' ')) {
        return { motivo: 'Mismas palabras en otro orden', fuerza: 3 };
    }
    const [corto, largo] = pa.length <= pb.length ? [pa, pb] : [pb, pa];
    if (corto.length >= 2 && corto.length < largo.length && corto.every(p => largo.includes(p))) {
        return { motivo: 'Un nombre completa al otro', fuerza: dif === 0 && !faltaAnio ? 2 : 1 };
    }
    const sa = na.replace(/ /g, ''), sb = nb.replace(/ /g, '');
    const max = Math.min(sa.length, sb.length) > 12 ? 2 : 1;
    if (Math.min(sa.length, sb.length) >= 6 && distancia(sa, sb, max) <= max) {
        return { motivo: 'Nombre casi igual (puede ser un error al escribirlo)', fuerza: dif === 0 && !faltaAnio ? 2 : 1 };
    }
    return null;
}

/**
 * Parejas de posibles duplicados, de la más probable a la menos. Para no comparar a todos contra
 * todos, solo se comparan los que comparten una palabra (o sus primeras 4 letras).
 */
export function posiblesDuplicados(jugadores) {
    const grupos = new Map();
    const lista = jugadores.filter(j => normalizarNombre(j.nombre));
    lista.forEach((j, i) => {
        const claves = new Set();
        for (const p of palabras(normalizarNombre(j.nombre))) {
            if (p.length < 3) continue;
            claves.add(p);
            if (p.length >= 4) claves.add(p.slice(0, 4) + '…');
        }
        claves.forEach(c => { if (!grupos.has(c)) grupos.set(c, []); grupos.get(c).push(i); });
    });
    const vistas = new Set(), res = [];
    for (const idx of grupos.values()) {
        for (let x = 0; x < idx.length; x++) {
            for (let y = x + 1; y < idx.length; y++) {
                const i = Math.min(idx[x], idx[y]), k = Math.max(idx[x], idx[y]);
                const clave = i + ':' + k;
                if (vistas.has(clave)) continue;
                vistas.add(clave);
                const r = compararJugadores(lista[i], lista[k]);
                if (!r) continue;
                const [a, b] = [lista[i], lista[k]].sort((p, q) => cmp(normalizarNombre(p.nombre), normalizarNombre(q.nombre)) || cmp(String(p.id), String(q.id)));
                res.push({ a, b, ...r });
            }
        }
    }
    return res.sort((p, q) => q.fuerza - p.fuerza
        || cmp(normalizarNombre(p.a.nombre), normalizarNombre(q.a.nombre))
        || cmp(normalizarNombre(p.b.nombre), normalizarNombre(q.b.nombre)));
}
