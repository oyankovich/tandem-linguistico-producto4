import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET;

export function generarToken(usuario) {
    if (!JWT_SECRET) {
        throw new Error('Falta configurar JWT_SECRET');
    }

    return jwt.sign(
        {
            id: usuario._id.toString(),
            email: usuario.email,
            rol: usuario.rol || 'particular'
        },
        JWT_SECRET,
        { expiresIn: '1h' }
    );
}

export function verificarToken(token) {
    if (!JWT_SECRET) {
        throw new Error('Falta configurar JWT_SECRET');
    }

    try {
        return jwt.verify(token, JWT_SECRET);
    } catch {
        return null;
    }
}

export function requiereAutenticacion(context) {
    if (!context.usuario) {
        throw new Error('Debes iniciar sesión para realizar esta acción');
    }

    return context.usuario;
}

export function requiereAdmin(context) {
    const usuario = requiereAutenticacion(context);

    if (usuario.rol !== 'admin') {
        throw new Error('No tienes permisos de administrador');
    }

    return usuario;
}