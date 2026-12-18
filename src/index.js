/**
 * @file Punto de entrada principal del servidor FullStack (Express + GraphQL + Socket.io).
 * @description Sirve el frontend estático desde /public, expone la API GraphQL en /graphql
 * con extracción de sesión JWT y prepara el servidor HTTP para WebSockets en tiempo real.
 */

import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createHandler } from 'graphql-http/lib/use/express';
import { Server } from 'socket.io';
import { connectDB } from './config/db.js';
import { verificarToken } from './graphql/auth.js';
import { schema } from './graphql/schema.js';
<<<<<<< HEAD
import { socketManager } from './sockets/socketManager.js';
=======
import { configurarSockets } from './sockets/socketManager.js';
>>>>>>> 708e936cd22d734d1fd6f2df4e11a7ea81cf50ca

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
    // Mensajes de latido del propio Socket.io para detectar conexiones caídas
    pingInterval: 25000,
    pingTimeout: 20000,
    // Recupera los eventos perdidos si la conexión se corta menos de 2 minutos
    connectionStateRecovery: { maxDisconnectionDuration: 2 * 60 * 1000, skipMiddlewares: false }
});
configurarSockets(io);

socketManager(io);

app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

app.all('/graphql', createHandler({
    schema,
    context: (req) => {
        const authHeader = req.headers?.authorization || req.raw?.headers?.authorization || '';
        let usuario = null;

        if (/^bearer\s+/i.test(authHeader)) {
            const token = authHeader.replace(/^bearer\s+/i, '').trim();
            if (token) {
                try {
                    usuario = verificarToken(token);
                } catch {
                    usuario = null;
                }
            }
        }

        return { usuario, io };
    }
}));

app.use((err, _req, res, _next) => {
    console.error('Error interno en el servidor:', err.message);
    res.status(500).json({ error: 'Error interno del servidor' });
});

const PORT = process.env.PORT || 3000;

connectDB()
    .then(() => {
        httpServer.listen(PORT, () => {
            console.log(`Servidor FullStack activo en http://localhost:${PORT}`);
            console.log(`Endpoint GraphQL disponible en http://localhost:${PORT}/graphql`);
        });
    })
    .catch((err) => {
        console.error('No se pudo iniciar el servidor:', err.message);
        process.exit(1);
    });