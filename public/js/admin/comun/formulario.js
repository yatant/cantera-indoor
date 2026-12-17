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
export function siguientePaso(paso, total, error, pasoDelError) {
    if (error && pasoDelError && pasoDelError <= paso) return pasoDelError;
    if (error && !pasoDelError) return paso;
    return Math.min(paso + 1, total);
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
        },
        emits: ['update:paso', 'siguiente', 'guardar', 'cerrar'],
        computed: {
            ultimo() { return !this.pasos || this.paso >= this.pasos.length; },
        },
        methods: {
            enviar() { if (this.ultimo) this.$emit('guardar'); else this.$emit('siguiente'); },
            ir(n) { this.$emit('update:paso', n); },
        },
        template: `
<div class="modal-bg" @click.self="$emit('cerrar')">
  <form class="card modal form-vista" :class="{ 'con-pasos': pasos }" @submit.prevent="enviar" novalidate>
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
      <button v-if="!pasos || paso === 1" type="button" class="btn" @click="$emit('cerrar')">Cancelar</button>
      <button v-else type="button" class="btn" @click="ir(paso - 1)"><i class="fa-solid fa-arrow-left"></i> Atrás</button>
      <template v-if="!ultimo">
        <button v-if="guardarSiempre" type="button" class="btn" :disabled="enviando" @click="$emit('guardar')">{{ textoGuardar }}</button>
        <button class="btn primary">Siguiente <i class="fa-solid fa-arrow-right"></i></button>
      </template>
      <button v-else class="btn primary" :disabled="enviando" :aria-busy="enviando">{{ enviando ? textoGuardando : textoGuardar }}</button>
    </div>
  </form>
</div>`,
    });
}
