import { graphqlRequest } from './graphql.js';
import { guardarSesion } from './almacenaje.js';

const LOGIN_MUTATION = `
    mutation LoginUsuario($email: String!, $password: String!) {
        loginUsuario(email: $email, password: $password) {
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

            const resultado = await graphqlRequest(LOGIN_MUTATION, {
                email,
                password
            });

            const { token, usuario } = resultado.loginUsuario;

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