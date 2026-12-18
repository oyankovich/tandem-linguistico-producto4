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

/**
 * Configura el middleware de autenticación y la asignación de salas en Socket.io.
 * @param {import('socket.io').Server} io - Instancia del servidor Socket.io.
 */
export function socketManager(io) {
    io.use(async (socket, next) => {
        try {
            const token = extraerToken(socket.handshake);
            if (!token) {
                return next(new Error('Tienes que iniciar sesión'));
            }

            const payload = verificarToken(token);
            if (!payload?.id || !mongoose.isValidObjectId(payload.id)) {
                return next(new Error('Tienes que iniciar sesión'));
            }

            const usuario = await Usuario.findById(payload.id).select('rol').lean();
            if (!usuario) {
                return next(new Error('Tienes que iniciar sesión'));
            }

            socket.data.usuario = {
                id: String(usuario._id).trim().toLowerCase(),
                rol: usuario.rol || 'usuario'
            };

            return next();
        } catch (err) {
            console.error('Error de autenticación en Socket.io:', err.message);
            return next(new Error('Error de autenticación en el servidor'));
        }
    });

    io.on('connection', (socket) => {
        const { id, rol } = socket.data.usuario;
        const salas = [SALAS.publica, SALAS.usuario(id)];

        socket.join(SALAS.publica);
        socket.join(SALAS.usuario(id));

        if (rol === 'admin') {
            socket.join(SALAS.admin);
            salas.push(SALAS.admin);
        }

        console.log(`Socket conectado (${socket.id}) en salas: ${salas.join(', ')}`);

        socket.on('disconnect', () => {
            console.log(`Socket desconectado (${socket.id})`);
        });
    });
}

export default socketManager;