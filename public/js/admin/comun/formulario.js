/**
 * Formulario estándar del panel: vista previa arriba (siempre visible), pasos opcionales y botones abajo.
 * Espejo en la app: ui/components/FormularioVista.kt. Regla (BEST_PRACTICES.md): todo formulario lleva vista
 * previa; si tiene más de 5 campos, va por pasos con alto fijo (no cambia de tamaño al cambiar de paso).
 *
 *  <form-vista v-if="d" titulo="Nuevo producto" :pasos="['Código', 'Producto']" v-model:paso="d.paso"
 *              :error="d.campo ? '' : d.error" :enviando="d.enviando" :guardar-siempre="!!d.id"
 *              @siguiente="siguiente" @guardar="guardar" @cerrar="d = null">
 *    <template v-slot:previa> …tarjeta… </template>
 *    <section v-show="d.paso === 1"> …campos… </section>
 *  </form-vista>
 *
 * Sin `pasos` es un formulario de una sola pantalla (solo emite «guardar»).
 */

/**
 * «Siguiente» de un formulario por pasos: [error] es el primer error de todo el formulario y [pasoDelError]
 * el paso de su campo (0 si no es de un campo). Si el error es de este paso o de uno anterior, se queda (y
 * regresa a ese paso); si es de uno posterior o no hay error, avanza. Regresa el paso al que hay que ir.
 * Espejo: FormularioVista.siguientePaso.
 */
import { campoDeError } from './campos.js';

export function siguientePaso(paso, total, error, pasoDelError) {
    if (error && pasoDelError && pasoDelError <= paso) return pasoDelError;
    if (error && !pasoDelError) return paso;
    return Math.min(paso + 1, total);
}

/**
 * «Siguiente» completo para un formulario `d` con `paso`, `error` y `campo`: [error] es el primer error de todo
 * el formulario (o '') y [pasoDeCampo] dice en qué paso está cada campo. Si avanza, limpia el error; si se queda,
 * lo muestra junto a su campo (o al pie).
 */
export function avanzarPaso(d, total, error, campos, pasoDeCampo = () => 1) {
    const campo = error ? campoDeError(error, campos) : '';
    const ir = siguientePaso(d.paso, total, error, campo ? pasoDeCampo(campo) : 0);
    if (ir > d.paso) { d.error = ''; d.campo = ''; } else { d.error = error; d.campo = campo; }
    d.paso = ir;
}

export function registrarFormulario(app) {
    app.component('form-vista', {
        props: {
            titulo: String,
            pasos: { type: Array, default: null },
            paso: { type: Number, default: 1 },
            error: String,
            enviando: Boolean,
            /** Al editar se puede guardar desde cualquier paso. */
            guardarSiempre: Boolean,
            textoGuardar: { type: String, default: 'Guardar' },
            textoGuardando: { type: String, default: 'Guardando…' },
            /** Acción que no se deshace (cancelar una venta o compra): botón rojo. */
            peligro: Boolean,
            /** Formulario con tabla (compra, pedido): más ancho. */
            ancho: Boolean,
            /** Falso deshabilita Guardar (p. ej. un pedido sin productos elegidos). */
            puedeGuardar: { type: Boolean, default: true },
            textoCancelar: { type: String, default: 'Cancelar' },
        },
        emits: ['update:paso', 'siguiente', 'guardar', 'cerrar'],
        computed: {
            ultimo() { return !this.pasos || this.paso >= this.pasos.length; },
        },
        watch: {
            // Al cambiar de paso, el cursor va al primer campo visible del paso
            paso() {
                this.$nextTick(() => {
                    const c = [...this.$el.querySelectorAll('.form-vista-cuerpo input:not([type=checkbox]), .form-vista-cuerpo select, .form-vista-cuerpo textarea')]
                        .find(e => e.offsetParent !== null && !e.disabled);
                    c?.focus();
                });
            },
        },
        methods: {
            enviar() { if (this.ultimo) this.$emit('guardar'); else this.$emit('siguiente'); },
            ir(n) { this.$emit('update:paso', n); },
        },
        template: `
<div class="modal-bg" @click.self="$emit('cerrar')">
  <form class="card modal form-vista" :class="{ 'con-pasos': pasos, ancho }" @submit.prevent="enviar" novalidate>
    <div class="form-vista-cabeza">
      <h3>{{ titulo }}</h3>
      <div v-if="$slots.previa" class="vista-previa" aria-live="polite"><slot name="previa"></slot></div>
      <ol v-if="pasos" class="pasos" aria-label="Pasos">
        <li v-for="(t, i) in pasos" :key="t" :class="{ on: paso === i + 1, hecho: paso > i + 1 }">
          <button type="button" @click="ir(i + 1)" :aria-current="paso === i + 1 ? 'step' : null"><span><i v-if="paso > i + 1" class="fa-solid fa-check" aria-hidden="true"></i><template v-else>{{ i + 1 }}</template></span> {{ t }}</button>
        </li>
      </ol>
    </div>
    <div class="form-vista-cuerpo">
      <slot></slot>
      <div v-if="error" class="error">{{ error }}</div>
    </div>
    <div class="acciones">
      <slot name="acciones-extra"></slot>
      <button v-if="!pasos || paso === 1" type="button" class="btn" @click="$emit('cerrar')">{{ textoCancelar }}</button>
      <button v-else type="button" class="btn" @click="ir(paso - 1)"><i class="fa-solid fa-arrow-left"></i> Atrás</button>
      <template v-if="!ultimo">
        <button v-if="guardarSiempre" type="button" class="btn" :disabled="enviando" @click="$emit('guardar')">{{ textoGuardar }}</button>
        <button class="btn primary">Siguiente <i class="fa-solid fa-arrow-right"></i></button>
      </template>
      <button v-else class="btn" :class="peligro ? 'danger' : 'primary'" :disabled="enviando || !puedeGuardar" :aria-busy="enviando">{{ enviando ? textoGuardando : textoGuardar }}</button>
    </div>
  </form>
</div>`,
    });

    /**
     * Tarjeta de vista previa estándar: icono (o foto en el slot «imagen»), título de lo que se crea, detalle y
     * un dato grande a la derecha (precio, monto…); el slot por defecto agrega algo debajo. Espejo: TarjetaPrevia.
     */
    app.component('tarjeta-previa', {
        props: { icono: String, titulo: String, vacio: Boolean, detalle: String, dato: String, tono: String },
        template: `
<div class="previa" :class="[{ vacio }, tono]">
  <slot name="imagen"><span class="previa-icono"><i :class="icono" aria-hidden="true"></i></span></slot>
  <div class="previa-txt"><b>{{ titulo }}</b><small v-if="detalle">{{ detalle }}</small></div>
  <strong v-if="dato" class="previa-dato">{{ dato }}</strong>
  <div v-if="$slots.default" class="previa-abajo"><slot></slot></div>
</div>`,
    });
}
