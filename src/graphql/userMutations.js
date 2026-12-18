import bcrypt from 'bcrypt';
import { GraphQLID, GraphQLNonNull, GraphQLObjectType, GraphQLString } from 'graphql';
import Usuario from '../models/usuario.js';
import { generarToken } from './auth.js';

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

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
            const emailNormalizado = normalizarEmail(email);

            if (!nombre.trim()) {
                throw new Error('El nombre es obligatorio');
            }
            if (!idiomaNativo.trim()) {
                throw new Error('El idioma nativo es obligatorio');
            }
            if (!REGEX_EMAIL.test(emailNormalizado)) {
                throw new Error('El email no es válido');
            }
            if (password.length < MIN_PASSWORD) {
                throw new Error(`La contraseña debe tener al menos ${MIN_PASSWORD} caracteres`);
            }

            try {
                const usuario = await Usuario.create({
                    nombre,
                    email: emailNormalizado,
                    password: await bcrypt.hash(password, 10),
                    idiomaNativo
                });
                return { token: generarToken(usuario), usuario };
            } catch (error) {
                if (error.code === 11000) {
                    throw new Error('Ya existe un usuario con ese email');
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
                throw new Error('Credenciales incorrectas');
            }

            return { token: generarToken(usuario), usuario };
        }
    }
};