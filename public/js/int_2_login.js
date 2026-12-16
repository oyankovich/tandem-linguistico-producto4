
import { graphqlRequest, guardarToken } from './graphql.js';

import { guardarSesion } from './almacenaje.js';

document.addEventListener('DOMContentLoaded', () => {
    const formulario = document.getElementById('formLogin');
    const mensaje = document.getElementById('mensajeLogin');
    const boton = document.getElementById('submitBtn');

    if (!formulario) return;

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();

        const email = document.getElementById('email').value.trim();
        const password = document.getElementById('password').value;

        try {
            boton.disabled = true;
            mensaje.textContent = 'Iniciando sesión...';

            // Pendiente: sustituir por la mutación real del backend.
            const LOGIN_MUTATION = '';

            if (!LOGIN_MUTATION) {
                throw new Error(
                    'El backend todavía no ha publicado la mutación GraphQL de login.'
                );
            }

            const resultado = await graphqlRequest(LOGIN_MUTATION, {
                email,
                password
            });

            const respuesta =
                resultado.login ||
                resultado.iniciarSesion ||
                resultado.autenticarUsuario;

            if (!respuesta) {
                throw new Error('Respuesta de login no reconocida.');
            }

            const token = respuesta.token || respuesta.jwt;
            const usuario = respuesta.usuario || respuesta.user;

            if (!token) {
                throw new Error('El servidor no ha devuelto el token JWT.');
            }

            guardarSesion(token, usuario);

            mensaje.textContent = 'Inicio de sesión correcto.';
            window.location.href = 'index.html';

        } catch (error) {
            mensaje.textContent = error.message;
        } finally {
            boton.disabled = false;
        }
    });
});
