package com.blacklabs.cantera.admin.ui.login

import android.app.Application
import androidx.activity.ComponentActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.blacklabs.cantera.admin.ui.theme.CanteraTheme
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** Huella en el inicio de sesión: cuándo se ofrece y cuándo sale el botón. */
@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35])
class LoginHuellaUiTest {
    @get:Rule
    val regla = createAndroidComposeRule<ComponentActivity>()

    private val casilla = "Entrar con huella la próxima vez"
    private val boton = "ENTRAR CON HUELLA"
    private var enviado: Triple<String, String, Boolean>? = null
    private var toques = 0

    private fun abrir(hayHuella: Boolean, correo: String?) = regla.setContent {
        CanteraTheme {
            Box(Modifier.verticalScroll(rememberScrollState())) {
                LoginForm(LoginUiState(), hayHuella, correo, { e, p, h -> enviado = Triple(e, p, h) }, { toques++ })
            }
        }
    }

    private fun escribir(email: String) {
        regla.onNodeWithText("Correo").performTextInput(email)
        regla.onNodeWithText("Contraseña").performTextInput("secreta")
    }

    @Test
    fun `sin huella en el telefono no se ofrece`() {
        abrir(hayHuella = false, correo = "ana@correo.com")
        regla.onNodeWithText(casilla).assertDoesNotExist()
        regla.onNodeWithText(boton).assertDoesNotExist()
    }

    @Test
    fun `se activa solo si se marca la casilla`() {
        abrir(hayHuella = true, correo = null)
        regla.onNodeWithText(boton).assertDoesNotExist()
        escribir("ana@correo.com")
        regla.onNodeWithText("ENTRAR").performScrollTo().performClick()
        assertEquals(Triple("ana@correo.com", "secreta", false), enviado)
        regla.onNodeWithText(casilla).performScrollTo().performClick()
        regla.onNodeWithText("ENTRAR").performScrollTo().performClick()
        assertEquals(Triple("ana@correo.com", "secreta", true), enviado)
    }

    @Test
    fun `con la cuenta guardada sale el boton y a ella no se le vuelve a ofrecer`() {
        abrir(hayHuella = true, correo = "ana@correo.com")
        regla.onNodeWithText("ana@correo.com").performScrollTo().assertIsDisplayed()
        regla.onNodeWithText(boton).performScrollTo().performClick()
        assertEquals(1, toques)
        regla.onNodeWithText(casilla).assertExists()
        escribir("Ana@correo.com")
        regla.onNodeWithText(casilla).assertDoesNotExist()
    }
}
