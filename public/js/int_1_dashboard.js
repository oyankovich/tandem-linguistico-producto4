import {
    obtenerUsuarioActivo,
    obtenerSesionActiva,
    cerrarSesion,
    obtenerIntercambios,
    obtenerSeleccionados,
    guardarSeleccionado,
    borrarSeleccionado
} from './almacenaje.js';

document.addEventListener('DOMContentLoaded', async () => {
    const usuarioNav = document.getElementById('usuarioNav');

    try {
        // Comprobar si existe una sesión JWT.
        const sesionActiva = obtenerSesionActiva();

        if (!sesionActiva) {
            window.location.href = 'login.html';
            return;
        }

        // Recuperar los datos del usuario autenticado.
        const usuario = await obtenerUsuarioActivo();

        if (usuarioNav) {
            usuarioNav.textContent = usuario
                ? `👤 ${usuario.email}`
                : 'Sesión iniciada';
        }

        // Preparado para la futura integración de intercambios.
        // La Persona 5 desarrollará las tarjetas y el Drag & Drop.

        // Gestionar cierre de sesión si existe un botón con este ID.
        const botonCerrarSesion = document.getElementById('btnCerrarSesion');

        if (botonCerrarSesion) {
            botonCerrarSesion.addEventListener('click', async () => {
                await cerrarSesion();
                window.location.href = 'login.html';
            });
        }

    } catch (error) {
        console.error('Error al comprobar la sesión:', error);
        window.location.href = 'login.html';
    }
});
