/**
 * @file Cliente WebSocket en tiempo real con Socket.io (Persona 5).
 * @description Abre una conexión autenticada con el JWT de localStorage, invalida
 * la caché GraphQL al recibir eventos del servidor y reenvía los deltas a la vista.
 */

import { obtenerToken, limpiarCacheGraphQL } from './graphql.js';
import { cerrarSesion } from './almacenaje.js';

export const EVENTOS_TIEMPO_REAL = [
    'intercambio:creado',
    'intercambio:actualizado',
    'intercambio:borrado',
    'intercambio:seleccionado',
    'seleccion:borrada'
];

let socketActivo = null;

/**
 * Conecta con Socket.io usando el JWT guardado en localStorage.
 * @param {object} [opciones]
 * @param {(evento: string, datos: object) => void} [opciones.onCambio] - Callback general tras invalidar caché.
 * @param {Record<string, (datos: object) => void>} [opciones.manejadores] - Callbacks por nombre de evento (deltas).
 * @param {() => void} [opciones.onReconexion] - Se ejecuta al reconectar tras una caída.
 * @returns {object|null} Instancia de socket o null si no hay token o falta /socket.io/socket.io.js.
 */
export function iniciarTiempoReal({ onCambio, manejadores = {}, onReconexion } = {}) {
    if (typeof window.io !== 'function') {
        console.warn('No se ha cargado /socket.io/socket.io.js en esta página.');
        return null;
    }

    const token = obtenerToken();
    if (!token) {
        return null;
    }

    detenerTiempoReal();

    const socket = window.io({
        auth: { token }
    });

    let yaConecto = false;

    socket.on('connect', () => {
        if (yaConecto) {
            limpiarCacheGraphQL();
            if (typeof onReconexion === 'function') {
                onReconexion();
            }
        }
        yaConecto = true;
    });

    for (const evento of EVENTOS_TIEMPO_REAL) {
        socket.on(evento, (datos) => {
            limpiarCacheGraphQL();

            const manejador = manejadores[evento];
            if (typeof manejador === 'function') {
                manejador(datos);
            }
            if (typeof onCambio === 'function') {
                onCambio(evento, datos);
            }
        });
    }

    socket.on('connect_error', (err) => {
        if (err?.message?.includes('Tienes que iniciar sesión')) {
            detenerTiempoReal();
            cerrarSesion();
            window.location.href = 'login.html';
        }
    });

    socketActivo = socket;
    return socket;
}

/** Cierra la conexión Socket.io activa si existe. */
export function detenerTiempoReal() {
    if (socketActivo) {
        socketActivo.removeAllListeners();
        socketActivo.disconnect();
        socketActivo = null;
    }
}