// Datos de prueba para los emuladores locales (no toca la base real).
// Uso, con los emuladores corriendo:  node scripts/sembrar-emulador.mjs   (FIRESTORE_PUERTO=8180 si usas otro puerto)
// Crea tres cuentas (admin, cajero y árbitro) con contraseña "prueba123", dos puntos de venta y unos productos.
import { repartir, idParte } from '../public/js/public-index/partes-jugadores.js';

const PROYECTO = 'cantera-indoor';
const AUTH = 'http://127.0.0.1:9099';
const FS = `http://127.0.0.1:${process.env.FIRESTORE_PUERTO || 8080}/v1/projects/${PROYECTO}/databases/(default)/documents`;
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };

const valor = (v) => typeof v === 'string' ? { stringValue: v }
    : typeof v === 'boolean' ? { booleanValue: v }
    : Number.isInteger(v) ? { integerValue: String(v) }
    : typeof v === 'number' ? { doubleValue: v }
    : Array.isArray(v) ? { arrayValue: { values: v.map(valor) } }
    : v === null ? { nullValue: null }
    : { mapValue: { fields: campos(v) } };
const campos = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, valor(v)]));

async function poner(ruta, datos) {
    const r = await fetch(`${FS}/${ruta}`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: campos(datos) }) });
    if (!r.ok) throw new Error(`${ruta}: ${r.status} ${await r.text()}`);
}

async function cuenta(email, nombre, rol) {
    let r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=x`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'prueba123', returnSecureToken: true }),
    });
    let j = await r.json();
    if (j.error?.message === 'EMAIL_EXISTS') {
        r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password: 'prueba123', returnSecureToken: true }),
        });
        j = await r.json();
    }
    await poner(`usuarios/${j.localId}`, { nombre, email, rol, activo: true });
    console.log(`${rol}: ${email} / prueba123`);
}

await cuenta('admin@prueba.test', 'Admin Prueba', 'admin');
await cuenta('cajero@prueba.test', 'Cajero Prueba', 'cajero');
await cuenta('arbitro@prueba.test', 'Árbitro Prueba', 'arbitro');
const productos = [
    ['coca', 'Coca-Cola 600 ml', 'Bebidas', 2500, 1400, 30],
    ['agua', 'Agua 1 L', 'Bebidas', 1800, 800, 40],
    ['gatorade', 'Gatorade', 'Bebidas', 3000, 1800, 3],
    ['papas', 'Papas', 'Botanas', 2000, 1100, 25],
];
// Dos puntos de venta. Los dos primeros productos quedan como «de antes» (solo `stock`, que es del principal)
// para probar que el admin los migra solo; los otros ya traen existencias por punto.
await poner('pos_puntos/principal', { nombre: 'Principal', activo: true });
await poner('pos_puntos/cancha', { nombre: 'Barra cancha', activo: true });
for (const [k, [id, nombre, categoria, precioCent, costoCent, stock]] of productos.entries()) {
    const inventario = k < 2 ? { stock } : { existencias: { principal: stock, cancha: Math.ceil(stock / 2) } };
    await poner(`pos_productos/${id}`, { nombre, codigo: '', categoria, precioCent, costoCent, ...inventario, stockMinimo: 5, activo: true, vendidos: 0 });
}
// Torneo con cuotas, equipos y un partido jugado (para Torneos, Jornada, Partidos y Cobros)
const eq = (nombre, jugadores) => ({ nombre, jugadores: jugadores.map((n, i) => ({ nombre: n, jugadorId: `${nombre.slice(0, 3).toLowerCase()}${i}` })) });
const equipos = [
    eq('TIGRES', ['ANA LOPEZ', 'BETO RUIZ', 'CARLOS DIAZ']), eq('HALCONES', ['DANIEL SOTO', 'EDGAR MORA', 'FER LUNA']),
    eq('PUMAS', ['GABY CRUZ', 'HUGO PAZ', 'IVAN REY']), eq('LOBOS', ['JUAN VEGA', 'KARLA SOL', 'LUIS MAR']),
];
await poner('torneos/liga-prueba', {
    nombre: 'Liga Prueba', status: 'activo', cancha: 'rapido', equipos,
    horariosPermitidos: ['Lunes-20:00', 'Lunes-20:50', 'Martes-20:30', 'Miércoles-20:30'],
    cuotas: { inscripcionCent: 150000, arbitrajeCent: 30000 },
    games: [{
        timestamp: new Date().toISOString(),
        local: { nombre: 'TIGRES', jugadores: [{ nombre: 'ANA LOPEZ', jugadorId: 'tig0', goles: 2 }, { nombre: 'BETO RUIZ', jugadorId: 'tig1' }] },
        visitor: { nombre: 'HALCONES', jugadores: [{ nombre: 'DANIEL SOTO', jugadorId: 'hal0', goles: 1 }] },
    }],
});
const jugadores = {};
for (const e of equipos) for (const j of e.jugadores) {
    jugadores[j.jugadorId] = { nombre: j.nombre, anioNacimiento: 2000, partidos: 0, goles: 0, faltas: 0, torneos: 0, campeonatos: 0, campeonGoleador: 0, mvp: 0 };
    await poner(`jugadores/${j.jugadorId}`, { ...jugadores[j.jugadorId], nombreBusqueda: j.nombre });
}
// Resumen de la web repartido en partes según la primera letra del id (public-index/partes-jugadores.js)
const partes = repartir(jugadores);
for (let n = 0; n < partes.length; n++) {
    await poner(`resumen/${idParte(n)}`, { jugadores: partes[n], ...(n === 0 ? { actualizado: new Date().toISOString() } : {}) });
}
console.log('Listo');
