package com.blacklabs.cantera.admin.ui.caja

import android.app.Application
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.blacklabs.cantera.admin.data.CorteCaja
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.Turno
import com.blacklabs.cantera.admin.data.VentaGuardada
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.ui.theme.CanteraTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/**
 * Pruebas de UI de lo que mueve dinero en la caja: cobrar (cambio, pago insuficiente, método) y el
 * corte (contar sin ver lo esperado, diferencia y lo que se guarda al cerrar).
 * Corren en la JVM con Robolectric; `Application` simple para no arrancar Firebase.
 */
@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35])
class CajaUiTest {

    @get:Rule val compose = createComposeRule()

    // ---------- Cobrar ----------

    private var cobro: Pair<MetodoPago, Long?>? = null

    private fun abrirCobro(totalCent: Long) {
        compose.setContent {
            CanteraTheme(darkTheme = false) {
                CobrarDialog(totalCent = totalCent, cobrando = false, onCobrar = { m, p -> cobro = m to p }, onDismiss = {})
            }
        }
    }

    // El botón dice el importe (antes «Confirmar»): «Cobrar $45.00», igual que el panel web
    private val botonCobrar = "Cobrar ${dinero(4_500)}"

    private fun campo(etiqueta: String) = compose.onNode(hasSetTextAction() and hasText(etiqueta))

    @Test
    fun `en efectivo calcula el cambio y registra con cuanto pago`() {
        abrirCobro(4_500)
        campo("Pagó con").performTextInput("100")
        compose.onNodeWithText(dinero(5_500)).assertIsDisplayed()
        compose.onNodeWithText(botonCobrar).performClick()
        assertEquals(MetodoPago.Efectivo to 10_000L, cobro)
    }

    @Test
    fun `sin escribir nada se toma como pago exacto`() {
        abrirCobro(4_500)
        compose.onNodeWithText(botonCobrar).performClick()
        assertEquals(MetodoPago.Efectivo to 4_500L, cobro)
    }

    @Test
    fun `si paga de menos avisa cuanto falta y no deja confirmar`() {
        abrirCobro(4_500)
        campo("Pagó con").performTextInput("40")
        compose.onNodeWithText("FALTA").assertIsDisplayed()
        compose.onNodeWithText(dinero(500)).assertIsDisplayed()
        compose.onNodeWithText(botonCobrar).assertIsNotEnabled().performClick()
        assertNull(cobro)
    }

    @Test
    fun `un billete sugerido llena el pago`() {
        abrirCobro(4_500)
        // El diálogo se desplaza en pantallas bajas: se llega al billete y se regresa al cambio
        compose.onNodeWithText(dinero(5_000)).performScrollTo().performClick()
        compose.onNodeWithText(dinero(500)).performScrollTo().assertIsDisplayed() // cambio
        compose.onNodeWithText(botonCobrar).performClick()
        assertEquals(MetodoPago.Efectivo to 5_000L, cobro)
    }

    @Test
    fun `con tarjeta no pide efectivo`() {
        abrirCobro(4_500)
        compose.onNodeWithText("Tarjeta").performClick()
        compose.onNode(hasText("Pagó con")).assertDoesNotExist()
        compose.onNodeWithText(botonCobrar).performClick()
        assertEquals(MetodoPago.Tarjeta to null, cobro)
    }

    // ---------- Corte de caja ----------

    private fun venta(totalCent: Long, metodo: String, estado: String = "ok") = VentaGuardada(
        id = "v$totalCent$metodo", items = emptyList(), metodoValue = metodo, cajeroId = "caja", cajeroNombre = "Caja",
        dia = "2026-11-06", mes = "2026-11", hora = 13, diaSemana = 5, totalCent = totalCent, costoCent = 0,
        unidades = 1, estado = estado, horaTexto = "13:00", turnoId = "t1",
    )

    private val turno = Turno(
        id = "t1", cajeroId = "caja", cajeroNombre = "Caja", fondoCent = 50_000, abierto = true,
        apertura = null, aperturaLocal = "2026-11-06T14:05:00",
    )

    /** Fondo $500 + $65.50 en efectivo = debe haber $565.50 (la tarjeta y la cancelada no cuentan). */
    private val corte = CorteCaja.calcular(
        fondoCent = 50_000,
        ventas = listOf(venta(4_000, "efectivo"), venta(2_550, "efectivo"), venta(10_000, "tarjeta"), venta(9_900, "efectivo", "cancelada")),
    )

    private data class Cierre(val contadoCent: Long, val conteo: Map<Long, Long>, val nota: String)
    private var cierre: Cierre? = null
    private var preparado = 0

