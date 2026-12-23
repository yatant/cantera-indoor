package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.domain.VersionApp.Estado
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/version-app.test.mjs (public/js/admin/cuenta/version-app.js). Si cambias uno, cambia el otro. */
class VersionAppTest {
    private val url = "https://ejemplo.com/app.apk"

    @Test
    fun `avisa si hay nueva y bloquea por debajo de la minima`() {
        val v = VersionApp(ultima = 5, minima = 3)
        assertEquals(Estado.Obligatoria, v.estado(2))
        assertEquals(Estado.HayNueva, v.estado(3))
        assertEquals(Estado.HayNueva, v.estado(4))
        assertEquals(Estado.AlDia, v.estado(5))
        assertEquals(Estado.AlDia, v.estado(6))
        assertEquals(Estado.AlDia, VersionApp().estado(1))
    }

    @Test
    fun `lo mal guardado no bloquea a nadie`() {
        assertEquals(VersionApp(5, 3, "1.4.0", url), VersionApp.de(mapOf("ultima" to 5L, "minima" to 3L, "nombre" to "1.4.0", "enlace" to url)))
        assertEquals(VersionApp(), VersionApp.de(null))
        assertEquals(VersionApp(), VersionApp.de(mapOf("ultima" to "5", "minima" to 3L)))
        assertEquals(VersionApp(), VersionApp.de(mapOf("ultima" to 3L, "minima" to 5L)))
        assertEquals("", VersionApp.de(mapOf("ultima" to 5L, "minima" to 0L, "enlace" to "http://ejemplo.com")).enlace)
    }

    @Test
    fun `errores del formulario`() {
        assertNull(VersionApp.error("3", "1.2.0", ""))
        assertNull(VersionApp.error(" 3 ", " 1.2 ", url))
        for (n in listOf("", "0", "-1", "1.5", "abc", "9999999999")) assertTrue(n, VersionApp.error(n, "1.2.0", "")!!.contains("número de versión"))
        for (n in listOf("", "3", "v1.2")) assertEquals("Escribe la versión como 1.2.0.", VersionApp.error("3", n, ""))
        assertEquals("El enlace debe empezar con https://", VersionApp.error("3", "1.2.0", "http://ejemplo.com"))
        assertTrue(VersionApp.error("3", "1.2.0", url + "a".repeat(500))!!.contains("a lo más 500"))
    }

    @Test
    fun `la minima al publicar`() {
        assertEquals(5, VersionApp.minimaAlGuardar(3, 5, true))
        assertEquals("se queda la de antes", 3, VersionApp.minimaAlGuardar(3, 5, false))
        assertEquals("quita la obligación", 0, VersionApp.minimaAlGuardar(5, 5, false))
        assertEquals("corrige un número de más", 0, VersionApp.minimaAlGuardar(30, 5, false))
        assertTrue(VersionApp(5, 5).obligatoria)
        assertTrue(!VersionApp(5, 3).obligatoria)
        assertTrue(!VersionApp().obligatoria)
    }
}
