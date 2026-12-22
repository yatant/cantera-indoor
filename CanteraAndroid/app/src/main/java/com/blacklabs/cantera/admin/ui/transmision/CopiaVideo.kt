package com.blacklabs.cantera.admin.ui.transmision

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.provider.MediaStore
import com.pedro.library.base.recording.RecordController
import com.pedro.library.generic.GenericStream
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import java.io.File

/**
 * Copia del video en el teléfono, solo si se prendió «Guardar copia» en la configuración. Graba lo mismo que sale
 * al aire (con marcador y capas) en la carpeta de la app y, al terminar, la pasa a la galería en
 * Movies › La Cantera. Si se corta el internet la copia sigue grabando.
 */
internal class CopiaVideo(private val context: Context) {
    companion object {
        /** Espacio libre mínimo para empezar a grabar (un partido de una hora en 1080p ocupa unos 2 GB). */
        private const val ESPACIO_MINIMO = 1_000_000_000L
        const val CARPETA = "La Cantera"
    }

    /** Sigue viva aunque se cierre el servicio: mover el archivo a la galería no se debe cortar a la mitad. */
    private val alcance = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var archivo: File? = null
    private var nombre = ""
    private var detenida: CompletableDeferred<Unit>? = null

    val grabando get() = archivo != null

    /** Empieza a grabar. Regresa null si arrancó, o el motivo en palabras si no se pudo. */
    fun iniciar(stream: GenericStream, nombre: String): String? {
        if (grabando) return null
        val dir = context.getExternalFilesDir(Environment.DIRECTORY_MOVIES) ?: return "No se pudo guardar la copia en este teléfono."
        if (StatFs(dir.path).availableBytes < ESPACIO_MINIMO) return "No hay espacio para la copia: libera al menos 1 GB."
        val f = File(dir, "copia-en-curso.mp4").apply { delete() }
        val fin = CompletableDeferred<Unit>()
        val listo = runCatching {
            stream.startRecord(f.absolutePath, RecordController.RecordTracks.ALL, object : RecordController.Listener {
                override fun onStatusChange(status: RecordController.Status) {
                    if (status == RecordController.Status.STOPPED) fin.complete(Unit)
                }
                override fun onError(e: Exception?) { fin.complete(Unit) }
            })
        }.isSuccess
        if (!listo) return "No se pudo empezar la copia del video."
        archivo = f
        detenida = fin
        this.nombre = nombre
        return null
    }

    /**
     * Deja de grabar y pasa la copia a la galería. [listo] recibe el aviso para la consola (dónde quedó o por qué
     * no se guardó); llega desde otro hilo.
     */
    fun terminar(stream: GenericStream, listo: (String) -> Unit) {
        val f = archivo ?: return
        archivo = null
        if (stream.isRecording) stream.stopRecord()
        val fin = detenida
        alcance.launch {
            withTimeoutOrNull(5_000) { fin?.await() }
            listo(if (f.length() > 0 && aGaleria(f, nombre)) "Copia guardada en Galería › Movies › $CARPETA" else "No se pudo guardar la copia del video.")
        }
    }

    /** Copia el archivo a la galería y borra el de la app. En Android 9 o antes se queda en la carpeta de la app. */
    private fun aGaleria(f: File, nombre: String): Boolean = runCatching {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            f.renameTo(File(f.parentFile, nombre))
            return@runCatching true
        }
        val resolver = context.contentResolver
        val valores = ContentValues().apply {
            put(MediaStore.Video.Media.DISPLAY_NAME, nombre)
            put(MediaStore.Video.Media.MIME_TYPE, "video/mp4")
            put(MediaStore.Video.Media.RELATIVE_PATH, "${Environment.DIRECTORY_MOVIES}/$CARPETA")
            put(MediaStore.Video.Media.IS_PENDING, 1)
        }
        val uri = resolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, valores) ?: return@runCatching false
        resolver.openOutputStream(uri)?.use { salida -> f.inputStream().use { it.copyTo(salida) } } ?: return@runCatching false
        resolver.update(uri, ContentValues().apply { put(MediaStore.Video.Media.IS_PENDING, 0) }, null, null)
        f.delete()
        true
    }.getOrDefault(false)
}
