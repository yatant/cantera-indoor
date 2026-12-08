-- Juego gacha, fase 4: sobres que abre el Worker (pestaña «Guardado y sync», regla 13: anti-trampas fuerte).
-- contador = sobres desde la última leyenda (garantía cada 60); gastado = diamantes gastados en sobres en
-- total (el /sync revisa que cuadre con lo que dice el teléfono); gratis_dia = día UTC del último sobre gratis.
CREATE TABLE IF NOT EXISTS sobres (
    uid TEXT PRIMARY KEY,
    contador INTEGER NOT NULL DEFAULT 0,
    gastado INTEGER NOT NULL DEFAULT 0,
    gratis_dia TEXT,
    abiertos INTEGER NOT NULL DEFAULT 0
);
