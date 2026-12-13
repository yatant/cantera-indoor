package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Jugador
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Espejo de scripts/jugadores.test.mjs: mismos casos. */
class JugadoresEdadesDuplicadosTest {
    private fun j(id: String, nombre: String, anio: Int?, partidos: Int = 0, goles: Int = 0, faltas: Int = 0, mvp: Int = 0, campeonatos: Int = 0) =
        Jugador(id, nombre, anio, partidos = partidos, goles = goles, faltas = faltas, mvp = mvp, campeonatos = campeonatos)

    @Test
    fun `goles por partido con 2 decimales`() {
        assertEquals(2.33, EdadesJugadores.golesPorPartido(7, 3), 0.0)
        assertEquals(0.0, EdadesJugadores.golesPorPartido(5, 0), 0.0)
        assertEquals(0.13, EdadesJugadores.golesPorPartido(1, 8), 0.0)
    }

    @Test
    fun `resumen por anio de nacimiento, del mas joven al mas grande`() {
        val r = EdadesJugadores.resumen(listOf(
            j("a", "ANA", 2014, partidos = 4, goles = 6, mvp = 1),
            j("b", "BETO", 2014, partidos = 2, goles = 6, faltas = 3),
            j("c", "CARLOS", 1990, partidos = 10, goles = 2, campeonatos = 1),
            j("d", "DANI", 2014),
            j("e", "EVA", null),
            j("f", "FER", 2031),
        ), 2026)
        assertEquals(
            listOf(listOf(2014, 12, 3, 2, 6, 12), listOf(1990, 36, 1, 1, 10, 2)),
            r.anios.map { listOf(it.anio, it.edad, it.grupo.jugadores, it.grupo.conPartidos, it.grupo.partidos, it.grupo.goles) },
        )
        assertEquals(2.0, r.anios[0].grupo.golesPorPartido, 0.0)
        assertEquals(EdadesJugadores.Goleador("a", "ANA", 6), r.anios[0].grupo.goleador)
        assertEquals("CARLOS", r.anios[1].grupo.goleador?.nombre)
        assertEquals(3, r.anios[0].grupo.faltas)
        assertEquals(1, r.anios[0].grupo.mvp)
        assertEquals(1, r.anios[1].grupo.campeonatos)
        assertEquals(2, r.sinAnio)
        assertEquals(4, r.conAnio)
        assertEquals(18.0, r.edadPromedio!!, 0.0)
    }

    @Test
    fun `resumen por rango de edad`() {
        val r = EdadesJugadores.resumen(listOf(j("a", "A", 2014, goles = 1, partidos = 1), j("b", "B", 2009), j("c", "C", 2008), j("d", "D", 1997), j("e", "E", 1996), j("f", "F", 1986)), 2026)
        assertEquals(
            listOf("Hasta 12" to 1, "13 a 17" to 1, "18 a 29" to 2, "30 a 39" to 1, "40 o más" to 1),
            r.rangos.map { it.rango.nombre to it.grupo.jugadores },
        )
        assertEquals(1.0, r.rangos[0].grupo.golesPorPartido, 0.0)
        assertEquals(5, EdadesJugadores.RANGOS.size)
        assertNull(EdadesJugadores.resumen(emptyList(), 2026).edadPromedio)
    }

    @Test
    fun `distancia de edicion`() {
        assertEquals(1, DuplicadosJugadores.distancia("JUANPEREZ", "JUANPERES"))
        assertEquals(0, DuplicadosJugadores.distancia("JUANPEREZ", "JUANPEREZ"))
        assertEquals(3, DuplicadosJugadores.distancia("ABC", "XYZ"))
        assertEquals(2, DuplicadosJugadores.distancia("ABCDEFG", "XYZ", 1))
    }

    private fun c(m: String, f: Int) = DuplicadosJugadores.Comparacion(m, f)

    @Test
    fun `mismo nombre muy probable salvo anios lejanos`() {
        assertEquals(c("Mismo nombre y año", 3), DuplicadosJugadores.comparar(j("1", "José  Pérez", 2010), j("2", "JOSE PEREZ", 2010)))
        assertEquals(c("Mismo nombre; uno no tiene año", 3), DuplicadosJugadores.comparar(j("1", "JOSE PEREZ", 2010), j("2", "JOSE PEREZ", null)))
        assertEquals(c("Mismo nombre; el año cambia por 1", 3), DuplicadosJugadores.comparar(j("1", "JOSE PEREZ", 2010), j("2", "JOSE PEREZ", 2011)))
        assertEquals(c("Mismo nombre; años distintos (1985 y 2012)", 1), DuplicadosJugadores.comparar(j("1", "JOSE PEREZ", 1985), j("2", "JOSE PEREZ", 2012)))
    }

    @Test
    fun `otras reglas orden nombre incompleto y error al escribir`() {
        val casi = "Nombre casi igual (puede ser un error al escribirlo)"
        assertEquals(c("Mismas palabras en otro orden", 3), DuplicadosJugadores.comparar(j("1", "PEREZ JUAN", 2010), j("2", "JUAN PEREZ", 2010)))
        assertEquals(c("Un nombre completa al otro", 2), DuplicadosJugadores.comparar(j("1", "JUAN PEREZ", 2010), j("2", "JUAN PEREZ LOPEZ", 2010)))
        assertEquals(c("Un nombre completa al otro", 1), DuplicadosJugadores.comparar(j("1", "JUAN PEREZ", null), j("2", "JUAN PEREZ LOPEZ", 2010)))
        assertEquals(c(casi, 2), DuplicadosJugadores.comparar(j("1", "JUAN PEREZ", 2010), j("2", "JUAN PERES", 2010)))
        assertEquals(c(casi, 1), DuplicadosJugadores.comparar(j("1", "JUAN PEREZ", 2010), j("2", "JUAN PERES", 2011)))
        assertNull(DuplicadosJugadores.comparar(j("1", "JUAN PEREZ", 2010), j("2", "JUAN PERES", 2015)))
        assertNull(DuplicadosJugadores.comparar(j("1", "JUAN", 2010), j("2", "JUAN PEREZ", 2010)))
        assertNull(DuplicadosJugadores.comparar(j("1", "ANA RUIZ", 2010), j("2", "ANA DIAZ", 2010)))
        assertNull(DuplicadosJugadores.comparar(j("1", "LUIS", 2010), j("2", "LUZ", 2010)))
    }

    @Test
    fun `lista de posibles duplicados, de la mas probable a la menos`() {
        val r = DuplicadosJugadores.posibles(listOf(
            j("1", "JUAN PEREZ", 2010),
            j("2", "PEREZ JUAN", 2010),
            j("3", "JUAN PERES", 2010),
            j("4", "MARIO LOPEZ", 1985),
            j("5", "MARIO LOPEZ", 2012),
            j("6", "ANA DIAZ", 2000),
        ))
        assertEquals(listOf(Triple("1", "2", 3), Triple("3", "1", 2), Triple("4", "5", 1)), r.map { Triple(it.a.id, it.b.id, it.fuerza) })
        assertEquals("Mismo nombre; años distintos (1985 y 2012)", r[2].motivo)
        assertEquals(emptyList<DuplicadosJugadores.Pareja>(), DuplicadosJugadores.posibles(emptyList()))
    }
}
