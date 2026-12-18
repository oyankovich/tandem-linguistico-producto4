import { graphqlRequest } from './graphql.js';
import {
    guardarSesion,
    obtenerUsuarioActivo,
    obtenerSesionActiva,
    cerrarSesion
} from './almacenaje.js';

const OPERACIONES = {
    registrar: `
        mutation RegistrarUsuario(
            $nombre: String!,
            $email: String!,
            $password: String!,
            $idiomaNativo: String!
        ) {
            registrarUsuario(
                nombre: $nombre,
                email: $email,
                password: $password,
                idiomaNativo: $idiomaNativo
            ) {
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
    `,
    listar: `
        query ListarUsuarios {
            usuarios {
                id
                nombre
                email
                rol
                idiomaNativo
            }
        }
    `,
    cambiarRol: `
        mutation CambiarRolUsuario($id: ID!, $rol: String!) {
            cambiarRolUsuario(id: $id, rol: $rol) {
                id
                rol
            }
        }
    `,
    eliminar: `
        mutation EliminarUsuario($id: ID!) {
            eliminarUsuario(id: $id)
        }
    `
};

document.addEventListener('DOMContentLoaded', async () => {
    const formulario = document.getElementById('formUsuario');
    const tabla = document.getElementById('tablaUsuarios');
    const mensaje = document.getElementById('mensaje');
    const contador = document.getElementById('contadorUsuarios');
    const usuarioNav = document.getElementById('usuarioNav');
    const botonCerrarSesion = document.getElementById('btnCerrarSesion');
    const linkLogin = document.getElementById('linkLogin');

    const sesionActiva = obtenerSesionActiva();
    const usuarioActivo = obtenerUsuarioActivo();
    const esAdmin = sesionActiva && usuarioActivo?.rol === 'admin';

    if (usuarioNav) {
        usuarioNav.textContent = sesionActiva && usuarioActivo
            ? `👤 ${usuarioActivo.email}`
            : 'no login';
    }

    if (sesionActiva && botonCerrarSesion) {
        botonCerrarSesion.classList.remove('d-none');
        botonCerrarSesion.addEventListener('click', () => {
            cerrarSesion();
            window.location.href = 'login.html';
        });
    } else if (!sesionActiva && linkLogin) {
        linkLogin.classList.remove('d-none');
    }

    function mostrarMensaje(texto, tipo) {
        if (!mensaje) return;
        mensaje.textContent = texto;
        mensaje.className = `alert alert-${tipo} mt-3`;
    }

    function mostrarFilaEstado(texto) {
        if (!tabla) return;
        tabla.innerHTML = '';
        const fila = document.createElement('tr');
        const celda = document.createElement('td');
        celda.colSpan = 6;
        celda.className = 'text-center text-muted py-4';
        celda.textContent = texto;
        fila.appendChild(celda);
        tabla.appendChild(fila);
    }

    async function cargarUsuarios() {
        if (!tabla) return;

        try {
            const data = await graphqlRequest(OPERACIONES.listar);
            pintarTabla(data.usuarios || []);
        } catch (error) {
            if (error.message.includes('Tienes que iniciar sesión')) {
                cerrarSesion();
                window.location.href = 'login.html';
                return;
            }
            mostrarFilaEstado('No se pudo cargar el listado de usuarios.');
            mostrarMensaje(error.message, 'danger');
        }
    }

    function pintarTabla(usuarios) {
        tabla.innerHTML = '';

        if (contador) {
            contador.textContent =
                `${usuarios.length} ${usuarios.length === 1 ? 'usuario registrado' : 'usuarios registrados'}`;
        }

        if (usuarios.length === 0) {
            mostrarFilaEstado('No hay usuarios registrados.');
            return;
        }

        usuarios.forEach((usuario) => {
            const esPropio = usuario.id === usuarioActivo?.id;
            const fila = document.createElement('tr');

            const celdaId = document.createElement('td');
            celdaId.textContent = usuario.id.slice(-6);
            celdaId.title = usuario.id;
            fila.appendChild(celdaId);

            [usuario.nombre, usuario.email, usuario.idiomaNativo || '-'].forEach((valor) => {
                const celda = document.createElement('td');
                celda.textContent = valor;
                fila.appendChild(celda);
            });

            const celdaRol = document.createElement('td');
            const selectRol = document.createElement('select');
            selectRol.className = 'form-select form-select-sm';
            selectRol.style.minWidth = '110px';
            selectRol.disabled = esPropio;
            if (esPropio) {
                selectRol.title = 'No puedes cambiar tu propio rol';
            }

            ['usuario', 'admin'].forEach((rol) => {
                const opcion = document.createElement('option');
                opcion.value = rol;
                opcion.textContent = rol;
                selectRol.appendChild(opcion);
            });
            selectRol.value = usuario.rol;

            selectRol.addEventListener('change', async () => {
                const rolAnterior = usuario.rol;
                selectRol.disabled = true;
                try {
                    await graphqlRequest(OPERACIONES.cambiarRol, {
                        id: usuario.id,
                        rol: selectRol.value
                    });
                    usuario.rol = selectRol.value;
                    mostrarMensaje(`Rol de ${usuario.email} actualizado a "${usuario.rol}".`, 'success');
                } catch (error) {
                    selectRol.value = rolAnterior;
                    mostrarMensaje(error.message, 'danger');
                } finally {
                    selectRol.disabled = esPropio;
                }
            });

            celdaRol.appendChild(selectRol);
            fila.appendChild(celdaRol);

            const celdaAcciones = document.createElement('td');
            const botonEliminar = document.createElement('button');
            botonEliminar.textContent = 'Eliminar';
            botonEliminar.className = 'btn btn-sm btn-danger';
            botonEliminar.disabled = esPropio;

            if (esPropio) {
                botonEliminar.title = 'No puedes eliminar tu propio usuario';
            } else {
                botonEliminar.addEventListener('click', async () => {
                    if (!confirm(`¿Seguro que quieres eliminar a ${usuario.email}?`)) {
                        return;
                    }
                    try {
                        botonEliminar.disabled = true;
                        await graphqlRequest(OPERACIONES.eliminar, { id: usuario.id });
                        mostrarMensaje('Usuario eliminado correctamente.', 'success');
                        await cargarUsuarios();
                    } catch (error) {
                        botonEliminar.disabled = false;
                        mostrarMensaje(error.message, 'danger');
                    }
                });
            }

            celdaAcciones.appendChild(botonEliminar);
            fila.appendChild(celdaAcciones);
            tabla.appendChild(fila);
        });
    }

    if (esAdmin) {
        await cargarUsuarios();
    } else {
        mostrarFilaEstado('Solo un administrador puede consultar y gestionar el listado de usuarios.');
        if (contador) contador.textContent = 'Acceso restringido a administradores';
    }

    if (!formulario) return;

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();

        const nombre = document.getElementById('nombre').value.trim();
        const email = document.getElementById('email').value.trim().toLowerCase();
        const password = document.getElementById('password').value;
        const idiomaNativo = document.getElementById('idiomaNativo').value.trim();

        if (!nombre || !email || !password || !idiomaNativo) {
            mostrarMensaje('Completa nombre, email, contraseña e idioma nativo.', 'warning');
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

            const resultado = await graphqlRequest(OPERACIONES.registrar, {
                nombre,
                email,
                password,
                idiomaNativo
            });

            const { token, usuario } = resultado.registrarUsuario;

            if (obtenerSesionActiva()) {
                mostrarMensaje(`Usuario "${usuario.nombre}" registrado correctamente.`, 'success');
                formulario.reset();
                if (esAdmin) {
                    await cargarUsuarios();
                }
            } else {
                guardarSesion(token, usuario);
                mostrarMensaje('Usuario registrado correctamente.', 'success');
                formulario.reset();
                window.location.href = 'index.html';
            }
        } catch (error) {
            mostrarMensaje(error.message, 'danger');
        } finally {
            if (boton) boton.disabled = false;
        }
    });
});