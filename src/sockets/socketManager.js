/**
 * @file Gestión de las conexiones en tiempo real con Socket.io (Persona 5).
 * @description Autentica cada conexión WebSocket con el mismo token JWT que usa la API
 * GraphQL y coloca a cada usuario en sus salas (canales):
 *  - "intercambios": sala pública, todos los usuarios con sesión.
 *  - "admin": solo los administradores.
 *  - "usuario:<id>": sala privada de cada usuario.
 *
 * Los eventos los emiten los resolvers de GraphQL a través de eventos.js
 * (intercambio:creado, intercambio:actualizado, intercambio:borrado,
 * intercambio:seleccionado y seleccion:borrada); este módulo solo decide
 * quién está conectado y en qué salas, para que cada evento llegue únicamente
 * a quien tiene permiso para ver esos datos.
 */

import { verificarToken } from '../graphql/auth.js';
import { SALAS } from '../graphql/eventos.js';

/**
 * Obtiene el token JWT de la conexión: primero de handshake.auth (lo que envía
 * realtime.js) y, si no está, de la cabecera Authorization: Bearer <token>.
 * @param {import('socket.io').Socket} socket
 * @returns {string|null}
 */
function extraerToken(socket) {
    const desdeAuth = socket.handshake.auth?.token;
    if (typeof desdeAuth === 'string' && desdeAuth.trim()) return desdeAuth.trim();

    const cabecera = socket.handshake.headers?.authorization || '';
    return cabecera.startsWith('Bearer ') ? cabecera.slice(7).trim() : null;
}

/**
 * Crea un error de conexión que el cliente recibe en el evento connect_error.
 * @param {string} mensaje Texto del error.
 * @param {string} codigo Código que el cliente puede interpretar (NO_AUTH, TOKEN_INVALIDO).
 * @returns {Error}
 */
function errorConexion(mensaje, codigo) {
    const error = new Error(mensaje);
    error.data = { code: codigo };
    return error;
}

/**
 * Middleware de autenticación: se ejecuta antes de aceptar cada conexión.
 * Sin un token válido la conexión se rechaza y el cliente no recibe ningún evento.
 * @param {import('socket.io').Socket} socket
 * @param {(err?: Error) => void} next
 */
export function autenticarSocket(socket, next) {
    const token = extraerToken(socket);
    if (!token) return next(errorConexion('Tienes que iniciar sesión', 'NO_AUTH'));

    const usuario = verificarToken(token);
    if (!usuario?.id) return next(errorConexion('Sesión no válida o caducada', 'TOKEN_INVALIDO'));

    socket.data.usuario = { id: String(usuario.id), email: usuario.email, rol: usuario.rol };
    socket.data.expira = usuario.exp ? usuario.exp * 1000 : null;
    return next();
}

/**
 * Devuelve las salas a las que debe unirse un usuario según su rol.
 * @param {{id: string, rol: string}} usuario Datos del token.
 * @returns {string[]}
 */
export function salasDeUsuario(usuario) {
    const salas = [SALAS.publica, SALAS.usuario(usuario.id)];
    if (usuario.rol === 'admin') salas.push(SALAS.admin);
    return salas;
}

/**
 * Registra el middleware y los manejadores de conexión en el servidor Socket.io.
 * @param {import('socket.io').Server} io Instancia creada en src/index.js.
 * @returns {import('socket.io').Server} La misma instancia, ya configurada.
 */
export function configurarSockets(io) {
    io.use(autenticarSocket);

    io.on('connection', socket => {
        const { usuario, expira } = socket.data;
        const salas = salasDeUsuario(usuario);
        socket.join(salas);

        // Confirma al cliente en qué salas está (sirve para mostrarlo y para depurar)
        socket.emit('sesion:lista', { email: usuario.email, rol: usuario.rol, salas });

        // El token JWT caduca: al llegar ese momento se cierra el socket para que no
        // siga recibiendo datos con una sesión que ya no es válida.
        let temporizador = null;
        if (expira) {
            const restante = expira - Date.now();
            temporizador = setTimeout(() => {
                socket.emit('sesion:caducada', { mensaje: 'Tu sesión ha caducado. Vuelve a iniciar sesión.' });
                socket.disconnect(true);
            }, Math.max(restante, 0));
        }

        // Latido de aplicación: el cliente mide la latencia con un acknowledgement
        socket.on('latido', (_datos, responder) => {
            if (typeof responder === 'function') responder({ hora: Date.now() });
        });

        socket.on('disconnect', motivo => {
            if (temporizador) clearTimeout(temporizador);
            console.log(`Socket desconectado (${usuario.email}): ${motivo}`);
        });

        console.log(`Socket conectado (${usuario.email}, rol ${usuario.rol}) en salas: ${salas.join(', ')}`);
    });

    return io;
}
