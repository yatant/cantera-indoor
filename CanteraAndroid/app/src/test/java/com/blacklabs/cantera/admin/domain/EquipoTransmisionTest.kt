package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.domain.EquipoTransmision.Microfono
import com.blacklabs.cantera.admin.domain.EquipoTransmision.TipoMicrofono
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EquipoTransmisionTest {

    @Test
    fun `el zoom no se sale de lo que deja la camara`() {
        assertEquals(2f, EquipoTransmision.zoom(1f, 2f, 1f, 8f), 0.001f)
        assertEquals(8f, EquipoTransmision.zoom(6f, 2f, 1f, 8f), 0.001f)
        assertEquals(1f, EquipoTransmision.zoom(1.2f, 0.5f, 1f, 8f), 0.001f)
        // Cámara sin zoom: se queda en el mínimo
        assertEquals(1f, EquipoTransmision.zoom(1f, 3f, 1f, 1f), 0.001f)
        assertEquals("2.5×", EquipoTransmision.textoZoom(2.5f))
        assertFalse(EquipoTransmision.conZoom(1.02f, 1f))
        assertTrue(EquipoTransmision.conZoom(1.3f, 1f))
    }

    @Test
    fun `el microfono del telefono va primero y una sola vez`() {
        val lista = EquipoTransmision.ordenarMicrofonos(
            listOf(
                Microfono(9, TipoMicrofono.Bluetooth, "Bluetooth · Buds"),
                Microfono(1, TipoMicrofono.Telefono, "x"),
                Microfono(2, TipoMicrofono.Telefono, "y"),
                Microfono(5, TipoMicrofono.Cable, "De cable"),
                Microfono(6, TipoMicrofono.Cable, "De cable"),
            ),
        )
        assertEquals(listOf(1, 5, 9), lista.map { it.id })
        assertEquals("Micrófono del teléfono", lista.first().nombre)
        // Sin ninguno: igual se ofrece el del teléfono
        assertEquals(listOf<Int?>(null), EquipoTransmision.ordenarMicrofonos(emptyList()).map { it.id })
        assertEquals("Bluetooth · Buds", EquipoTransmision.nombreMicrofono(TipoMicrofono.Bluetooth, " Buds "))
        assertEquals("Micrófono del teléfono", EquipoTransmision.nombreMicrofono(TipoMicrofono.Telefono, "POCO"))
    }

    @Test
    fun `avisa primero lo urgente del telefono`() {
        assertNull(EquipoTransmision.avisoTelefono(80, cargando = false, temperatura = 35.0))
        assertNull(EquipoTransmision.avisoTelefono(5, cargando = true, temperatura = 30.0))
        val baja = EquipoTransmision.avisoTelefono(18, cargando = false, temperatura = 30.0)!!
        assertFalse(baja.urgente)
        assertEquals("Batería baja (18 %): conecta el cargador.", baja.texto)
        assertTrue(EquipoTransmision.avisoTelefono(8, cargando = false, temperatura = 43.0)!!.urgente)
        val calor = EquipoTransmision.avisoTelefono(50, cargando = false, temperatura = 47.3)!!
        assertTrue(calor.urgente)
        assertTrue(calor.texto.contains("47 °C"))
        assertTrue(calor.calor)
        assertFalse(baja.calor)
        assertFalse(EquipoTransmision.avisoTelefono(null, cargando = false, temperatura = 43.0)!!.urgente)
    }

    @Test
    fun `el brillo baja solo al aire y sin tocar`() {
        assertTrue(EquipoTransmision.bajarBrillo(ahorro = true, alAire = true, segundosSinTocar = 25))
        assertFalse(EquipoTransmision.bajarBrillo(ahorro = true, alAire = true, segundosSinTocar = 5))
        assertFalse(EquipoTransmision.bajarBrillo(ahorro = true, alAire = false, segundosSinTocar = 60))
        assertFalse(EquipoTransmision.bajarBrillo(ahorro = false, alAire = true, segundosSinTocar = 60))
    }

    @Test
    fun `dos destinos gastan el doble`() {
        val uno = EquipoTransmision.gastoPorHoraGb(Transmision.Calidad.Media, 1)
        assertEquals(1.18, uno, 0.01)
        assertEquals(uno * 2, EquipoTransmision.gastoPorHoraGb(Transmision.Calidad.Media, 2), 0.0001)
        val aviso = EquipoTransmision.avisoDosDestinos(Transmision.Calidad.Media)
        assertTrue(aviso.contains("doble de internet"))
        assertTrue(aviso.contains("2.4 GB por hora en 720p"))
        assertTrue(aviso.contains("8 Mbps"))
    }

    @Test
    fun `el segundo destino se revisa con sus campos y no repite el primero`() {
        val fb = Transmision.url(Transmision.Destino.Facebook, "", "FB-123")
        assertNull(EquipoTransmision.errorSegundo(fb, Transmision.Destino.YouTube, "", "yt-abc"))
        val vacia = EquipoTransmision.errorSegundo(fb, Transmision.Destino.YouTube, "", "")
        assertEquals(EquipoTransmision.CAMPO_CLAVE_2, vacia?.campo)
        val mismo = EquipoTransmision.errorSegundo(fb, Transmision.Destino.Facebook, "", "FB-123")
        assertEquals(EquipoTransmision.CAMPO_CLAVE_2, mismo?.campo)
        assertNotNull(EquipoTransmision.errorSegundo(fb, Transmision.Destino.Otro, "http://x", ""))
        assertEquals(
            EquipoTransmision.CAMPO_SERVIDOR_2,
            EquipoTransmision.errorSegundo(fb, Transmision.Destino.Otro, "http://x", "")?.campo,
        )
    }
}
