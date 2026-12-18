import { graphqlRequest } from './graphql.js';
import {
    guardarSesion,
    obtenerSesionActiva,
    obtenerUsuarioActivo
} from './almacenaje.js';

const LOGIN_MUTATION = `
    mutation LoginUsuario($email: String!, $password: String!) {
        loginUsuario(email: $email, password: $password) {
            token
            usuario {
                id
                nombre
                email
                rol
                idiomaNativo
            }
        }
    }
`;

document.addEventListener('DOMContentLoaded', () => {
    const formulario = document.getElementById('formLogin');
    const inputEmail = document.getElementById('email');
    const inputPassword = document.getElementById('password');
    const mensaje = document.getElementById('mensajeLogin');
    const boton = document.getElementById('submitBtn');
    const usuarioNav = document.getElementById('usuarioNav');

    const sesionActiva = obtenerSesionActiva();
    const usuarioActivo = obtenerUsuarioActivo();

    if (usuarioNav) {
        usuarioNav.textContent = sesionActiva && usuarioActivo?.email
            ? `👤 ${usuarioActivo.email}`
            : 'no login';
    }

    if (!formulario) return;

    function mostrarMensaje(texto, tipo = 'danger') {
        if (!mensaje) return;
        mensaje.textContent = texto;
        mensaje.className = `alert alert-${tipo} mt-3 mb-0`;
    }

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();

        const email = inputEmail ? inputEmail.value.trim().toLowerCase() : '';
        const password = inputPassword ? inputPassword.value : '';

        if (!email || !password.trim()) {
            mostrarMensaje('Introduce tu correo y contraseña.', 'warning');
            return;
        }

        let redirigiendo = false;

        try {
            if (boton) boton.disabled = true;
            mostrarMensaje('Iniciando sesión...', 'info');

            const resultado = await graphqlRequest(LOGIN_MUTATION, {
                email,
                password
            });

            const sesion = resultado?.loginUsuario;
            if (!sesion?.token || !sesion?.usuario) {
                throw new Error('No se pudo iniciar sesión. Inténtalo de nuevo.');
            }

            guardarSesion(sesion.token, sesion.usuario);

            mostrarMensaje('Inicio de sesión correcto.', 'success');
            redirigiendo = true;
            window.location.href = 'index.html';
        } catch (error) {
            mostrarMensaje(error?.message || 'Error al iniciar sesión.', 'danger');
        } finally {
            if (!redirigiendo && boton) {
                boton.disabled = false;
            }
        }
    });
});