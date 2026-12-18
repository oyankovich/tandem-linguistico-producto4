import {
    obtenerUsuarioActivo,
    obtenerSesionActiva,
    cerrarSesion,
    obtenerIntercambios,
    obtenerSeleccionados,
    guardarSeleccionado,
    borrarSeleccionado
} from './almacenaje.js';
<<<<<<< HEAD
import { iniciarTiempoReal, detenerTiempoReal } from './realtime.js';
=======
import { limpiarCacheGraphQL } from './graphql.js';
import { conectarTiempoReal, EVENTOS, notificar } from './realtime.js';

/** Añade un intercambio a "Mi selección" (Persona 5: Drag & Drop). */
const MUTATION_SELECCIONAR = `
    mutation Seleccionar($id: ID!) {
        guardarSeleccionado(id: $id) {
            id titulo email fecha idioma nivel descripcion tipo
        }
    }
`;

/** Quita un intercambio de "Mi selección". */
const MUTATION_QUITAR = `
    mutation Quitar($id: ID!) {
        borrarSeleccionado(id: $id)
    }
`;

/** Tiempo que una tarjeta queda resaltada tras llegar en directo. */
const RESALTE_MS = 2500;
>>>>>>> 708e936cd22d734d1fd6f2df4e11a7ea81cf50ca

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

const MUTATION_GUARDAR_SELECCIONADO = `
    mutation GuardarSeleccionado($id: ID!) {
        guardarSeleccionado(id: $id) {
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

const MUTATION_BORRAR_SELECCIONADO = `
    mutation BorrarSeleccionado($id: ID!) {
        borrarSeleccionado(id: $id)
    }
