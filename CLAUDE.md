# Instrucciones para agentes

- Escribe siempre en español (código de dominio, textos y mensajes de commit).
- Lee `README.md` y `BEST_PRACTICES.md` antes de cambiar algo.
- **Paridad app ↔ panel web:** la app Android (`CanteraAndroid/`) y el panel web (`public/admin/`) deben tener siempre las mismas funciones. Todo cambio visible (pantalla, pestaña, botón, flujo, cálculo o arreglo de comportamiento) se hace en los dos lados en el mismo cambio, con la lógica espejo y sus pruebas en Kotlin y en JS (`scripts/*.test.mjs`). Detalles en `BEST_PRACTICES.md` → «5.1 Paridad app ↔ panel web». `scripts/paridad.test.mjs` revisa secciones, roles y pestañas.
- Si cambias una pantalla, actualiza su sección en `public/manual.html`.
