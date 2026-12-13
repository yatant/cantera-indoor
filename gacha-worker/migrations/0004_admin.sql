-- Administrador del juego: cuentas bloqueadas y registro de lo que hace el administrador.
ALTER TABLE usuarios ADD COLUMN bloqueado INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS admin_registro (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cuando INTEGER NOT NULL,
    usuario TEXT NOT NULL,
    accion TEXT NOT NULL,
    detalle TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS admin_registro_cuando ON admin_registro (cuando);
