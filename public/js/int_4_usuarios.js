import { graphqlRequest, obtenerToken } from './graphql.js';
import {
    guardarSesion,
    obtenerUsuarioActivo,
    obtenerSesionActiva,
    cerrarSesion
} from './almacenaje.js';
import { iniciarTiempoReal, detenerTiempoReal } from './realtime.js';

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
    miPerfil: `
        query MiPerfil {
            miPerfil {
                id
                nombre
                email
                rol
                idiomaNativo
            }
        }
    `,
    actualizar: `
        mutation ActualizarUsuario(
            $id: ID!,
            $nombre: String,
            $email: String,
            $password: String,
            $idiomaNativo: String
        ) {
            actualizarUsuario(
                id: $id,
                nombre: $nombre,
                email: $email,
                password: $password,
                idiomaNativo: $idiomaNativo
            ) {
                id
                nombre
                email
                rol
                idiomaNativo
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

const normalizarId = id => String(id ?? '').trim().toLowerCase();

document.addEventListener('DOMContentLoaded', async () => {
    const etiquetaPagina = document.getElementById('etiquetaPagina');
    const tituloPagina = document.getElementById('tituloPagina');
    const descripcionPagina = document.getElementById('descripcionPagina');
    const seccionAltaUsuario = document.getElementById('seccionAltaUsuario');
    const seccionTablaUsuarios = document.getElementById('seccionTablaUsuarios');

    const formulario = document.getElementById('formUsuario');
    const tabla = document.getElementById('tablaUsuarios');
    const mensaje = document.getElementById('mensaje');
    const contador = document.getElementById('contadorUsuarios');
    const usuarioNav = document.getElementById('usuarioNav');
    const botonCerrarSesion = document.getElementById('btnCerrarSesion');
    const linkLogin = document.getElementById('linkLogin');

    const seccionMiPerfil = document.getElementById('seccionMiPerfil');
    const formMiPerfil = document.getElementById('formMiPerfil');
    const perfilNombre = document.getElementById('perfilNombre');
    const perfilEmail = document.getElementById('perfilEmail');
    const perfilIdiomaNativo = document.getElementById('perfilIdiomaNativo');
    const perfilPassword = document.getElementById('perfilPassword');
    const mensajePerfil = document.getElementById('mensajePerfil');
    const btnGuardarPerfil = document.getElementById('btnGuardarPerfil');

    const sesionActiva = obtenerSesionActiva();
    let usuarioActivo = obtenerUsuarioActivo();
    const esAdmin = sesionActiva && usuarioActivo?.rol === 'admin';
    let perfilActual = null;

    function actualizarNav() {
        if (!usuarioNav) return;
        usuarioNav.textContent = obtenerSesionActiva() && usuarioActivo
            ? `👤 ${usuarioActivo.email}`
            : 'no login';
    }

    actualizarNav();

    if (sesionActiva && botonCerrarSesion) {
        botonCerrarSesion.classList.remove('d-none');
        botonCerrarSesion.addEventListener('click', () => {
            detenerTiempoReal();
            cerrarSesion();
            window.location.href = 'login.html';
        });
    } else if (!sesionActiva && linkLogin) {
        linkLogin.classList.remove('d-none');
    }

    function redirigirSiSesionCaducada(error) {
        if (error?.message?.includes('Tienes que iniciar sesión')) {
            detenerTiempoReal();
            cerrarSesion();
            window.location.href = 'login.html';
            return true;
        }
        return false;
    }

    function mostrarEn(elemento, texto, tipo) {
        if (!elemento) return;
        elemento.textContent = texto;
        elemento.className = `alert alert-${tipo} mt-3 mb-0`;
    }

    function mostrarMensaje(texto, tipo) {
        mostrarEn(mensaje, texto, tipo);
    }

    function seleccionarIdioma(select, valor) {
        if (!select) return;
        const buscado = String(valor ?? '').trim().toLowerCase();
        if (!buscado) {
            select.value = '';
            return;
        }
        let opcion = [...select.options].find(o => o.value.trim().toLowerCase() === buscado);
        if (!opcion) {
            opcion = document.createElement('option');
            opcion.value = buscado;
            opcion.textContent = buscado.charAt(0).toUpperCase() + buscado.slice(1);
            select.appendChild(opcion);
        }
        select.value = opcion.value;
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

    async function cargarMiPerfil() {
        if (!seccionMiPerfil || !formMiPerfil) return;
        seccionMiPerfil.classList.remove('d-none');

        try {
            const data = await graphqlRequest(OPERACIONES.miPerfil);
            perfilActual = data.miPerfil;
            if (!perfilActual) return;

            perfilNombre.value = perfilActual.nombre ?? '';
            perfilEmail.value = perfilActual.email ?? '';
            seleccionarIdioma(perfilIdiomaNativo, perfilActual.idiomaNativo);
            perfilPassword.value = '';
        } catch (error) {
            if (redirigirSiSesionCaducada(error)) return;
            mostrarEn(mensajePerfil, error.message, 'danger');
        }
    }

    async function cargarUsuarios() {
        if (!tabla) return;

        try {
            const data = await graphqlRequest(OPERACIONES.listar);
            pintarTabla(data.usuarios || []);
        } catch (error) {
            if (redirigirSiSesionCaducada(error)) return;
            mostrarFilaEstado('No se pudo cargar el listado de usuarios.');
            mostrarMensaje(error.message, 'danger');
        }
    }

    function pintarTabla(usuarios) {
        tabla.innerHTML = '';
        const miId = normalizarId(usuarioActivo?.id);

        if (contador) {
            contador.textContent =
                `${usuarios.length} ${usuarios.length === 1 ? 'usuario registrado' : 'usuarios registrados'}`;
        }

        if (usuarios.length === 0) {
            mostrarFilaEstado('No hay usuarios registrados.');
            return;
        }

        usuarios.forEach((usuario) => {
            const esPropio = normalizarId(usuario.id) === miId;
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
                    if (redirigirSiSesionCaducada(error)) return;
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
                        if (redirigirSiSesionCaducada(error)) return;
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

    if (!sesionActiva) {
        if (etiquetaPagina) etiquetaPagina.textContent = 'Acceso';
        if (tituloPagina) tituloPagina.textContent = 'Crear Cuenta';
        if (descripcionPagina) descripcionPagina.textContent = 'Regístrate para empezar a intercambiar idiomas.';
        if (seccionAltaUsuario) {
            seccionAltaUsuario.className = 'col-lg-6 mx-auto';
        }
    } else if (esAdmin) {
        if (seccionAltaUsuario) seccionAltaUsuario.classList.remove('d-none');
        if (seccionTablaUsuarios) seccionTablaUsuarios.classList.remove('d-none');
        await cargarMiPerfil();
        await cargarUsuarios();
        iniciarTiempoReal();
    } else {
        if (etiquetaPagina) etiquetaPagina.textContent = 'Mi cuenta';
        if (tituloPagina) tituloPagina.textContent = 'Mi Perfil';
        if (descripcionPagina) descripcionPagina.textContent = 'Actualiza tus datos personales.';
        await cargarMiPerfil();
        iniciarTiempoReal();
    }

    if (formMiPerfil) {
        formMiPerfil.addEventListener('submit', async (evento) => {
            evento.preventDefault();
            if (!perfilActual) return;

            const nombre = perfilNombre.value.trim();
            const email = perfilEmail.value.trim().toLowerCase();
            const idiomaNativo = perfilIdiomaNativo.value.trim().toLowerCase();
            const password = perfilPassword.value;

            if (!nombre || !email || !idiomaNativo) {
                mostrarEn(mensajePerfil, 'Completa nombre, email e idioma nativo.', 'warning');
                return;
            }

            if (password && (!password.trim() || password.length < 8)) {
                mostrarEn(mensajePerfil, 'La nueva contraseña debe tener al menos 8 caracteres.', 'warning');
                return;
            }

            const variables = { id: perfilActual.id };
            if (nombre !== String(perfilActual.nombre ?? '').trim()) variables.nombre = nombre;
            if (email !== String(perfilActual.email ?? '').trim().toLowerCase()) variables.email = email;
            if (idiomaNativo !== String(perfilActual.idiomaNativo ?? '').trim().toLowerCase()) {
                variables.idiomaNativo = idiomaNativo;
            }
            if (password) variables.password = password;

            if (Object.keys(variables).length === 1) {
                mostrarEn(mensajePerfil, 'No has indicado ningún dato para modificar.', 'warning');
                return;
            }

            try {
                if (btnGuardarPerfil) btnGuardarPerfil.disabled = true;
                const data = await graphqlRequest(OPERACIONES.actualizar, variables);
                perfilActual = data.actualizarUsuario;
                usuarioActivo = perfilActual;

                const tokenActual = obtenerToken();
                if (!tokenActual) {
                    detenerTiempoReal();
                    cerrarSesion();
                    window.location.href = 'login.html';
                    return;
                }
                guardarSesion(tokenActual, perfilActual);
                actualizarNav();
                perfilPassword.value = '';
                mostrarEn(mensajePerfil, 'Perfil actualizado correctamente.', 'success');

                if (esAdmin) {
                    await cargarUsuarios();
                }
            } catch (error) {
                if (!redirigirSiSesionCaducada(error)) {
                    mostrarEn(mensajePerfil, error.message, 'danger');
                }
            } finally {
                if (btnGuardarPerfil) btnGuardarPerfil.disabled = false;
            }
        });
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

        if (!password.trim() || password.length < 8) {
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