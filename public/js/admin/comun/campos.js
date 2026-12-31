/**
 * Error junto a su campo: a partir del mensaje de error de un formulario, dice bajo qué campo se pinta.
 * Espejo en Android: domain/CamposError.kt (CamposError.campo). Pruebas: scripts/campos.test.mjs ↔ CamposErrorTest.kt.
 *
 * Cada formulario pasa los campos que tiene; si el mensaje no es de ninguno de ellos (errores del servidor,
 * listas de chips, renglones), regresa '' y el error se queda al pie del diálogo.
 */

/** [patrón del mensaje, campo]. El orden importa: gana el primero que coincide. */
export const REGLAS_CAMPO = [
    // Nombres (producto, proveedor, punto de venta, categoría, usuario, el tuyo)
    [/^Escribe (el|tu) nombre/, 'nombre'],
    [/^El nombre es muy largo/, 'nombre'],
    [/^Ya hay un punto de venta con ese nombre/, 'nombre'],
    [/^Esa categoría ya está en el catálogo/, 'nombre'],
    // Usuarios y contraseñas
    [/^(Escribe un correo válido|Ya hay un usuario con ese correo|Ese correo ya tiene una cuenta)/, 'email'],
    [/^(Escribe tu contraseña actual|La contraseña actual no es correcta)/, 'actual'],
    [/^(La contraseña debe tener al menos|La contraseña es muy débil)/, 'password'],
    [/^(Las contraseñas no coinciden|Los PIN no coinciden)/, 'confirmacion'],
    // PIN de cortesías (crear el tuyo o autorizar en la caja)
    [/^(El PIN debe tener|Elige un PIN menos obvio|Escribe el PIN|PIN incorrecto)/, 'pin'],
    // Catálogo
    [/^Escribe un precio válido/, 'precio'],
    [/^El costo no es válido/, 'costo'],
    [/^El stock inicial/, 'stock'],
    [/^El stock mínimo/, 'stockMinimo'],
    [/^Ya hay otro producto con ese código de barras/, 'codigo'],
    [/^La foto debe ser un enlace/, 'imagenUrl'],
    // Promociones (Catálogo) y descuento con PIN (Caja)
    [/^El porcentaje va de/, 'porcentaje'],
    [/^Las piezas que lleva/, 'lleva'],
    [/^Las piezas que paga/, 'paga'],
    [/^(El descuento (va de|es muy chico|debe ser menor)|Escribe de cuánto es el descuento)/, 'valor'],
    // Inventario (movimiento y traspaso)
    [/^(Escribe una cantidad entera|Escribe cuántas piezas pasan)/, 'cantidad'],
    [/^En .+ solo hay \d+ piezas?\.$/, 'cantidad'],
    // Compras, abonos y proveedores
    [/^Elige el proveedor/, 'proveedor'],
    [/^Elige una fecha que no sea futura/, 'dia'],
    [/^La fecha de pago no puede ser antes de la compra/, 'vence'],
    [/^(Escribe el monto|El abono es mayor que lo que se debe)/, 'monto'],
    [/^El RFC no tiene el formato correcto/, 'rfc'],
    [/^Los días de crédito/, 'diasCredito'],
    [/^El sueldo no es válido/, 'sueldo'],
    [/^Escribe en qué se gastó/, 'descripcion'],
    // Renglones de una compra (la lista de productos cuenta como un campo)
    [/^(Agrega al menos un producto|Cada producto necesita|Revisa el costo de cada producto|Hay un producto repetido|La compra no puede ser de \$0)/, 'productos'],
    [/^Elige de qué caja/, 'turno'],
    [/^Elige cómo se pagó/, 'pago'],
    // WhatsApp del negocio y patrocinadores (Cuenta)
    [/^Escribe el número a 10 dígitos/, 'telefono'],
    [/^Pega la dirección del logo/, 'imagenUrl'],
    [/^El enlace debe empezar con https:\/\//, 'enlace'],
    [/^La descripción es muy larga/, 'descripcion'],
    // Versión de la app (Cuenta)
    [/^Escribe el número de versión/, 'version'],
    [/^Escribe la versión como/, 'nombre'],
    // Rentas y pádel (Cobros)
    [/^Escribe a nombre de quién es la renta/, 'cliente'],
    [/^Escribe la hora como/, 'inicio'],
    [/^La renta debe durar entre/, 'minutos'],
    [/^La fecha ya pasó/, 'fecha'],
    [/^El precio no es válido/, 'precio'],
    [/^El precio de .+ no es válido/, 'precios'],
    [/^[^:]+: (escribe las horas como|cierra al menos 1 hora)/, 'horario'],
];

/** Campo de [campos] al que va [error], o '' si va al pie. */
export function campoDeError(error, campos) {
    const msg = String(error || '');
    if (!msg) return '';
    const regla = REGLAS_CAMPO.find(([p]) => p.test(msg));
    return regla && campos.includes(regla[1]) ? regla[1] : '';
}

/** Pone [error] en el formulario [d] y a qué campo va (d.campo). */
export function fijarError(d, error, campos) {
    d.error = error || '';
    d.campo = campoDeError(d.error, campos);
}

/** Al escribir en [campo]: si el error era suyo, se quita (el de otros campos y el del pie se quedan). */
export function limpiarCampo(d, campo) {
    if (d && d.campo === campo) { d.error = ''; d.campo = ''; }
}
