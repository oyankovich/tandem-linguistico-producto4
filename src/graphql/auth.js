import jwt from 'jsonwebtoken';

export function generarToken(usuario) {
    const JWT_SECRET = process.env.JWT_SECRET;
    if (!JWT_SECRET) {
        throw new Error('Falta configurar JWT_SECRET');
    }

    return jwt.sign(
        {
            id: usuario._id.toString(),
            email: usuario.email,
            rol: usuario.rol || 'usuario'
        },
        JWT_SECRET,
        { expiresIn: '1h' }
    );
}

export function verificarToken(token) {
    const JWT_SECRET = process.env.JWT_SECRET;
    if (!JWT_SECRET) {
        throw new Error('Falta configurar JWT_SECRET');
    }

    try {
        return jwt.verify(token, JWT_SECRET);
    } catch {
        return null;
    }
}