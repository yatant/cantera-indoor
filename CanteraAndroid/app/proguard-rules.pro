# Los modelos se mapean a mano desde Map<String, Any?>, así que no hace falta
# conservar clases para Firestore. Añade aquí reglas extra si las necesitas.

# RootEncoder (transmisión en vivo, ui/transmision/) no trae reglas propias: se conserva entero para que
# R8 no quite clases que la librería carga por nombre (códecs, sockets RTMP).
-keep class com.pedro.** { *; }
-dontwarn com.pedro.**
