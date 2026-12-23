package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/patrocinadores.test.mjs (public/js/public-index/patrocinadores.js). Si cambias uno, cambia el otro. */
class PatrocinadoresTest {

    private val logo = "https://ejemplo.com/logo.png"

    @Test
    fun `solo direcciones http(s) completas, el logo exige https`() {
        assertTrue(Patrocinadores.urlValida(logo, soloHttps = true))
        assertFalse(Patrocinadores.urlValida("http://ejemplo.com/logo.png", soloHttps = true))
        assertTrue(Patrocinadores.urlValida("http://ejemplo.com"))
        assertFalse(Patrocinadores.urlValida("javascript:alert(1)"))
        assertFalse(Patrocinadores.urlValida("data:image/png;base64,AAAA"))
        assertFalse(Patrocinadores.urlValida("https://sin-punto"))
        assertFalse(Patrocinadores.urlValida("https://con espacio.com/x"))
        assertFalse(Patrocinadores.urlValida("https://a.com/" + "x".repeat(500)))
        assertFalse(Patrocinadores.urlValida(""))
    }

    @Test
    fun `la lista de Firestore se limpia, sin rotos, sin repetidos y con maximo`() {
        val l = Patrocinadores.de(
            mapOf(
                "lista" to listOf(
                    mapOf("id" to "a", "nombre" to " Refaccionaria Pérez ", "imagenUrl" to logo, "enlace" to "https://perez.mx", "descripcion" to " Todo para tu auto ", "activo" to true),
                    mapOf("id" to "a", "nombre" to "Repetido", "imagenUrl" to logo),
                    mapOf("id" to "b", "nombre" to "Sin logo seguro", "imagenUrl" to "http://x.com/l.png"),
                    mapOf("id" to "c", "nombre" to "", "imagenUrl" to logo),
                    mapOf("id" to "d", "nombre" to "Tacos Don Beto", "imagenUrl" to logo, "enlace" to "javascript:alert(1)", "activo" to false),
                    null,
                    mapOf("nombre" to "Sin id", "imagenUrl" to logo),
                ),
            ),
        )
        assertEquals(
            listOf(
                Patrocinador("a", "Refaccionaria Pérez", logo, "https://perez.mx", true, "Todo para tu auto"),
                Patrocinador("d", "Tacos Don Beto", logo, "", false),
            ),
            l,
        )
        assertEquals(listOf("a"), Patrocinadores.activos(l).map { it.id })
        assertEquals(emptyList<Patrocinador>(), Patrocinadores.de(null))
        assertEquals(emptyList<Patrocinador>(), Patrocinadores.de(mapOf("lista" to "x")))
        val muchos = (0 until 25).map { mapOf("id" to "p$it", "nombre" to "P$it", "imagenUrl" to logo) }
        assertEquals(Patrocinadores.MAX, Patrocinadores.de(mapOf("lista" to muchos)).size)
    }

    @Test
    fun `errores al guardar`() {
        assertEquals("Escribe el nombre del patrocinador.", Patrocinadores.error(Patrocinador(nombre = "  ", imagenUrl = logo), emptyList()))
        assertEquals("El nombre es muy largo (máximo 60 letras).", Patrocinadores.error(Patrocinador(nombre = "x".repeat(61), imagenUrl = logo), emptyList()))
        assertEquals("Pega la dirección del logo; debe empezar con https://", Patrocinadores.error(Patrocinador(nombre = "Pérez", imagenUrl = "logo.png"), emptyList()))
        assertEquals(
            "El enlace debe empezar con https:// (o déjalo vacío).",
            Patrocinadores.error(Patrocinador(nombre = "Pérez", imagenUrl = logo, enlace = "perez.mx"), emptyList()),
        )
        assertNull(Patrocinadores.error(Patrocinador(nombre = "Pérez", imagenUrl = logo, enlace = ""), emptyList()))
        assertEquals(
            "La descripción es muy larga (máximo 90 letras).",
            Patrocinadores.error(Patrocinador(nombre = "Pérez", imagenUrl = logo, descripcion = "x".repeat(91)), emptyList()),
        )
        assertNull(Patrocinadores.error(Patrocinador(nombre = "Pérez", imagenUrl = logo, descripcion = "x".repeat(90)), emptyList()))
        val llena = (0 until Patrocinadores.MAX).map { Patrocinador("p$it", "P", logo) }
        assertEquals("Caben hasta 20 patrocinadores.", Patrocinadores.error(Patrocinador(nombre = "Pérez", imagenUrl = logo), llena))
        // Editar uno existente sí se puede con la lista llena
        assertNull(Patrocinadores.error(Patrocinador("p1", "Pérez", logo), llena))
    }

    @Test
    fun `agregar, editar y mover`() {
        var l = Patrocinadores.con(emptyList(), Patrocinador(nombre = " A ", imagenUrl = "$logo ", enlace = ""), "id1")
        l = Patrocinadores.con(l, Patrocinador(nombre = "B", imagenUrl = logo, activo = false), "id2")
        assertEquals(listOf(Patrocinador("id1", "A", logo, "", true), Patrocinador("id2", "B", logo, "", false)), l)
        l = Patrocinadores.con(l, Patrocinador("id1", "A2", logo, "https://a.mx", descripcion = " 2x1 los martes "), "no-se-usa")
        assertEquals(Patrocinador("id1", "A2", logo, "https://a.mx", true, "2x1 los martes"), l[0])
        assertEquals(listOf("id2", "id1"), Patrocinadores.mover(l, "id2", -1).map { it.id })
        assertEquals(listOf("id1", "id2"), Patrocinadores.mover(l, "id1", -1).map { it.id })
        assertEquals(listOf("id1", "id2"), Patrocinadores.mover(l, "id2", 1).map { it.id })
        assertEquals(listOf("id1", "id2"), Patrocinadores.mover(l, "x", 1).map { it.id })
    }
}
