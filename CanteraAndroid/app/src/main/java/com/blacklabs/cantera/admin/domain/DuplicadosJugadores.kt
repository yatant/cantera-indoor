package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Jugadores · Posibles duplicados: parejas de fichas que pueden ser la misma persona. Sale de la lista
 * que ya se descargó (resumen/jugadores): no cuesta lecturas extra.
 * Espejo de public/js/admin/jugadores/duplicados-calc.js (mismos casos en DuplicadosJugadoresTest.kt y
 * scripts/jugadores.test.mjs). Reglas y fuerzas: ver ese archivo.
 */
object DuplicadosJugadores {
    /** Fuerza: 3 = muy probable, 2 = probable, 1 = revisar. */
    val FUERZAS = mapOf(3 to "Muy probable", 2 to "Probable", 1 to "Revisar")

    data class Comparacion(val motivo: String, val fuerza: Int)
    data class Pareja(val a: Jugador, val b: Jugador, val motivo: String, val fuerza: Int)

    /** Distancia de edición (Levenshtein); deja de contar en cuanto pasa de [max]. */
    fun distancia(a: String, b: String, max: Int = Int.MAX_VALUE): Int {
        if (Math.abs(a.length - b.length) > max) return max + 1
        var prev = IntArray(b.length + 1) { it }
        for (i in 1..a.length) {
            val fila = IntArray(b.length + 1)
            fila[0] = i
            var menor = i
            for (k in 1..b.length) {
                fila[k] = minOf(prev[k] + 1, fila[k - 1] + 1, prev[k - 1] + if (a[i - 1] == b[k - 1]) 0 else 1)
                if (fila[k] < menor) menor = fila[k]
            }
            if (menor > max) return max + 1
            prev = fila
        }
        return prev[b.length]
    }

    private fun palabras(n: String) = n.split(' ').filter { it.isNotEmpty() }

    /** Motivo y fuerza si [a] y [b] pueden ser la misma persona; null si no. */
    fun comparar(a: Jugador, b: Jugador): Comparacion? {
        val na = normalizarNombre(a.nombre)
        val nb = normalizarNombre(b.nombre)
        if (na.isEmpty() || nb.isEmpty()) return null
        val ya = a.anioNacimiento
        val yb = b.anioNacimiento
        val faltaAnio = ya == null || yb == null
        val dif = if (faltaAnio) 0 else Math.abs(ya!! - yb!!)
        val compatible = faltaAnio || dif <= 1

        if (na == nb) return when {
            faltaAnio -> Comparacion("Mismo nombre; uno no tiene año", 3)
            dif == 0 -> Comparacion("Mismo nombre y año", 3)
            dif == 1 -> Comparacion("Mismo nombre; el año cambia por 1", 3)
            else -> Comparacion("Mismo nombre; años distintos (${minOf(ya!!, yb!!)} y ${maxOf(ya, yb)})", 1)
        }
        if (!compatible) return null
        val pa = palabras(na)
        val pb = palabras(nb)
        if (pa.size == pb.size && pa.sorted() == pb.sorted()) return Comparacion("Mismas palabras en otro orden", 3)
        val (corto, largo) = if (pa.size <= pb.size) pa to pb else pb to pa
        val exacto = dif == 0 && !faltaAnio
        if (corto.size >= 2 && corto.size < largo.size && corto.all { it in largo }) {
            return Comparacion("Un nombre completa al otro", if (exacto) 2 else 1)
        }
        val sa = na.replace(" ", "")
        val sb = nb.replace(" ", "")
        val max = if (minOf(sa.length, sb.length) > 12) 2 else 1
        if (minOf(sa.length, sb.length) >= 6 && distancia(sa, sb, max) <= max) {
            return Comparacion("Nombre casi igual (puede ser un error al escribirlo)", if (exacto) 2 else 1)
        }
        return null
    }

    /**
     * Parejas de posibles duplicados, de la más probable a la menos. Para no comparar a todos contra
     * todos, solo se comparan los que comparten una palabra (o sus primeras 4 letras).
     */
    fun posibles(jugadores: List<Jugador>): List<Pareja> {
        val lista = jugadores.filter { normalizarNombre(it.nombre).isNotEmpty() }
        val grupos = linkedMapOf<String, MutableList<Int>>()
        lista.forEachIndexed { i, j ->
            val claves = linkedSetOf<String>()
            for (p in palabras(normalizarNombre(j.nombre))) {
                if (p.length < 3) continue
                claves += p
                if (p.length >= 4) claves += p.take(4) + "…"
            }
            claves.forEach { grupos.getOrPut(it) { mutableListOf() } += i }
        }
        val vistas = HashSet<Long>()
        val res = mutableListOf<Pareja>()
        val porNombre = compareBy<Jugador>({ normalizarNombre(it.nombre) }, { it.id })
        for (idx in grupos.values) {
            for (x in idx.indices) for (y in x + 1 until idx.size) {
                val i = minOf(idx[x], idx[y])
                val k = maxOf(idx[x], idx[y])
                if (!vistas.add(i.toLong() * 1_000_000 + k)) continue
                val r = comparar(lista[i], lista[k]) ?: continue
                val (a, b) = listOf(lista[i], lista[k]).sortedWith(porNombre)
                res += Pareja(a, b, r.motivo, r.fuerza)
            }
        }
        return res.sortedWith(
            compareByDescending<Pareja> { it.fuerza }
                .thenBy { normalizarNombre(it.a.nombre) }
                .thenBy { normalizarNombre(it.b.nombre) },
        )
    }
}
