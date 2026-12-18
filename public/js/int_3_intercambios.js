import { graphqlRequest, limpiarCacheGraphQL } from './graphql.js';
import { obtenerUsuarioActivo, obtenerSesionActiva, cerrarSesion } from './almacenaje.js';
import { conectarTiempoReal, EVENTOS, notificar } from './realtime.js';

const OPERACIONES = {
    listar: `
        query ListarIntercambios {
            intercambios(orden: FECHA_ASC) {
                id titulo email fecha idioma nivel descripcion tipo estado creadoPor motivoRechazo
            }
        }
    `,
    resumen: `
        query ResumenIntercambios {
            resumenIntercambios {
                idioma ofertas peticiones total
            }
        }
    `,
    crear: `
        mutation CrearIntercambio(
            $titulo: String!, $email: String, $fecha: String!,
            $idioma: String!, $nivel: String!, $descripcion: String!, $tipo: String!
        ) {
            crearIntercambio(
                titulo: $titulo, email: $email, fecha: $fecha,
                idioma: $idioma, nivel: $nivel, descripcion: $descripcion, tipo: $tipo
            ) {
                id titulo estado
            }
        }
    `,
    actualizar: `
        mutation ActualizarIntercambio(
            $id: ID!, $titulo: String, $email: String, $fecha: String,
            $idioma: String, $nivel: String, $descripcion: String, $tipo: String
        ) {
            actualizarIntercambio(
                id: $id, titulo: $titulo, email: $email, fecha: $fecha,
                idioma: $idioma, nivel: $nivel, descripcion: $descripcion, tipo: $tipo
            ) {
                id titulo email fecha idioma nivel descripcion tipo estado creadoPor motivoRechazo
            }
        }
    `,
    aceptar: `
        mutation AceptarIntercambio($id: ID!) {
            aceptarIntercambio(id: $id) {
                id estado
            }
        }
    `,
    rechazar: `
        mutation RechazarIntercambio($id: ID!, $motivo: String) {
            rechazarIntercambio(id: $id, motivo: $motivo) {
                id estado motivoRechazo
            }
        }
    `,
    eliminar: `
        mutation BorrarIntercambio($id: ID!) {
            borrarIntercambio(id: $id)
        }
    `
};

const CLASE_ESTADO = {
    aceptado: 'text-bg-success',
    pendiente: 'text-bg-warning text-dark',
    rechazado: 'text-bg-danger'
};

const normalizarId = id => String(id ?? '').trim().toLowerCase();

let intercambios = [];

