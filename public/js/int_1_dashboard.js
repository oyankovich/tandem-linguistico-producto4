import {
    obtenerUsuarioActivo,
    obtenerSesionActiva,
    cerrarSesion,
    obtenerIntercambios,
    obtenerSeleccionados
} from './almacenaje.js';

const QUERY_INTERCAMBIOS = `
    query IntercambiosDashboard {
        intercambios(orden: FECHA_ASC) {
            id
            titulo
            email
            fecha
            idioma
            nivel
            descripcion
            tipo
            estado
            creadoPor
        }
    }
`;

const QUERY_SELECCIONADOS = `
    query SeleccionadosDashboard {
        seleccionados {
            id
            titulo
            email
            fecha
            idioma
            nivel
            descripcion
            tipo
        }
    }
`;

document.addEventListener('DOMContentLoaded', async () => {
    if (!obtenerSesionActiva()) {
        window.location.href = 'login.html';
        return;
    }

    const usuarioNav = document.getElementById('usuarioNav');
    const botonCerrarSesion = document.getElementById('btnCerrarSesion');
    const btnOtras = document.getElementById('btnOtras');
    const btnPropias = document.getElementById('btnPropias');
    const contenedorTarjetas = document.getElementById('contenedorTarjetas');
    const contenedorSeleccion = document.getElementById('contenedorSeleccion');
    const contadorSeleccion = document.getElementById('contadorSeleccion');
    const mensajeDashboard = document.getElementById('mensajeDashboard');

    const usuario = obtenerUsuarioActivo();

    if (usuarioNav) {
        usuarioNav.textContent = usuario
            ? `👤 ${usuario.email}`
            : 'Sesión iniciada';
    }

    if (botonCerrarSesion) {
        botonCerrarSesion.addEventListener('click', () => {
            cerrarSesion();
            window.location.href = 'login.html';
        });
    }

    let filtroActual = 'otras';
    let intercambios = [];
    let seleccionados = [];

    function mostrarAviso(texto, tipo = 'danger') {
        if (!mensajeDashboard) return;
        mensajeDashboard.innerHTML = '';
        const alerta = document.createElement('div');
        alerta.className = `alert alert-${tipo} alert-dismissible fade show`;
        alerta.textContent = texto;
        mensajeDashboard.appendChild(alerta);

        setTimeout(() => {
            alerta.remove();
        }, 4000);
    }

    function actualizarBotonesFiltro() {
        if (!btnOtras || !btnPropias) return;
        const activa = 'btn btn-primary px-4';
        const inactiva = 'btn btn-outline-secondary bg-white text-dark px-4';
        btnOtras.className = filtroActual === 'otras' ? activa : inactiva;
        btnPropias.className = filtroActual === 'propias' ? activa : inactiva;
    }

    function crearTarjeta(item, enSeleccion) {
        const esOferta = item.tipo === 'Ofrezco idioma';
        const col = document.createElement('div');
        col.className = enSeleccion ? 'w-100' : 'col-md-6';
        col.dataset.id = item.id;

        const card = document.createElement('article');
        card.className = `card h-100 border-0 shadow-sm tarjeta-hover ${esOferta ? 'oferta' : 'peticion'}`;
        card.dataset.id = item.id;

        const body = document.createElement('div');
        body.className = 'card-body d-flex flex-column gap-2';

        const cabecera = document.createElement('div');
        cabecera.className = 'd-flex justify-content-between align-items-start gap-2';

        const badgeTipo = document.createElement('span');
        badgeTipo.className = 'badge text-bg-light text-dark';
        badgeTipo.textContent = `${item.idioma} · ${item.nivel}`;

        cabecera.appendChild(badgeTipo);

        if (item.estado && item.estado !== 'aceptado') {
            const badgeEstado = document.createElement('span');
            badgeEstado.className = 'badge text-bg-warning text-dark text-capitalize';
            badgeEstado.textContent = item.estado;
            cabecera.appendChild(badgeEstado);
        }

        const titulo = document.createElement('h3');
        titulo.className = 'h6 fw-bold mb-0';
        titulo.textContent = item.titulo;

        const desc = document.createElement('p');
        desc.className = 'small mb-0 opacity-75';
        desc.textContent = item.descripcion;

        const pie = document.createElement('div');
        pie.className = 'small mt-auto pt-2 opacity-75 d-flex justify-content-between';
        pie.textContent = `${item.tipo} · ${item.fecha}`;

        body.append(cabecera, titulo, desc, pie);
        card.appendChild(body);
        col.appendChild(card);

        return col;
    }

    function pintarDashboard() {
        if (contenedorTarjetas) {
            contenedorTarjetas.innerHTML = '';
            const idsSeleccionados = new Set(seleccionados.map((s) => s.id));
            const filtrados = intercambios.filter((item) => {
                if (idsSeleccionados.has(item.id)) return false;
                return filtroActual === 'propias'
                    ? item.creadoPor === usuario?.id
                    : item.creadoPor !== usuario?.id;
            });

            if (filtrados.length === 0) {
                const vacio = document.createElement('p');
                vacio.className = 'zona-vacia';
                vacio.textContent = filtroActual === 'propias'
                    ? 'No tienes intercambios propios disponibles.'
                    : 'No hay intercambios de otras personas disponibles.';
                contenedorTarjetas.appendChild(vacio);
            } else {
                filtrados.forEach((item) => {
                    contenedorTarjetas.appendChild(crearTarjeta(item, false));
                });
            }
        }

        if (contenedorSeleccion) {
            contenedorSeleccion.innerHTML = '';
            if (seleccionados.length === 0) {
                const vacio = document.createElement('p');
                vacio.className = 'zona-vacia';
                vacio.textContent = 'Todavía no has guardado ningún intercambio.';
                contenedorSeleccion.appendChild(vacio);
            } else {
                seleccionados.forEach((item) => {
                    contenedorSeleccion.appendChild(crearTarjeta(item, true));
                });
            }
        }

        if (contadorSeleccion) {
            contadorSeleccion.textContent = String(seleccionados.length);
        }
    }

    async function cargarDatos() {
        try {
            const [resIntercambios, resSeleccionados] = await Promise.all([
                obtenerIntercambios(QUERY_INTERCAMBIOS),
                obtenerSeleccionados(QUERY_SELECCIONADOS)
            ]);
            intercambios = resIntercambios.intercambios || [];
            seleccionados = resSeleccionados.seleccionados || [];
            pintarDashboard();
        } catch (error) {
            if (error.message.includes('Tienes que iniciar sesión')) {
                cerrarSesion();
                window.location.href = 'login.html';
                return;
            }
            mostrarAviso(error.message, 'danger');
        }
    }

    if (btnOtras) {
        btnOtras.addEventListener('click', () => {
            filtroActual = 'otras';
            actualizarBotonesFiltro();
            pintarDashboard();
        });
    }

    if (btnPropias) {
        btnPropias.addEventListener('click', () => {
            filtroActual = 'propias';
            actualizarBotonesFiltro();
            pintarDashboard();
        });
    }

    actualizarBotonesFiltro();
    await cargarDatos();
    // Persona 5 conectará aquí Drag & Drop (guardarSeleccionado/borrarSeleccionado) y realtime.js
});