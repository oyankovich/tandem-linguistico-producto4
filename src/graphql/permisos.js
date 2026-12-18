import { GraphQLError } from 'graphql';

// Comprueba que hay un usuario con sesión iniciada
export function requiereLogin(context) {
    if (!context?.usuario) {
        throw new GraphQLError('Tienes que iniciar sesión', {
            extensions: { code: 'UNAUTHENTICATED' }
        });
    }
    return context.usuario;
}

// Comprueba que el usuario es administrador
export function requiereAdmin(context) {
    const usuario = requiereLogin(context);
    if (usuario.rol !== 'admin') {
        throw new GraphQLError('Solo un administrador puede hacer esto', {
            extensions: { code: 'FORBIDDEN' }
        });
    }
    return usuario;
}

// Deja pasar al admin o al dueño del recurso
export function requiereDuenoOAdmin(context, idDueno) {
    const usuario = requiereLogin(context);
    const idUsuario = String(usuario.id ?? '').trim().toLowerCase();
    const idObjetivo = idDueno ? String(idDueno).trim().toLowerCase() : '';
    if (usuario.rol !== 'admin' && (!idObjetivo || idUsuario !== idObjetivo)) {
        throw new GraphQLError('No tienes permiso para acceder a esto', {
            extensions: { code: 'FORBIDDEN' }
        });
    }
    return usuario;
}