package com.blacklabs.cantera.admin.data

import com.google.firebase.FirebaseNetworkException
import com.google.firebase.firestore.FirebaseFirestoreException
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import android.app.Application
import androidx.test.ext.junit.runners.AndroidJUnit4

/** Mismos casos que scripts/conexion.test.mjs (esSinConexion). Con Robolectric: las excepciones de Firebase usan Android. */
@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35])
class ConexionTest {
    @Test
    fun `reconoce los errores de falta de conexion`() {
        assertTrue(Conexion.esSinConexion(FirebaseFirestoreException("x", FirebaseFirestoreException.Code.UNAVAILABLE)))
        assertTrue(Conexion.esSinConexion(FirebaseFirestoreException("x", FirebaseFirestoreException.Code.DEADLINE_EXCEEDED)))
        assertTrue(Conexion.esSinConexion(FirebaseNetworkException("sin red")))
        assertTrue(Conexion.esSinConexion(IllegalStateException("Failed to get document because the client is offline.")))
        assertFalse(Conexion.esSinConexion(FirebaseFirestoreException("Missing or insufficient permissions.", FirebaseFirestoreException.Code.PERMISSION_DENIED)))
        assertFalse(Conexion.esSinConexion(IllegalStateException("No se encontró el torneo")))
    }
}
