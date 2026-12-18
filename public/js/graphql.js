const API_GRAPHQL = '/graphql';
const TOKEN_KEY = 'token';
const CACHE_TTL_MS = 30000;
const cache = new Map();

function esMutacion(query) {
    return /^\s*(?:#[^\n]*\n\s*)*mutation\b/i.test(query);
}

function crearClaveCache(query, variables, token) {
    return `${token || 'anon'}::${query.trim()}::${JSON.stringify(variables)}`;
}

export function limpiarCacheGraphQL() {
    cache.clear();
}

export async function graphqlRequest(query, variables = {}, { usarCache = true } = {}) {
    const token = localStorage.getItem(TOKEN_KEY);
    const mutacion = esMutacion(query);
    const claveCache = crearClaveCache(query, variables, token);

    if (!mutacion && usarCache) {
        const entrada = cache.get(claveCache);
        if (entrada && Date.now() - entrada.timestamp < CACHE_TTL_MS) {
            return entrada.data;
        }
    }

    const headers = { 'Content-Type': 'application/json' };
    if (token) {
        headers.Authorization = `Bearer ${token}`;
    }

    const respuesta = await fetch(API_GRAPHQL, {
        method: 'POST',
        headers,
        body: JSON.stringify({ query, variables })
    });

    if (!respuesta.ok) {
        throw new Error(`Error HTTP ${respuesta.status}`);
    }

    const resultado = await respuesta.json();

    if (resultado.errors && resultado.errors.length > 0) {
        throw new Error(resultado.errors.map(error => error.message).join('\n'));
    }

    if (mutacion) {
        limpiarCacheGraphQL();
    } else if (usarCache) {
        cache.set(claveCache, { data: resultado.data, timestamp: Date.now() });
    }

    return resultado.data;
}

export function guardarToken(token) {
    localStorage.setItem(TOKEN_KEY, token);
    limpiarCacheGraphQL();
}

export function obtenerToken() {
    return localStorage.getItem(TOKEN_KEY);
}

export function eliminarToken() {
    localStorage.removeItem(TOKEN_KEY);
    limpiarCacheGraphQL();
}