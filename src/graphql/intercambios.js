/**
 * @file Módulo GraphQL de intercambios de idiomas (Persona 3).
 * @description Migración del módulo de intercambios del Producto 3 a Mongoose.
 * Las validaciones de los campos ahora están en el modelo (src/models/intercambio.js).
 *
 * Reglas de acceso:
 * - Cualquier usuario con sesión puede crear intercambios (se crean "pendiente").
 * - Un usuario normal solo ve los intercambios aceptados y los suyos.
 * - El administrador ve todos y es el único que puede aceptarlos o rechazarlos.
 * - Solo el autor o el administrador pueden editar o borrar un intercambio.
 *
 * Tiempo real: al crear, modificar o borrar un intercambio se emite un evento
 * con Socket.io a las salas que corresponden (ver eventos.js).
 */

import {
    GraphQLObjectType,
    GraphQLString,
    GraphQLID,
    GraphQLInt,
    GraphQLList,
    GraphQLNonNull,
    GraphQLEnumType,
    GraphQLError
} from 'graphql';

import mongoose from 'mongoose';
import Intercambio from '../models/intercambio.js';
import Seleccionado from '../models/seleccionado.js';
import { requiereLogin, requiereAdmin, requiereDuenoOAdmin } from './permisos.js';
import { emitirIntercambio, emitirBorrado } from './eventos.js';

/** Límite máximo de resultados por consulta. */
const LIMITE_MAXIMO = 100;

// ---------------------------------------------------------------------------
// Tipos GraphQL
// ---------------------------------------------------------------------------

const EstadoIntercambioEnum = new GraphQLEnumType({
    name: 'EstadoIntercambio',
    values: {
        PENDIENTE: { value: 'pendiente' },
        ACEPTADO: { value: 'aceptado' },
        RECHAZADO: { value: 'rechazado' }
    }
});

/** Ordenaciones disponibles y su equivalente en Mongoose. */
const ORDENES = {
    FECHA_ASC: { fecha: 1 },
    FECHA_DESC: { fecha: -1 },
    RECIENTES: { creadoEn: -1 }
};

const OrdenIntercambiosEnum = new GraphQLEnumType({
    name: 'OrdenIntercambios',
    values: {
        FECHA_ASC: {},
        FECHA_DESC: {},
        RECIENTES: {}
    }
});

const IntercambioType = new GraphQLObjectType({
    name: 'Intercambio',
    fields: {
        // Sirve tanto para documentos de Mongoose como para resultados de lean()
        id: { type: GraphQLID, resolve: intercambio => String(intercambio._id) },
        titulo: { type: GraphQLString },
        email: { type: GraphQLString },
        fecha: { type: GraphQLString },
        idioma: { type: GraphQLString },
        nivel: { type: GraphQLString },
        descripcion: { type: GraphQLString },
        tipo: { type: GraphQLString },
        estado: { type: EstadoIntercambioEnum },
        creadoPor: { type: GraphQLID },
        creadoEn: { type: GraphQLString },
        moderadoPor: { type: GraphQLID },
        moderadoEn: { type: GraphQLString },
        motivoRechazo: { type: GraphQLString }
    }
});

const ResumenIdiomaType = new GraphQLObjectType({
    name: 'ResumenIdioma',
    fields: {
        idioma: { type: GraphQLString },
        ofertas: { type: GraphQLInt },
        peticiones: { type: GraphQLInt },
        total: { type: GraphQLInt }
    }
});

// ---------------------------------------------------------------------------
// Funciones auxiliares
// ---------------------------------------------------------------------------

/** Lanza un error de GraphQL con un código. */
function error(mensaje, codigo) {
    throw new GraphQLError(mensaje, { extensions: { code: codigo } });
}

/** Normaliza un ID a cadena en minúsculas sin espacios. */
function normalizarId(id) {
    return String(id ?? '').trim().toLowerCase();
}

/** Comprueba que el id tiene formato válido de MongoDB. */
function comprobarId(id) {
    if (!mongoose.isValidObjectId(id)) {
        error('ID de intercambio no válido', 'BAD_USER_INPUT');
    }
}

