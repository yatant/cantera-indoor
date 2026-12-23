package com.blacklabs.cantera.admin.ui.login

import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import com.blacklabs.cantera.admin.ui.components.BotonPrincipal
import com.blacklabs.cantera.admin.ui.components.BotonTema
import com.blacklabs.cantera.admin.ui.components.Dibujo
import com.blacklabs.cantera.admin.ui.components.Ilustracion
import com.blacklabs.cantera.admin.ui.theme.Amber500
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.R
import com.blacklabs.cantera.admin.data.CuentasRepository
import com.blacklabs.cantera.admin.ui.theme.Rojo500
import com.blacklabs.cantera.admin.ui.theme.Rojo900
import com.blacklabs.cantera.admin.ui.theme.Neutral400
import com.blacklabs.cantera.admin.ui.theme.Neutral900
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import com.blacklabs.cantera.admin.ui.components.AltoBotonGrande
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material3.Checkbox
import androidx.compose.material3.OutlinedButton
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.lifecycle.compose.LifecycleResumeEffect
import com.blacklabs.cantera.admin.data.AccesoHuella
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthInvalidUserException
import javax.crypto.Cipher

data class LoginUiState(val cargando: Boolean = false, val error: String? = null)

class LoginViewModel(
    private val repo: CuentasRepository = CuentasRepository.instance,
    private val huella: AccesoHuella = AccesoHuella.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(LoginUiState())
    val state = _state.asStateFlow()

    /** Correo de la cuenta que entra con huella en este teléfono. */
    val correoHuella = huella.correo

    fun entrar(email: String, password: String, conHuella: Boolean) {
        if (email.isBlank() || password.isBlank()) {
            _state.update { it.copy(error = "Escribe tu correo y contraseña.") }
            return
        }
        viewModelScope.launch {
            _state.update { LoginUiState(cargando = true) }
            runCatching { repo.iniciarSesion(email.trim(), password) }
                .onFailure { _state.update { LoginUiState(error = "Credenciales incorrectas. Intenta de nuevo.") } }
                .onSuccess {
                    _state.update { LoginUiState() }
                    if (conHuella) huella.guardar(email, password) else huella.actualizar(email, password)
                }
        }
    }

    /** Prepara la llave y, si sigue sirviendo, llama a [pedir] para mostrar el aviso de huella. */
    fun prepararHuella(pedir: (Cipher) -> Unit) {
        if (_state.value.cargando) return
        viewModelScope.launch {
            _state.update { LoginUiState(cargando = true) }
            val cifrador = huella.preparar()
            if (cifrador == null) {
                _state.update { LoginUiState(error = "Cambiaron las huellas de este teléfono. Entra con tu contraseña y activa la huella otra vez.") }
            } else {
                runCatching { pedir(cifrador) }.onFailure { errorHuella("No se pudo leer la huella.") }
            }
        }
    }

    /** [mensaje] null: el usuario canceló. */
    fun errorHuella(mensaje: String?) = _state.update { LoginUiState(error = mensaje) }

    /** Con la huella ya reconocida: abre la contraseña guardada e inicia sesión. */
    fun entrarConHuella(cifrador: Cipher) {
        viewModelScope.launch {
            _state.update { LoginUiState(cargando = true) }
            runCatching {
                val c = huella.abrir(cifrador)
                repo.iniciarSesion(c.email, c.password)
            }.onSuccess { _state.update { LoginUiState() } }
                .onFailure { e ->
                    // La contraseña guardada ya no sirve (la cambió en otro lado o borraron la cuenta)
                    val caduca = e is FirebaseAuthInvalidCredentialsException || e is FirebaseAuthInvalidUserException
                    if (caduca) huella.olvidar()
                    errorHuella(
                        if (caduca) "Tu contraseña cambió o la cuenta ya no está activa. Entra con tu correo y contraseña."
                        else mensajeDeError(e)
                    )
                }
        }
    }
}

@Composable
fun LoginScreen(vm: LoginViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val correoHuella by vm.correoHuella.collectAsStateWithLifecycle()
    val contexto = LocalContext.current
    // Se revisa al volver a la app: pudo registrar su huella en los ajustes del teléfono
    var hayHuella by remember { mutableStateOf(false) }
    LifecycleResumeEffect(contexto) { hayHuella = AccesoHuella.disponible(contexto); onPauseOrDispose {} }
    val formulario: @Composable () -> Unit = {
        LoginForm(
            state, hayHuella, correoHuella,
            onSubmit = vm::entrar,
            onHuella = { vm.prepararHuella { pedirHuella(contexto, it, vm::entrarConHuella, vm::errorHuella) } },
        )
    }

    BoxWithConstraints(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        if (maxWidth >= 840.dp) {
            // Tablet: panel de marca a la izquierda y formulario a la derecha
            Row(Modifier.fillMaxSize()) {
                BrandPanel(Modifier.weight(1f).fillMaxHeight())
                Box(Modifier.weight(1f).fillMaxHeight().safeDrawingPadding(), contentAlignment = Alignment.Center) {
                    formulario()
                    // Tema a la vista (espejo de .boton-tema en el inicio de sesión del panel web)
                    BotonTema(Modifier.align(Alignment.TopEnd).padding(8.dp))
                }
            }
        } else {
            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding(),
            ) {
                BrandPanel(Modifier.fillMaxWidth().height(340.dp))
                Box(Modifier.fillMaxWidth().padding(vertical = 24.dp), contentAlignment = Alignment.Center) {
                    formulario()
                }
            }
            // Sobre el panel de marca (siempre oscuro): icono blanco
            BotonTema(Modifier.align(Alignment.TopEnd).safeDrawingPadding().padding(8.dp), color = Color.White)
        }
    }
}

