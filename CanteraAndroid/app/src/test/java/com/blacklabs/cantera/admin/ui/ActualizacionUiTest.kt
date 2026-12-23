package com.blacklabs.cantera.admin.ui

import android.app.Application
import androidx.activity.ComponentActivity
import androidx.compose.material3.Text
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.lifecycle.Lifecycle
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.blacklabs.cantera.admin.data.VersionAppRepository.Publicada
import com.blacklabs.cantera.admin.domain.VersionApp
import com.blacklabs.cantera.admin.ui.theme.CanteraTheme
import kotlinx.coroutines.flow.MutableStateFlow
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.Shadows.shadowOf
import org.junit.Assert.assertEquals

/** Aviso y bloqueo por versión vieja. Sin Firebase: lo publicado llega por un flujo de prueba. */
@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35])
class ActualizacionUiTest {
    @get:Rule
    val regla = createAndroidComposeRule<ComponentActivity>()

    private val url = "https://ejemplo.com/app.apk"
    private val obligatoria = VersionApp(ultima = 5, minima = 5, nombre = "1.4.0", enlace = url)
    private val opcional = obligatoria.copy(minima = 0)

    private fun abrir(primera: Publicada): MutableStateFlow<Publicada> {
        val flujo = MutableStateFlow(primera)
        regla.setContent {
            CanteraTheme {
                val a = rememberActualizacion(flujo, instalada = 3)
                Text(if (a.bloquear) "bloqueada" else "libre: ${a.estado}")
            }
        }
        return flujo
    }

    @Test
    fun `al abrir con version vieja se bloquea, aunque la copia del telefono no lo supiera`() {
        val flujo = abrir(Publicada(VersionApp(), delServidor = false))
        regla.onNodeWithText("libre: AlDia").assertIsDisplayed()
        flujo.value = Publicada(obligatoria, delServidor = true)
        regla.onNodeWithText("bloqueada").assertIsDisplayed()
    }

    @Test
    fun `sin internet vale la copia del telefono`() {
        abrir(Publicada(obligatoria, delServidor = false))
        regla.onNodeWithText("bloqueada").assertIsDisplayed()
    }

    @Test
    fun `publicada mientras se usa no interrumpe, se bloquea al volver y se destapa al quitarla`() {
        val flujo = abrir(Publicada(opcional, delServidor = true))
        regla.onNodeWithText("libre: HayNueva").assertIsDisplayed()
        flujo.value = Publicada(obligatoria, delServidor = true)
        regla.onNodeWithText("libre: Obligatoria").assertIsDisplayed()

        regla.activityRule.scenario.moveToState(Lifecycle.State.CREATED)
        regla.activityRule.scenario.moveToState(Lifecycle.State.RESUMED)
        regla.onNodeWithText("bloqueada").assertIsDisplayed()

        flujo.value = Publicada(opcional, delServidor = true)
        regla.onNodeWithText("libre: HayNueva").assertIsDisplayed()
    }

    @Test
    fun `la pantalla obligatoria abre la descarga`() {
        regla.setContent { CanteraTheme { ActualizarScreen(obligatoria, onLogout = {}) } }
        regla.onNodeWithText("ACTUALIZA LA APP").assertIsDisplayed()
        regla.onNodeWithText("Actualizar").performClick()
        assertEquals(url, shadowOf(regla.activity).nextStartedActivity.dataString)
    }

    @Test
    fun `el aviso se quita con Despues`() {
        regla.setContent { CanteraTheme { AvisoActualizacion(opcional) } }
        regla.onNodeWithText("Hay una versión nueva").assertIsDisplayed()
        regla.onNodeWithText("Después").performClick()
        regla.onNodeWithText("Hay una versión nueva").assertDoesNotExist()
    }
}
