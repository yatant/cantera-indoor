// Juego gacha: copia local en IndexedDB (pestaña «Guardado y sync», regla 4). Un almacén clave → valor
// con: usuario, token, llave, dispositivo, catalogo, pendiente y rechazo. Si el navegador no deja usar
// IndexedDB (modo privado viejo), se guarda en memoria mientras dure la pestaña.
const BASE = 'copaGacha', ALMACEN = 'kv';
let abierta = null;
const memoria = new Map();

function abrir() {
    if (abierta) return abierta;
    abierta = new Promise((resolver) => {
        try {
            const pet = indexedDB.open(BASE, 1);
            pet.onupgradeneeded = () => pet.result.createObjectStore(ALMACEN);
            pet.onsuccess = () => resolver(pet.result);
            pet.onerror = () => resolver(null);
        } catch { resolver(null); }
    });
    return abierta;
}

async function operar(modo, fn) {
    const db = await abrir();
    if (!db) return fn(null);
    return new Promise((resolver, rechazar) => {
        const tx = db.transaction(ALMACEN, modo);
        const pet = fn(tx.objectStore(ALMACEN));
        tx.oncomplete = () => resolver(pet?.result);
        tx.onerror = () => rechazar(tx.error);
    });
}

export async function leer(clave) {
    try {
        const r = await operar('readonly', (s) => (s ? s.get(clave) : null));
        return r === undefined ? (memoria.get(clave) ?? null) : r;
    } catch { return memoria.get(clave) ?? null; }
}

export async function guardar(clave, valor) {
    memoria.set(clave, valor);
    try { await operar('readwrite', (s) => s?.put(valor, clave)); } catch { /* se queda en memoria */ }
}

export async function borrar(clave) {
    memoria.delete(clave);
    try { await operar('readwrite', (s) => s?.delete(clave)); } catch { /* nada */ }
}
