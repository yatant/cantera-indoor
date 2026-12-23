package com.blacklabs.cantera.admin.data

import com.blacklabs.cantera.admin.domain.Transmision.Destino
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Mismos casos que scripts/claves-transmision.test.mjs (public/js/admin/comun/claves-transmision.js). Si cambias uno, cambia el otro. */
class ClavesTransmisionTest {

    private val fb = ClaveGuardada("a", "Página de La Cantera", Destino.Facebook, "", "FB-1234567890xyz")

    @Test
    fun `la lista de Firestore se limpia - sin rotas, sin repetidas y con máximo`() {
        val l = ClavesTransmision.de(
            mapOf(
                "lista" to listOf(
                    mapOf("id" to "a", "descripcion" to " Página de La Cantera ", "destino" to "Facebook", "servidor" to "rtmp://x", "clave" to " FB-1234567890xyz "),
                    mapOf("id" to "a", "descripcion" to "Repetida", "destino" to "Facebook", "clave" to "FB-2"),
                    mapOf("id" to "b", "descripcion" to "", "destino" to "YouTube", "clave" to "yt"),
                    mapOf("id" to "c", "descripcion" to "Sin destino", "destino" to "Twitch", "clave" to "x"),
                    mapOf("id" to "d", "descripcion" to "Sin clave", "destino" to "YouTube", "clave" to ""),
                    mapOf("id" to "e", "descripcion" to "Servidor propio", "destino" to "Otro", "servidor" to "rtmp://mi.servidor/live", "clave" to ""),
                    "basura",
                ),
            ),
        )
        assertEquals(listOf("a", "e"), l.map { it.id })
        assertEquals(fb, l[0]) // sin espacios y sin servidor (no es «Otro»)
        assertEquals("rtmp://mi.servidor/live", l[1].servidor)
        assertEquals(20, ClavesTransmision.de(mapOf("lista" to (1..25).map { mapOf("id" to "c$it", "descripcion" to "C$it", "destino" to "YouTube", "clave" to "k$it") })).size)
        assertEquals(emptyList<ClaveGuardada>(), ClavesTransmision.de(null))
    }

    @Test
    fun `errores al guardar, cada uno con su campo`() {
        val lista = listOf(fb)
        fun campo(c: ClaveGuardada, l: List<ClaveGuardada> = lista) = ClavesTransmision.error(c, l)?.campo
        assertEquals("descripcion", campo(fb.copy(id = "", descripcion = "  ")))
        assertEquals("descripcion", campo(fb.copy(id = "", descripcion = "página de la cantera ")))
        assertNull(campo(fb)) // la misma, al editarla, no choca consigo
        assertEquals("clave", campo(fb.copy(id = "", descripcion = "Otra", clave = "")))
        assertEquals("clave", campo(fb.copy(id = "", descripcion = "Otra", clave = "con espacio")))
        assertEquals("servidor", campo(fb.copy(id = "", descripcion = "Otra", destino = Destino.Otro, servidor = "http://x")))
        assertNull(campo(fb.copy(id = "", descripcion = "Otra", destino = Destino.Otro, servidor = "rtmp://x.com/live", clave = "")))
        val llena = (1..20).map { fb.copy(id = "c$it", descripcion = "C$it") }
        assertEquals("descripcion", campo(fb.copy(id = "", descripcion = "Nueva"), llena))
    }

    @Test
    fun `agregar limpia y reemplazar conserva el lugar`() {
        val nueva = ClavesTransmision.con(listOf(fb), ClaveGuardada("", " Canal ", Destino.YouTube, "rtmp://no", " yt-1 "), "n1")
        assertEquals(ClaveGuardada("n1", "Canal", Destino.YouTube, "", "yt-1"), nueva[1])
        val cambiada = ClavesTransmision.con(nueva, fb.copy(clave = "FB-nueva"), "x")
        assertEquals(listOf("a", "n1"), cambiada.map { it.id })
        assertEquals("FB-nueva", cambiada[0].clave)
        assertEquals("Facebook · FB-1…xyz", ClavesTransmision.resumen(fb))
    }

    @Test
    fun `la clave elegida se pone al día y si la borraron queda sin clave`() {
        val elegida = ConfigTransmision(destino = Destino.YouTube, clave = "vieja", claveId = "a", narrador = "Pedro")
        assertEquals(ConfigTransmision(destino = Destino.Facebook, clave = "FB-1234567890xyz", claveId = "a", narrador = "Pedro"), ClavesTransmision.aplicar(elegida, listOf(fb)))
        assertEquals(elegida.copy(claveId = "", clave = ""), ClavesTransmision.aplicar(elegida, emptyList()))
        val aMano = ConfigTransmision(clave = "mia")
        assertEquals(aMano, ClavesTransmision.aplicar(aMano, listOf(fb)))
    }
}
