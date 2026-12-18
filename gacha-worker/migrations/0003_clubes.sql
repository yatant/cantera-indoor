-- Juego gacha, fase 5: clubes (jefe y guerra van en clubes.datos como JSON) y control del resumen diario.

CREATE TABLE IF NOT EXISTS clubes (
    id TEXT PRIMARY KEY,          -- también es el código para unirse (6 letras/números)
    nombre TEXT NOT NULL,
    lider TEXT NOT NULL,
    creado INTEGER NOT NULL,
    datos TEXT NOT NULL           -- { jefe: { semana, vida, danos, dias, cobrados }, guerra: { semana, puntos, combates } }
);

CREATE TABLE IF NOT EXISTS club_miembros (
    uid TEXT PRIMARY KEY,
    club TEXT NOT NULL,
    desde INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS club_miembros_club ON club_miembros (club);

-- Valores sueltos del Worker (p. ej. hasta dónde llegó el último resumen diario)
CREATE TABLE IF NOT EXISTS meta (
    clave TEXT PRIMARY KEY,
    valor TEXT NOT NULL
);
