package com.blacklabs.cantera.admin.ui.transmision

import android.content.Intent
import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.OpenInNew
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.net.toUri
import com.blacklabs.cantera.admin.data.ConfigTransmision
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.ui.components.Button
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado

/**
 * Tutorial paso a paso para conseguir la clave de transmisión: 1) elegir la red, 2) los pasos de
 * [Transmision.pasosClave] uno por uno (con botón para abrir la página de la red), 3) pegar la clave.
 * Sale solo la primera vez que no hay clave ([Transmision.mostrarTutorial]) y desde la configuración.
 */
@Composable
internal fun TutorialClave(
    inicial: ConfigTransmision,
    onListo: (ConfigTransmision) -> Unit,
    onCerrar: () -> Unit,
) {
    var config by remember { mutableStateOf(inicial) }
    // 0 = elegir red; 1..n = cada paso; n + 1 = pegar la clave
    var paso by remember { mutableIntStateOf(0) }
    var error by remember { mutableStateOf<String?>(null) }
    val pasos = Transmision.pasosClave(config.destino)
    val ultimo = pasos.size + 1
    val context = LocalContext.current
    val portapapeles = LocalClipboardManager.current

    Dialog(onDismissRequest = onCerrar, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            shape = RoundedCornerShape(28.dp),
            color = MaterialTheme.colorScheme.surfaceContainerHigh,
            modifier = Modifier.safeDrawingPadding().padding(horizontal = 16.dp, vertical = 8.dp).widthIn(max = 640.dp).fillMaxWidth(),
        ) {
            Column(Modifier.padding(20.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("Cómo conseguir la clave", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                    Text(
                        "Paso ${paso + 1} de ${ultimo + 1}",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                // Barra de avance
                Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    repeat(ultimo + 1) { i ->
                        Box(
                            Modifier.weight(1f).height(4.dp).background(
                                if (i <= paso) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant,
                                RoundedCornerShape(2.dp),
                            ),
                        )
                    }
                }

                // El contenido se desplaza y cede espacio: los botones de abajo siempre se ven completos
                AnimatedContent(targetState = paso, label = "paso", modifier = Modifier.weight(1f, fill = false)) { p ->
                    Column(
                        Modifier.heightIn(min = 96.dp).verticalScroll(rememberScrollState())
                            .semantics { liveRegion = LiveRegionMode.Polite },
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        when {
                            p == 0 -> {
                                Text("¿A dónde vas a transmitir?", style = MaterialTheme.typography.titleMedium)
                                ControlSegmentado(
                                    opciones = Transmision.Destino.entries,
                                    seleccionada = config.destino,
                                    onSelect = { config = config.copy(destino = it); error = null },
                                    etiqueta = { it.etiqueta },
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                Text(
                                    when (config.destino) {
                                        Transmision.Destino.Facebook -> "Necesitas ser administrador de la página donde vas a publicar."
                                        Transmision.Destino.YouTube -> "Necesitas la cuenta dueña del canal. Hazlo con un día de anticipación la primera vez."
                                        Transmision.Destino.Otro -> "Por ejemplo Twitch, Kick o Restream (para mandar a varias redes a la vez)."
                                    },
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            p <= pasos.size -> Row(verticalAlignment = Alignment.Top) {
                                Box(
                                    Modifier.size(44.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape),
                                    contentAlignment = Alignment.Center,
                                ) {
                                    Text("$p", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Black, color = MaterialTheme.colorScheme.onPrimaryContainer)
                                }
                                Column(Modifier.padding(start = 16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                    Text(pasos[p - 1], style = MaterialTheme.typography.bodyLarge)
                                    val enlace = Transmision.enlaceClave(config.destino)
                                    if (p == 1 && enlace != null) {
                                        OutlinedButton(onClick = {
                                            runCatching { context.startActivity(Intent(Intent.ACTION_VIEW, enlace.toUri())) }
                                        }) {
                                            Icon(Icons.AutoMirrored.Filled.OpenInNew, null, Modifier.size(18.dp))
                                            Spacer(Modifier.width(8.dp))
                                            Text("Abrir ${config.destino.etiqueta}")
                                        }
                                    }
                                }
                            }
                            else -> {
                                Text(
                                    if (config.destino == Transmision.Destino.Otro) "Escribe el servidor y, si te la dieron aparte, la clave."
                                    else "Pega la clave que copiaste en ${config.destino.etiqueta}.",
                                    style = MaterialTheme.typography.titleMedium,
                                )
                                if (config.destino == Transmision.Destino.Otro) {
                                    OutlinedTextField(
                                        value = config.servidor,
                                        onValueChange = { config = config.copy(servidor = it); error = null },
                                        label = { Text("Servidor") },
                                        placeholder = { Text("rtmp://…") },
                                        singleLine = true,
                                        isError = error != null && config.error?.campo == Transmision.CAMPO_SERVIDOR,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                                OutlinedTextField(
                                    value = config.clave,
                                    onValueChange = { config = config.copy(clave = it); error = null },
                                    label = { Text("Clave de transmisión") },
                                    singleLine = true,
                                    visualTransformation = PasswordVisualTransformation(),
                                    isError = error != null && config.error?.campo == Transmision.CAMPO_CLAVE,
                                    supportingText = { Text(error ?: "Se guarda solo en este teléfono") },
                                    trailingIcon = {
                                        TextButton(onClick = {
                                            portapapeles.getText()?.text?.trim()?.let { config = config.copy(clave = it); error = null }
                                        }) {
                                            Icon(Icons.Default.ContentPaste, null, Modifier.size(18.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text("Pegar")
                                        }
                                    },
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                        }
                    }
                }

                Row(
                    Modifier.fillMaxWidth().padding(top = 12.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (paso == 0) TextButton(onClick = onCerrar) { Text("Ahora no") }
                    else TextButton(onClick = { paso -= 1; error = null }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, null, Modifier.size(18.dp)); Spacer(Modifier.width(4.dp)); Text("Atrás")
                    }
                    if (paso < ultimo) {
                        Button(onClick = { paso += 1 }) {
                            Text(if (paso == 0) "Empezar" else "Siguiente")
                            Spacer(Modifier.width(4.dp))
                            Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.size(18.dp))
                        }
                    } else {
                        Button(onClick = {
                            val e = config.error
                            if (e != null) error = e.mensaje else onListo(config)
                        }) { Text("Guardar clave") }
                    }
                }
            }
        }
    }
}
