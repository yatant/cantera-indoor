package com.blacklabs.cantera.admin.ui.cuenta

import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import com.blacklabs.cantera.admin.ui.components.ErrorCampo
import com.blacklabs.cantera.admin.ui.components.Visual
import com.blacklabs.cantera.admin.ui.components.ChipRol
import com.blacklabs.cantera.admin.ui.components.Avatar
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.LockReset
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.LifecycleResumeEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.blacklabs.cantera.admin.data.AccesoHuella
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.PASSWORD_MINIMO
import com.blacklabs.cantera.admin.data.Rol
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.SectionCard
import kotlinx.coroutines.flow.merge
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

/**
 * Pestaña Cuenta, para todos los usuarios: su perfil, cambiar nombre y contraseña, cerrar sesión.
 * Los administradores ven además la lista de usuarios para darlos de alta y cambiar su rol.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CuentaScreen(usuario: Usuario, onLogout: () -> Unit, vm: CuentaViewModel = viewModel()) {
    val op by vm.op.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    var editarNombre by remember { mutableStateOf(false) }
    var cambiarPassword by remember { mutableStateOf(false) }
    // Solo se crea (y escucha la colección) si es admin; si no, las reglas lo rechazarían
    val usuariosVm: UsuariosViewModel? = if (usuario.esAdmin) viewModel() else null
    val usuariosState = usuariosVm?.state?.collectAsStateWithLifecycle()?.value
    var nuevoUsuario by remember { mutableStateOf(false) }
    var editando by remember { mutableStateOf<Usuario?>(null) }
    var activarHuella by remember { mutableStateOf(false) }
    val correoHuella by vm.correoHuella.collectAsStateWithLifecycle()
    val contexto = LocalContext.current
    // Se revisa al volver a la app: pudo registrar su huella en los ajustes del teléfono
    var hayHuella by remember { mutableStateOf(false) }
    LifecycleResumeEffect(contexto) { hayHuella = AccesoHuella.disponible(contexto); onPauseOrDispose {} }
    var verBitacora by remember { mutableStateOf(false) }
    var verPatrocinadores by remember { mutableStateOf(false) }
    var verClaves by remember { mutableStateOf(false) }
    var verErroresWeb by remember { mutableStateOf(false) }

    LaunchedEffect(usuariosVm) {
        merge(vm.mensajes, usuariosVm?.mensajes ?: kotlinx.coroutines.flow.emptyFlow()).collect { snackbar.showSnackbar(it) }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            BarraSuperior(
                titulo = "Cuenta",
                subtitulo = if (usuario.esAdmin) "Tu perfil y los usuarios de la app" else "Tu perfil y tu contraseña",
            )
        },
    ) { padding ->
        MaxWidth(max = 720.dp, modifier = Modifier.padding(padding)) {
            LazyColumn(
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                item {
                    SectionCard(title = "Mi perfil") {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Avatar(usuario.nombreVisible, tamano = 64.dp)
                            Column(Modifier.padding(start = 16.dp).weight(1f)) {
                                // Saludo según la hora (Visual.saludo; en la web, saludo() de comun/visual.js)
                                Text(
                                    Visual.saludo(java.time.LocalTime.now().hour),
                                    style = MaterialTheme.typography.labelLarge,
                                    color = MaterialTheme.colorScheme.primary,
                                )
                                Text(usuario.nombreVisible, style = MaterialTheme.typography.titleLarge)
                                Text(
                                    usuario.email,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                                Spacer(Modifier.size(6.dp))
                                RolPill(usuario.rol)
                            }
                            IconButton(onClick = { vm.limpiarError(); editarNombre = true }) {
                                Icon(Icons.Default.Edit, "Cambiar nombre")
                            }
                        }
                        Text(
                            usuario.rol.descripcion,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                item {
                    SectionCard(title = "Seguridad") {
                        FilledTonalButton(
                            onClick = { vm.limpiarError(); cambiarPassword = true },
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Icon(Icons.Default.Key, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Cambiar contraseña")
                        }
                        TextButton(onClick = { vm.enviarmeRestablecer(usuario.email) }, modifier = Modifier.fillMaxWidth()) {
                            Text("¿Olvidaste tu contraseña? Envíame un correo")
                        }
                        if (hayHuella) {
                            InterruptorHuella(activa = correoHuella == usuario.email.trim().lowercase()) { activar ->
                                if (activar) { vm.limpiarError(); activarHuella = true } else vm.desactivarHuella()
                            }
                        }
                        HorizontalDivider()
                        OutlinedButton(onClick = onLogout, modifier = Modifier.fillMaxWidth()) {
                            Icon(Icons.AutoMirrored.Filled.Logout, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("Cerrar sesión")
                        }
                    }
                }
                if (usuario.esAdmin) {
                    item { PinCortesiaSeccion(usuario, snackbar) }
                    item { ContactoSeccion(usuario, snackbar) }
                    item { VersionAppSeccion(usuario, snackbar) }
                    item {
                        SectionCard(title = "Bitácora") {
                            Text(
                                "Quién canceló ventas, gastos, cobros o rentas, ajustó inventario, dio cortesías, cambió usuarios o cuotas, o autorizó jugadores fuera de regla.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            FilledTonalButton(onClick = { verBitacora = true }, modifier = Modifier.fillMaxWidth()) { Text("Ver bitácora") }
                        }
                    }
                    item { TarjetaAdministrar("Patrocinadores", "Logos que salen en la TV y al pie de la web pública.", "Administrar patrocinadores") { verPatrocinadores = true } }
                    item { TarjetaAdministrar("Claves de transmisión", "Claves de Facebook, YouTube u otro servidor, para elegirlas al transmitir en vivo.", "Administrar claves") { verClaves = true } }
                    item { TarjetaAdministrar("Errores de la web", "Fallos de la web pública, la TV y el panel, con cuántas veces pasaron y en qué navegador.", "Ver errores") { verErroresWeb = true } }
                }
                if (usuariosVm != null && usuariosState != null) {
                    item {
                        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 8.dp)) {
                            Text(
                                "USUARIOS · ${usuariosState.usuarios.size}",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.weight(1f).padding(start = 4.dp),
                            )
                            FilledTonalButton(onClick = { usuariosVm.limpiarError(); nuevoUsuario = true }) {
                                Icon(Icons.Default.PersonAdd, null, Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Text("Nuevo usuario")
                            }
                        }
                    }
                    items(usuariosState.usuarios, key = { it.uid }) { u -> Box(Modifier.animateItem()) {
                        UsuarioFila(
                            u,
                            esYo = u.uid == usuario.uid,
                            onClick = { usuariosVm.limpiarError(); editando = u },
                        )
                    } }
                }
            }
        }
    }

    if (verBitacora) BitacoraDialog(onDismiss = { verBitacora = false })
    if (verPatrocinadores) PatrocinadoresDialog(usuario, onDismiss = { verPatrocinadores = false })
    if (verErroresWeb) ErroresWebDialog(onDismiss = { verErroresWeb = false })
    if (verClaves) ClavesTransmisionDialog(usuario, onDismiss = { verClaves = false })
    if (editarNombre) {
        NombreDialog(
            actual = usuario.nombre,
            op = op,
            onGuardar = { vm.cambiarNombre(it) { editarNombre = false } },
            onDismiss = { editarNombre = false },
        )
    }
    if (activarHuella) {
        ActivarHuellaDialog(
            op = op,
            onActivar = { vm.activarHuella(it) { activarHuella = false } },
            onDismiss = { activarHuella = false },
        )
    }
    if (cambiarPassword) {
        PasswordDialog(
            op = op,
            onGuardar = { actual, nueva, conf -> vm.cambiarPassword(actual, nueva, conf) { cambiarPassword = false } },
            onDismiss = { cambiarPassword = false },
        )
    }
    if (usuariosVm != null && usuariosState != null) {
        if (nuevoUsuario) {
            NuevoUsuarioDialog(
                op = usuariosState.op,
                onCrear = { n, e, p, r -> usuariosVm.crear(n, e, p, r) { nuevoUsuario = false } },
                onDismiss = { nuevoUsuario = false },
            )
        }
        editando?.let { u ->
            EditarUsuarioDialog(
                usuario = u,
                esYo = u.uid == usuario.uid,
                op = usuariosState.op,
                onGuardar = { cambios -> usuariosVm.guardar(cambios) { editando = null } },
                onRestablecer = { usuariosVm.enviarRestablecer(u) },
                onDismiss = { editando = null },
            )
        }
    }
}

// ---------- Piezas ----------

@Composable
private fun RolPill(rol: Rol, activo: Boolean = true) {
    val c = MaterialTheme.colorScheme
    when {
        !activo -> Pill("Desactivado", background = c.errorContainer, content = c.onErrorContainer)
        // Cada rol con su color, igual que .chip-rol en la web
        else -> ChipRol(rol.value)
    }
}

@Composable
private fun UsuarioFila(u: Usuario, esYo: Boolean, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth(),
    ) {
        ListItem(
            colors = ListItemDefaults.colors(containerColor = androidx.compose.ui.graphics.Color.Transparent),
            leadingContent = { Avatar(u.nombreVisible, tamano = 40.dp) },
            headlineContent = { Text(if (esYo) "${u.nombreVisible} (tú)" else u.nombreVisible) },
            supportingContent = { Text(u.email) },
            trailingContent = { RolPill(u.rol, u.activo) },
        )
    }
}

@Composable
internal fun CampoPassword(
    valor: String, onChange: (String) -> Unit, label: String, ver: Boolean, onVer: (() -> Unit)? = null,
    err: ErrorCampo? = null, campo: String = "",
) {
    OutlinedTextField(
        value = valor,
        onValueChange = { onChange(it); err?.alEscribir(campo) },
        label = { Text(label) },
        singleLine = true,
        isError = err?.es(campo) == true, supportingText = err?.texto(campo),
        visualTransformation = if (ver) VisualTransformation.None else PasswordVisualTransformation(),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
        trailingIcon = onVer?.let {
            { IconButton(onClick = it) { Icon(if (ver) Icons.Default.VisibilityOff else Icons.Default.Visibility, "Mostrar contraseña") } }
        },
        modifier = Modifier.fillMaxWidth(),
    )
}

@Composable
internal fun ErrorTexto(err: ErrorCampo) {
    err.pie?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium) }
}

@Composable
private fun SelectorRol(rol: Rol, onRol: (Rol) -> Unit, habilitado: Boolean = true) {
    Column {
        Rol.entries.forEach { r ->
            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
                    .selectable(selected = r == rol, enabled = habilitado, role = Role.RadioButton) { onRol(r) }
                    .padding(vertical = 4.dp),
            ) {
                RadioButton(selected = r == rol, onClick = null, enabled = habilitado)
                Column(Modifier.padding(start = 12.dp)) {
                    Text(r.label, style = MaterialTheme.typography.titleSmall)
                    Text(r.descripcion, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        }
    }
}

// ---------- Diálogos ----------

@Composable
private fun NombreDialog(actual: String, op: Operacion, onGuardar: (String) -> Unit, onDismiss: () -> Unit) {
    var nombre by rememberSaveable { mutableStateOf(actual) }
    val err = rememberErrorCampo(op.error, "nombre")
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.Badge, null) },
        title = { Text("Tu nombre") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = nombre,
                    onValueChange = { nombre = it.take(60); err.alEscribir("nombre") },
                    label = { Text("Nombre") },
                    singleLine = true,
                    isError = err.es("nombre"), supportingText = err.texto("nombre"),
                    modifier = Modifier.fillMaxWidth(),
                )
                ErrorTexto(err)
            }
        },
        confirmButton = {
            TextButton(onClick = { err.alEnviar(); onGuardar(nombre) }, enabled = !op.guardando) { Text(if (op.guardando) "Guardando…" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

@Composable
private fun PasswordDialog(op: Operacion, onGuardar: (String, String, String) -> Unit, onDismiss: () -> Unit) {
    var actual by rememberSaveable { mutableStateOf("") }
    var nueva by rememberSaveable { mutableStateOf("") }
    var confirmacion by rememberSaveable { mutableStateOf("") }
    var ver by rememberSaveable { mutableStateOf(false) }
    val err = rememberErrorCampo(op.error, "actual", "password", "confirmacion")
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.Key, null) },
        title = { Text("Cambiar contraseña") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                CampoPassword(actual, { actual = it }, "Contraseña actual", ver, onVer = { ver = !ver }, err = err, campo = "actual")
                CampoPassword(nueva, { nueva = it }, "Contraseña nueva (mínimo $PASSWORD_MINIMO)", ver, err = err, campo = "password")
                CampoPassword(confirmacion, { confirmacion = it }, "Repite la contraseña nueva", ver, err = err, campo = "confirmacion")
                ErrorTexto(err)
            }
        },
        confirmButton = {
            TextButton(onClick = { err.alEnviar(); onGuardar(actual, nueva, confirmacion) }, enabled = !op.guardando) {
                Text(if (op.guardando) "Guardando…" else "Cambiar")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

@Composable
private fun NuevoUsuarioDialog(op: Operacion, onCrear: (String, String, String, Rol) -> Unit, onDismiss: () -> Unit) {
    var nombre by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var ver by rememberSaveable { mutableStateOf(true) }
    var rol by rememberSaveable { mutableStateOf(Rol.Arbitro) }
    val err = rememberErrorCampo(op.error, "nombre", "email", "password")
    AlertDialog(
        onDismissRequest = { if (!op.guardando) onDismiss() },
        icon = { Icon(Icons.Default.PersonAdd, null) },
        title = { Text("Nuevo usuario") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = nombre,
                    onValueChange = { nombre = it.take(60); err.alEscribir("nombre") },
                    label = { Text("Nombre") },
                    singleLine = true,
                    isError = err.es("nombre"), supportingText = err.texto("nombre"),
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = email,
                    onValueChange = { email = it; err.alEscribir("email") },
                    label = { Text("Correo") },
                    singleLine = true,
                    isError = err.es("email"), supportingText = err.texto("email"),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                    modifier = Modifier.fillMaxWidth(),
                )
                CampoPassword(password, { password = it }, "Contraseña (mínimo $PASSWORD_MINIMO)", ver, onVer = { ver = !ver }, err = err, campo = "password")
                Text(
                    "Compártele su correo y contraseña; podrá cambiarla en su pestaña Cuenta.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                SelectorRol(rol, onRol = { rol = it })
                ErrorTexto(err)
            }
        },
        confirmButton = {
            TextButton(onClick = { err.alEnviar(); onCrear(nombre, email, password, rol) }, enabled = !op.guardando) {
                Text(if (op.guardando) "Creando…" else "Crear")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !op.guardando) { Text("Cancelar") } },
    )
}

@Composable
private fun EditarUsuarioDialog(
    usuario: Usuario,
    esYo: Boolean,
    op: Operacion,
    onGuardar: (Usuario) -> Unit,
    onRestablecer: () -> Unit,
    onDismiss: () -> Unit,
) {
    var nombre by rememberSaveable(usuario.uid) { mutableStateOf(usuario.nombre) }
    var rol by rememberSaveable(usuario.uid) { mutableStateOf(usuario.rol) }
    var activo by rememberSaveable(usuario.uid) { mutableStateOf(usuario.activo) }
    val err = rememberErrorCampo(op.error, "nombre")
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.Edit, null) },
        title = { Text(usuario.email) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = nombre,
                    onValueChange = { nombre = it.take(60); err.alEscribir("nombre") },
                    label = { Text("Nombre") },
                    singleLine = true,
                    isError = err.es("nombre"), supportingText = err.texto("nombre"),
                    modifier = Modifier.fillMaxWidth(),
                )
                SelectorRol(rol, onRol = { rol = it }, habilitado = !esYo)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("Cuenta activa", style = MaterialTheme.typography.titleSmall)
                        Text(
                            if (activo) "Puede entrar a la app" else "No puede entrar a la app",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Switch(checked = activo, onCheckedChange = { activo = it }, enabled = !esYo)
                }
                if (esYo) {
                    Text(
                        "No puedes quitarte el rol de administrador ni desactivar tu propia cuenta.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                TextButton(onClick = onRestablecer, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Default.LockReset, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Enviarle correo para cambiar contraseña")
                }
                ErrorTexto(err)
            }
        },
        confirmButton = {
            TextButton(
                onClick = { err.alEnviar(); onGuardar(usuario.copy(nombre = nombre, rol = rol, activo = activo)) },
                enabled = !op.guardando,
            ) { Text(if (op.guardando) "Guardando…" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}
