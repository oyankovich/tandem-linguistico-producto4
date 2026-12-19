/**
 * @file Gestión de conexiones WebSocket con Socket.io (Persona 5).
 * @description Autentica cada conexión con el mismo JWT que GraphQL y une el socket
 * a las salas definidas en src/graphql/eventos.js.
 */

import mongoose from 'mongoose';
import Usuario from '../models/usuario.js';
import { verificarToken } from '../graphql/auth.js';
import { SALAS } from '../graphql/eventos.js';

/** Extrae el JWT enviado en auth.token o en la cabecera Authorization. */
function extraerToken(handshake) {
    const tokenAuth = handshake?.auth?.token;
    if (typeof tokenAuth === 'string' && tokenAuth.trim()) {
        return tokenAuth.replace(/^bearer\s+/i, '').trim();
    }

    const authHeader = handshake?.headers?.authorization;
    if (typeof authHeader === 'string' && /^bearer\s+/i.test(authHeader)) {
        return authHeader.replace(/^bearer\s+/i, '').trim();
    }

    return '';
}

/** Crea un error de conexión que el cliente recibe en connect_error. */
function errorConexion(mensaje, codigo) {
    const error = new Error(mensaje);
    error.data = { code: codigo };
    return error;
}

/** Devuelve las salas a las que debe unirse un usuario según su rol. */
export function salasDeUsuario(usuario) {
    const salas = [SALAS.publica, SALAS.usuario(usuario.id)];
    if (usuario.rol === 'admin') {
        salas.push(SALAS.admin);
    }
    return salas;
}

/**
 * Configura el middleware de autenticación y la asignación de salas en Socket.io.
 * @param {import('socket.io').Server} io - Instancia del servidor Socket.io.
 */
export function socketManager(io) {
    io.use(async (socket, next) => {
        try {
            const token = extraerToken(socket.handshake);
            if (!token) {
                return next(errorConexion('Tienes que iniciar sesión', 'NO_AUTH'));
            }

            const payload = verificarToken(token);
            if (!payload?.id || !mongoose.isValidObjectId(payload.id)) {
                return next(errorConexion('Sesión no válida o caducada', 'TOKEN_INVALIDO'));
            }

            const usuario = await Usuario.findById(payload.id).select('email rol').lean();
            if (!usuario) {
                return next(errorConexion('Sesión no válida o caducada', 'TOKEN_INVALIDO'));
            }

            socket.data.usuario = {
                id: String(usuario._id).trim().toLowerCase(),
                email: usuario.email,
                rol: usuario.rol || 'usuario'
            };
            socket.data.expira = payload.exp ? payload.exp * 1000 : null;

            return next();
        } catch (err) {
            console.error('Error de autenticación en Socket.io:', err.message);
            return next(new Error('Error de autenticación en el servidor'));
        }
    });

    io.on('connection', (socket) => {
        const { usuario, expira } = socket.data;
        const salas = salasDeUsuario(usuario);

        socket.join(salas);
        socket.emit('sesion:lista', { email: usuario.email, rol: usuario.rol, salas });

        // Al caducar el JWT se avisa al cliente y se cierra el socket
        let temporizador = null;
        if (expira) {
            const restante = expira - Date.now();
            temporizador = setTimeout(() => {
                socket.emit('sesion:caducada', { mensaje: 'Tu sesión ha caducado. Vuelve a iniciar sesión.' });
                socket.disconnect(true);
            }, Math.max(restante, 0));
        }

        // Latido de aplicación: permite al cliente medir la latencia con acknowledgement
        socket.on('latido', (_datos, responder) => {
            if (typeof responder === 'function') responder({ hora: Date.now() });
        });

        socket.on('disconnect', (motivo) => {
            if (temporizador) clearTimeout(temporizador);
            console.log(`Socket desconectado (${usuario.email}): ${motivo}`);
        });

        console.log(`Socket conectado (${usuario.email}, rol ${usuario.rol}) en salas: ${salas.join(', ')}`);
    });
}

export default socketManager;