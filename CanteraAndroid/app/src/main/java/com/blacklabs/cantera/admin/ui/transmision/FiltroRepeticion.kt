package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import android.graphics.SurfaceTexture
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.opengl.Matrix
import android.os.SystemClock
import android.view.Surface
import com.blacklabs.cantera.admin.domain.AnimacionVideo
import com.pedro.encoder.input.gl.render.filters.BaseFilterRender
import com.pedro.encoder.utils.gl.GlUtil
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Capa de la repetición. Apagada deja pasar la cámara tal cual. Prendida pone a pantalla completa el video que
 * llega a [superficie] (la repetición que decodifica [ReproductorRepeticion]) y la cámara en vivo en una
 * pantallita con orilla blanca abajo a la derecha: al empezar la cámara se encoge hasta ahí y al acabar crece de
 * vuelta ([AnimacionVideo.pantallita]). Va primero en la cadena de capas, así el marcador, el logo y
 * los letreros quedan encima de las dos.
 */
internal class FiltroRepeticion : BaseFilterRender() {

    companion object {
        /** Pantallita en vivo, en fracción del video con el origen abajo a la izquierda (como OpenGL). */
        const val PANTALLITA_X = 0.695f
        const val PANTALLITA_Y = 0.07f
        const val PANTALLITA_LADO = 0.28f
        /** Esquinas redondeadas de la pantallita, en fracción del alto del video. */
        const val PANTALLITA_RADIO = 0.03f

        private const val VERTICE = """
            attribute vec4 aPosition;
            attribute vec4 aTextureCoord;
            uniform mat4 uMVPMatrix;
            uniform mat4 uSTMatrix;
            uniform mat4 uVideoMatrix;
            varying vec2 vTextureCoord;
            varying vec2 vVideoCoord;
            void main() {
              gl_Position = uMVPMatrix * aPosition;
              vTextureCoord = (uSTMatrix * aTextureCoord).xy;
              vVideoCoord = (uVideoMatrix * aTextureCoord).xy;
            }
        """

        // La cámara va en un rectángulo de esquinas redondeadas (cuentas en píxeles, con orillas suavizadas) con
        // orilla blanca y una sombrita sobre la repetición. Con el rectángulo en todo el video se ve la cámara sola.
        private const val FRAGMENTO = """
            #extension GL_OES_EGL_image_external : require
            #ifdef GL_FRAGMENT_PRECISION_HIGH
            precision highp float;
            #else
            precision mediump float;
            #endif
            uniform sampler2D uSampler;
            uniform samplerExternalOES uVideo;
            uniform float uActivo;
            uniform vec4 uRect;
            uniform vec2 uTam;
            uniform float uRadio;
            uniform float uBorde;
            uniform float uSombra;
            varying vec2 vTextureCoord;
            varying vec2 vVideoCoord;
            void main() {
              vec2 p = vTextureCoord;
              if (uActivo < 0.5) {
                gl_FragColor = texture2D(uSampler, p);
                return;
              }
              vec2 mitad = uRect.zw * uTam * 0.5;
              vec2 centro = uRect.xy * uTam + mitad;
              float r = min(uRadio, min(mitad.x, mitad.y));
              vec2 dq = abs(p * uTam - centro) - mitad + r;
              float d = length(max(dq, 0.0)) + min(max(dq.x, dq.y), 0.0) - r;
              vec4 camara = texture2D(uSampler, clamp((p - uRect.xy) / uRect.zw, 0.0, 1.0));
              vec4 fondo = texture2D(uVideo, vVideoCoord);
              fondo.rgb *= 1.0 - uSombra * 0.45 * (1.0 - smoothstep(0.0, uBorde * 6.0, d - uBorde));
              vec4 orilla = mix(vec4(1.0), fondo, smoothstep(uBorde - 1.0, uBorde + 1.0, d));
              gl_FragColor = mix(camara, orilla, smoothstep(-1.0, 1.0, d));
            }
        """
    }

    private val vertices = floatArrayOf(
        -1f, -1f, 0f, 0f, 0f,
        1f, -1f, 0f, 1f, 0f,
        -1f, 1f, 0f, 0f, 1f,
        1f, 1f, 0f, 1f, 1f,
    )
    private var programa = -1
    private var aPosicion = -1
    private var aTextura = -1
    private var uMvp = -1
    private var uSt = -1
    private var uMatrizVideo = -1
    private var uCamara = -1
    private var uVideo = -1
    private var uActivo = -1
    private var uRect = -1
    private var uBorde = -1
    private var uTam = -1
    private var uRadio = -1
    private var uSombra = -1
    private val texturaVideo = IntArray(1)
    private val matrizVideo = FloatArray(16).also { Matrix.setIdentityM(it, 0) }
    private var textura: SurfaceTexture? = null

    /** Adonde se decodifica la repetición; null hasta que la capa está en el video. */
    @Volatile
    var superficie: Surface? = null
        private set

    /** Se muestra la repetición (si ya llegó su primer cuadro). */
    @Volatile
    var activo = false
        set(valor) {
            field = valor
            if (!valor) hayCuadro = false
        }

    /** Ya llegó un cuadro de la repetición: antes de eso la textura no tiene nada que mostrar. */
    @Volatile
    private var hayCuadro = false
    @Volatile
    private var nuevo = false

    /** Cómo va la animación (0 = cámara completa, 1 = pantallita); se mueve en cada cuadro que se dibuja. */
    private var progreso = 0f
    private var ultimoCuadro = 0L

