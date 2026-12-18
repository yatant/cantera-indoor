package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.PartidoSemana

/**
 * Qué cambió entre lo publicado y el tablero (aviso de «Publicar» y vista previa del autogenerador).
 * Espejo del panel web: public/js/admin/jornada/cambios.js (mismos casos en scripts/jornada.test.mjs).
 */
object CambiosJornada {
    data class Resumen(val nuevos: Int, val movidos: Int, val editados: Int, val quitados: Int)

    private fun mismoPartido(a: PartidoSemana, b: PartidoSemana) =
        a.local == b.local && a.visitor == b.visitor && a.torneoId == b.torneoId

    /** Partidos nuevos, movidos de horario (mismo cruce en otro horario), editados en su horario y quitados. */
    fun resumen(remotos: Map<String, PartidoSemana>, locales: Map<String, PartidoSemana>): Resumen {
        val quitados = remotos.keys.filter { it !in locales }
        val nuevos = locales.keys.filter { it !in remotos }
        val editados = locales.keys.count { k -> remotos[k] != null && remotos[k] != locales[k] }
        val libres = nuevos.toMutableList()
        var movidos = 0
        for (q in quitados) {
            val n = libres.firstOrNull { mismoPartido(remotos.getValue(q), locales.getValue(it)) }
            if (n != null) { libres.remove(n); movidos++ }
        }
        return Resumen(libres.size, movidos, editados, quitados.size - movidos)
    }

    private fun plural(n: Int, uno: String, varios: String) = "$n ${if (n == 1) uno else varios}"

    /** "3 nuevos, 1 movido y 2 quitados" (o "Sin cambios"). */
    fun texto(r: Resumen): String {
        val partes = listOfNotNull(
            plural(r.nuevos, "nuevo", "nuevos").takeIf { r.nuevos > 0 },
            plural(r.movidos, "movido", "movidos").takeIf { r.movidos > 0 },
            plural(r.editados, "editado", "editados").takeIf { r.editados > 0 },
            plural(r.quitados, "quitado", "quitados").takeIf { r.quitados > 0 },
        )
        if (partes.isEmpty()) return "Sin cambios"
        return if (partes.size == 1) partes[0] else partes.dropLast(1).joinToString(", ") + " y " + partes.last()
    }

    /** Horarios que el autogenerador llenó: los que tiene [despues] y no tenía [antes]. */
    /** Horarios nuevos tras autogenerar: los que estaban libres y los que tenían un solo equipo y ya tienen rival. */
    fun horariosNuevos(antes: Map<String, *>, despues: Map<String, *>): List<String> = despues.keys.filter { k ->
        val a = antes[k]
        k !in antes || (a is PartidoSemana && a.visitor == null && (despues[k] as? PartidoSemana)?.visitor != null)
    }
}
