package com.blacklabs.cantera.admin.ui.transmision

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.HelpOutline
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.ClaveGuardada
import com.blacklabs.cantera.admin.data.ConfigTransmision
import com.blacklabs.cantera.admin.domain.AnimacionVideo
import com.blacklabs.cantera.admin.domain.EquipoTransmision
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.ui.components.BotonPrincipal
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado

/**
 * Configuración de la transmisión a pantalla completa (la consola siempre va en horizontal y una ventanita no cabe).
 * Dos columnas: a la izquierda a dónde se manda y la clave (con el tutorial a la mano); a la derecha la calidad y
 * los anuncios, la copia, el segundo destino y el ahorro de batería. «Listo» va arriba, siempre a la vista. [puedeCambiarCalidad]: falso mientras se transmite.
 */
@Composable
internal fun ConfigTransmisionDialog(
    inicial: ConfigTransmision,
    /** Claves que guardó el admin, para elegir una en lugar de pegarla. */
    claves: List<ClaveGuardada>,
    /** Abre la administración de las claves guardadas; null si no es admin. */
    onAdministrarClaves: (() -> Unit)?,
    puedeCambiarCalidad: Boolean,
    /** Abre el tutorial paso a paso de la clave. */
    onTutorial: () -> Unit,
    onGuardar: (ConfigTransmision) -> Unit,
    onCerrar: () -> Unit,
) {
    var config by remember { mutableStateOf(inicial) }
    var error by remember { mutableStateOf<Transmision.ErrorConfig?>(null) }
    var verClave by remember { mutableStateOf(false) }
    val portapapeles = LocalClipboardManager.current
    val cambiar = { nueva: ConfigTransmision -> config = nueva; error = null }
    val guardar = {
        val e = config.error
        if (e != null) error = e else onGuardar(config)
    }
    BackHandler(onBack = onCerrar)

    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
        Column(Modifier.safeDrawingPadding().padding(horizontal = 16.dp, vertical = 8.dp)) {
            // Arriba: atrás, título y Listo
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onCerrar, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Cancelar")
                }
                Text(
                    "Configurar transmisión",
                    style = MaterialTheme.typography.titleLarge,
                    modifier = Modifier.weight(1f).padding(start = 8.dp),
                )
                BotonPrincipal(onClick = guardar) { Text("Listo") }
            }
            Row(Modifier.fillMaxSize().padding(top = 8.dp)) {
                // Izquierda: a dónde y la clave
                Columna(Modifier.weight(1f)) {
                    Titulo("1. ¿A dónde transmites?")
                    // Con claves guardadas (o siendo admin) se elige una; si no, se escribe a mano como siempre
                    if (claves.isNotEmpty() || onAdministrarClaves != null) {
                        ElegirClave(config, claves, onAdministrarClaves, cambiar)
                    }
                    if (config.claveId.isEmpty()) {
                        ControlSegmentado(
                            opciones = Transmision.Destino.entries,
                            seleccionada = config.destino,
                            onSelect = { cambiar(config.copy(destino = it)) },
                            etiqueta = { it.etiqueta },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        // Título de la clave con el tutorial a un lado; «Pegar» va dentro del campo
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(Modifier.weight(1f)) {
                                Titulo(
                                    if (config.destino == Transmision.Destino.Otro) "2. Servidor y clave"
                                    else "2. Clave de ${config.destino.etiqueta}",
                                )
                            }
                            TextButton(onClick = onTutorial) {
                                Icon(Icons.AutoMirrored.Filled.HelpOutline, null, Modifier.size(18.dp))
                                Spacer(Modifier.width(6.dp))
                                Text("¿Cómo la consigo?")
                            }
                        }
                        if (config.destino == Transmision.Destino.Otro) {
                            OutlinedTextField(
                                value = config.servidor,
                                onValueChange = { cambiar(config.copy(servidor = it)) },
                                label = { Text("Servidor") },
                                placeholder = { Text("rtmp://…") },
                                singleLine = true,
                                isError = error?.campo == Transmision.CAMPO_SERVIDOR,
                                supportingText = error?.takeIf { it.campo == Transmision.CAMPO_SERVIDOR }?.let { e -> { Text(e.mensaje) } },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                        OutlinedTextField(
                            value = config.clave,
                            onValueChange = { cambiar(config.copy(clave = it)) },
                            label = { Text(if (config.destino == Transmision.Destino.Otro) "Clave (opcional)" else "Clave de transmisión") },
                            singleLine = true,
                            visualTransformation = if (verClave) VisualTransformation.None else PasswordVisualTransformation(),
                            isError = error?.campo == Transmision.CAMPO_CLAVE,
                            supportingText = error?.takeIf { it.campo == Transmision.CAMPO_CLAVE }?.let { e -> { Text(e.mensaje) } }
                                ?: { Text("Se guarda solo para ti, en este teléfono") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                            trailingIcon = {
                                Row {
                                    IconButton(onClick = { portapapeles.getText()?.text?.let { cambiar(config.copy(clave = it.trim())) } }) {
                                        Icon(Icons.Default.ContentPaste, contentDescription = "Pegar clave")
                                    }
                                    IconButton(onClick = { verClave = !verClave }) {
                                        Icon(
                                            if (verClave) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                                            contentDescription = if (verClave) "Ocultar clave" else "Mostrar clave",
                                        )
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    if (config.error == null) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.CheckCircle, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.primary)
                            Text(
                                "Lista para transmitir a ${config.destinos}",
                                style = MaterialTheme.typography.bodyMedium,
                                modifier = Modifier.padding(start = 6.dp),
                            )
                        }
                    }
                }
                VerticalDivider(Modifier.fillMaxHeight().padding(horizontal = 16.dp))
                // Derecha: calidad y anuncios
                Columna(Modifier.weight(1f)) {
                    Titulo("3. Calidad del video")
                    ControlSegmentado(
                        opciones = Transmision.Calidad.entries,
                        seleccionada = config.calidad,
                        onSelect = { if (puedeCambiarCalidad) cambiar(config.copy(calidad = it)) },
                        etiqueta = { it.etiqueta },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Ayuda(
                        if (puedeCambiarCalidad) "Pide unos ${config.calidad.subidaMbps} Mbps de subida estables. Con datos móviles, mejor 720p."
                        else "La calidad no se cambia mientras transmites.",
                    )
                    Titulo("4. Anuncios de patrocinadores")
                    ControlSegmentado(
                        opciones = Transmision.INTERVALOS_ANUNCIOS,
                        seleccionada = config.anunciosCada,
                        onSelect = { cambiar(config.copy(anunciosCada = it)) },
                        etiqueta = { Transmision.etiquetaIntervalo(it) },
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Ayuda(
                        "Cada uno sale ${Transmision.DURACION_ANUNCIO} segundos abajo a la derecha, por turnos. " +
                            "Se agregan en Cuenta → Patrocinadores.",
                    )
                    Titulo("5. Copia del video")
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 48.dp)
                            .toggleable(config.guardarCopia, role = Role.Switch) { cambiar(config.copy(guardarCopia = it)) },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Guardar copia en el teléfono", Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
                        Switch(checked = config.guardarCopia, onCheckedChange = null)
                    }
                    Ayuda(
                        if (!puedeCambiarCalidad) "Se aplica desde la próxima transmisión."
                        else "Graba lo mismo que sale al aire y al terminar queda en Galería › Movies › La Cantera. " +
                            "Una hora ocupa de 1 a 2 GB.",
                    )
                    Titulo("6. Segundo destino (opcional)")
                    SegundoDestino(config, error, puedeCambiar = puedeCambiarCalidad, cambiar = cambiar)
                    Titulo("7. Ahorro de batería")
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 48.dp)
                            .toggleable(config.ahorrarBrillo, role = Role.Switch) { cambiar(config.copy(ahorrarBrillo = it)) },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Bajar el brillo al transmitir", Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
                        Switch(checked = config.ahorrarBrillo, onCheckedChange = null)
                    }
                    Ayuda(
                        "Al aire, si nadie toca la pantalla en ${EquipoTransmision.SEGUNDOS_BRILLO} segundos, se oscurece " +
                            "para gastar menos batería. Tócala para verla otra vez; el video no cambia.",
                    )
                    Titulo("8. Presentación y despedida")
                    Row(
                        Modifier.fillMaxWidth().heightIn(min = 48.dp)
                            .toggleable(config.presentacion, role = Role.Switch) { cambiar(config.copy(presentacion = it)) },
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("Entrada y despedida animadas", Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
                        Switch(checked = config.presentacion, onCheckedChange = null)
                    }
                    Ayuda(
                        "Al empezar sale «La Cantera presenta» con los equipos (${AnimacionVideo.DURACION_PRESENTACION} s). " +
                            "Al tocar Finalizar sale «Gracias por ver» con el resultado y la transmisión se corta " +
                            "${AnimacionVideo.DURACION_DESPEDIDA} s después (o al tocar «Cortar ya»).",
                    )
                }
            }
        }
    }
}

@Composable
private fun Columna(modifier: Modifier, contenido: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier.fillMaxHeight().verticalScroll(rememberScrollState()).padding(bottom = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        content = contenido,
    )
}

@Composable
private fun Titulo(texto: String) {
    Text(texto, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, modifier = Modifier.padding(top = 6.dp))
}

@Composable
private fun Ayuda(texto: String) {
    Text(texto, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}
