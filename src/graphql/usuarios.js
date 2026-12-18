/**
 * @file Módulo GraphQL de gestión de usuarios (Persona 3).
 * @description Migración a Mongoose de las operaciones de usuarios del Producto 3
 * (el registro y el login están en userMutations.js).
 *
 * Reglas de acceso:
 * - El administrador puede ver, editar, cambiar el rol y eliminar a cualquier usuario.
 * - Un usuario normal solo puede ver y editar su propia información.
 */

import {
    GraphQLString,
    GraphQLID,
    GraphQLList,
    GraphQLNonNull,
    GraphQLError
} from 'graphql';

import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import Usuario from '../models/usuario.js';
import Intercambio from '../models/intercambio.js';
import Seleccionado from '../models/seleccionado.js';
import { UsuarioType } from './userMutations.js';
import { requiereLogin, requiereAdmin, requiereDuenoOAdmin } from './permisos.js';

const ROLES = ['admin', 'usuario'];
const MIN_PASSWORD = 8;
const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ---------------------------------------------------------------------------
// Funciones auxiliares
// ---------------------------------------------------------------------------

/** Lanza un error de GraphQL con un código. */
function error(mensaje, codigo) {
    throw new GraphQLError(mensaje, { extensions: { code: codigo } });
}

/** Comprueba que el id tiene formato válido de MongoDB. */
function comprobarId(id) {
    if (!mongoose.isValidObjectId(id)) {
        error('ID de usuario no válido', 'BAD_USER_INPUT');
    }
}

/** Busca un usuario por id o lanza NOT_FOUND. */
async function buscarOFallar(id) {
    comprobarId(id);
    const usuario = await Usuario.findById(id);
    if (!usuario) {
        error('Usuario no encontrado', 'NOT_FOUND');
    }
    return usuario;
}

/**
 * Crea el administrador inicial desde .env si no existe un usuario con ese email.
 * Así las credenciales no se suben a GitHub.
 */
async function crearUsuarioAdmin() {
    const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

    if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
        console.log('No se crea el admin inicial: faltan ADMIN_EMAIL o ADMIN_PASSWORD en el .env');
        return;
    }

    const emailAdmin = ADMIN_EMAIL.trim().toLowerCase();
    const existente = await Usuario.findOne({ email: emailAdmin });

    if (existente) {
        console.log(`El usuario ${emailAdmin} ya existe en la BD (rol: ${existente.rol})`);
        return;
    }

    await Usuario.create({
        nombre: 'Admin',
        email: emailAdmin,
        password: await bcrypt.hash(ADMIN_PASSWORD, 10),
        rol: 'admin',
        idiomaNativo: 'español'
    });
    console.log(`Usuario administrador creado: ${emailAdmin}`);
}

// Cuando Mongoose se conecta a la base de datos, se comprueba si hay admin
mongoose.connection.once('open', () => {
    crearUsuarioAdmin().catch(err => console.error('Error al crear el admin:', err.message));
});

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

export const usuariosQuery = {

    usuarios: {
        type: new GraphQLList(UsuarioType),
        async resolve(_, args, context) {
            requiereAdmin(context);

            // Sin la contraseña. lean() no crea el campo id, por eso se añade a mano
            const usuarios = await Usuario.find({}, '-password').sort({ nombre: 1 }).lean();
            return usuarios.map(u => ({ ...u, id: String(u._id) }));
        }
    },

    miPerfil: {
        type: UsuarioType,
        async resolve(_, args, context) {
            const usuario = requiereLogin(context);
            return buscarOFallar(usuario.id);
        }
    }
};

// ---------------------------------------------------------------------------
// Mutaciones
// ---------------------------------------------------------------------------

