package com.blacklabs.cantera.admin.ui

import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import com.blacklabs.cantera.admin.data.VersionAppRepository
import com.blacklabs.cantera.admin.domain.VersionApp
import com.blacklabs.cantera.admin.ui.components.BotonPrincipal
import com.blacklabs.cantera.admin.ui.components.Dibujo
import com.blacklabs.cantera.admin.ui.components.Ilustracion
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch

/** Qué toca hacer con la versión instalada: la publicada y si ya hay que tapar la app. */
data class Actualizacion(val version: VersionApp, val estado: VersionApp.Estado, val bloquear: Boolean)

/**
 * Sigue la versión publicada. La obligatoria tapa la app solo al abrirla o al volver a ella: si el admin la publica
 * mientras alguien cobra o arbitra, no le corta lo que está haciendo (mientras, le sale el aviso normal).
 */
@Composable
fun rememberActualizacion(): Actualizacion {
    val context = LocalContext.current
    return rememberActualizacion(
        publicada = remember { VersionAppRepository.instance.publicada() },
        instalada = remember { VersionAppRepository.instalada(context).first },
    )
}

@Composable
internal fun rememberActualizacion(publicada: Flow<VersionAppRepository.Publicada>, instalada: Int): Actualizacion {
    var version by remember { mutableStateOf(VersionApp()) }
    var bloquear by remember { mutableStateOf(false) }

    LaunchedEffect(publicada) {
        var confirmada = false
        // Si no se puede leer (sin permiso todavía o sin red), la app se usa normal
        publicada.catch { }.collect { p ->
            version = p.version
            val obligatoria = p.version.estado(instalada) == VersionApp.Estado.Obligatoria
            // Hasta la primera respuesta del servidor cuenta como «al abrir»; quitar la obligación destapa enseguida
            if (!obligatoria) bloquear = false else if (!confirmada) bloquear = true
            if (p.delServidor) confirmada = true
        }
    }
    LifecycleEventEffect(Lifecycle.Event.ON_START) {
        if (version.estado(instalada) == VersionApp.Estado.Obligatoria) bloquear = true
    }
    return Actualizacion(version, version.estado(instalada), bloquear)
}

private fun abrirDescarga(context: Context, enlace: String) {
    runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, enlace.toUri())) }
        .onFailure { Toast.makeText(context, "No se pudo abrir el enlace. Pide el archivo al administrador.", Toast.LENGTH_LONG).show() }
}

/** Pantalla completa que no deja usar la app hasta actualizar. */
@Composable
internal fun ActualizarScreen(version: VersionApp, onLogout: () -> Unit) {
    val context = LocalContext.current
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(32.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Ilustracion(Dibujo.Candado, Modifier.widthIn(max = 170.dp).fillMaxWidth())
        Text("ACTUALIZA LA APP", style = MaterialTheme.typography.headlineSmall)
        Text(
            "Para seguir usando Cantera Admin instala la versión ${version.nombre}." +
                if (version.enlace.isEmpty()) " Pide el archivo al administrador." else " Descárgala, abre el archivo y toca Actualizar.",
            style = MaterialTheme.typography.bodyMedium,
            textAlign = TextAlign.Center,
            modifier = Modifier.widthIn(max = 420.dp),
        )
        if (version.enlace.isNotEmpty()) {
            BotonPrincipal(onClick = { abrirDescarga(context, version.enlace) }, modifier = Modifier.widthIn(max = 420.dp).fillMaxWidth()) { Text("Actualizar") }
        }
        OutlinedButton(onClick = onLogout) { Text("Cerrar sesión") }
    }
}

/** Aviso de que hay versión nueva. «Después» lo quita hasta la próxima vez que se abra la app. */
@Composable
internal fun AvisoActualizacion(version: VersionApp) {
    val context = LocalContext.current
    var visto by rememberSaveable(version.ultima) { mutableStateOf(false) }
    if (visto) return
    AlertDialog(
        onDismissRequest = { visto = true },
        title = { Text("Hay una versión nueva") },
        text = {
            Text("Ya está la versión ${version.nombre} de la app." + if (version.enlace.isEmpty()) " Pide el archivo al administrador." else "")
        },
        confirmButton = {
            if (version.enlace.isEmpty()) TextButton(onClick = { visto = true }) { Text("Entendido") }
            else TextButton(onClick = { visto = true; abrirDescarga(context, version.enlace) }) { Text("Actualizar") }
        },
        dismissButton = if (version.enlace.isEmpty()) null else ({ TextButton(onClick = { visto = true }) { Text("Después") } }),
    )
}
