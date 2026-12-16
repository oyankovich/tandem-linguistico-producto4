import { graphqlRequest } from './graphql.js';
import { obtenerUsuarioActivo } from './almacenaje.js';

// Pendiente de ajustar a los nombres definitivos del schema GraphQL.
const OPERACIONES = {
    listar: null,
    registrar: null,
    eliminar: null
};

document.addEventListener('DOMContentLoaded', async () => {
    const formulario = document.getElementById('formUsuario');
    const tabla = document.getElementById('tablaUsuarios');
    const mensaje = document.getElementById('mensaje');
    const contador = document.getElementById('contadorUsuarios');
    const usuarioNav = document.getElementById('usuarioNav');

    let usuarios = [];

    // Mostrar usuario autenticado.
    const usuarioActivo = await obtenerUsuarioActivo();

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

    // Consultar usuarios mediante GraphQL.
    async function cargarUsuarios() {
        if (!OPERACIONES.listar) {
            pintarTabla();
            mostrarMensaje(
                'La interfaz está preparada. Falta conectar la consulta de usuarios de GraphQL.',
                'warning'
            );
            return;
        }

        try {
            const resultado = await graphqlRequest(OPERACIONES.listar);

            usuarios = resultado.usuarios || [];
            pintarTabla();

        } catch (error) {
            mostrarMensaje(error.message, 'danger');
        }
    }

    // Pintar la tabla.
    function pintarTabla() {
        if (!tabla) return;

        tabla.innerHTML = '';

        if (contador) {
            contador.textContent =
                `${usuarios.length} usuarios registrados`;
        }

        if (usuarios.length === 0) {
            tabla.innerHTML = `
                <tr>
                    <td colspan="5" class="text-center text-muted py-4">
                        No hay usuarios registrados.
                    </td>
                </tr>
            `;
            return;
        }

        usuarios.forEach((usuario, indice) => {
            const fila = document.createElement('tr');

            const valores = [
                indice + 1,
                usuario.nombre || '-',
                usuario.email || '-',
                usuario.idiomaNativo || '-'
            ];

            valores.forEach(valor => {
                const celda = document.createElement('td');
                celda.textContent = valor;
                fila.appendChild(celda);
            });

            const acciones = document.createElement('td');
            const boton = document.createElement('button');

            boton.textContent = 'Borrar';
            boton.className = 'btn btn-danger btn-sm';

            boton.addEventListener('click', () => {
                eliminarUsuario(usuario);
            });

            acciones.appendChild(boton);
            fila.appendChild(acciones);
            tabla.appendChild(fila);
        });
    }

    // Registrar usuario mediante GraphQL.
    if (formulario) {
        formulario.addEventListener('submit', async evento => {
            evento.preventDefault();

            const nombre = document.getElementById('nombre').value.trim();
            const email = document.getElementById('email').value.trim().toLowerCase();
            const password = document.getElementById('password').value;
            const idiomaNativo = document.getElementById('idiomaNativo').value;

            if (!nombre || !email || !password || !idiomaNativo) {
                mostrarMensaje(
                    'Debes completar todos los campos.',
                    'warning'
                );
                return;
            }

            if (password.length < 4) {
                mostrarMensaje(
                    'La contraseña debe tener al menos 4 caracteres.',
                    'warning'
                );
                return;
            }

            if (!OPERACIONES.registrar) {
                mostrarMensaje(
                    'Falta conectar la mutación de registro de usuarios de GraphQL.',
                    'warning'
                );
                return;
            }

            try {
                const nuevoUsuario = {
                    nombre,
                    email,
                    password,
                    idiomaNativo
                };

                await graphqlRequest(
                    OPERACIONES.registrar,
                    { input: nuevoUsuario }
                );

                mostrarMensaje(
                    'Usuario registrado correctamente.',
                    'success'
                );

                formulario.reset();
                await cargarUsuarios();

            } catch (error) {
                mostrarMensaje(error.message, 'danger');
            }
        });
    }

    // Eliminar usuario mediante GraphQL.
    async function eliminarUsuario(usuario) {
        if (!OPERACIONES.eliminar) {
            mostrarMensaje(
                'Falta conectar la mutación de eliminación de GraphQL.',
                'warning'
            );
            return;
        }

        if (!confirm(`¿Quieres borrar al usuario ${usuario.email}?`)) {
            return;
        }

        try {
            await graphqlRequest(
                OPERACIONES.eliminar,
                { id: usuario.id }
            );

            mostrarMensaje(
                'Usuario eliminado correctamente.',
                'success'
            );

            await cargarUsuarios();

        } catch (error) {
            mostrarMensaje(error.message, 'danger');
        }
    }

    await cargarUsuarios();
});