export const usuariosMutation = {

    actualizarUsuario: {
        type: UsuarioType,
        args: {
            id: { type: new GraphQLNonNull(GraphQLID) },
            nombre: { type: GraphQLString },
            email: { type: GraphQLString },
            password: { type: GraphQLString },
            idiomaNativo: { type: GraphQLString }
        },
        async resolve(_, args, context) {
            const idObjetivo = String(args.id).trim().toLowerCase();
            // El admin puede editar a cualquiera; un usuario normal, solo a sí mismo
            requiereDuenoOAdmin(context, idObjetivo);
            const usuario = await buscarOFallar(idObjetivo);

            if (args.nombre !== undefined && args.nombre !== null) {
                if (!args.nombre.trim()) error('El nombre no puede estar vacío', 'BAD_USER_INPUT');
                usuario.nombre = args.nombre;
            }

            if (args.email !== undefined && args.email !== null) {
                if (!REGEX_EMAIL.test(args.email.trim())) error('El email no es válido', 'BAD_USER_INPUT');
                usuario.email = args.email;
            }

            if (args.idiomaNativo !== undefined && args.idiomaNativo !== null) {
                if (!args.idiomaNativo.trim()) error('El idioma nativo no puede estar vacío', 'BAD_USER_INPUT');
                usuario.idiomaNativo = args.idiomaNativo;
            }

            if (args.password !== undefined && args.password !== null) {
                if (!args.password.trim() || args.password.length < MIN_PASSWORD) {
                    error(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`, 'BAD_USER_INPUT');
                }
                usuario.password = await bcrypt.hash(args.password, 10);
            }

            if (!usuario.isModified()) {
                error('No has indicado ningún dato para modificar', 'BAD_USER_INPUT');
            }

            try {
                await usuario.save();
            } catch (err) {
                // 11000 = email repetido (el campo es unique en el modelo)
                if (err.code === 11000) error('Ya existe un usuario con ese email', 'BAD_USER_INPUT');
                throw err;
            }
            return usuario;
        }
    },

    cambiarRolUsuario: {
        type: UsuarioType,
        args: {
            id: { type: new GraphQLNonNull(GraphQLID) },
            rol: { type: new GraphQLNonNull(GraphQLString) }
        },
        async resolve(_, args, context) {
            const admin = requiereAdmin(context);
            const idObjetivo = String(args.id).trim().toLowerCase();
            const idAdmin = String(admin.id).trim().toLowerCase();

            if (!ROLES.includes(args.rol)) {
                error(`El rol debe ser uno de: ${ROLES.join(', ')}`, 'BAD_USER_INPUT');
            }
            // Así el admin no puede quitarse el rol a sí mismo y quedarse sin acceso
            if (idObjetivo === idAdmin) {
                error('No puedes cambiar tu propio rol', 'FORBIDDEN');
            }

            const usuario = await buscarOFallar(idObjetivo);
            if (String(usuario._id).toLowerCase() === idAdmin) {
                error('No puedes cambiar tu propio rol', 'FORBIDDEN');
            }

            usuario.rol = args.rol;
            await usuario.save();
            return usuario;
        }
    },

    eliminarUsuario: {
        type: GraphQLString,
        args: { id: { type: new GraphQLNonNull(GraphQLID) } },
        async resolve(_, args, context) {
            const admin = requiereAdmin(context);
            const idObjetivo = String(args.id).trim().toLowerCase();
            const idAdmin = String(admin.id).trim().toLowerCase();

            if (idObjetivo === idAdmin) {
                error('No puedes eliminar tu propio usuario', 'FORBIDDEN');
            }

            const usuario = await buscarOFallar(idObjetivo);
            const idUsuario = String(usuario._id).toLowerCase();
            if (idUsuario === idAdmin) {
                error('No puedes eliminar tu propio usuario', 'FORBIDDEN');
            }

            // Limpia los intercambios del usuario y cualquier selección que apunte a ellos
            const intercambiosDelUsuario = await Intercambio.find({ creadoPor: idUsuario }).select('_id').lean();
            const idsIntercambios = intercambiosDelUsuario.map(i => i._id);

            if (idsIntercambios.length > 0) {
                await Seleccionado.deleteMany({ intercambio: { $in: idsIntercambios } });
                await Intercambio.deleteMany({ _id: { $in: idsIntercambios } });
            }

            await Seleccionado.deleteMany({ usuarioId: idUsuario });
            await usuario.deleteOne();
            return 'Usuario eliminado correctamente';
        }
    }
};