import { graphqlRequest } from './graphql.js';
import {
    guardarSesion,
    obtenerUsuarioActivo
} from './almacenaje.js';

document.addEventListener('DOMContentLoaded', async () => {
    const formulario = document.getElementById('formLogin');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    const mensaje = document.getElementById('mensajeLogin');
    const boton = document.getElementById('submitBtn');
    const usuarioNav = document.getElementById('usuarioNav');

    // Mostrar usuario activo en la navegación.
    const usuario = await obtenerUsuarioActivo();

    if (usuarioNav) {
        usuarioNav.textContent = usuario
            ? `👤 ${usuario.email}`
            : 'No has iniciado sesión';
    }

    if (!formulario) return;

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();

        const email = emailInput.value.trim();
        const password = passwordInput.value;

        if (!email || !password) {
            mostrarMensaje('Introduce tu email y contraseña.', true);
            return;
        }

        // Pendiente: sustituir por la mutación real del backend.
        const LOGIN_MUTATION = '';

        if (!LOGIN_MUTATION) {
            mostrarMensaje(
                'El formulario está preparado. Falta conectar la mutación de login de GraphQL.',
                true
            );
            return;
        }

        try {
            boton.disabled = true;
            mostrarMensaje('Iniciando sesión...', false);

            const resultado = await graphqlRequest(
                LOGIN_MUTATION,
                { email, password }
            );

            // Adaptar estos campos a la respuesta real del backend.
            const datosLogin =
                resultado.login ||
                resultado.iniciarSesion ||
                resultado.autenticarUsuario;

            if (!datosLogin) {
                throw new Error('La respuesta de GraphQL no contiene los datos de acceso esperados.');
            }

            const token =
                datosLogin.token ||
                datosLogin.jwt ||
                datosLogin.accessToken;

            const usuarioAutenticado =
                datosLogin.usuario ||
                datosLogin.user ||
                datosLogin;

            if (!token) {
                throw new Error('El servidor no ha devuelto un token JWT.');
            }

            guardarSesion(token, usuarioAutenticado);

            mostrarMensaje('Inicio de sesión correcto.', false);

            window.location.href = 'index.html';

        } catch (error) {
            mostrarMensaje(error.message, true);
        } finally {
            boton.disabled = false;
        }
    });

    function mostrarMensaje(texto, esError) {
        if (!mensaje) return;

        mensaje.textContent = texto;
        mensaje.style.color = esError ? 'red' : 'green';
    }
});