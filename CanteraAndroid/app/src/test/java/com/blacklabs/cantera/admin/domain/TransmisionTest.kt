package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.domain.Transmision.Calidad
import com.blacklabs.cantera.admin.domain.Transmision.Destino
import com.blacklabs.cantera.admin.domain.Transmision.Estado
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TransmisionTest {

    @Test
    fun `la url junta el servidor de cada red con la clave`() {
        assertEquals("rtmps://live-api-s.facebook.com:443/rtmp/FB-123", Transmision.url(Destino.Facebook, "", " FB-123 "))
        assertEquals("rtmp://a.rtmp.youtube.com/live2/abcd-efgh", Transmision.url(Destino.YouTube, "ignorado", "abcd-efgh"))
        assertEquals("rtmp://mi.servidor/app/clave", Transmision.url(Destino.Otro, "rtmp://mi.servidor/app", "clave"))
        assertEquals("rtmp://mi.servidor/app/clave", Transmision.url(Destino.Otro, "rtmp://mi.servidor/app/", "clave"))
        // En «Otro» la clave puede ir ya en la dirección
        assertEquals("rtmp://mi.servidor/app/clave", Transmision.url(Destino.Otro, " rtmp://mi.servidor/app/clave ", ""))
    }

    @Test
    fun `la configuracion pide la clave en facebook y youtube y marca el campo`() {
        assertEquals(Transmision.CAMPO_CLAVE, Transmision.errorConfig(Destino.Facebook, "", " ")?.campo)
        assertEquals("Pega la clave de transmisión de YouTube", Transmision.errorConfig(Destino.YouTube, "", "")?.mensaje)
        assertEquals(Transmision.CAMPO_CLAVE, Transmision.errorConfig(Destino.Facebook, "", "FB 123")?.campo)
        assertEquals(
            "Pega solo la clave, no la dirección del servidor",
            Transmision.errorConfig(Destino.Facebook, "", "rtmps://live-api-s.facebook.com:443/rtmp/FB-1")?.mensaje,
        )
        assertNull(Transmision.errorConfig(Destino.Facebook, "", "FB-123456?s_bl=1&a=xyz"))
    }

    @Test
    fun `en otro servidor revisa la direccion y la clave es opcional`() {
        assertEquals(Transmision.CAMPO_SERVIDOR, Transmision.errorConfig(Destino.Otro, "", "x")?.campo)
        assertEquals(Transmision.CAMPO_SERVIDOR, Transmision.errorConfig(Destino.Otro, "http://servidor/app", "")?.campo)
        assertEquals(Transmision.CAMPO_SERVIDOR, Transmision.errorConfig(Destino.Otro, "rtmp:///app", "")?.campo)
        assertNull(Transmision.errorConfig(Destino.Otro, "RTMPS://servidor:443/app", ""))
    }

    @Test
    fun `cada destino tiene pasos para sacar la clave`() {
        Destino.entries.forEach { assertTrue("Faltan pasos de ${it.etiqueta}", Transmision.pasosClave(it).size >= 2) }
        assertTrue(Transmision.pasosClave(Destino.Facebook).any { "facebook.com/live/producer" in it })
        assertTrue(Transmision.pasosClave(Destino.YouTube).any { "studio.youtube.com" in it })
    }

    private fun partido(key: String, visitor: String? = "Pumas", status: String? = null) =
        com.blacklabs.cantera.admin.data.PartidoSemana(key, "Tigres", visitor, "t1", "Liga", status)

    @Test
    fun `partidos del dia con rival y sin finalizar, por hora`() {
        val lista = listOf(
            partido("Lunes-20:00"),
            partido("Lunes-18:00"),
            partido("Lunes-19:00", status = "finalizado"),
            partido("Lunes-21:00", visitor = null),
            partido("Martes-18:00"),
        )
        assertEquals(listOf("Lunes-18:00", "Lunes-20:00"), Transmision.partidosDelDia(lista, "Lunes").map { it.key })
        assertTrue(Transmision.partidosDelDia(lista, "Jueves").isEmpty())
        // De un torneo corto, solo cuando ya se sabe quién juega
        val semi = partido("Domingo-08:00").copy(corto = "S1", porDefinir = true)
        assertTrue(Transmision.partidosDelDia(listOf(semi), "Domingo").isEmpty())
        assertEquals(1, Transmision.partidosDelDia(listOf(semi.copy(porDefinir = false)), "Domingo").size)
    }

    @Test
    fun `el dia inicial es hoy o el siguiente con partidos`() {
        val dias = listOf("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado")
        val lista = listOf(partido("Martes-18:00"), partido("Jueves-18:00"), partido("Miércoles-18:00", status = "finalizado"))
        assertEquals("Martes", Transmision.diaInicial(lista, "Martes", dias))
        assertEquals("Jueves", Transmision.diaInicial(lista, "Miércoles", dias))
        // Pasado el último, da la vuelta a la semana
        assertEquals("Martes", Transmision.diaInicial(lista, "Viernes", dias))
        assertEquals("Lunes", Transmision.diaInicial(emptyList(), "Lunes", dias))
    }

    @Test
    fun `el marcador sigue al partido elegido`() {
        // La cancha lleva en vivo el partido elegido: sus goles
        assertEquals("2-1", Transmision.marcadorDe("Lunes-18:00", "Tigres", "Pumas", "Lunes-18:00", 2, 1).goles)
        // En vivo va otro partido o nada todavía: 0-0 con los nombres del elegido
        val otro = Transmision.marcadorDe("Lunes-18:00", "Tigres", "Pumas", "Lunes-17:00", 4, 4)
        assertEquals("0-0", otro.goles)
        assertEquals("TIG", otro.abrevLocal)
        assertEquals("0-0", Transmision.marcadorDe("Lunes-18:00", "Tigres", "Pumas", null, 0, 0).goles)
        // Las faltas solo cuentan si es el partido en vivo
        val conFaltas = Transmision.marcadorDe("Lunes-18:00", "Tigres", "Pumas", "Lunes-18:00", 1, 0, 3, 1)
        assertEquals(3, conFaltas.faltasLocal)
        assertEquals(1, conFaltas.faltasVisitor)
        assertEquals(0, Transmision.marcadorDe("Lunes-18:00", "Tigres", "Pumas", "Lunes-17:00", 1, 0, 3, 1).faltasLocal)
        assertEquals("1 falta", Transmision.faltas(1))
        assertEquals("4 faltas", Transmision.faltas(4))
    }

    @Test
    fun `los anuncios salen por turnos cada intervalo`() {
        // Cada 5 min, 3 patrocinadores, 10 s cada uno
        assertNull(Transmision.anuncioEnTurno(0, 5, 3))
        assertNull(Transmision.anuncioEnTurno(299, 5, 3)) // el primero no sale al empezar
        assertEquals(0, Transmision.anuncioEnTurno(300, 5, 3))
        assertEquals(0, Transmision.anuncioEnTurno(309, 5, 3))
        assertNull(Transmision.anuncioEnTurno(310, 5, 3))
        assertEquals(1, Transmision.anuncioEnTurno(600, 5, 3))
        assertEquals(2, Transmision.anuncioEnTurno(905, 5, 3))
        assertEquals(0, Transmision.anuncioEnTurno(1200, 5, 3)) // vuelta a empezar
        // Apagados o sin patrocinadores: nunca
        assertNull(Transmision.anuncioEnTurno(300, 0, 3))
        assertNull(Transmision.anuncioEnTurno(300, 5, 0))
        assertEquals("Apagados", Transmision.etiquetaIntervalo(0))
        assertEquals("5 min", Transmision.etiquetaIntervalo(5))
    }

    @Test
    fun `posiciones pegadas a la derecha y abajo`() {
        assertEquals(87f, Transmision.posicionDerecha(10f), 0.001f)
        assertEquals(75f, Transmision.posicionAbajo(20f), 0.001f)
        assertEquals(0f, Transmision.posicionDerecha(120f), 0f)
    }

    @Test
    fun `el tutorial abre la pagina de cada red y sale solo sin clave`() {
        assertEquals("https://www.facebook.com/live/producer", Transmision.enlaceClave(Destino.Facebook))
        assertEquals("https://studio.youtube.com", Transmision.enlaceClave(Destino.YouTube))
        assertNull(Transmision.enlaceClave(Destino.Otro))
        assertTrue(Transmision.mostrarTutorial(Destino.Facebook, "", " "))
        assertFalse(Transmision.mostrarTutorial(Destino.Facebook, "", "FB-1"))
        assertTrue(Transmision.mostrarTutorial(Destino.Otro, "", "x"))
        assertFalse(Transmision.mostrarTutorial(Destino.Otro, "rtmp://s/app", ""))
    }

    @Test
    fun `la clave se muestra oculta`() {
        assertEquals("FB-1…9xQ", Transmision.claveOculta("FB-1234567899xQ"))
        assertEquals("•••", Transmision.claveOculta("abc"))
        assertEquals("", Transmision.claveOculta(""))
    }

    @Test
    fun `abreviatura de tres letras sin acentos`() {
        assertEquals("OCO", Transmision.abreviatura("Ocotal"))
        assertEquals("EST", Transmision.abreviatura("Estelí"))
        assertEquals("RMA", Transmision.abreviatura("Real Madrid"))
        assertEquals("AMS", Transmision.abreviatura("Atlético Mineros San Juan"))
        // Sin palabras vacías: «Club de Leones» cuenta solo «Leones»
        assertEquals("LEO", Transmision.abreviatura("Club de Leones"))
        assertEquals("ÑAN", Transmision.abreviatura("ñandúes"))
        assertEquals("FCC", Transmision.abreviatura("FC")) // solo palabras vacías: se usan igual y se rellena
        assertEquals("BAR", Transmision.abreviatura("Barça!"))
        assertEquals("???", Transmision.abreviatura("  "))
        assertEquals("AAA", Transmision.abreviatura("A"))
        assertEquals("1AM", Transmision.abreviatura("Los 11 Amigos"))
    }

    @Test
    fun `marcador con abreviaturas y texto para TalkBack`() {
        val m = Transmision.Marcador("Ocotal", "Estelí", 2, 1)
        assertEquals("OCO", m.abrevLocal)
        assertEquals("EST", m.abrevVisitor)
        assertEquals("2-1", m.goles)
        assertEquals("Ocotal 2, Estelí 1. Faltas: 0 faltas Ocotal, 0 faltas Estelí", m.texto)
    }

    @Test
    fun `escala del marcador conserva la proporcion del dibujo`() {
        // Dibujo 600×100 (6:1) en video 1280×720: 30 % del ancho → 384 px → 64 px de alto = 8.89 % del alto
        val (ancho, alto) = Transmision.escalaMarcador(600, 100, 1280, 720)
        assertEquals(30f, ancho, 0.001f)
        assertEquals(64f / 720f * 100f, alto, 0.01f)
        val (a2, b2) = Transmision.escalaMarcador(600, 100, 1920, 1080, fraccionAncho = 0.5f)
        assertEquals(50f, a2, 0.001f)
        assertEquals(160f / 1080f * 100f, b2, 0.01f)
    }

    @Test
    fun `nivel del microfono de 0 a 1 y barras del medidor`() {
        assertEquals(0f, Transmision.nivelMicrofono(0f), 0f)
        assertEquals(0f, Transmision.nivelMicrofono(-3f), 0f)
        assertEquals(0f, Transmision.nivelMicrofono(Float.NaN), 0f)
        assertEquals(0.5f, Transmision.nivelMicrofono(25f), 0.0001f)
        assertEquals(1f, Transmision.nivelMicrofono(100f), 0f)
        assertEquals(1f, Transmision.nivelMicrofono(400f), 0f)
        assertEquals(0, Transmision.barrasEncendidas(0f))
        assertEquals(5, Transmision.barrasEncendidas(0.5f))
        assertEquals(3, Transmision.barrasEncendidas(0.3f))
        assertEquals(10, Transmision.barrasEncendidas(1.5f))
        assertEquals(4, Transmision.barrasEncendidas(0.5f, total = 8))
    }

    @Test
    fun `duracion y velocidad`() {
        assertEquals("00:00", Transmision.duracion(-5))
        assertEquals("04:09", Transmision.duracion(249))
        assertEquals("1:04:09", Transmision.duracion(3849))
        assertEquals("—", Transmision.velocidad(0))
        assertEquals("850 kbps", Transmision.velocidad(850_400))
        assertEquals("2.4 Mbps", Transmision.velocidad(2_430_000))
    }

    @Test
    fun `avisa subida lenta con menos de la mitad del bitrate`() {
        assertFalse(Transmision.subidaLenta(0, Calidad.Media)) // aún no hay medición
        assertTrue(Transmision.subidaLenta(1_000_000, Calidad.Media))
        assertFalse(Transmision.subidaLenta(1_300_000, Calidad.Media))
        assertTrue(Transmision.subidaLenta(2_000_000, Calidad.Alta))
    }

    @Test
    fun `foco de la senal segun lo que se envia`() {
        assertNull(Transmision.senal(Estado.Lista, 0, Calidad.Media))
        assertNull(Transmision.senal(Estado.Conectando, 0, Calidad.Media))
        assertEquals(Transmision.Senal.Cortada, Transmision.senal(Estado.Reconectando, 2_500_000, Calidad.Media))
        assertEquals(Transmision.Senal.Buena, Transmision.senal(Estado.EnVivo, 0, Calidad.Media)) // aún no hay medición
        assertEquals(Transmision.Senal.Buena, Transmision.senal(Estado.EnVivo, 2_000_000, Calidad.Media))
        assertEquals(Transmision.Senal.Regular, Transmision.senal(Estado.EnVivo, 1_500_000, Calidad.Media))
        assertEquals(Transmision.Senal.Debil, Transmision.senal(Estado.EnVivo, 1_000_000, Calidad.Media))
        assertEquals(Transmision.Senal.Debil, Transmision.senal(Estado.EnVivo, 2_000_000, Calidad.Alta))
    }

    @Test
    fun `nombre de la copia del video`() {
        val fecha = java.time.LocalDateTime.of(2026, 12, 22, 18, 5)
        assertEquals("Cantera 2026-12-22 18-05 AMA vs FER.mp4", Transmision.nombreCopia(fecha, "Amaya", "Ferro FC"))
        assertEquals("Cantera 2026-12-22 18-05.mp4", Transmision.nombreCopia(fecha, null, null))
    }

    @Test
    fun `mensajes de fallo en espanol`() {
        assertTrue(Transmision.mensajeFallo("Error configure stream, auth error").startsWith("El servidor rechazó la clave"))
        assertEquals("La dirección del servidor no es válida.", Transmision.mensajeFallo("Endpoint malformed, should be: rtmp://ip:port/appname/streamname"))
        assertEquals("El servidor no respondió a tiempo. Revisa el internet.", Transmision.mensajeFallo("SocketTimeoutException: timeout"))
        assertEquals("Sin internet: no se encontró el servidor.", Transmision.mensajeFallo("java.net.UnknownHostException: Unable to resolve host"))
        assertEquals("Se cortó la conexión con el servidor.", Transmision.mensajeFallo("Error send packet, Broken pipe"))
        assertEquals("No se pudo transmitir. Revisa el internet y la clave.", Transmision.mensajeFallo(null))
    }

    @Test
    fun `texto del estado`() {
        assertEquals("Lista para transmitir", Transmision.textoEstado(Estado.Lista, 0))
        assertEquals("En vivo · 01:05", Transmision.textoEstado(Estado.EnVivo, 65))
        assertEquals("Se cortó la señal · reconectando…", Transmision.textoEstado(Estado.Reconectando, 65))
    }
}
