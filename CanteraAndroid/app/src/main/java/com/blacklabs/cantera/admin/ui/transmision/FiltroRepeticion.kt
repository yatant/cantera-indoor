package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import android.graphics.SurfaceTexture
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.opengl.Matrix
import android.view.Surface
import com.pedro.encoder.input.gl.render.filters.BaseFilterRender
import com.pedro.encoder.utils.gl.GlUtil
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Capa de la repetición. Apagada deja pasar la cámara tal cual. Prendida pone a pantalla completa el video que
 * llega a [superficie] (la repetición que decodifica [ReproductorRepeticion]) y la cámara en vivo en una
 * pantallita con orilla blanca abajo a la derecha. Va primero en la cadena de capas, así el marcador, el logo y
 * los letreros quedan encima de las dos.
 */
internal class FiltroRepeticion : BaseFilterRender() {

    companion object {
        /** Pantallita en vivo, en fracción del video con el origen abajo a la izquierda (como OpenGL). */
        const val PANTALLITA_X = 0.695f
        const val PANTALLITA_Y = 0.07f
        const val PANTALLITA_LADO = 0.28f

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

        private const val FRAGMENTO = """
            #extension GL_OES_EGL_image_external : require
            precision mediump float;
            uniform sampler2D uSampler;
            uniform samplerExternalOES uVideo;
            uniform float uActivo;
            uniform vec4 uRect;
            uniform vec2 uBorde;
            varying vec2 vTextureCoord;
            varying vec2 vVideoCoord;
            void main() {
              vec2 p = vTextureCoord;
              if (uActivo < 0.5) {
                gl_FragColor = texture2D(uSampler, p);
                return;
              }
              vec2 a = uRect.xy - uBorde;
              vec2 b = uRect.xy + uRect.zw + uBorde;
              if (p.x >= a.x && p.y >= a.y && p.x <= b.x && p.y <= b.y) {
                vec2 q = (p - uRect.xy) / uRect.zw;
                if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) {
                  gl_FragColor = vec4(1.0);
                } else {
                  gl_FragColor = texture2D(uSampler, q);
                }
              } else {
                gl_FragColor = texture2D(uVideo, vVideoCoord);
              }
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
        GLES20.glUniform1f(uActivo, if (activo && hayCuadro) 1f else 0f)
        // Misma proporción que el video: el mismo lado en fracción de ancho y de alto
        GLES20.glUniform4f(uRect, PANTALLITA_X, PANTALLITA_Y, PANTALLITA_LADO, PANTALLITA_LADO)
        GLES20.glUniform2f(uBorde, 4f / width.coerceAtLeast(1), 4f / height.coerceAtLeast(1))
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
