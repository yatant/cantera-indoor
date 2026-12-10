---
name: pantallas-reactivas
description: Cómo pintar y repintar pantallas del juego Copa Cantera (public/juego.html, public/js/juego/, gacha incluido) sin recargar el HTML completo ni causar parpadeos. Úsala antes de crear o cambiar una pantalla, sección, lista, botón o cuadro del juego que se repinta al tocar algo (subir de nivel, comprar, elegir, filtrar, cambiar formación), o cuando el usuario reporte parpadeos, animaciones que se reinician o pantallas que "recargan todo".
---

# Pantallas reactivas del juego (sin framework)

El juego es JavaScript puro, sin Vue ni build (el panel admin sí usa Vue; el juego no). Las pantallas se arman
como texto HTML. Para que no parpadeen al repintar se usa `public/js/juego/reactivo.js`:

- `morfar(el, html)`: pone `html` en `el` cambiando solo lo distinto (textos, atributos, nodos). Los elementos
  que no cambiaron se quedan: sus animaciones no reinician, el scroll y el foco se conservan.
- `crearReactivo(inicial)` → `{ estado, vista, efecto, repintar }`: cambiar `estado.x = …` repinta en el
  siguiente cuadro, una sola vez aunque cambien muchas cosas. Una vista cuyo HTML no cambió no toca el DOM.

Pruebas: `scripts/reactivo.test.mjs` (DOM falso, sin dependencias).

## Reglas

1. **Nunca `el.innerHTML = …` sobre algo que ya está en pantalla y se repinta.** Usa `morfar(el, html)`.
   `innerHTML` solo para: la primera vez que se pinta una pantalla distinta (una sección nueva, que sí debe
   mostrar su animación de entrada), contenido de un solo uso (confeti, un fantasma de arrastre) o vaciar algo.
2. **Secciones del gacha** (`secciones.js`): no llames `morfar` a mano. `pintar()` ya decide: misma sección →
   `morfar`; sección distinta → `innerHTML`. Tu pintor solo regresa `{ titulo, html }`, y después de una
   acción llamas `guardar(nuevo, …)` o `pintar()`.
3. **`data-clave` cuando algo debe cambiar entero.** Un elemento cuya `data-clave` cambia se reemplaza (y su
   animación de entrada sí se ve). Ejemplos: `<section class="cc-eq-ficha" data-clave="${sel}">` (otro jugador)
   y `<section class="cc-eq-acciones" data-clave="${sel}-${menu}">` (otra mejora). Sin clave, el contenido se
   actualiza en el lugar.
4. **El estado de la interfaz va en variables, no en el DOM.** Si algo se cambia tocando el DOM (una clase
   `volteada`, un cuadro abierto, la pestaña elegida), guárdalo en una variable (`volteada`, `eligiendoEspacio`,
   `pestanaAlmas`) y píntalo desde ahí; si no, el siguiente repintado lo deshace con animación.
5. **Pantallas fuera de las secciones** (elegir equipo, previa, listas del torneo): usa `crearReactivo`.
   ```js
   import { crearReactivo } from '../reactivo.js';
   const r = crearReactivo({ ids: [], busqueda: '' });
   const eleccion = r.estado;
   r.vista($('gacha-lista'), (e) => lista(e).map(carta).join(''));
   r.efecto((e) => { $('btn-confirmar').disabled = e.ids.length !== 6; }); // lo que no es HTML
   // en el clic:
   eleccion.ids = [...eleccion.ids, id];   // asigna uno nuevo: push/splice NO avisan
   ```
   Registra las vistas una vez (cuando el DOM existe) y al volver a entrar a la pantalla llama
   `r.repintar(true)` si cambió algo que no está en el estado (p. ej. el catálogo). Ejemplo real:
   `pintarElegir` en `gacha/pantallas.js`.
6. **Listeners por delegación** en el contenedor (`data-accion` + un solo `click` en el padre), nunca en los
   elementos de adentro: `morfar` puede reemplazar nodos y los listeners de adentro se perderían.
7. **Lo que se mueve fuera de su contenedor** (fantasma al arrastrar, copias en `document.body`) pierde el CSS
   que dependía del padre: un `<span>` deja de estar en un flex y su `width` deja de valer. Dale su propio
   tamaño y `display: block` (ver `.cc-fantasma .cc-fila-busto`).
8. **Números que cambian seguido** (relojes, energía): cambia solo el `textContent` del elemento con un
   `setInterval`; no repintes la sección.

## Revisar que no parpadea

En el navegador (preview `web-publica` + `gacha-local`, `/juego.html?gacha=http://localhost:8787`):
guarda referencias a elementos, haz la acción y comprueba que siguen conectados y con el dato nuevo:

```js
const c = document.getElementById('gacha-seccion-cuerpo');
const ficha = c.querySelector('.cc-eq-ficha');
c.querySelector('[data-accion="nivel-diamante"]').click();
await new Promise(r => setTimeout(r, 500));
ficha.isConnected; // true = no se recreó
```

Si cambias `reactivo.js`, corre `node --test scripts/reactivo.test.mjs`.
