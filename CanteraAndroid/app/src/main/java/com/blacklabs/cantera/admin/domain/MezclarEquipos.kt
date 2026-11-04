package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Mezcla de equipos al guardar el editor de torneos.
 *
 * Mientras el admin tiene abierto el editor, un árbitro puede finalizar un partido y agregar refuerzos
 * a las plantillas (o otro admin agregar un equipo). Si el editor guardara su lista tal cual, esos
 * cambios se perderían. Por eso se comparan tres versiones:
 *
 * - [base]: los equipos como estaban al abrir el editor.
 * - editados: el borrador del admin (manda en todo lo que el admin cambió o quitó).
 * - remotos: los equipos guardados ahora mismo en Firestore.
 *
 * Lo que aparece en remotos y no estaba en [base] se agregó desde otro dispositivo y se conserva:
 * jugadores nuevos van al mismo equipo del borrador (siguiendo los renombres) y equipos nuevos se
 * agregan al final. Si el admin quitó el equipo en el borrador, sus jugadores nuevos no se agregan.
 */
object MezclarEquipos {

    fun mezclar(
        base: List<Equipo>,
        editados: List<Equipo>,
        remotos: List<Equipo>,
        renombres: RenombrarEquipos = RenombrarEquipos(emptyMap()),
    ): List<Equipo> {
        val basePorNombre = base.associateBy { normalizarNombre(it.nombre) }
        val resultado = editados.toMutableList()
        val presentes = editados.flatMap { eq -> eq.jugadores.map(::clave) }.toMutableSet()

        for (remoto in remotos) {
            val anterior = basePorNombre[normalizarNombre(remoto.nombre)]
            val clavesBase = anterior?.jugadores.orEmpty().map(::clave).toSet()
            val destino = normalizarNombre(if (anterior != null) renombres.nombre(remoto.nombre) else remoto.nombre)
            val i = resultado.indexOfFirst { normalizarNombre(it.nombre) == destino }

            if (i < 0) {
                // Equipo agregado desde otro dispositivo (no estaba al abrir ni está en el borrador)
                if (anterior == null) {
                    val nuevos = remoto.jugadores.filter { presentes.add(clave(it)) }
                    resultado += remoto.copy(jugadores = nuevos)
                }
                // Si sí estaba al abrir, el admin lo quitó: se respeta.
                continue
            }

            val nuevos = remoto.jugadores.filter { clave(it) !in clavesBase && presentes.add(clave(it)) }
            if (nuevos.isNotEmpty()) {
                resultado[i] = resultado[i].copy(jugadores = resultado[i].jugadores + nuevos)
            }
        }
        return resultado
    }

    private fun clave(j: JugadorEquipo) = j.jugadorId ?: ("nombre:" + normalizarNombre(j.nombre))
}
