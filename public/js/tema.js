// Aplica el tema guardado (claro/oscuro) antes de pintar la página, para que no parpadee.
// Se carga sin `defer` ni `type="module"` en el <head> a propósito.
try { var t = localStorage.getItem('tema'); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
