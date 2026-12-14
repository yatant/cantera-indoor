// Diálogo de alta y edición de jugadores, compartido por Lista y Posibles duplicados.
// [s] es el estado de la página: necesita `lista` (todos los jugadores) y `dialogo`.
import { crearJugador, editarJugador, esDuplicado, limpiarNombre } from '../comun/liga.js';

export const anioActual = new Date().getFullYear();

export function crearEditor({ s, msj, avisar, usuario }) {
    const abrir = (j = null, nombre = '') => (s.dialogo = {
        j, nombre: j ? j.nombre : limpiarNombre(nombre), anio: j?.anioNacimiento ? String(j.anioNacimiento) : '', error: '', campo: '', enviando: false,
    });
    async function guardar() {
        const d = s.dialogo, anio = Number(d.anio), nombre = limpiarNombre(d.nombre);
        // El error va junto a su campo (como isError + supportingText en CrearJugadorDialog de la app)
        d.campo = !nombre ? 'nombre' : !Number.isInteger(anio) || anio < 1930 || anio > anioActual ? 'anio' : !d.j && esDuplicado(s.lista, nombre, anio) ? 'nombre' : '';
        d.error = !nombre ? 'Escribe el nombre completo.'
            : d.campo === 'anio' ? `Escribe un año entre 1930 y ${anioActual}.`
            : d.campo ? 'Ya existe un jugador con ese nombre y año de nacimiento.' : '';
        if (d.error) return;
        d.enviando = true;
        try {
            if (d.j) { await editarJugador(d.j, nombre, anio, s.lista, usuario()); avisar('Jugador actualizado'); }
            else { await crearJugador(nombre, anio); avisar(`${nombre} agregado`); }
            s.dialogo = null;
        } catch (e) { d.campo = ''; d.error = msj(e); d.enviando = false; }
    }
    return { abrir, guardar };
}
