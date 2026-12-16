import {
    obtenerToken,
    guardarToken,
    eliminarToken,
    graphqlRequest
} from './graphql.js';

const USUARIO_KEY = 'usuarioActivo';

// ==========================================
// GESTIÓN DE SESIÓN Y TOKEN JWT
// ==========================================

export function guardarSesion(token, usuario = null) {
    if (!token) {
        throw new Error('No se ha recibido un token JWT válido.');
    }

    guardarToken(token);

    if (usuario) {
        localStorage.setItem(USUARIO_KEY, JSON.stringify(usuario));
    }
}

export function obtenerUsuarioActivo() {
    try {
        return JSON.parse(localStorage.getItem(USUARIO_KEY));
    } catch {
        localStorage.removeItem(USUARIO_KEY);
        return null;
    }
}

export function obtenerSesionActiva() {
    return Boolean(obtenerToken());
}

export function cerrarSesion() {
    eliminarToken();
    localStorage.removeItem(USUARIO_KEY);
}

// ==========================================
// USUARIOS: CONSULTAS GRAPHQL
// ==========================================

export async function obtenerUsuarios(query, variables = {}) {
    const data = await graphqlRequest(query, variables);
    return data;
}

export async function guardarUsuario(mutation, variables = {}) {
    const data = await graphqlRequest(mutation, variables);
    return data;
}

export async function borrarUsuario(mutation, variables = {}) {
    const data = await graphqlRequest(mutation, variables);
    return data;
}

// ==========================================
// INTERCAMBIOS: CONSULTAS GRAPHQL
// ==========================================

export async function obtenerIntercambios(query, variables = {}) {
    const data = await graphqlRequest(query, variables);
    return data;
}

export async function guardarIntercambio(mutation, variables = {}) {
    const data = await graphqlRequest(mutation, variables);
    return data;
}

export async function borrarIntercambio(mutation, variables = {}) {
    const data = await graphqlRequest(mutation, variables);
    return data;
}

// ==========================================
// INTERCAMBIOS SELECCIONADOS
// ==========================================

export async function obtenerSeleccionados(query, variables = {}) {
    const data = await graphqlRequest(query, variables);
    return data;
}

export async function guardarSeleccionado(mutation, variables = {}) {
    const data = await graphqlRequest(mutation, variables);
    return data;
}

export async function borrarSeleccionado(mutation, variables = {}) {
    const data = await graphqlRequest(mutation, variables);
    return data;
}
