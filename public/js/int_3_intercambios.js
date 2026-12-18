import { graphqlRequest, limpiarCacheGraphQL } from './graphql.js';
import { obtenerUsuarioActivo, obtenerSesionActiva, cerrarSesion } from './almacenaje.js';
import { conectarTiempoReal, EVENTOS, notificar } from './realtime.js';

const OPERACIONES = {
    listar: `
        query ListarIntercambios {
            intercambios(orden: FECHA_ASC) {
                id titulo email fecha idioma nivel descripcion tipo estado creadoPor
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
    eliminar: `
        mutation BorrarIntercambio($id: ID!) {
            borrarIntercambio(id: $id)
        }
    `
};

let intercambios = [];

document.addEventListener('DOMContentLoaded', async () => {
    if (!obtenerSesionActiva()) {
        window.location.href = 'login.html';
        return;
    }

    const formulario = document.getElementById('formIntercambio');
    const tabla = document.getElementById('tablaIntercambios');
    const mensaje = document.getElementById('mensaje');
    const contador = document.getElementById('contadorIntercambios');
    const usuarioNav = document.getElementById('usuarioNav');
    const botonGuardar = document.getElementById('btnGuardar');
    const botonCerrarSesion = document.getElementById('btnCerrarSesion');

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

    if (!formulario || !tabla) return;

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

        if (
            intercambio.titulo.length < 3 ||
            intercambio.descripcion.length < 10
        ) {
            mostrarMensaje('Revisa el título y la descripción.', true);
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

            await cargarIntercambios();
        } catch (error) {
            mostrarMensaje(error.message, true);
        } finally {
            if (botonGuardar) botonGuardar.disabled = false;
        }
    });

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
            mostrarMensaje(error.message, true);
        }
    }

    function pintarTabla() {
        tabla.innerHTML = '';

        if (contador) {
            contador.textContent =
                `${intercambios.length} intercambios registrados`;
        }

        if (intercambios.length === 0) {
            tabla.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center text-muted py-4">
                        No hay intercambios registrados.
                    </td>
                </tr>
            `;
            return;
        }

        intercambios.forEach((intercambio) => {
            const fila = document.createElement('tr');

            const valores = [
                intercambio.titulo,
                intercambio.email,
                intercambio.fecha,
                intercambio.descripcion,
                intercambio.tipo
            ];

            valores.forEach((valor) => {
                const celda = document.createElement('td');
                celda.textContent = valor || '-';
                fila.appendChild(celda);
            });

            const acciones = document.createElement('td');
            const boton = document.createElement('button');
            const puedeEliminar =
                usuario?.rol === 'admin' ||
                intercambio.creadoPor === usuario?.id;

            boton.textContent = 'Eliminar';
            boton.className = 'btn btn-sm btn-danger';
            boton.disabled = !puedeEliminar;

            if (!puedeEliminar) {
                boton.title = 'Solo el autor o un administrador puede eliminar';
            } else {
                boton.addEventListener('click', () => {
                    eliminarIntercambio(intercambio.id);
                });
            }

            acciones.appendChild(boton);
            fila.appendChild(acciones);
            tabla.appendChild(fila);
        });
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
            mostrarMensaje(error.message, true);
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
});