/** Escapa un texto para usarlo dentro de una expresión regular. */
function escaparRegex(texto) {
    return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function esAdmin(usuario) {
    return usuario.rol === 'admin';
}

/**
 * Quita el intercambio de las selecciones de otros usuarios cuando deja de ser público.
 * Se conserva la selección del autor porque sigue pudiendo verlo.
 */
async function limpiarSeleccionesAjenas(intercambio) {
    const filtro = { intercambio: intercambio._id };
    if (intercambio.creadoPor) {
        filtro.usuarioId = { $ne: normalizarId(intercambio.creadoPor) };
    }
    await Seleccionado.deleteMany(filtro);
}

/**
 * Guarda un documento y, si falla la validación del modelo,
 * devuelve todos los mensajes de error juntos.
 * validateModifiedOnly: solo se validan los campos que han cambiado
 * (si no, no se podría aceptar un intercambio cuya fecha ya ha pasado).
 */
async function guardar(documento) {
    try {
        return await documento.save({ validateModifiedOnly: true });
    } catch (err) {
        if (err instanceof mongoose.Error.ValidationError) {
            const mensajes = Object.values(err.errors).map(e => e.message);
            error(mensajes.join('; '), 'BAD_USER_INPUT');
        }
        throw err;
    }
}

/** Busca un intercambio por id o lanza NOT_FOUND. */
async function buscarOFallar(id) {
    const idLimpio = normalizarId(id);
    comprobarId(idLimpio);
    const intercambio = await Intercambio.findById(idLimpio);
    if (!intercambio) {
        error('Intercambio no encontrado', 'NOT_FOUND');
    }
    return intercambio;
}

/** Acepta o rechaza un intercambio (solo administrador). */
async function moderar(context, id, nuevoEstado, motivo) {
    const admin = requiereAdmin(context);
    const intercambio = await buscarOFallar(id);

    if (intercambio.estado === nuevoEstado) {
        error(`El intercambio ya está ${nuevoEstado}`, 'BAD_USER_INPUT');
    }

    const estabaAceptado = intercambio.estado === 'aceptado';
    intercambio.estado = nuevoEstado;
    intercambio.moderadoPor = admin.id;
    intercambio.moderadoEn = new Date().toISOString();
    intercambio.motivoRechazo = nuevoEstado === 'rechazado' ? (motivo?.trim() || null) : null;

    await guardar(intercambio);
    if (nuevoEstado === 'rechazado') {
        await limpiarSeleccionesAjenas(intercambio);
    }
    emitirIntercambio(context, 'intercambio:actualizado', intercambio, estabaAceptado);
    return intercambio;
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

export const intercambiosQuery = {

    intercambios: {
        type: new GraphQLList(IntercambioType),
        args: {
            tipo: { type: GraphQLString },
            idioma: { type: GraphQLString },
            nivel: { type: GraphQLString },
            estado: { type: EstadoIntercambioEnum },
            email: { type: GraphQLString },
            texto: { type: GraphQLString },
            desde: { type: GraphQLString },
            hasta: { type: GraphQLString },
            orden: { type: OrdenIntercambiosEnum, defaultValue: 'FECHA_ASC' },
            limite: { type: GraphQLInt, defaultValue: 50 },
            saltar: { type: GraphQLInt, defaultValue: 0 }
        },
        async resolve(_, args, context) {
            const usuario = requiereLogin(context);
            const filtro = {};

            if (args.tipo) filtro.tipo = args.tipo.trim();
            if (args.idioma) filtro.idioma = { $regex: `^${escaparRegex(args.idioma.trim())}$`, $options: 'i' };
            if (args.nivel) filtro.nivel = args.nivel.trim().toUpperCase();
            if (args.email) filtro.email = args.email.trim().toLowerCase();
            if (args.texto) {
                const patron = { $regex: escaparRegex(args.texto.trim()), $options: 'i' };
                filtro.$or = [{ titulo: patron }, { descripcion: patron }];
            }
            if (args.desde || args.hasta) {
                filtro.fecha = {};
                if (args.desde) filtro.fecha.$gte = args.desde;
                if (args.hasta) filtro.fecha.$lte = args.hasta;
            }

            if (esAdmin(usuario)) {
                if (args.estado) filtro.estado = args.estado;
            } else {
                if (args.estado && args.estado !== 'aceptado') {
                    error('Solo el administrador puede filtrar por pendiente o rechazado', 'FORBIDDEN');
                }
                if (args.estado === 'aceptado') {
                    filtro.estado = 'aceptado';
                } else {
                    // Un usuario normal ve los aceptados de todos y los suyos
                    filtro.$and = [{ $or: [{ estado: 'aceptado' }, { creadoPor: usuario.id }] }];
                }
            }

            if (args.limite < 1 || args.limite > LIMITE_MAXIMO) {
                error(`El límite debe estar entre 1 y ${LIMITE_MAXIMO}`, 'BAD_USER_INPUT');
            }
            if (args.saltar < 0) {
                error('"saltar" no puede ser negativo', 'BAD_USER_INPUT');
            }

            // lean() devuelve objetos simples: más rápido porque solo leemos
            return Intercambio.find(filtro)
                .sort(ORDENES[args.orden])
                .skip(args.saltar)
                .limit(args.limite)
                .lean();
        }
    },

    intercambio: {
        type: IntercambioType,
        args: { id: { type: new GraphQLNonNull(GraphQLID) } },
        async resolve(_, args, context) {
            const usuario = requiereLogin(context);
            const idLimpio = normalizarId(args.id);
            comprobarId(idLimpio);

            const intercambio = await Intercambio.findById(idLimpio).lean();
            const visible = Boolean(intercambio) && (
                esAdmin(usuario)
                || intercambio.estado === 'aceptado'
                || (
                    Boolean(intercambio.creadoPor)
                    && normalizarId(intercambio.creadoPor) === normalizarId(usuario.id)
                )
            );

            if (!visible) {
                error('Intercambio no encontrado', 'NOT_FOUND');
            }
            return intercambio;
        }
    },

    resumenIntercambios: {
        type: new GraphQLList(ResumenIdiomaType),
        async resolve(_, args, context) {
            requiereLogin(context);

            // Agregación: cuenta los intercambios aceptados por idioma y tipo
            const grupos = await Intercambio.aggregate([
                { $match: { estado: 'aceptado' } },
                { $group: { _id: { idioma: '$idioma', tipo: '$tipo' }, cantidad: { $sum: 1 } } }
            ]);

            const porIdioma = new Map();
            for (const { _id, cantidad } of grupos) {
                const fila = porIdioma.get(_id.idioma) ?? { idioma: _id.idioma, ofertas: 0, peticiones: 0, total: 0 };
                if (_id.tipo === 'Ofrezco idioma') fila.ofertas += cantidad;
                else fila.peticiones += cantidad;
                fila.total += cantidad;
                porIdioma.set(_id.idioma, fila);
            }

            return [...porIdioma.values()].sort((a, b) => b.total - a.total || a.idioma.localeCompare(b.idioma));
        }
    }
};

// ---------------------------------------------------------------------------
// Mutaciones
// ---------------------------------------------------------------------------

export const intercambiosMutation = {

    crearIntercambio: {
        type: IntercambioType,
        args: {
            titulo: { type: new GraphQLNonNull(GraphQLString) },
            email: { type: GraphQLString },
            fecha: { type: new GraphQLNonNull(GraphQLString) },
            idioma: { type: new GraphQLNonNull(GraphQLString) },
            nivel: { type: new GraphQLNonNull(GraphQLString) },
            descripcion: { type: new GraphQLNonNull(GraphQLString) },
            tipo: { type: new GraphQLNonNull(GraphQLString) }
        },
        async resolve(_, args, context) {
            const usuario = requiereLogin(context);
            const admin = esAdmin(usuario);
            const ahora = new Date().toISOString();

            // Si lo crea un admin, queda aceptado directamente
            const nuevo = new Intercambio({
                ...args,
                email: args.email ?? usuario.email,
                estado: admin ? 'aceptado' : 'pendiente',
                creadoPor: usuario.id,
                creadoEn: ahora,
                moderadoPor: admin ? usuario.id : null,
                moderadoEn: admin ? ahora : null
            });

            await guardar(nuevo);
            emitirIntercambio(context, 'intercambio:creado', nuevo);
            return nuevo;
        }
    },

    actualizarIntercambio: {
        type: IntercambioType,
        args: {
            id: { type: new GraphQLNonNull(GraphQLID) },
            titulo: { type: GraphQLString },
            email: { type: GraphQLString },
            fecha: { type: GraphQLString },
            idioma: { type: GraphQLString },
            nivel: { type: GraphQLString },
            descripcion: { type: GraphQLString },
            tipo: { type: GraphQLString }
        },
        async resolve(_, { id, ...campos }, context) {
            requiereLogin(context);
            const intercambio = await buscarOFallar(id);
            const usuario = requiereDuenoOAdmin(context, intercambio.creadoPor);

            // Solo se cambian los campos que llegan en la petición
            const cambios = Object.fromEntries(
                Object.entries(campos).filter(([, valor]) => valor !== undefined && valor !== null)
            );
            if (Object.keys(cambios).length === 0) {
                error('No has indicado ningún dato para modificar', 'BAD_USER_INPUT');
            }

            const estabaAceptado = intercambio.estado === 'aceptado';
            intercambio.set(cambios);

            // Si lo edita su autor, vuelve a quedar pendiente de moderación
            if (!esAdmin(usuario)) {
                intercambio.set({ estado: 'pendiente', moderadoPor: null, moderadoEn: null, motivoRechazo: null });
            }

            await guardar(intercambio);
            if (estabaAceptado && intercambio.estado !== 'aceptado') {
                await limpiarSeleccionesAjenas(intercambio);
            }
            emitirIntercambio(context, 'intercambio:actualizado', intercambio, estabaAceptado);
            return intercambio;
        }
    },

    aceptarIntercambio: {
        type: IntercambioType,
        args: { id: { type: new GraphQLNonNull(GraphQLID) } },
        resolve: (_, args, context) => moderar(context, args.id, 'aceptado')
    },

    rechazarIntercambio: {
        type: IntercambioType,
        args: {
            id: { type: new GraphQLNonNull(GraphQLID) },
            motivo: { type: GraphQLString }
        },
        resolve: (_, args, context) => moderar(context, args.id, 'rechazado', args.motivo)
    },

    borrarIntercambio: {
        type: GraphQLString,
        args: { id: { type: new GraphQLNonNull(GraphQLID) } },
        async resolve(_, args, context) {
            requiereLogin(context);
            const intercambio = await buscarOFallar(args.id);
            requiereDuenoOAdmin(context, intercambio.creadoPor);

            await intercambio.deleteOne();
            // También se quita de las selecciones de los usuarios
            await Seleccionado.deleteMany({ intercambio: intercambio._id });

            emitirBorrado(context, intercambio);
            return 'Intercambio eliminado correctamente';
        }
    }
};