`;

const normalizarId = id => String(id ?? '').trim().toLowerCase();

const ordenarPorFecha = lista => [...lista].sort((a, b) =>
    String(a.fecha ?? '').localeCompare(String(b.fecha ?? ''))
);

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
    const miId = normalizarId(usuario?.id);

    if (usuarioNav) {
        usuarioNav.textContent = usuario
            ? `👤 ${usuario.email}`
            : 'Sesión iniciada';
    }

    if (botonCerrarSesion) {
        botonCerrarSesion.addEventListener('click', () => {
            detenerTiempoReal();
            cerrarSesion();
            window.location.href = 'login.html';
        });
    }

    let filtroActual = 'otras';
    let intercambios = [];
    let seleccionados = [];
<<<<<<< HEAD
    let arrastreActual = null;
    let idRecienSoltada = null;
    let timerAviso = null;
    let timerAnimacion = null;
    const idsEnProceso = new Set();

    function redirigirSiSesionCaducada(error) {
        if (error?.message?.includes('Tienes que iniciar sesión')) {
            detenerTiempoReal();
            cerrarSesion();
            window.location.href = 'login.html';
            return true;
        }
        return false;
    }
=======
    /** Ids de las tarjetas que acaban de llegar o cambiar en directo (se resaltan un momento). */
    const resaltados = new Set();
>>>>>>> 708e936cd22d734d1fd6f2df4e11a7ea81cf50ca

    function mostrarAviso(texto, tipo = 'danger') {
        if (!mensajeDashboard) return;
        clearTimeout(timerAviso);
        mensajeDashboard.innerHTML = '';

        const alerta = document.createElement('div');
        alerta.className = `alert alert-${tipo} alert-dismissible fade show`;

        const span = document.createElement('span');
        span.textContent = texto;

        const btnCerrar = document.createElement('button');
        btnCerrar.type = 'button';
        btnCerrar.className = 'btn-close';
        btnCerrar.setAttribute('data-bs-dismiss', 'alert');
        btnCerrar.setAttribute('aria-label', 'Cerrar');

        alerta.append(span, btnCerrar);
        mensajeDashboard.appendChild(alerta);

        timerAviso = setTimeout(() => {
            alerta.remove();
        }, 4000);
    }

    function marcarRecienSoltada(id) {
        clearTimeout(timerAnimacion);
        idRecienSoltada = normalizarId(id);
        timerAnimacion = setTimeout(() => {
            idRecienSoltada = null;
        }, 450);
    }

    function limpiarEstadoArrastre() {
        arrastreActual = null;
        delete document.body.dataset.arrastre;
        contenedorTarjetas?.classList.remove('zona-activa');
        contenedorSeleccion?.classList.remove('zona-activa');
    }

    function actualizarBotonesFiltro() {
        if (!btnOtras || !btnPropias) return;
        const activa = 'btn btn-primary px-4';
        const inactiva = 'btn btn-outline-secondary bg-white text-dark px-4';
        btnOtras.className = filtroActual === 'otras' ? activa : inactiva;
        btnPropias.className = filtroActual === 'propias' ? activa : inactiva;
    }

    function upsertIntercambio(datos) {
        const id = normalizarId(datos?.id);
        if (!id) return;
        const idx = intercambios.findIndex(item => normalizarId(item.id) === id);
        if (idx === -1) {
            intercambios.push({ ...datos, id });
        } else {
            intercambios[idx] = { ...intercambios[idx], ...datos, id };
        }
        intercambios = ordenarPorFecha(intercambios);
    }

    function upsertSeleccionado(datos) {
        const id = normalizarId(datos?.id);
        if (!id) return;
        const enLista = intercambios.find(item => normalizarId(item.id) === id);
        const idx = seleccionados.findIndex(item => normalizarId(item.id) === id);
        if (idx === -1) {
            seleccionados.unshift({ ...(enLista || {}), ...datos, id });
        } else {
            seleccionados[idx] = { ...(enLista || {}), ...seleccionados[idx], ...datos, id };
        }
    }

    function quitarSeleccionadoPorId(id) {
        const idNorm = normalizarId(id);
        const antes = seleccionados.length;
        seleccionados = seleccionados.filter(item => normalizarId(item.id) !== idNorm);
        return seleccionados.length !== antes;
    }

    function crearTarjeta(item, enSeleccion) {
        const id = normalizarId(item.id);
        const origen = enSeleccion ? 'seleccion' : 'disponibles';
        const esOferta = item.tipo === 'Ofrezco idioma';

        const col = document.createElement('div');
        col.className = enSeleccion ? 'w-100' : 'col-md-6';
        col.dataset.id = id;

        const card = document.createElement('article');
        card.className = `card h-100 border-0 shadow-sm tarjeta-hover ${esOferta ? 'oferta' : 'peticion'}`;
<<<<<<< HEAD
        if (idRecienSoltada === id) {
            card.classList.add('recien-soltada');
        }
        card.draggable = true;
        card.dataset.id = id;
        card.dataset.origen = origen;

        card.addEventListener('dragstart', (e) => {
            arrastreActual = { id, origen };
            e.dataTransfer.setData('text/plain', id);
            e.dataTransfer.setData('application/x-origen', origen);
            e.dataTransfer.effectAllowed = 'move';
            requestAnimationFrame(() => {
                if (arrastreActual?.id === id && arrastreActual?.origen === origen) {
                    card.classList.add('arrastrando');
                    document.body.dataset.arrastre = origen;
                }
            });
        });

        card.addEventListener('dragend', () => {
            card.classList.remove('arrastrando');
            limpiarEstadoArrastre();
        });
=======
        card.dataset.id = item.id;
        // Drag & Drop: la tarjeta se puede arrastrar entre "disponibles" y "Mi selección"
        card.draggable = true;
        card.setAttribute('aria-label', `${item.tipo}: ${item.titulo}`);
        if (resaltados.has(item.id)) card.classList.add('recien-soltada', 'en-directo');
>>>>>>> 708e936cd22d734d1fd6f2df4e11a7ea81cf50ca

        const body = document.createElement('div');
        body.className = 'card-body d-flex flex-column gap-2';

        const cabecera = document.createElement('div');
        cabecera.className = 'd-flex justify-content-between align-items-start gap-2';

        const badgeTipo = document.createElement('span');
        badgeTipo.className = 'badge text-bg-light text-dark';
        badgeTipo.textContent = `${item.idioma} · ${item.nivel}`;

        cabecera.appendChild(badgeTipo);

        // GraphQL devuelve el estado en mayúsculas (ACEPTADO) y los eventos de Socket.io en minúsculas
        const estado = String(item.estado || '').toLowerCase();
        if (estado && estado !== 'aceptado') {
            const badgeEstado = document.createElement('span');
            badgeEstado.className = 'badge text-bg-warning text-dark text-capitalize';
            badgeEstado.textContent = estado;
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
            const idsSeleccionados = new Set(seleccionados.map(s => normalizarId(s.id)));
            const filtrados = intercambios.filter((item) => {
                if (idsSeleccionados.has(normalizarId(item.id))) return false;
                return filtroActual === 'propias'
                    ? normalizarId(item.creadoPor) === miId
                    : normalizarId(item.creadoPor) !== miId;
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

    function configurarZonaSoltar(zona, destino) {
        if (!zona) return;

        zona.addEventListener('dragover', (e) => {
            if (arrastreActual && arrastreActual.origen === destino) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            zona.classList.add('zona-activa');
        });

        zona.addEventListener('dragleave', (e) => {
            if (!zona.contains(e.relatedTarget)) {
                zona.classList.remove('zona-activa');
            }
        });

        zona.addEventListener('drop', async (e) => {
            e.preventDefault();
            const id = normalizarId(e.dataTransfer.getData('text/plain') || arrastreActual?.id);
            const origen = e.dataTransfer.getData('application/x-origen') || arrastreActual?.origen;
            limpiarEstadoArrastre();

            if (!id || !origen || origen === destino || idsEnProceso.has(id)) return;
            idsEnProceso.add(id);

            try {
                if (destino === 'seleccion') {
                    const res = await guardarSeleccionado(MUTATION_GUARDAR_SELECCIONADO, { id });
                    if (res?.guardarSeleccionado) {
                        upsertSeleccionado(res.guardarSeleccionado);
                        marcarRecienSoltada(id);
                        pintarDashboard();
                        mostrarAviso('Intercambio añadido a tu selección.', 'success');
                    }
                } else {
                    await borrarSeleccionado(MUTATION_BORRAR_SELECCIONADO, { id });
                    quitarSeleccionadoPorId(id);
                    marcarRecienSoltada(id);

                    const existeEnLista = intercambios.some(item => normalizarId(item.id) === id);
                    if (!existeEnLista) {
                        await cargarDatos();
                    } else {
                        pintarDashboard();
                    }
                    mostrarAviso('Intercambio quitado de tu selección.', 'info');
                }
            } catch (error) {
                if (!redirigirSiSesionCaducada(error)) {
                    mostrarAviso(error.message, 'danger');
                }
            } finally {
                idsEnProceso.delete(id);
            }
        });
    }

    async function cargarDatos() {
        try {
            const [resIntercambios, resSeleccionados] = await Promise.all([
                obtenerIntercambios(QUERY_INTERCAMBIOS),
                obtenerSeleccionados(QUERY_SELECCIONADOS)
            ]);
            intercambios = ordenarPorFecha(resIntercambios.intercambios || []);
            seleccionados = resSeleccionados.seleccionados || [];
            pintarDashboard();
        } catch (error) {
            if (redirigirSiSesionCaducada(error)) return;
            mostrarAviso(error.message, 'danger');
        }
    }

    function conectarTiempoReal() {
        iniciarTiempoReal({
            onReconexion: () => {
                cargarDatos();
            },
            manejadores: {
                'intercambio:creado': (datos) => {
                    upsertIntercambio(datos);
                    pintarDashboard();
                },
                'intercambio:actualizado': (datos) => {
                    const id = normalizarId(datos?.id);
                    if (!id) return;

                    // Delta mínimo { id, estado }: dejó de ser público para este usuario
                    if (datos.titulo === undefined) {
                        intercambios = intercambios.filter(item => normalizarId(item.id) !== id);
                        const quitadoDeSeleccion = quitarSeleccionadoPorId(id);
                        pintarDashboard();
                        if (quitadoDeSeleccion) {
                            mostrarAviso('Un intercambio de tu selección ya no está disponible.', 'warning');
                        }
                        return;
                    }

                    upsertIntercambio(datos);
                    const idxSel = seleccionados.findIndex(item => normalizarId(item.id) === id);
                    if (idxSel !== -1) {
                        seleccionados[idxSel] = { ...seleccionados[idxSel], ...datos, id };
                    }
                    pintarDashboard();
                },
                'intercambio:borrado': (datos) => {
                    const id = normalizarId(datos?.id);
                    if (!id) return;
                    intercambios = intercambios.filter(item => normalizarId(item.id) !== id);
                    const quitadoDeSeleccion = quitarSeleccionadoPorId(id);
                    pintarDashboard();
                    if (quitadoDeSeleccion) {
                        mostrarAviso('Un intercambio de tu selección ha sido eliminado.', 'warning');
                    }
                },
                'intercambio:seleccionado': (datos) => {
                    upsertSeleccionado(datos);
                    pintarDashboard();
                },
                'seleccion:borrada': (datos) => {
                    if (quitarSeleccionadoPorId(datos?.id)) {
                        pintarDashboard();
                    }
                }
            }
        });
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

<<<<<<< HEAD
    configurarZonaSoltar(contenedorTarjetas, 'disponibles');
    configurarZonaSoltar(contenedorSeleccion, 'seleccion');
    actualizarBotonesFiltro();
    await cargarDatos();
    conectarTiempoReal();
=======
    // ==========================================
    // DRAG & DROP (Persona 5)
    // ==========================================

    /** Quita las marcas visuales del arrastre. */
    function terminarArrastre() {
        delete document.body.dataset.arrastre;
        document.querySelectorAll('.zona-activa').forEach(zona => zona.classList.remove('zona-activa'));
        document.querySelectorAll('.arrastrando').forEach(t => t.classList.remove('arrastrando'));
    }

    /** dragstart: guarda el id de la tarjeta y de qué zona sale. */
    function alEmpezarArrastre(evento) {
        const tarjeta = evento.target.closest('article[data-id]');
        if (!tarjeta) return;
        evento.dataTransfer.setData('text/plain', tarjeta.dataset.id);
        evento.dataTransfer.effectAllowed = 'move';
        tarjeta.classList.add('arrastrando');
        document.body.dataset.arrastre = evento.currentTarget.dataset.zona;
    }

    /** dragover: preventDefault() permite soltar en esta zona. */
    function alPasarPorEncima(evento) {
        evento.preventDefault();
        evento.dataTransfer.dropEffect = 'move';
        evento.currentTarget.classList.add('zona-activa');
    }

    /** dragleave: quita el resaltado al salir de la zona (no al pasar a un hijo). */
    function alSalirDeZona(evento) {
        if (!evento.currentTarget.contains(evento.relatedTarget)) {
            evento.currentTarget.classList.remove('zona-activa');
        }
    }

    /** drop: guarda o quita la selección en el servidor (GraphQL + MongoDB). */
    async function alSoltar(evento) {
        evento.preventDefault();
        const destino = evento.currentTarget.dataset.zona;
        terminarArrastre();

        const id = evento.dataTransfer.getData('text/plain');
        const yaSeleccionado = seleccionados.some(s => s.id === id);

        try {
            if (destino === 'seleccion' && !yaSeleccionado) {
                const res = await guardarSeleccionado(MUTATION_SELECCIONAR, { id });
                agregarSeleccionado(res.guardarSeleccionado);
                mostrarAviso(`"${res.guardarSeleccionado.titulo}" añadido a tu selección.`, 'success');
            } else if (destino === 'disponibles' && yaSeleccionado) {
                await borrarSeleccionado(MUTATION_QUITAR, { id });
                quitarSeleccionado(id);
                mostrarAviso('Intercambio quitado de tu selección.', 'secondary');
            }
        } catch (error) {
            mostrarAviso(error.message, 'danger');
        }
    }

    [contenedorTarjetas, contenedorSeleccion].forEach(zona => {
        if (!zona) return;
        zona.addEventListener('dragstart', alEmpezarArrastre);
        zona.addEventListener('dragend', terminarArrastre);
        zona.addEventListener('dragover', alPasarPorEncima);
        zona.addEventListener('dragleave', alSalirDeZona);
        zona.addEventListener('drop', alSoltar);
    });

    // ==========================================
    // TIEMPO REAL CON SOCKET.IO (Persona 5)
    // ==========================================

    /** Resalta una tarjeta unos segundos y repinta. */
    function resaltar(id) {
        resaltados.add(id);
        setTimeout(() => {
            resaltados.delete(id);
            document.querySelectorAll(`article[data-id="${CSS.escape(id)}"]`)
                .forEach(t => t.classList.remove('en-directo'));
        }, RESALTE_MS);
    }

    /** Inserta o actualiza un elemento en una lista por su id, conservando los campos que no llegan (p. ej. email). */
    function insertarOActualizar(lista, datos) {
        const posicion = lista.findIndex(item => item.id === datos.id);
        if (posicion === -1) lista.push(datos);
        else lista[posicion] = { ...lista[posicion], ...datos };
    }

    function agregarSeleccionado(datos) {
        if (!datos?.id) return;
        insertarOActualizar(seleccionados, datos);
        pintarDashboard();
    }

    function quitarSeleccionado(id) {
        seleccionados = seleccionados.filter(s => s.id !== id);
        pintarDashboard();
    }

    /** intercambio:creado / intercambio:actualizado */
    function alCambiarIntercambio(datos, esNuevo) {
        // Solo llega { id, estado }: ha dejado de ser público para este usuario
        if (!datos.titulo) {
            intercambios = intercambios.filter(item => item.id !== datos.id);
            pintarDashboard();
            return;
        }

        insertarOActualizar(intercambios, datos);
        if (seleccionados.some(s => s.id === datos.id)) insertarOActualizar(seleccionados, datos);
        resaltar(datos.id);
        pintarDashboard();

        if (esNuevo && datos.creadoPor !== usuario?.id) {
            notificar(`Nuevo intercambio: ${datos.titulo} (${datos.idioma})`, 'info');
        }
    }

    conectarTiempoReal({
        manejadores: {
            [EVENTOS.creado]: datos => alCambiarIntercambio(datos, true),
            [EVENTOS.actualizado]: datos => alCambiarIntercambio(datos, false),
            [EVENTOS.borrado]: ({ id }) => {
                intercambios = intercambios.filter(item => item.id !== id);
                seleccionados = seleccionados.filter(item => item.id !== id);
                pintarDashboard();
            },
            // La selección también se sincroniza entre pestañas o dispositivos del mismo usuario
            [EVENTOS.seleccionado]: datos => agregarSeleccionado(datos),
            [EVENTOS.seleccionBorrada]: ({ id }) => quitarSeleccionado(id)
        },
        // Si se han perdido eventos durante un corte, se vuelve a pedir todo sin caché
        alReconectar: () => {
            limpiarCacheGraphQL();
            cargarDatos();
        }
    });

    actualizarBotonesFiltro();
    await cargarDatos();
>>>>>>> 708e936cd22d734d1fd6f2df4e11a7ea81cf50ca
});