    private fun abrirCorte(state: CajaUiState = CajaUiState(cargando = false, cargandoTurno = false, turno = turno, corte = corte)) {
        compose.setContent {
            CanteraTheme(darkTheme = false) {
                CorteDialog(
                    state = state,
                    onPreparar = { preparado++ },
                    onCerrar = { c, piezas, nota -> cierre = Cierre(c, piezas, nota) },
                    onDismiss = {},
                )
            }
        }
    }

    @Test
    fun `al contar no se ve lo que deberia haber`() {
        abrirCorte()
        assertEquals("al abrir el corte se leen las ventas del turno", 1, preparado)
        compose.onNodeWithText("Corte de caja").assertIsDisplayed()
        compose.onNodeWithText("= Debe haber").assertDoesNotExist()
        compose.onNodeWithText(dinero(56_550)).assertDoesNotExist()
    }

    @Test
    fun `si el total contado coincide la caja cuadra y se cierra con ese total`() {
        abrirCorte()
        campo("O escribe el total contado").performScrollTo().performTextInput("565.50")
        compose.onNodeWithText("Ver diferencia").assertIsEnabled().performClick()
        compose.onNodeWithText("La caja cuadra").assertIsDisplayed()
        compose.onNodeWithText("Cerrar turno").performClick()
        assertEquals(Cierre(56_550, emptyMap(), ""), cierre)
    }

    @Test
    fun `contando por billetes muestra cuanto falta y guarda las piezas`() {
        abrirCorte()
        val agregar500 = compose.onNodeWithContentDescription("Agregar una de ${etiquetaDenominacion(50_000)}").performScrollTo()
        agregar500.performClick(); agregar500.performClick()
        compose.onNodeWithContentDescription("Quitar una de ${etiquetaDenominacion(50_000)}").performScrollTo().performClick() // 2 − 1 = 1
        compose.onNodeWithContentDescription("Agregar una de ${etiquetaDenominacion(5_000)}").performScrollTo().performClick()
        compose.onNodeWithText(dinero(55_000)).performScrollTo().assertIsDisplayed() // efectivo contado
        compose.onNodeWithText("Ver diferencia").performClick()
        compose.onNodeWithText("Faltan ${dinero(1_550)}").assertIsDisplayed()
        compose.onNodeWithText("Cerrar turno").performClick()
        // Si no cuadra, pregunta antes de cerrar
        assertNull(cierre)
        compose.onNodeWithText("¿Cerrar el turno sin cuadrar?").assertIsDisplayed()
        compose.onNodeWithText("Cerrar así").performClick()
        assertEquals(Cierre(55_000, mapOf(50_000L to 1L, 5_000L to 1L), ""), cierre)
    }

    @Test
    fun `si no se pudo leer el turno lo dice y deja reintentar en vez de quedarse cargando`() {
        abrirCorte(CajaUiState(cargando = false, cargandoTurno = false, turno = turno, corte = null, errorCorte = "No se pudieron leer las ventas del turno: sin permiso"))
        compose.onNodeWithText("Ver diferencia").performClick()
        compose.onNodeWithText("No se pudieron leer las ventas del turno: sin permiso").assertIsDisplayed()
        compose.onNodeWithText("Reintentar").performClick()
        assertEquals("abrir el corte lee una vez y reintentar otra", 2, preparado)
    }

    @Test
    fun `el boton menos no baja de cero`() {
        abrirCorte()
        compose.onNodeWithContentDescription("Quitar una de ${etiquetaDenominacion(10_000)}").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithContentDescription("Agregar una de ${etiquetaDenominacion(10_000)}").performScrollTo().performClick()
        compose.onNodeWithContentDescription("${etiquetaDenominacion(10_000)}: 1").assertIsDisplayed()
        compose.onNodeWithContentDescription("Quitar una de ${etiquetaDenominacion(10_000)}").assertIsEnabled().performClick()
        compose.onNodeWithContentDescription("Quitar una de ${etiquetaDenominacion(10_000)}").assertIsNotEnabled()
    }

    @Test
    fun `si sobra lo dice y se puede volver a contar`() {
        abrirCorte()
        campo("O escribe el total contado").performScrollTo().performTextInput("600")
        compose.onNodeWithText("Ver diferencia").performClick()
        compose.onNodeWithText("Sobran ${dinero(3_450)}").assertIsDisplayed()
        compose.onNodeWithText("Volver a contar").performClick()
        compose.onNodeWithText("Corte de caja").assertIsDisplayed()
        assertNull("volver a contar no cierra el turno", cierre)
    }
}
