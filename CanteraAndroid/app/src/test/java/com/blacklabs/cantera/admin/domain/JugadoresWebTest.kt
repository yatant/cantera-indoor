package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Jugador
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/jugadores-web.test.mjs. */
class JugadoresWebTest {
    @Test
    fun `normaliza sin acentos minusculas y un espacio`() {
        assertEquals("jose ramirez nunez", JugadoresWeb.normalizar("  José  RAMÍREZ-Ñúñez "))
        assertEquals("", JugadoresWeb.normalizar(null))
    }

    @Test
    fun `prefijos desde cada palabra de 3 letras en adelante`() {
        val p = JugadoresWeb.prefijos("José Luis Ramírez")
        listOf("jos", "jose", "jose l", "jose luis r", "jose luis ramirez", "lui", "luis ram", "ram", "ramirez").forEach { assertTrue(it, it in p) }
        listOf("jo", "jose ", "mirez", "ramirez jose").forEach { assertFalse(it, it in p) }
        assertEquals(p.size, p.toSet().size)
        assertEquals(emptyList<String>(), JugadoresWeb.prefijos("Li"))
        assertEquals(listOf("ana"), JugadoresWeb.prefijos("Ana"))
    }

    @Test
    fun `los prefijos no pasan de 30 letras`() {
        val p = JugadoresWeb.prefijos("Maximiliano Alejandro Hernandez Gutierrez")
        assertTrue(p.all { it.length <= 30 })
        assertTrue("maximiliano alejandro hernande" in p)
        assertTrue("gutierrez" in p)
    }

    private fun j(id: String, nombre: String, goles: Int = 0, partidos: Int = 0, mvp: Int = 0) =
        Jugador(id, nombre, goles = goles, partidos = partidos, mvp = mvp)

    @Test
    fun `top sin ceros empate por nombre y promedio con minimo 5 partidos`() {
        val lista = listOf(j("a", "BETO", goles = 5, partidos = 10), j("b", "ANA", goles = 5, partidos = 4), j("c", "CARLOS", partidos = 20))
        assertEquals(listOf("b", "a"), JugadoresWeb.top(lista, "goles").map { it.id })
        assertEquals(listOf("c", "a", "b"), JugadoresWeb.top(lista, "partidos").map { it.id })
        assertEquals(listOf("a"), JugadoresWeb.top(lista, "promedio").map { it.id })
        assertEquals(emptyList<Jugador>(), JugadoresWeb.top(lista, "mvp"))
    }

    @Test
    fun `lideres guardan solo a los que aparecen hasta 10 por categoria`() {
        val lista = (0 until 15).map { j("j$it", "J" + it.toString().padStart(2, '0'), goles = it + 1, partidos = 1) }
        val l = JugadoresWeb.lideresDesde(lista)
        assertEquals(10, l.listas["goles"]!!.size)
        assertEquals("j14", l.listas["goles"]!![0])
        assertEquals(15, l.jugadores.size)
    }

    @Test
    fun `fusionar entra quien supera al ultimo y se quitan los unificados`() {
        val lista = (0 until 12).map { j("j$it", "J" + it.toString().padStart(2, '0'), goles = it + 1) }
        val guardado = JugadoresWeb.lideresDesde(lista)
        val frescos = listOf(j("nuevo", "NUEVO", goles = 50), j("j11", "J11", goles = 13))
        val r = JugadoresWeb.fusionar(guardado, frescos, listOf("j10"))
        assertEquals(listOf("nuevo", "j11", "j9"), r.listas["goles"]!!.take(3))
        assertFalse("j10" in r.listas["goles"]!!)
        assertEquals(13, r.jugadores["j11"]!!.goles)
        val completa = lista.filter { it.id != "j10" && it.id != "j11" } + frescos
        assertTrue(JugadoresWeb.mismos(r, JugadoresWeb.lideresDesde(completa)))
    }

    @Test
    fun `mismos detecta cambios de cifras nombre y orden`() {
        val a = JugadoresWeb.lideresDesde(listOf(j("a", "A", goles = 2), j("b", "B", goles = 1)))
        assertTrue(JugadoresWeb.mismos(a, JugadoresWeb.lideresDesde(listOf(j("a", "A", goles = 2), j("b", "B", goles = 1)))))
        assertFalse(JugadoresWeb.mismos(a, JugadoresWeb.lideresDesde(listOf(j("a", "A", goles = 3), j("b", "B", goles = 1)))))
        assertFalse(JugadoresWeb.mismos(a, JugadoresWeb.lideresDesde(listOf(j("a", "AA", goles = 2), j("b", "B", goles = 1)))))
        assertFalse(JugadoresWeb.mismos(a, null))
    }

    @Test
    fun `lee resumen lideres de Firestore y vuelve igual`() {
        val l = JugadoresWeb.lideresDesde(listOf(j("a", "A", goles = 2, partidos = 6), j("b", "B", goles = 1)))
        val leido = JugadoresWeb.lideresDe(l.aMapa())
        assertTrue(JugadoresWeb.mismos(l, leido))
    }
}
