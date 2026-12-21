package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Turno
import java.text.Collator
import java.util.Locale

/**
 * Faltantes y sobrantes de los cortes cerrados, en total y por cajero. Sin lecturas: usa los turnos que
 * la pantalla ya escucha. Igual que `tienda/cortes-calc.js` del panel (pruebas: CortesCajerosTest.kt ↔
 * scripts/cortes.test.mjs).
 */
object CortesCajeros {

    data class Totales(val cerrados: Int, val faltanteCent: Long, val sobranteCent: Long)

    data class Cajero(
        val cajeroId: String,
        val nombre: String,
        val cortes: Int,
        val cuadraron: Int,
        /** Positivo. */
        val faltanteCent: Long,
        val sobranteCent: Long,
        /** Sobrante − faltante. */
        val netoCent: Long,
    )

    private fun cerrados(turnos: List<Turno>) = turnos.filter { !it.abierto }

    fun totales(turnos: List<Turno>): Totales {
        val l = cerrados(turnos)
        return Totales(
            l.size,
            -l.mapNotNull { it.diferenciaCent }.filter { it < 0 }.sum(),
            l.mapNotNull { it.diferenciaCent }.filter { it > 0 }.sum(),
        )
    }

    /** Por cajero: primero a quien más le faltó; luego por nombre. */
    fun porCajero(turnos: List<Turno>): List<Cajero> {
        val es = Collator.getInstance(Locale.forLanguageTag("es"))
        return cerrados(turnos).groupBy { it.cajeroId.ifBlank { it.cajeroNombre } }.values.map { l ->
            val difs = l.map { it.diferenciaCent ?: 0L }
            Cajero(
                cajeroId = l.first().cajeroId,
                nombre = l.first().cajeroNombre.ifBlank { "Sin nombre" },
                cortes = l.size,
                cuadraron = difs.count { it == 0L },
                faltanteCent = -difs.filter { it < 0 }.sum(),
                sobranteCent = difs.filter { it > 0 }.sum(),
                netoCent = difs.sum(),
            )
        }.sortedWith(compareByDescending<Cajero> { it.faltanteCent }.thenComparator { a, b -> es.compare(a.nombre, b.nombre) })
    }
}
