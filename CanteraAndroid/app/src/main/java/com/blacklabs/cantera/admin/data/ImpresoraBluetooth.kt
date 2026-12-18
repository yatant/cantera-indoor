package com.blacklabs.cantera.admin.data

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.IOException
import java.util.UUID

/**
 * Ajustes de la impresora de tickets en ESTE dispositivo (no se suben a Firestore: cada caja tiene la suya).
 * [direccion] es la MAC Bluetooth de la impresora ya vinculada en los ajustes de Android.
 */
data class AjustesImpresora(
    val direccion: String = "",
    val nombre: String = "",
    val anchoMm: Int = 80,
    /** Imprimir solo al cobrar (si no, solo con «Reimprimir último ticket»). */
    val alCobrar: Boolean = true,
    /** Para impresoras que no traen la página de códigos 850: imprime sin acentos ni ñ. */
    val sinAcentos: Boolean = false,
) {
    val configurada get() = direccion.isNotEmpty()
    val columnas get() = Ticket.columnas(anchoMm)
}

object PreferenciasImpresora {
    private const val ARCHIVO = "impresora_ticket"

    fun leer(context: Context): AjustesImpresora {
        val p = context.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE)
        return AjustesImpresora(
            direccion = p.getString("direccion", "").orEmpty(),
            nombre = p.getString("nombre", "").orEmpty(),
            anchoMm = p.getInt("anchoMm", 80),
            alCobrar = p.getBoolean("alCobrar", true),
            sinAcentos = p.getBoolean("sinAcentos", false),
        )
    }

    fun guardar(context: Context, a: AjustesImpresora) {
        context.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE).edit()
            .putString("direccion", a.direccion).putString("nombre", a.nombre).putInt("anchoMm", a.anchoMm)
            .putBoolean("alCobrar", a.alCobrar).putBoolean("sinAcentos", a.sinAcentos)
            .apply()
    }
}

data class DispositivoBluetooth(val nombre: String, val direccion: String)

/** Error de impresión ya explicado para el cajero. */
class ErrorImpresora(mensaje: String, causa: Throwable? = null) : Exception(mensaje, causa)

/**
 * Impresora térmica ESC/POS por Bluetooth clásico (perfil de puerto serie, SPP). No usa SDK del fabricante:
 * manda los bytes de [EscPos.ticket]. La impresora se vincula una vez en los ajustes de Bluetooth de Android.
 */
object ImpresoraBluetooth {
    private val SPP: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    private val ocupada = Mutex()

    /** Android 12+ pide el permiso «Dispositivos cercanos» para hablar con equipos vinculados. */
    fun faltaPermiso(context: Context) = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
        ContextCompat.checkSelfPermission(context, Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED

    private fun adaptador(context: Context): BluetoothAdapter {
        val a = context.getSystemService(BluetoothManager::class.java)?.adapter
            ?: throw ErrorImpresora("Este dispositivo no tiene Bluetooth.")
        if (faltaPermiso(context)) throw ErrorImpresora("Falta el permiso de dispositivos cercanos para usar la impresora.")
        if (!a.isEnabled) throw ErrorImpresora("Prende el Bluetooth para usar la impresora.")
        return a
    }

    /** Equipos vinculados (la impresora tiene que estar vinculada en Ajustes → Bluetooth). */
    @SuppressLint("MissingPermission") // adaptador() revisa el permiso
    fun vinculadas(context: Context): List<DispositivoBluetooth> =
        adaptador(context).bondedDevices.orEmpty()
            .map { DispositivoBluetooth(it.name?.takeIf { n -> n.isNotBlank() } ?: it.address, it.address) }
            .sortedBy { it.nombre.lowercase() }

    @SuppressLint("MissingPermission")
    suspend fun imprimir(context: Context, direccion: String, bytes: ByteArray) = ocupada.withLock {
        withContext(Dispatchers.IO) {
            val a = adaptador(context)
            runCatching { a.cancelDiscovery() }
            val equipo = runCatching { a.getRemoteDevice(direccion) }.getOrElse { throw ErrorImpresora("Elige otra vez la impresora.", it) }
            try {
                equipo.createRfcommSocketToServiceRecord(SPP).use { s ->
                    s.connect()
                    s.outputStream.write(bytes)
                    s.outputStream.flush()
                    // Algunas impresoras pierden el final si se cierra la conexión de inmediato
                    Thread.sleep(400)
                }
            } catch (e: IOException) {
                throw ErrorImpresora("No se pudo conectar con la impresora. Revisa que esté prendida, con papel y cerca.", e)
            }
        }
    }

    suspend fun imprimir(context: Context, ajustes: AjustesImpresora, lineas: List<LineaTicket>) {
        if (!ajustes.configurada) throw ErrorImpresora("Elige la impresora en Caja → Impresora.")
        imprimir(context, ajustes.direccion, EscPos.ticket(lineas, ajustes.sinAcentos))
    }
}
