/**
 * @file Cliente WebSocket en tiempo real con Socket.io (Persona 5).
 * @description Abre una conexión autenticada con el JWT de localStorage, invalida
 * la caché GraphQL al recibir eventos del servidor, muestra el estado de conexión
 * y reenvía los deltas a la vista.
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

/** Códigos con los que el servidor rechaza una conexión sin sesión válida. */
const ERRORES_DE_SESION = ['NO_AUTH', 'TOKEN_INVALIDO'];

/** Cada cuánto se mide la latencia con el servidor. */
const INTERVALO_LATIDO_MS = 30000;

/** Aspecto del indicador para cada estado de la conexión. */
const ESTADOS = {
    conectando: { texto: 'Conectando…', clase: 'text-bg-secondary' },
    conectado: { texto: 'En directo', clase: 'text-bg-success' },
    reconectando: { texto: 'Reconectando…', clase: 'text-bg-warning' },
    desconectado: { texto: 'Sin conexión', clase: 'text-bg-danger' }
};

let socketActivo = null;
let latidoActivo = null;
let listenerUnloadActivo = null;
let timerCaducidad = null;

/** Crea (una sola vez) el indicador de conexión junto al usuario de la navbar. */
function crearIndicador() {
    let indicador = document.getElementById('estadoTiempoReal');
    if (indicador) return indicador;

    indicador = document.createElement('span');
    indicador.id = 'estadoTiempoReal';
    indicador.className = 'badge rounded-pill ms-3';
    indicador.setAttribute('role', 'status');
    indicador.setAttribute('aria-live', 'polite');

    const referencia = document.getElementById('usuarioNav');
    if (referencia) referencia.insertAdjacentElement('afterend', indicador);
    else document.body.prepend(indicador);
    return indicador;
}

/** Cambia el texto, el color y la descripción del indicador. */
function pintarEstado(indicador, estado, detalle = '') {
    const { texto, clase } = ESTADOS[estado];
    indicador.className = `badge rounded-pill ms-3 ${clase}`;
    indicador.textContent = `● ${texto}`;
    indicador.title = detalle || texto;
}

/** Muestra un aviso breve en la esquina inferior izquierda sin mover el contenido. */
export function notificar(texto, tipo = 'info') {
    let zona = document.getElementById('avisosTiempoReal');
    if (!zona) {
        zona = document.createElement('div');
        zona.id = 'avisosTiempoReal';
        zona.setAttribute('aria-live', 'polite');
        zona.style.cssText = 'position:fixed;left:20px;bottom:20px;z-index:1080;max-width:360px;display:flex;flex-direction:column;gap:8px;';
        document.body.appendChild(zona);
    }

    const aviso = document.createElement('div');
    aviso.className = `alert alert-${tipo} py-2 px-3 mb-0 shadow-sm small`;
    aviso.textContent = texto;
    zona.appendChild(aviso);
    setTimeout(() => aviso.remove(), 4000);
}

/**
 * Conecta con Socket.io usando el JWT guardado en localStorage.
 * @param {object} [opciones]
 * @param {(evento: string, datos: object) => void} [opciones.onCambio] - Callback general tras invalidar caché.
 * @param {Record<string, (datos: object) => void>} [opciones.manejadores] - Callbacks por nombre de evento (deltas).
 * @param {() => void} [opciones.onReconexion] - Se ejecuta al reconectar si no se recuperaron los eventos perdidos.
 * @returns {object|null} Instancia de socket o null si no hay token o falta /socket.io/socket.io.js.
 */
export function iniciarTiempoReal({ onCambio, manejadores = {}, onReconexion } = {}) {
    if (typeof window.io !== 'function') {
        console.warn('No se ha cargado /socket.io/socket.io.js en esta página.');
        return null;
    }

    if (!obtenerToken()) {
        return null;
    }

    detenerTiempoReal();

    const indicador = crearIndicador();
    pintarEstado(indicador, 'conectando');

    const socket = window.io({
        // Función: en cada reconexión se envía el token actual
        auth: enviar => enviar({ token: obtenerToken() }),
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 10000,
        randomizationFactor: 0.5
    });

    let huboCorte = false;

    socket.on('connect', () => {
        pintarEstado(indicador, 'conectado');
        // Si el servidor no pudo reenviar lo ocurrido durante el corte, se recargan los datos sin caché
        if (huboCorte && !socket.recovered) {
            limpiarCacheGraphQL();
            if (typeof onReconexion === 'function') {
                onReconexion();
            }
            notificar('Conexión recuperada. Datos actualizados.', 'success');
        }
        huboCorte = false;
    });

    socket.on('disconnect', (motivo) => {
        huboCorte = true;
        pintarEstado(
            indicador,
            motivo === 'io server disconnect' ? 'desconectado' : 'reconectando',
            `Conexión cerrada: ${motivo}`
        );
    });

    socket.io.on('reconnect_attempt', (intento) => {
        pintarEstado(indicador, 'reconectando', `Reintento número ${intento}`);
    });

    for (const evento of EVENTOS_TIEMPO_REAL) {
        socket.on(evento, (datos) => {
            limpiarCacheGraphQL();

            try {
                const manejador = manejadores[evento];
                if (typeof manejador === 'function') {
                    manejador(datos);
                }
                if (typeof onCambio === 'function') {
                    onCambio(evento, datos);
                }
            } catch (error) {
                console.error(`Error al procesar el evento ${evento}:`, error);
            }
        });
    }

    socket.on('connect_error', (err) => {
        if (
            ERRORES_DE_SESION.includes(err.data?.code)
            || err?.message?.includes('Tienes que iniciar sesión')
        ) {
            pintarEstado(indicador, 'desconectado', err.message);
            detenerTiempoReal();
            cerrarSesion();
            window.location.href = 'login.html';
            return;
        }
        pintarEstado(indicador, 'reconectando', `No se puede conectar: ${err.message}`);
    });

    socket.on('sesion:caducada', ({ mensaje } = {}) => {
        notificar(mensaje || 'Tu sesión ha caducado. Vuelve a iniciar sesión.', 'warning');
        cerrarSesion();
        clearTimeout(timerCaducidad);
        timerCaducidad = setTimeout(() => {
            window.location.href = 'login.html';
        }, 2500);
    });

    latidoActivo = setInterval(() => {
        if (!socket.connected) return;
        const inicio = Date.now();
        socket.timeout(5000).emit('latido', {}, (error) => {
            if (!error) {
                pintarEstado(indicador, 'conectado', `En directo · latencia ${Date.now() - inicio} ms`);
            }
        });
    }, INTERVALO_LATIDO_MS);

    listenerUnloadActivo = () => {
        detenerTiempoReal();
    };
    window.addEventListener('beforeunload', listenerUnloadActivo);

    socketActivo = socket;
    return socket;
}

/** Cierra la conexión Socket.io activa si existe y limpia temporizadores. */
export function detenerTiempoReal() {
    if (latidoActivo) {
        clearInterval(latidoActivo);
        latidoActivo = null;
    }
    if (timerCaducidad) {
        clearTimeout(timerCaducidad);
        timerCaducidad = null;
    }
    if (listenerUnloadActivo) {
        window.removeEventListener('beforeunload', listenerUnloadActivo);
        listenerUnloadActivo = null;
    }
    if (socketActivo) {
        socketActivo.io.off('reconnect_attempt');
        socketActivo.removeAllListeners();
        socketActivo.disconnect();
        socketActivo = null;
    }
}