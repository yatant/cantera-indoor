package com.blacklabs.cantera.admin.ui.caja

import android.app.Application
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.blacklabs.cantera.admin.data.PinAdmin
import com.blacklabs.cantera.admin.ui.theme.CanteraTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** Diálogo de cortesía (sale sin cobrarse con el PIN de un admin). Robolectric, sin Firebase. */
@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35])
class CortesiaUiTest {

    @get:Rule val compose = createComposeRule()

    private var registro: Triple<PinAdmin?, String, String>? = null
    private val ana = PinAdmin("ana", "Ana", "x", "y")
    private val beto = PinAdmin("beto", "Beto", "x", "y")

    private fun abrir(autorizadores: List<PinAdmin>, error: String? = null) {
        compose.setContent {
            CanteraTheme(darkTheme = false) {
                CortesiaDialog(
                    unidades = 2, valorCent = 4_000, costoCent = 2_400, autorizadores = autorizadores,
                    enviando = false, error = error, onRegistrar = { a, p, m -> registro = Triple(a, p, m) }, onDismiss = {},
                )
            }
        }
    }

    private fun campo(etiqueta: String) = compose.onNode(hasSetTextAction() and hasText(etiqueta))

    @Test
    fun `sin admins con PIN avisa y no deja registrar`() {
        abrir(emptyList())
        compose.onNodeWithText("Ningún administrador tiene PIN", substring = true).assertIsDisplayed()
        compose.onNodeWithText("Registrar cortesía").assertIsNotEnabled()
    }

    @Test
    fun `con un solo admin ya viene elegido y manda PIN y motivo`() {
        abrir(listOf(ana))
        campo("PIN del administrador").performTextInput("48a29")
        campo("Motivo (opcional)").performTextInput("Consumo del jefe")
        compose.onNodeWithText("Registrar cortesía").performClick()
        // El PIN solo acepta números
        assertEquals(Triple(ana, "4829", "Consumo del jefe"), registro)
    }

    @Test
    fun `con varios admins hay que elegir quien autoriza`() {
        abrir(listOf(ana, beto))
        campo("PIN del administrador").performTextInput("4829")
        compose.onNodeWithText("Registrar cortesía").performClick()
        assertNull(registro!!.first)
        compose.onNodeWithText("Beto").performClick()
        compose.onNodeWithText("Registrar cortesía").performClick()
        assertEquals(beto, registro!!.first)
    }

    @Test
    fun `muestra el error del PIN`() {
        abrir(listOf(ana), error = "PIN incorrecto. Te quedan 4 intentos.")
        compose.onNodeWithText("PIN incorrecto. Te quedan 4 intentos.").performScrollTo().assertIsDisplayed()
    }
}
