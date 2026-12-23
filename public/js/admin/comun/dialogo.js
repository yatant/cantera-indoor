// Diálogo de confirmación del panel, en lugar del confirm() del navegador: mismo estilo que el resto del panel
// y mismos textos que la app (ConfirmDialog en ui/components/Common.kt: título, texto, botón y si es destructivo).
// Usa <dialog> nativo: atrapa el foco, Esc cancela y funciona igual en cualquier página sin depender de Vue.

/**
 * Pregunta y espera la respuesta: true si el usuario confirma, false si cancela (botón, Esc o clic fuera).
 * [peligro]: el botón va en rojo y el foco empieza en «Cancelar», para no borrar algo con un Enter de más.
 */
export function confirmar(texto, { titulo = '¿Continuar?', boton = 'Aceptar', peligro = false, icono = null } = {}) {
    return new Promise((resolver) => {
        const d = document.createElement('dialog');
        d.className = 'card modal dialogo';
        d.setAttribute('aria-labelledby', 'dialogo-titulo');
        // Icono en un círculo de color (rojo si borra algo), como ConfirmDialog en la app
        const ico = icono || (peligro ? 'fa-triangle-exclamation' : null);
        d.innerHTML = `${ico ? `<span class="dialogo-icono${peligro ? ' peligro' : ''}"><i class="fa-solid ${ico}"></i></span>` : ''}<h3 id="dialogo-titulo"></h3><p class="dialogo-texto"></p>
            <div class="acciones"><button type="button" class="btn" value="no">Cancelar</button>
            <button type="button" class="btn ${peligro ? 'peligro' : 'primary'}" value="si"></button></div>`;
        // textContent: los nombres (equipos, alumnos) nunca se interpretan como HTML
        d.querySelector('h3').textContent = titulo;
        d.querySelector('.dialogo-texto').textContent = texto;
        d.querySelector('[value="si"]').textContent = boton;
        let respuesta = false;
        d.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (b) { respuesta = b.value === 'si'; d.close(); }
            else if (e.target === d) d.close();  // clic en el fondo
        });
        d.addEventListener('close', () => { d.remove(); resolver(respuesta); });
        document.body.appendChild(d);
        d.showModal();
        d.querySelector(peligro ? '[value="no"]' : '[value="si"]').focus();
    });
}