    init {
        squareVertex = ByteBuffer.allocateDirect(vertices.size * FLOAT_SIZE_BYTES).order(ByteOrder.nativeOrder()).asFloatBuffer()
        squareVertex.put(vertices).position(0)
        Matrix.setIdentityM(MVPMatrix, 0)
        Matrix.setIdentityM(STMatrix, 0)
    }

    override fun initGlFilter(context: Context) = try {
        prepararGl()
    } catch (e: Throwable) {
        android.util.Log.e("FiltroRepeticion", "Falló al preparar la capa", e)
        throw e
    }

    private fun prepararGl() {
        programa = GlUtil.createProgram(VERTICE.trimIndent(), FRAGMENTO.trimIndent())
        aPosicion = GLES20.glGetAttribLocation(programa, "aPosition")
        aTextura = GLES20.glGetAttribLocation(programa, "aTextureCoord")
        uMvp = GLES20.glGetUniformLocation(programa, "uMVPMatrix")
        uSt = GLES20.glGetUniformLocation(programa, "uSTMatrix")
        uMatrizVideo = GLES20.glGetUniformLocation(programa, "uVideoMatrix")
        uCamara = GLES20.glGetUniformLocation(programa, "uSampler")
        uVideo = GLES20.glGetUniformLocation(programa, "uVideo")
        uActivo = GLES20.glGetUniformLocation(programa, "uActivo")
        uRect = GLES20.glGetUniformLocation(programa, "uRect")
        uBorde = GLES20.glGetUniformLocation(programa, "uBorde")
        uTam = GLES20.glGetUniformLocation(programa, "uTam")
        uRadio = GLES20.glGetUniformLocation(programa, "uRadio")
        uSombra = GLES20.glGetUniformLocation(programa, "uSombra")
        GlUtil.createExternalTextures(1, texturaVideo, 0)
        textura = SurfaceTexture(texturaVideo[0]).apply {
            setDefaultBufferSize(width, height)
            setOnFrameAvailableListener { nuevo = true; hayCuadro = true }
        }
        superficie = Surface(textura)
    }

    override fun drawFilter() = try {
        dibujarGl()
    } catch (e: Throwable) {
        android.util.Log.e("FiltroRepeticion", "Falló al dibujar la capa", e)
        throw e
    }

    private fun dibujarGl() {
        if (nuevo) {
            nuevo = false
            runCatching {
                textura?.updateTexImage()
                textura?.getTransformMatrix(matrizVideo)
            }
        }
        GLES20.glUseProgram(programa)
        squareVertex.position(SQUARE_VERTEX_DATA_POS_OFFSET)
        GLES20.glVertexAttribPointer(aPosicion, 3, GLES20.GL_FLOAT, false, SQUARE_VERTEX_DATA_STRIDE_BYTES, squareVertex)
        GLES20.glEnableVertexAttribArray(aPosicion)
        squareVertex.position(SQUARE_VERTEX_DATA_UV_OFFSET)
        GLES20.glVertexAttribPointer(aTextura, 2, GLES20.GL_FLOAT, false, SQUARE_VERTEX_DATA_STRIDE_BYTES, squareVertex)
        GLES20.glEnableVertexAttribArray(aTextura)
        GLES20.glUniformMatrix4fv(uMvp, 1, false, MVPMatrix, 0)
        GLES20.glUniformMatrix4fv(uSt, 1, false, STMatrix, 0)
        GLES20.glUniformMatrix4fv(uMatrizVideo, 1, false, matrizVideo, 0)
        // Al empezar la cámara se encoge a la pantallita; al acabar crece de vuelta sobre el último cuadro repetido
        val ahora = SystemClock.uptimeMillis()
        val ms = if (ultimoCuadro == 0L) 0L else (ahora - ultimoCuadro).coerceIn(0L, 100L)
        ultimoCuadro = ahora
        progreso = AnimacionVideo.avanzarRepeticion(progreso, entrando = activo && hayCuadro, ms = ms)
        // Misma proporción que el video: el mismo lado en fracción de ancho y de alto
        val destino = AnimacionVideo.Caja(PANTALLITA_X, PANTALLITA_Y, PANTALLITA_LADO, PANTALLITA_LADO)
        val (caja, radio) = AnimacionVideo.pantallita(progreso, destino, PANTALLITA_RADIO)
        val alto = height.coerceAtLeast(1).toFloat()
        GLES20.glUniform1f(uActivo, if (progreso > 0f) 1f else 0f)
        GLES20.glUniform4f(uRect, caja.x, caja.y, caja.ancho, caja.alto)
        GLES20.glUniform2f(uTam, width.coerceAtLeast(1).toFloat(), alto)
        GLES20.glUniform1f(uRadio, radio * alto)
        GLES20.glUniform1f(uBorde, (alto / 180f).coerceAtLeast(2f))
        GLES20.glUniform1f(uSombra, progreso)
        GLES20.glUniform1i(uCamara, 4)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE4)
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, previousTexId)
        GLES20.glUniform1i(uVideo, 5)
        GLES20.glActiveTexture(GLES20.GL_TEXTURE5)
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texturaVideo[0])
    }

    override fun disableResources() {
        GlUtil.disableResources(aTextura, aPosicion)
    }

    override fun release() {
        GLES20.glDeleteProgram(programa)
        superficie?.release()
        textura?.release()
        superficie = null
        textura = null
    }
}
