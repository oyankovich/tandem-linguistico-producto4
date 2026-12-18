/**
 * @file Envío de eventos en tiempo real por salas de Socket.io (Persona 3).
 * @description Cada evento solo llega a quien puede ver ese dato, así no se filtran
 * intercambios pendientes a usuarios que no deberían verlos:
 * - Sala pública ("intercambios"): todos los usuarios con sesión. Solo recibe intercambios aceptados.
 * - Sala "admin": los administradores. Reciben también los pendientes y rechazados.
 * - Sala privada ("usuario:<id>"): el propio usuario. Recibe lo suyo y su selección.
 *
 * Se envían cargas mínimas (deltas): solo los datos que el frontend necesita para
 * actualizar la pantalla, nunca el documento completo.
 * Las salas las crea la Persona 5 en socketManager.js.
 */

/** Normaliza un ID a cadena en minúsculas sin espacios. */
const normalizarId = id => String(id).trim().toLowerCase();

/** Nombres de las salas. Tienen que coincidir con los de socketManager.js. */
export const SALAS = {
    publica: 'intercambios',
    admin: 'admin',
    usuario: id => `usuario:${normalizarId(id)}`
};

/** Datos mínimos de un intercambio para pintarlo (sin email ni datos de moderación; incluye creadoPor para filtros y permisos en vivo). */
function datosMinimos(intercambio) {
    return {
        id: normalizarId(intercambio._id),
        titulo: intercambio.titulo,
        idioma: intercambio.idioma,
        nivel: intercambio.nivel,
        tipo: intercambio.tipo,
        fecha: intercambio.fecha,
        descripcion: intercambio.descripcion,
        estado: intercambio.estado,
        creadoPor: intercambio.creadoPor ? normalizarId(intercambio.creadoPor) : null
    };
}

/** Salas que siempre pueden ver un intercambio: los admins y su autor. */
function salasPrivadas(intercambio) {
    const salas = [SALAS.admin];
    if (intercambio.creadoPor) {
        salas.push(SALAS.usuario(intercambio.creadoPor));
    }
    return salas;
}

/**
 * Emite un evento de intercambio creado o actualizado.
 * - Admins y autor: reciben los datos mínimos.
 * - Sala pública: los recibe solo si está aceptado. Si antes era público y ha dejado
 *   de estarlo (rechazado o vuelve a pendiente), solo recibe el id y el estado para
 *   quitarlo de la pantalla, sin el resto de datos.
 * @param {object} context - contexto de GraphQL (lleva io)
 * @param {string} evento - 'intercambio:creado' o 'intercambio:actualizado'
 * @param {object} intercambio - intercambio afectado
 * @param {boolean} [estabaAceptado=false] - true si antes del cambio era público
 */
export function emitirIntercambio(context, evento, intercambio, estabaAceptado = false) {
    if (!context.io) return;
    const datos = datosMinimos(intercambio);

    if (intercambio.estado === 'aceptado') {
        // Si un socket está en varias salas, Socket.io solo se lo envía una vez
        context.io.to([...salasPrivadas(intercambio), SALAS.publica]).emit(evento, datos);
        return;
    }

    context.io.to(salasPrivadas(intercambio)).emit(evento, datos);
    if (estabaAceptado) {
        context.io.to(SALAS.publica).except(salasPrivadas(intercambio))
            .emit(evento, { id: datos.id, estado: datos.estado });
    }
}

/** Avisa de que se ha borrado un intercambio (solo hace falta el id). */
export function emitirBorrado(context, intercambio) {
    if (!context.io) return;
    const salas = salasPrivadas(intercambio);
    if (intercambio.estado === 'aceptado') salas.push(SALAS.publica);
    context.io.to(salas).emit('intercambio:borrado', { id: normalizarId(intercambio._id) });
}

/** La selección es privada: solo se avisa al propio usuario. */
export function emitirSeleccion(context, usuarioId, evento, intercambio) {
    if (!context.io || !usuarioId) return;
    const carga = evento === 'seleccion:borrada'
        ? { id: normalizarId(intercambio) }
        : datosMinimos(intercambio);
    context.io.to(SALAS.usuario(usuarioId)).emit(evento, carga);
}