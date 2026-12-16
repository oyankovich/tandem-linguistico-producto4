import { graphqlRequest } from './graphql.js';
import { guardarSesion, obtenerUsuarioActivo } from './almacenaje.js';

const REGISTRAR_USUARIO = `
    mutation RegistrarUsuario(
        $nombre: String!,
        $email: String!,
        $password: String!
    ) {
        registrarUsuario(
            nombre: $nombre,
            email: $email,
            password: $password
        ) {
            token
            usuario {
                id
                nombre
                email
                rol
            }
        }
    }
`;

document.addEventListener('DOMContentLoaded', () => {
    const formulario = document.getElementById('formUsuario');
    const tabla = document.getElementById('tablaUsuarios');
    const mensaje = document.getElementById('mensaje');
    const contador = document.getElementById('contadorUsuarios');
    const usuarioNav = document.getElementById('usuarioNav');

    const usuarioActivo = obtenerUsuarioActivo();

    if (usuarioNav) {
        usuarioNav.textContent = usuarioActivo
            ? `👤 ${usuarioActivo.nombre || usuarioActivo.email}`
            : 'No has iniciado sesión';
    }

    function mostrarMensaje(texto, tipo) {
        if (!mensaje) return;
        mensaje.textContent = texto;
        mensaje.className = `alert alert-${tipo} mt-3`;
    }

    if (tabla) {
        tabla.innerHTML = `
            <tr>
                <td colspan="5" class="text-center text-muted py-4">
                    El listado de usuarios está pendiente de implementación en el backend.
                </td>
            </tr>
        `;
    }

    if (contador) contador.textContent = 'Listado pendiente de implementación';

    if (!formulario) return;

    formulario.addEventListener('submit', async evento => {
        evento.preventDefault();

        const nombre = document.getElementById('nombre').value.trim();
        const email = document.getElementById('email').value.trim().toLowerCase();
        const password = document.getElementById('password').value;

        if (!nombre || !email || !password) {
            mostrarMensaje('Completa el nombre, email y contraseña.', 'warning');
            return;
        }

        if (password.length < 8) {
            mostrarMensaje('La contraseña debe tener al menos 8 caracteres.', 'warning');
            return;
        }

        const boton = formulario.querySelector('[type="submit"]');

        try {
            if (boton) boton.disabled = true;
            mostrarMensaje('Registrando usuario...', 'info');

            const resultado = await graphqlRequest(REGISTRAR_USUARIO, {
                nombre,
                email,
                password
            });

            const { token, usuario } = resultado.registrarUsuario;

            guardarSesion(token, usuario);
            mostrarMensaje('Usuario registrado correctamente.', 'success');

            formulario.reset();
            window.location.href = 'index.html';

        } catch (error) {
            mostrarMensaje(error.message, 'danger');
        } finally {
            if (boton) boton.disabled = false;
        }
    });
});
