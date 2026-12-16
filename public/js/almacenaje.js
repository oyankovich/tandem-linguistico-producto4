import {
    obtenerToken,
    guardarToken,
    eliminarToken
} from './graphql.js';

const DB_NAME = 'TandemDB';
const DB_VERSION = 1;

// ==========================================
// BASE DE DATOS LOCAL: INDEXEDDB
// ==========================================

export function abrirDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (evento) => {
            const db = evento.target.result;

            if (!db.objectStoreNames.contains('intercambios')) {
                db.createObjectStore('intercambios', {
                    keyPath: 'id',
                    autoIncrement: true
                });
            }

            if (!db.objectStoreNames.contains('seleccionados')) {
                db.createObjectStore('seleccionados', {
                    keyPath: 'id'
                });
            }
        };

        request.onsuccess = (evento) => {
            resolve(evento.target.result);
        };

        request.onerror = (evento) => {
            reject(evento.target.error);
        };
    });
}

// ==========================================
// GESTIÓN DE SESIÓN Y TOKEN JWT
// ==========================================

export function guardarSesion(token, usuario = null) {
    if (!token) {
        throw new Error('No se ha recibido un token JWT válido.');
    }

    guardarToken(token);

    if (usuario) {
        localStorage.setItem('usuarioActivo', JSON.stringify(usuario));
    }
}

export function obtenerUsuarioActivo() {
    return new Promise((resolve) => {
        const usuario = localStorage.getItem('usuarioActivo');

        resolve(usuario ? JSON.parse(usuario) : null);
    });
}

export function obtenerSesionActiva() {
    return Boolean(obtenerToken());
}

export function cerrarSesion() {
    return new Promise((resolve) => {
        eliminarToken();
        localStorage.removeItem('usuarioActivo');
        resolve(true);
    });
}

// La autenticación se realizará mediante GraphQL.
// Esta función se conservará temporalmente para evitar
// errores de importación mientras adaptamos el login.
export function loguearUsuario() {
    return Promise.reject(
        new Error('El inicio de sesión debe realizarse mediante GraphQL.')
    );
}

// ==========================================
// USUARIOS
// ==========================================

// Estas funciones se conservan temporalmente por compatibilidad
// con el JavaScript original. Se sustituirán por operaciones
// GraphQL cuando adaptemos el módulo de usuarios.

export function obtenerUsuarios() {
    return Promise.resolve([]);
}

export function guardarUsuario() {
    return Promise.reject(
        new Error('Los usuarios deben guardarse mediante GraphQL.')
    );
}

export function borrarUsuario() {
    return Promise.reject(
        new Error('Los usuarios deben eliminarse mediante GraphQL.')
    );
}

// ==========================================
// INTERCAMBIOS
// ==========================================

export function obtenerIntercambios() {
    return new Promise(async (resolve, reject) => {
        try {
            const db = await abrirDB();
            const transaccion = db.transaction('intercambios', 'readonly');
            const almacen = transaccion.objectStore('intercambios');
            const peticion = almacen.getAll();

            peticion.onsuccess = () => resolve(peticion.result);
            peticion.onerror = () => reject(
                new Error('Error al obtener intercambios')
            );
        } catch (error) {
            reject(error);
        }
    });
}

export function guardarIntercambio(intercambio) {
    return new Promise(async (resolve, reject) => {
        try {
            const db = await abrirDB();
            const transaccion = db.transaction('intercambios', 'readwrite');
            const almacen = transaccion.objectStore('intercambios');
            const peticion = almacen.add(intercambio);

            peticion.onsuccess = () => resolve(peticion.result);
            peticion.onerror = () => reject(
                new Error('Error al guardar intercambio')
            );
        } catch (error) {
            reject(error);
        }
    });
}

export function borrarIntercambio(id) {
    return new Promise(async (resolve, reject) => {
        try {
            const db = await abrirDB();
            const transaccion = db.transaction('intercambios', 'readwrite');
            const almacen = transaccion.objectStore('intercambios');
            const peticion = almacen.delete(id);

            peticion.onsuccess = () => resolve(true);
            peticion.onerror = () => reject(
                new Error('Error al borrar intercambio')
            );
        } catch (error) {
            reject(error);
        }
    });
}

// ==========================================
// INTERCAMBIOS SELECCIONADOS
// ==========================================

export function obtenerSeleccionados() {
    return new Promise(async (resolve, reject) => {
        try {
            const db = await abrirDB();
            const transaccion = db.transaction('seleccionados', 'readonly');
            const almacen = transaccion.objectStore('seleccionados');
            const peticion = almacen.getAll();

            peticion.onsuccess = () => resolve(peticion.result);
            peticion.onerror = () => reject(
                new Error('Error al obtener seleccionados')
            );
        } catch (error) {
            reject(error);
        }
    });
}

export function guardarSeleccionado(intercambio) {
    return new Promise(async (resolve, reject) => {
        try {
            const db = await abrirDB();
            const transaccion = db.transaction('seleccionados', 'readwrite');
            const almacen = transaccion.objectStore('seleccionados');
            const peticion = almacen.put(intercambio);

            peticion.onsuccess = () => resolve(peticion.result);
            peticion.onerror = () => reject(
                new Error('Error al guardar seleccionado')
            );
        } catch (error) {
            reject(error);
        }
    });
}

export function borrarSeleccionado(id) {
    return new Promise(async (resolve, reject) => {
        try {
            const db = await abrirDB();
            const transaccion = db.transaction('seleccionados', 'readwrite');
            const almacen = transaccion.objectStore('seleccionados');
            const peticion = almacen.delete(id);

            peticion.onsuccess = () => resolve(true);
            peticion.onerror = () => reject(
                new Error('Error al borrar seleccionado')
            );
        } catch (error) {
            reject(error);
        }
    });
}
