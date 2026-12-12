package com.blacklabs.cantera.admin.data

import android.app.Application
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.firebase.firestore.FirebaseFirestoreException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config

/** Mismos casos que scripts/sesion.test.mjs. Con Robolectric: las excepciones de Firebase usan Android. */
@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35])
class ReintentoPerfilTest {
    @Test
    fun `un rechazo pasajero se reintenta hasta REINTENTOS veces seguidas`() {
        assertEquals(2, ReintentoPerfil.REINTENTOS)
        for (codigo in listOf("permission-denied", "unauthenticated", "unavailable")) {
            assertTrue(codigo, ReintentoPerfil.debeReintentar(codigo, 0))
            assertTrue(codigo, ReintentoPerfil.debeReintentar(codigo, 1))
            assertFalse(codigo, ReintentoPerfil.debeReintentar(codigo, 2))
        }
    }

    @Test
    fun `otros errores no se reintentan`() {
        for (codigo in listOf("not-found", "invalid-argument", "deadline-exceeded", null)) {
            assertFalse(codigo.toString(), ReintentoPerfil.debeReintentar(codigo, 0))
        }
    }

    @Test
    fun `la espera crece con cada intento`() {
        assertEquals(1500L, ReintentoPerfil.espera(0))
        assertEquals(3000L, ReintentoPerfil.espera(1))
    }

    @Test
    fun `nombra los codigos de Firestore igual que el panel web`() {
        assertEquals("permission-denied", ReintentoPerfil.codigo(FirebaseFirestoreException("x", FirebaseFirestoreException.Code.PERMISSION_DENIED)))
        assertEquals("unauthenticated", ReintentoPerfil.codigo(FirebaseFirestoreException("x", FirebaseFirestoreException.Code.UNAUTHENTICATED)))
        assertNull(ReintentoPerfil.codigo(IllegalStateException("otro")))
    }
}
