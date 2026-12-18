/**
 * @file Módulo GraphQL de intercambios seleccionados (Persona 3).
 * @description Migración a Mongoose de "Mi selección" del Producto 3.
 * Cada usuario solo ve y modifica su propia selección.
 *
 * Tiempo real: al guardar o quitar un intercambio de la selección se avisa
 * solo al propio usuario, por su sala privada (ver eventos.js).
 */

import {
    GraphQLObjectType,
    GraphQLString,
    GraphQLID,
    GraphQLList,
    GraphQLNonNull,
    GraphQLError
} from 'graphql';

import mongoose from 'mongoose';
import Intercambio from '../models/intercambio.js';
import Seleccionado from '../models/seleccionado.js';
import { requiereLogin } from './permisos.js';
import { emitirSeleccion } from './eventos.js';

/**
 * Mismos campos que en el Producto 3. El id es el del intercambio seleccionado.
 */
const SeleccionadoType = new GraphQLObjectType({
    name: 'Seleccionado',
    fields: {
        id: { type: GraphQLID, resolve: intercambio => String(intercambio._id) },
        titulo: { type: GraphQLString },
        email: { type: GraphQLString },
        fecha: { type: GraphQLString },
        idioma: { type: GraphQLString },
        nivel: { type: GraphQLString },
        descripcion: { type: GraphQLString },
        tipo: { type: GraphQLString }
    }
});

/** Lanza un error de GraphQL con un código. */
function error(mensaje, codigo) {
    throw new GraphQLError(mensaje, { extensions: { code: codigo } });
}

/** Comprueba que el id tiene formato válido de MongoDB. */
function comprobarId(id) {
    if (!mongoose.isValidObjectId(id)) {
        error('ID de intercambio no válido', 'BAD_USER_INPUT');
    }
}

/** Mismas reglas de visibilidad que en el módulo de intercambios. */
function puedeVerIntercambio(intercambio, usuario) {
    return Boolean(intercambio) && (
        usuario.rol === 'admin'
        || intercambio.estado === 'aceptado'
        || (
            Boolean(intercambio.creadoPor)
            && String(intercambio.creadoPor).toLowerCase() === String(usuario.id).toLowerCase()
        )
    );
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

export const seleccionesQuery = {

    seleccionados: {
        type: new GraphQLList(SeleccionadoType),
        async resolve(_, args, context) {
            const usuario = requiereLogin(context);

            // populate() sustituye la referencia por los datos del intercambio
            const seleccionados = await Seleccionado.find({ usuarioId: usuario.id })
                .sort({ createdAt: -1 })
                .populate('intercambio')
                .lean();

            // Descarta intercambios borrados (null) o que ya no son visibles para este usuario
            return seleccionados
                .map(s => s.intercambio)
                .filter(intercambio => puedeVerIntercambio(intercambio, usuario));
        }
    }
};

// ---------------------------------------------------------------------------
// Mutaciones
// ---------------------------------------------------------------------------

export const seleccionesMutation = {

    guardarSeleccionado: {
        type: SeleccionadoType,
        args: { id: { type: new GraphQLNonNull(GraphQLID) } },
        async resolve(_, args, context) {
            const usuario = requiereLogin(context);
            const idObjetivo = String(args.id).trim().toLowerCase();
            comprobarId(idObjetivo);

            const intercambio = await Intercambio.findById(idObjetivo).lean();

            if (!puedeVerIntercambio(intercambio, usuario)) {
                error('Intercambio no encontrado', 'NOT_FOUND');
            }

            // upsert: si ya estaba en la selección no se duplica
            await Seleccionado.updateOne(
                { usuarioId: usuario.id, intercambio: intercambio._id },
                { $setOnInsert: { usuarioId: usuario.id, intercambio: intercambio._id } },
                { upsert: true }
            );

            emitirSeleccion(context, usuario.id, 'intercambio:seleccionado', intercambio);

            return intercambio;
        }
    },

    borrarSeleccionado: {
        type: GraphQLString,
        args: { id: { type: new GraphQLNonNull(GraphQLID) } },
        async resolve(_, args, context) {
            const usuario = requiereLogin(context);
            const idObjetivo = String(args.id).trim().toLowerCase();
            comprobarId(idObjetivo);

            const resultado = await Seleccionado.deleteOne({
                usuarioId: usuario.id,
                intercambio: idObjetivo
            });

            if (resultado.deletedCount === 0) {
                error('Ese intercambio no está en tu selección', 'NOT_FOUND');
            }

            emitirSeleccion(context, usuario.id, 'seleccion:borrada', idObjetivo);
            return 'Intercambio quitado de la selección correctamente';
        }
    }
};