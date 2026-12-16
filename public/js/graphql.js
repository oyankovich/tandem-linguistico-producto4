const API_GRAPHQL = '/graphql';
const TOKEN_KEY = 'token';

export async function graphqlRequest(query, variables = {}) {
    const token = localStorage.getItem(TOKEN_KEY);

    const headers = {
        'Content-Type': 'application/json'
    };

    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const respuesta = await fetch(API_GRAPHQL, {
        method: 'POST',
        headers,
        body: JSON.stringify({
            query,
            variables
        })
    });

    if (!respuesta.ok) {
        throw new Error(`Error HTTP ${respuesta.status}`);
    }

    const resultado = await respuesta.json();

    if (resultado.errors && resultado.errors.length > 0) {
        throw new Error(
            resultado.errors.map(error => error.message).join('\n')
        );
    }

    return resultado.data;
}

export function guardarToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
}

export function obtenerToken() {
    return localStorage.getItem(TOKEN_KEY);
}

export function eliminarToken() {
    localStorage.removeItem(TOKEN_KEY);
}
