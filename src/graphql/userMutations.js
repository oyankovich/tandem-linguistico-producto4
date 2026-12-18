import bcrypt from 'bcrypt';
import { GraphQLError, GraphQLID, GraphQLNonNull, GraphQLObjectType, GraphQLString } from 'graphql';
import Usuario from '../models/usuario.js';
import { generarToken } from './auth.js';

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

const errorGraphQL = (mensaje, code) => new GraphQLError(mensaje, { extensions: { code } });

export const UsuarioType = new GraphQLObjectType({
    name: 'Usuario',
    fields: {
        id: { type: new GraphQLNonNull(GraphQLID) },
        nombre: { type: new GraphQLNonNull(GraphQLString) },
        email: { type: new GraphQLNonNull(GraphQLString) },
        rol: { type: new GraphQLNonNull(GraphQLString) },
        idiomaNativo: { type: GraphQLString }
    }
});

const AuthPayloadType = new GraphQLObjectType({
    name: 'AuthPayload',
    fields: {
        token: { type: new GraphQLNonNull(GraphQLString) },
        usuario: { type: new GraphQLNonNull(UsuarioType) }
    }
});

const texto = { type: new GraphQLNonNull(GraphQLString) };

// Para que Me@gmail.com y me@gmail.com no cuenten como emails diferentes //
const normalizarEmail = email => email.trim().toLowerCase();

export const userMutations = {
    registrarUsuario: {
        type: new GraphQLNonNull(AuthPayloadType),
        args: { nombre: texto, email: texto, password: texto, idiomaNativo: texto },
        resolve: async (_, { nombre, email, password, idiomaNativo }) => {
            const nombreLimpio = nombre.trim();
            const idiomaLimpio = idiomaNativo.trim();
            const emailNormalizado = normalizarEmail(email);

            if (!nombreLimpio) {
                throw errorGraphQL('El nombre es obligatorio', 'BAD_USER_INPUT');
            }
            if (!idiomaLimpio) {
                throw errorGraphQL('El idioma nativo es obligatorio', 'BAD_USER_INPUT');
            }
            if (!REGEX_EMAIL.test(emailNormalizado)) {
                throw errorGraphQL('El email no es válido', 'BAD_USER_INPUT');
            }
            if (!password.trim() || password.length < MIN_PASSWORD) {
                throw errorGraphQL(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`, 'BAD_USER_INPUT');
            }

            try {
                const usuario = await Usuario.create({
                    nombre: nombreLimpio,
                    email: emailNormalizado,
                    password: await bcrypt.hash(password, 10),
                    idiomaNativo: idiomaLimpio
                });
                return { token: generarToken(usuario), usuario };
            } catch (error) {
                if (error?.code === 11000) {
                    throw errorGraphQL('Ya existe un usuario con ese email', 'CONFLICT');
                }
                throw error;
            }
        }
    },
    loginUsuario: {
        type: new GraphQLNonNull(AuthPayloadType),
        args: { email: texto, password: texto },
        resolve: async (_, { email, password }) => {
            const usuario = await Usuario.findOne({ email: normalizarEmail(email) });

            if (!usuario || !(await bcrypt.compare(password, usuario.password))) {
                throw errorGraphQL('Credenciales incorrectas', 'UNAUTHENTICATED');
            }

            return { token: generarToken(usuario), usuario };
        }
    }
};