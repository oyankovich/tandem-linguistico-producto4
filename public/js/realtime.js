/**
<<<<<<< HEAD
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
=======
 * @file Cliente de tiempo real con Socket.io (Persona 5).
 * @description Abre una conexión WebSocket autenticada con el token JWT de la sesión y
 * reparte los eventos del servidor a la página que la usa (dashboard o intercambios).
 *
 * Además:
 *  - muestra en la barra de navegación el estado de la conexión (en directo, reconectando, sin conexión),
 *  - se reconecta sola con espera progresiva si se corta la red,
 *  - si al reconectar se han podido perder eventos, pide a la página que recargue sus datos,
 *  - cierra la sesión si el servidor rechaza el token o avisa de que ha caducado,
 *  - mide la latencia con un latido periódico.
 *
 * Requiere cargar antes, en el HTML: <script src="/socket.io/socket.io.js"></script>
 */

import { obtenerToken } from './graphql.js';
import { cerrarSesion } from './almacenaje.js';

/** Eventos que emite el servidor (src/graphql/eventos.js). */
export const EVENTOS = Object.freeze({
    creado: 'intercambio:creado',
    actualizado: 'intercambio:actualizado',
    borrado: 'intercambio:borrado',
    seleccionado: 'intercambio:seleccionado',
    seleccionBorrada: 'seleccion:borrada'
});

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

/**
 * Crea (una sola vez) el indicador de conexión junto al usuario de la barra de navegación.
 * @returns {HTMLElement}
 */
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

/**
 * Cambia el texto, el color y la descripción del indicador.
 * @param {HTMLElement} indicador
 * @param {keyof ESTADOS} estado
 * @param {string} [detalle] Texto extra para el título (tooltip).
 */
function pintarEstado(indicador, estado, detalle = '') {
    const { texto, clase } = ESTADOS[estado];
    indicador.className = `badge rounded-pill ms-3 ${clase}`;
    indicador.textContent = `● ${texto}`;
    indicador.title = detalle || texto;
}

/**
 * Muestra un aviso breve en la esquina de la pantalla (no mueve el contenido).
 * @param {string} texto
 * @param {'info'|'success'|'warning'|'danger'} [tipo='info']
 */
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
 * Conecta la página al servidor de tiempo real.
 * @param {Object} opciones
 * @param {Object<string, Function>} [opciones.manejadores] Función por evento: { 'intercambio:creado': datos => {...} }.
 * @param {Function} [opciones.alReconectar] Se llama si, tras un corte, no se han podido recuperar los eventos perdidos.
 * @returns {import('socket.io-client').Socket|null} El socket, o null si no hay sesión o no se ha cargado Socket.io.
 */
export function conectarTiempoReal({ manejadores = {}, alReconectar } = {}) {
    if (typeof window.io !== 'function') {
        console.warn('Tiempo real desactivado: falta cargar /socket.io/socket.io.js en el HTML');
        return null;
    }
    if (!obtenerToken()) return null;

    const indicador = crearIndicador();
    pintarEstado(indicador, 'conectando');

    const socket = window.io({
        // Función: en cada reconexión se envía el token que haya en ese momento
        auth: enviar => enviar({ token: obtenerToken() }),
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1000,      // primer reintento al segundo...
        reconnectionDelayMax: 10000,  // ...y nunca más de 10 s entre intentos
        randomizationFactor: 0.5      // evita que todos los clientes reintenten a la vez
    });

    let huboCorte = false;

    // Equivalente a onopen
    socket.on('connect', () => {
        pintarEstado(indicador, 'conectado');
        // Si el servidor no ha podido reenviar lo que pasó durante el corte, se recargan los datos
        if (huboCorte && !socket.recovered && typeof alReconectar === 'function') {
            alReconectar();
            notificar('Conexión recuperada. Datos actualizados.', 'success');
        }
        huboCorte = false;
    });

    // Equivalente a onclose
    socket.on('disconnect', motivo => {
        huboCorte = true;
        // "io server disconnect": lo ha cerrado el servidor (sesión caducada) y no se reintenta
        pintarEstado(indicador, motivo === 'io server disconnect' ? 'desconectado' : 'reconectando', `Conexión cerrada: ${motivo}`);
    });

    socket.io.on('reconnect_attempt', intento => {
        pintarEstado(indicador, 'reconectando', `Reintento número ${intento}`);
    });

    socket.on('connect_error', error => {
        if (ERRORES_DE_SESION.includes(error.data?.code)) {
            pintarEstado(indicador, 'desconectado', error.message);
            socket.disconnect();
            cerrarSesion();
            window.location.href = 'login.html';
            return;
        }
        pintarEstado(indicador, 'reconectando', `No se puede conectar: ${error.message}`);
    });

    socket.on('sesion:caducada', ({ mensaje }) => {
        notificar(mensaje, 'warning');
        cerrarSesion();
        setTimeout(() => { window.location.href = 'login.html'; }, 2500);
    });

    // Equivalente a onmessage: cada evento va a su manejador
    for (const [evento, manejador] of Object.entries(manejadores)) {
        socket.on(evento, datos => {
            try {
                manejador(datos);
            } catch (error) {
                console.error(`Error al procesar el evento ${evento}:`, error);
>>>>>>> 708e936cd22d734d1fd6f2df4e11a7ea81cf50ca
            }
        });
    }

<<<<<<< HEAD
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
=======
    // Latido de aplicación: mide la latencia y la muestra en el indicador
    const latido = setInterval(() => {
        if (!socket.connected) return;
        const inicio = Date.now();
        socket.timeout(5000).emit('latido', {}, error => {
            if (!error) pintarEstado(indicador, 'conectado', `En directo · latencia ${Date.now() - inicio} ms`);
        });
    }, INTERVALO_LATIDO_MS);

    window.addEventListener('beforeunload', () => {
        clearInterval(latido);
        socket.close();
    });

    return socket;
}
>>>>>>> 708e936cd22d734d1fd6f2df4e11a7ea81cf50ca