@Composable
private fun BrandPanel(modifier: Modifier) {
    Box(
        modifier.background(Brush.linearGradient(listOf(Neutral900, Rojo900))),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(24.dp)) {
            // Cancha ilustrada con el balón (misma ilustración que el inicio de sesión del panel web)
            Ilustracion(Dibujo.Cancha, Modifier.widthIn(max = 300.dp).fillMaxWidth())
            Image(
                painterResource(R.drawable.logo_cantera),
                contentDescription = "La Cantera Indoor",
                modifier = Modifier.offset(y = (-30).dp).size(84.dp),
            )
            Text(
                buildAnnotatedString {
                    append("CANTERA")
                    withStyle(SpanStyle(color = Rojo500)) { append("ADMIN") }
                },
                style = MaterialTheme.typography.displaySmall,
                color = androidx.compose.ui.graphics.Color.White,
                modifier = Modifier.offset(y = (-24).dp),
            )
            Text(
                "PANEL DE CONTROL · CANTERA INDOOR",
                style = MaterialTheme.typography.labelSmall,
                color = Neutral400,
                modifier = Modifier.offset(y = (-20).dp),
            )
        }
    }
}

@Composable
internal fun LoginForm(
    state: LoginUiState,
    /** El teléfono tiene huellas registradas. */
    hayHuella: Boolean,
    /** Cuenta que ya entra con huella en este teléfono. */
    correoHuella: String?,
    onSubmit: (email: String, password: String, conHuella: Boolean) -> Unit,
    onHuella: () -> Unit,
) {
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var verPassword by rememberSaveable { mutableStateOf(false) }
    var activarHuella by rememberSaveable { mutableStateOf(false) }
    // A la cuenta que ya la usa no se le vuelve a ofrecer
    val ofrecerHuella = hayHuella && email.trim().lowercase() != correoHuella
    val focus = LocalFocusManager.current
    val submit = { focus.clearFocus(); onSubmit(email, password, ofrecerHuella && activarHuella) }

    Column(
        Modifier.widthIn(max = 420.dp).fillMaxWidth().padding(horizontal = 24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Franja con los colores de la marca (.login::before en la web)
        Box(
            Modifier.fillMaxWidth().height(6.dp).clip(CircleShape)
                .background(Brush.horizontalGradient(listOf(MaterialTheme.colorScheme.primary, Amber500, Emerald500, Color(0xFF0EA5E9)))),
        )
        Text("Iniciar sesión", style = MaterialTheme.typography.headlineMedium)
        Text(
            "Si no tienes cuenta, pídela a un administrador.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Correo") },
            leadingIcon = { Icon(Icons.Default.Email, null) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email, imeAction = ImeAction.Next),
            modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Contraseña") },
            leadingIcon = { Icon(Icons.Default.Lock, null) },
            trailingIcon = {
                IconButton(onClick = { verPassword = !verPassword }) {
                    Icon(if (verPassword) Icons.Default.VisibilityOff else Icons.Default.Visibility, "Mostrar contraseña")
                }
            },
            visualTransformation = if (verPassword) VisualTransformation.None else PasswordVisualTransformation(),
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { submit() }),
            modifier = Modifier.fillMaxWidth(),
        )
        if (ofrecerHuella) {
            Row(
                Modifier.fillMaxWidth().heightIn(min = 48.dp)
                    .toggleable(activarHuella, role = Role.Checkbox) { activarHuella = it },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Checkbox(checked = activarHuella, onCheckedChange = null)
                Text("Entrar con huella la próxima vez", style = MaterialTheme.typography.bodyMedium)
            }
        }
        if (state.error != null) {
            Text(state.error, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
        }
        BotonPrincipal(
            onClick = submit,
            enabled = !state.cargando,
            modifier = Modifier.fillMaxWidth().height(AltoBotonGrande),
        ) {
            if (state.cargando) {
                CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp)
            } else {
                Text("ENTRAR")
            }
        }
        if (hayHuella && correoHuella != null) {
            OutlinedButton(
                onClick = { focus.clearFocus(); onHuella() },
                enabled = !state.cargando,
                modifier = Modifier.fillMaxWidth().height(AltoBotonGrande),
            ) {
                Icon(Icons.Default.Fingerprint, null)
                Spacer(Modifier.width(8.dp))
                Text("ENTRAR CON HUELLA")
            }
            Text(
                correoHuella,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.align(Alignment.CenterHorizontally),
            )
        }
    }
}