document.addEventListener('DOMContentLoaded', async () => {
    if (!obtenerSesionActiva()) {
        window.location.href = 'login.html';
        return;
    }

    const formulario = document.getElementById('formIntercambio');
    const inputEmail = document.getElementById('email');
    const inputFecha = document.getElementById('fecha');
    const tabla = document.getElementById('tablaIntercambios');
    const mensaje = document.getElementById('mensaje');
    const contador = document.getElementById('contadorIntercambios');
    const usuarioNav = document.getElementById('usuarioNav');
    const botonGuardar = document.getElementById('btnGuardar');
    const botonCerrarSesion = document.getElementById('btnCerrarSesion');

    const modalEditarEl = document.getElementById('modalEditarIntercambio');
    const formEditar = document.getElementById('formEditarIntercambio');
    const mensajeEditar = document.getElementById('mensajeEditar');
    const btnGuardarEdicion = document.getElementById('btnGuardarEdicion');

    const modalRechazarEl = document.getElementById('modalRechazarIntercambio');
    const formRechazar = document.getElementById('formRechazarIntercambio');
    const inputRechazoMotivo = document.getElementById('rechazoMotivo');
    const mensajeRechazar = document.getElementById('mensajeRechazar');
    const btnConfirmarRechazo = document.getElementById('btnConfirmarRechazo');

    const usuario = obtenerUsuarioActivo();
    const miId = normalizarId(usuario?.id);
    const esAdmin = usuario?.rol === 'admin';

    let intercambioEnEdicion = null;
    let idPendienteRechazo = null;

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

    if (!formulario || !tabla) return;

    function redirigirSiSesionCaducada(error) {
        if (error?.message?.includes('Tienes que iniciar sesión')) {
            detenerTiempoReal();
            cerrarSesion();
            window.location.href = 'login.html';
            return true;
        }
        return false;
    }

    function obtenerFechaActual() {
        const hoy = new Date();
        const anio = hoy.getFullYear();
        const mes = String(hoy.getMonth() + 1).padStart(2, '0');
        const dia = String(hoy.getDate()).padStart(2, '0');
        return `${anio}-${mes}-${dia}`;
    }

    function mostrarEn(elemento, texto, tipo = 'danger') {
        if (!elemento) return;
        elemento.textContent = texto;
        elemento.className = `alert alert-${tipo} mt-3 mb-0`;
    }

    function limpiarMensaje(elemento) {
        if (!elemento) return;
        elemento.textContent = '';
        elemento.className = '';
    }

    function mostrarMensaje(texto, esError) {
        mostrarEn(mensaje, texto, esError ? 'danger' : 'success');
    }

    function prefillFormularioAlta() {
        if (inputEmail && usuario?.email) {
            inputEmail.value = usuario.email;
        }
        if (inputFecha) {
            inputFecha.min = obtenerFechaActual();
        }
    }

    function seleccionarIdioma(select, valor) {
        if (!select) return;
        const buscado = String(valor ?? '').trim().toLowerCase();
        const opcion = [...select.options].find(o => o.value.trim().toLowerCase() === buscado);
        select.value = opcion ? opcion.value : '';
    }

    function abrirModal(elemento) {
        if (!elemento || !window.bootstrap?.Modal) return;
        window.bootstrap.Modal.getOrCreateInstance(elemento).show();
    }

    function cerrarModal(elemento) {
        if (!elemento || !window.bootstrap?.Modal) return;
        window.bootstrap.Modal.getInstance(elemento)?.hide();
    }

    prefillFormularioAlta();

    formulario.addEventListener('submit', async (evento) => {
        evento.preventDefault();

        if (!formulario.checkValidity()) {
            formulario.classList.add('was-validated');
            return;
        }

        const intercambio = {
            titulo: document.getElementById('titulo').value.trim(),
            email: document.getElementById('email').value.trim(),
            fecha: document.getElementById('fecha').value,
            idioma: document.getElementById('idioma').value,
            nivel: document.getElementById('nivel').value,
            descripcion: document.getElementById('descripcion').value.trim(),
            tipo: document.getElementById('tipo').value
        };

        if (intercambio.titulo.length < 3 || intercambio.titulo.length > 100) {
            mostrarMensaje('El título debe tener entre 3 y 100 caracteres.', true);
            return;
        }

        if (intercambio.descripcion.length < 10 || intercambio.descripcion.length > 500) {
            mostrarMensaje('La descripción debe tener entre 10 y 500 caracteres.', true);
            return;
        }

        if (intercambio.fecha < obtenerFechaActual()) {
            mostrarMensaje('La fecha no puede ser anterior a hoy.', true);
            return;
        }

        try {
            if (botonGuardar) botonGuardar.disabled = true;

            const resultado = await graphqlRequest(OPERACIONES.crear, intercambio);
            const estado = resultado.crearIntercambio?.estado;
            const aviso = estado === 'pendiente'
                ? 'Intercambio creado correctamente (pendiente de aprobación).'
                : 'Intercambio creado correctamente.';

            mostrarMensaje(aviso, false);
            formulario.reset();
            formulario.classList.remove('was-validated');
            prefillFormularioAlta();

            await cargarIntercambios();
        } catch (error) {
            if (!redirigirSiSesionCaducada(error)) {
                mostrarMensaje(error.message, true);
            }
        } finally {
            if (botonGuardar) botonGuardar.disabled = false;
        }
    });

    if (formEditar) {
        formEditar.addEventListener('submit', async (evento) => {
            evento.preventDefault();
            if (!intercambioEnEdicion) return;

            limpiarMensaje(mensajeEditar);

            const nuevos = {
                titulo: document.getElementById('editTitulo').value.trim(),
                email: document.getElementById('editEmail').value.trim().toLowerCase(),
                fecha: document.getElementById('editFecha').value,
                idioma: document.getElementById('editIdioma').value,
                nivel: document.getElementById('editNivel').value.trim().toUpperCase(),
                descripcion: document.getElementById('editDescripcion').value.trim(),
                tipo: document.getElementById('editTipo').value
            };

            if (nuevos.titulo.length < 3 || nuevos.titulo.length > 100) {
                mostrarEn(mensajeEditar, 'El título debe tener entre 3 y 100 caracteres.');
                return;
            }
            if (nuevos.descripcion.length < 10 || nuevos.descripcion.length > 500) {
                mostrarEn(mensajeEditar, 'La descripción debe tener entre 10 y 500 caracteres.');
                return;
            }
            if (!nuevos.idioma || !nuevos.nivel || !nuevos.tipo || !nuevos.email) {
                mostrarEn(mensajeEditar, 'Completa todos los campos obligatorios.');
                return;
            }

            const variables = { id: intercambioEnEdicion.id };

            if (nuevos.titulo !== String(intercambioEnEdicion.titulo ?? '').trim()) {
                variables.titulo = nuevos.titulo;
            }
            if (nuevos.email !== String(intercambioEnEdicion.email ?? '').trim().toLowerCase()) {
                variables.email = nuevos.email;
            }
            if (nuevos.fecha !== String(intercambioEnEdicion.fecha ?? '')) {
                if (nuevos.fecha < obtenerFechaActual()) {
                    mostrarEn(mensajeEditar, 'La fecha no puede ser anterior a hoy.');
                    return;
                }
                variables.fecha = nuevos.fecha;
            }
            if (nuevos.idioma.toLowerCase() !== String(intercambioEnEdicion.idioma ?? '').trim().toLowerCase()) {
                variables.idioma = nuevos.idioma;
            }
            if (nuevos.nivel !== String(intercambioEnEdicion.nivel ?? '').trim().toUpperCase()) {
                variables.nivel = nuevos.nivel;
            }
            if (nuevos.descripcion !== String(intercambioEnEdicion.descripcion ?? '').trim()) {
                variables.descripcion = nuevos.descripcion;
            }
            if (nuevos.tipo !== String(intercambioEnEdicion.tipo ?? '')) {
                variables.tipo = nuevos.tipo;
            }

            if (Object.keys(variables).length === 1) {
                mostrarEn(mensajeEditar, 'No has indicado ningún dato para modificar.', 'warning');
                return;
            }

            try {
                if (btnGuardarEdicion) btnGuardarEdicion.disabled = true;
                const res = await graphqlRequest(OPERACIONES.actualizar, variables);
                const nuevoEstado = res?.actualizarIntercambio?.estado;

                cerrarModal(modalEditarEl);
                intercambioEnEdicion = null;

                const aviso = !esAdmin && nuevoEstado === 'pendiente'
                    ? 'Intercambio actualizado (pendiente de nueva aprobación).'
                    : 'Intercambio actualizado correctamente.';
                mostrarMensaje(aviso, false);
                await cargarIntercambios();
            } catch (error) {
                if (!redirigirSiSesionCaducada(error)) {
                    mostrarEn(mensajeEditar, error.message);
                }
            } finally {
                if (btnGuardarEdicion) btnGuardarEdicion.disabled = false;
            }
        });
    }

    if (formRechazar) {
        formRechazar.addEventListener('submit', async (evento) => {
            evento.preventDefault();
            if (!idPendienteRechazo) return;

            limpiarMensaje(mensajeRechazar);
            const motivo = inputRechazoMotivo?.value.trim() || null;

            try {
                if (btnConfirmarRechazo) btnConfirmarRechazo.disabled = true;
                await graphqlRequest(OPERACIONES.rechazar, {
                    id: idPendienteRechazo,
                    motivo
                });

                cerrarModal(modalRechazarEl);
                idPendienteRechazo = null;
                mostrarMensaje('Intercambio rechazado correctamente.', false);
                await cargarIntercambios();
            } catch (error) {
                if (!redirigirSiSesionCaducada(error)) {
                    mostrarEn(mensajeRechazar, error.message);
                }
            } finally {
                if (btnConfirmarRechazo) btnConfirmarRechazo.disabled = false;
            }
        });
    }

    async function cargarIntercambios() {
        try {
            const [resLista, resResumen] = await Promise.all([
                graphqlRequest(OPERACIONES.listar),
                graphqlRequest(OPERACIONES.resumen)
            ]);

            intercambios = resLista.intercambios || [];
            pintarTabla();
            dibujarGrafico(resResumen.resumenIntercambios || []);
        } catch (error) {
            if (redirigirSiSesionCaducada(error)) return;
            mostrarMensaje(error.message, true);
        }
    }

    function pintarTabla() {
        tabla.innerHTML = '';

        if (contador) {
            const total = intercambios.length;
            contador.textContent =
                `${total} ${total === 1 ? 'intercambio registrado' : 'intercambios registrados'}`;
        }

        if (intercambios.length === 0) {
            tabla.innerHTML = `
                <tr>
                    <td colspan="9" class="text-center text-muted py-4">
                        No hay intercambios registrados.
                    </td>
                </tr>
            `;
            return;
        }

        intercambios.forEach((intercambio) => {
            const fila = document.createElement('tr');
            const esAutor = normalizarId(intercambio.creadoPor) === miId;
            const puedeGestionar = esAdmin || esAutor;

            const valores = [
                intercambio.titulo,
                intercambio.email,
                intercambio.fecha,
                intercambio.idioma,
                intercambio.nivel,
                intercambio.descripcion,
                intercambio.tipo
            ];

            valores.forEach((valor) => {
                const celda = document.createElement('td');
                celda.textContent = valor || '-';
                fila.appendChild(celda);
            });

            const celdaEstado = document.createElement('td');
            const badgeEstado = document.createElement('span');
            badgeEstado.className = `badge text-capitalize ${CLASE_ESTADO[intercambio.estado] ?? 'text-bg-secondary'}`;
            badgeEstado.textContent = intercambio.estado || '-';
            celdaEstado.appendChild(badgeEstado);

            if (intercambio.estado === 'rechazado' && intercambio.motivoRechazo) {
                const motivoEl = document.createElement('div');
                motivoEl.className = 'small text-danger mt-1';
                motivoEl.textContent = intercambio.motivoRechazo;
                celdaEstado.appendChild(motivoEl);
            }
            fila.appendChild(celdaEstado);

            const acciones = document.createElement('td');
            const grupo = document.createElement('div');
            grupo.className = 'd-flex flex-wrap gap-1';

            const btnEditar = document.createElement('button');
            btnEditar.type = 'button';
            btnEditar.textContent = 'Editar';
            btnEditar.className = 'btn btn-sm btn-outline-primary';
            btnEditar.disabled = !puedeGestionar;
            if (!puedeGestionar) {
                btnEditar.title = 'Solo el autor o un administrador puede editar';
            } else {
                btnEditar.addEventListener('click', () => abrirEdicion(intercambio));
            }
            grupo.appendChild(btnEditar);

            if (esAdmin && intercambio.estado !== 'aceptado') {
                const btnAceptar = document.createElement('button');
                btnAceptar.type = 'button';
                btnAceptar.textContent = 'Aceptar';
                btnAceptar.className = 'btn btn-sm btn-success';
                btnAceptar.addEventListener('click', () => aceptarIntercambio(intercambio.id));
                grupo.appendChild(btnAceptar);
            }

            if (esAdmin && intercambio.estado !== 'rechazado') {
                const btnRechazar = document.createElement('button');
                btnRechazar.type = 'button';
                btnRechazar.textContent = 'Rechazar';
                btnRechazar.className = 'btn btn-sm btn-warning';
                btnRechazar.addEventListener('click', () => abrirRechazo(intercambio.id));
                grupo.appendChild(btnRechazar);
            }

            const btnEliminar = document.createElement('button');
            btnEliminar.type = 'button';
            btnEliminar.textContent = 'Eliminar';
            btnEliminar.className = 'btn btn-sm btn-danger';
            btnEliminar.disabled = !puedeGestionar;

            if (!puedeGestionar) {
                btnEliminar.title = 'Solo el autor o un administrador puede eliminar';
            } else {
                btnEliminar.addEventListener('click', () => eliminarIntercambio(intercambio.id));
            }
            grupo.appendChild(btnEliminar);

            acciones.appendChild(grupo);
            fila.appendChild(acciones);
            tabla.appendChild(fila);
        });
    }

    function abrirEdicion(intercambio) {
        intercambioEnEdicion = intercambio;
        limpiarMensaje(mensajeEditar);

        document.getElementById('editId').value = intercambio.id;
        document.getElementById('editTitulo').value = intercambio.titulo ?? '';
        document.getElementById('editEmail').value = intercambio.email ?? '';
        document.getElementById('editFecha').value = intercambio.fecha ?? '';
        seleccionarIdioma(document.getElementById('editIdioma'), intercambio.idioma);
        document.getElementById('editNivel').value = String(intercambio.nivel ?? '').toUpperCase();
        document.getElementById('editDescripcion').value = intercambio.descripcion ?? '';
        document.getElementById('editTipo').value = intercambio.tipo ?? 'Ofrezco idioma';

        abrirModal(modalEditarEl);
    }

    function abrirRechazo(id) {
        idPendienteRechazo = id;
        limpiarMensaje(mensajeRechazar);
        if (inputRechazoMotivo) inputRechazoMotivo.value = '';
        abrirModal(modalRechazarEl);
    }

    async function aceptarIntercambio(id) {
        try {
            await graphqlRequest(OPERACIONES.aceptar, { id });
            mostrarMensaje('Intercambio aceptado correctamente.', false);
            await cargarIntercambios();
        } catch (error) {
            if (!redirigirSiSesionCaducada(error)) {
                mostrarMensaje(error.message, true);
            }
        }
    }

    async function eliminarIntercambio(id) {
        if (!confirm('¿Seguro que quieres eliminar este intercambio?')) {
            return;
        }

        try {
            await graphqlRequest(OPERACIONES.eliminar, { id });
            mostrarMensaje('Intercambio eliminado correctamente.', false);
            await cargarIntercambios();
        } catch (error) {
            if (!redirigirSiSesionCaducada(error)) {
                mostrarMensaje(error.message, true);
            }
        }
    }

    function dibujarGrafico(resumen = []) {
        const canvas = document.getElementById('graficoIntercambios');
        if (!canvas) return;

        const contexto = canvas.getContext('2d');
        const ancho = canvas.width;
        const alto = canvas.height;

        contexto.clearRect(0, 0, ancho, alto);

        if (resumen.length === 0) {
            contexto.font = '18px Arial';
            contexto.textAlign = 'center';
            contexto.fillStyle = '#777';
            contexto.fillText(
                'No hay intercambios aceptados para representar',
                ancho / 2,
                alto / 2
            );
            return;
        }

        const margenIzq = 50;
        const margenDer = 50;
        const margenSup = 50;
        const margenInf = 45;
        const areaAncho = ancho - margenIzq - margenDer;
        const areaAlto = alto - margenSup - margenInf;
        const baseY = alto - margenInf;

        // Leyenda
        contexto.font = '12px Arial';
        contexto.textAlign = 'left';
        contexto.fillStyle = '#0d6efd';
        contexto.fillRect(ancho - 200, 14, 12, 12);
        contexto.fillStyle = '#333';
        contexto.fillText('Ofertas', ancho - 182, 24);
        contexto.fillStyle = '#198754';
        contexto.fillRect(ancho - 110, 14, 12, 12);
        contexto.fillStyle = '#333';
        contexto.fillText('Peticiones', ancho - 92, 24);

        // Línea base
        contexto.strokeStyle = '#dee2e6';
        contexto.beginPath();
        contexto.moveTo(margenIzq, baseY);
        contexto.lineTo(ancho - margenDer, baseY);
        contexto.stroke();

        const maximo = Math.max(
            1,
            ...resumen.map((item) => Math.max(item.ofertas, item.peticiones))
        );
        const escala = areaAlto / maximo;
        const anchoGrupo = areaAncho / resumen.length;
        const separacion = 6;
        const anchoBarra = Math.min(48, Math.max(12, (anchoGrupo - 16) / 2));

        resumen.forEach((item, indice) => {
            const xInicio =
                margenIzq +
                indice * anchoGrupo +
                (anchoGrupo - (anchoBarra * 2 + separacion)) / 2;

            const altoOfertas = item.ofertas * escala;
            const altoPeticiones = item.peticiones * escala;

            // Barra de ofertas
            contexto.fillStyle = '#0d6efd';
            contexto.fillRect(xInicio, baseY - altoOfertas, anchoBarra, altoOfertas);

            // Barra de peticiones
            contexto.fillStyle = '#198754';
            contexto.fillRect(
                xInicio + anchoBarra + separacion,
                baseY - altoPeticiones,
                anchoBarra,
                altoPeticiones
            );

            // Cantidades sobre las barras
            contexto.fillStyle = '#333';
            contexto.font = '12px Arial';
            contexto.textAlign = 'center';
            if (item.ofertas > 0) {
                contexto.fillText(
                    String(item.ofertas),
                    xInicio + anchoBarra / 2,
                    baseY - altoOfertas - 6
                );
            }
            if (item.peticiones > 0) {
                contexto.fillText(
                    String(item.peticiones),
                    xInicio + anchoBarra + separacion + anchoBarra / 2,
                    baseY - altoPeticiones - 6
                );
            }

            // Etiqueta de idioma
            contexto.fillText(
                item.idioma,
                xInicio + anchoBarra + separacion / 2,
                baseY + 20
            );
        });
    }

    function mostrarMensaje(texto, esError) {
        if (!mensaje) return;

        mensaje.textContent = texto;
        mensaje.className = esError
            ? 'alert alert-danger mt-3'
            : 'alert alert-success mt-3';
    }

    function obtenerFechaActual() {
        const hoy = new Date();
        const anio = hoy.getFullYear();
        const mes = String(hoy.getMonth() + 1).padStart(2, '0');
        const dia = String(hoy.getDate()).padStart(2, '0');

        return `${anio}-${mes}-${dia}`;
    }

    // ==========================================
    // TIEMPO REAL CON SOCKET.IO (Persona 5)
    // ==========================================

    // Si llegan varios eventos seguidos, la tabla y el gráfico se recargan una sola vez
    let recargaPendiente = null;
    function recargarEnDirecto() {
        clearTimeout(recargaPendiente);
        recargaPendiente = setTimeout(() => {
            limpiarCacheGraphQL(); // los datos han cambiado en el servidor: no usar la caché de 30 s
            cargarIntercambios();
        }, 300);
    }

    conectarTiempoReal({
        manejadores: {
            [EVENTOS.creado]: datos => {
                recargarEnDirecto();
                if (datos.titulo && datos.creadoPor !== usuario?.id) {
                    notificar(`Nuevo intercambio: ${datos.titulo} (${datos.idioma})`, 'info');
                }
            },
            [EVENTOS.actualizado]: recargarEnDirecto,
            [EVENTOS.borrado]: recargarEnDirecto
        },
        alReconectar: recargarEnDirecto
    });

    await cargarIntercambios();
    conectarTiempoReal();
});