import { graphqlRequest } from './graphql.js';
import { obtenerUsuarioActivo } from './almacenaje.js';

// Pendiente de conectar con los nombres reales del schema GraphQL.
const OPERACIONES = {
    listar: null,
    crear: null,
    eliminar: null
};

let intercambios = [];

document.addEventListener('DOMContentLoaded', async () => {
    const formulario = document.getElementById('formIntercambio');
    const tabla = document.getElementById('tablaIntercambios');
    const mensaje = document.getElementById('mensaje');
    const contador = document.getElementById('contadorIntercambios');
    const usuarioNav = document.getElementById('usuarioActivo');

    const usuario = await obtenerUsuarioActivo();

    if (usuarioNav) {
        usuarioNav.textContent = usuario
            ? `👤 ${usuario.email}`
            : 'No has iniciado sesión';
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

        if (!OPERACIONES.crear) {
            mostrarMensaje(
                'El formulario está preparado. Falta conectar la mutación de creación de GraphQL.',
                true
            );
            return;
        }

        try {
            const resultado = await graphqlRequest(
                OPERACIONES.crear,
                { input: intercambio }
            );

            mostrarMensaje('Intercambio creado correctamente.', false);
            formulario.reset();
            formulario.classList.remove('was-validated');

            await cargarIntercambios();

        } catch (error) {
            mostrarMensaje(error.message, true);
        }
    });

    async function cargarIntercambios() {
        if (!OPERACIONES.listar) {
            pintarTabla();
            return;
        }

        try {
            const resultado = await graphqlRequest(OPERACIONES.listar);

            intercambios = resultado.intercambios || [];
            pintarTabla();
            dibujarGrafico();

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
            dibujarGrafico();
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

            boton.textContent = 'Eliminar';
            boton.className = 'btn btn-sm btn-danger';

            boton.addEventListener('click', () => {
                eliminarIntercambio(intercambio.id);
            });

            acciones.appendChild(boton);
            fila.appendChild(acciones);
            tabla.appendChild(fila);
        });

        dibujarGrafico();
    }

    async function eliminarIntercambio(id) {
        if (!OPERACIONES.eliminar) {
            mostrarMensaje(
                'Falta conectar la mutación de eliminación de GraphQL.',
                true
            );
            return;
        }

        if (!confirm('¿Seguro que quieres eliminar este intercambio?')) {
            return;
        }

        try {
            await graphqlRequest(
                OPERACIONES.eliminar,
                { id }
            );

            mostrarMensaje('Intercambio eliminado correctamente.', false);
            await cargarIntercambios();

        } catch (error) {
            mostrarMensaje(error.message, true);
        }
    }

    function dibujarGrafico() {
        const canvas = document.getElementById('graficoIntercambios');

        if (!canvas) return;

        const contexto = canvas.getContext('2d');
        contexto.clearRect(0, 0, canvas.width, canvas.height);

        if (intercambios.length === 0) {
            contexto.font = '18px Arial';
            contexto.textAlign = 'center';
            contexto.fillStyle = '#777';
            contexto.fillText(
                'No hay datos para representar',
                canvas.width / 2,
                canvas.height / 2
            );
            return;
        }

        const resumen = {};

        intercambios.forEach((intercambio) => {
            const idioma = intercambio.idioma || 'Sin idioma';

            if (!resumen[idioma]) {
                resumen[idioma] = {
                    ofertas: 0,
                    peticiones: 0
                };
            }

            if (intercambio.tipo === 'Ofrezco idioma') {
                resumen[idioma].ofertas++;
            } else {
                resumen[idioma].peticiones++;
            }
        });

        const idiomas = Object.keys(resumen);
        const anchoBarra = Math.min(
            60,
            (canvas.width - 100) / idiomas.length / 2
        );

        const maximo = Math.max(
            1,
            ...idiomas.map(idioma =>
                resumen[idioma].ofertas +
                resumen[idioma].peticiones
            )
        );

        const escala = (canvas.height - 100) / maximo;

        idiomas.forEach((idioma, indice) => {
            const centro = 70 + indice * (canvas.width - 100) / idiomas.length;

            const ofertas = resumen[idioma].ofertas;
            const peticiones = resumen[idioma].peticiones;

            contexto.fillStyle = '#0d6efd';
            contexto.fillRect(
                centro,
                canvas.height - 50 - ofertas * escala,
                anchoBarra,
                ofertas * escala
            );

            contexto.fillStyle = '#198754';
            contexto.fillRect(
                centro + anchoBarra + 5,
                canvas.height - 50 - peticiones * escala,
                anchoBarra,
                peticiones * escala
            );

            contexto.fillStyle = '#333';
            contexto.font = '12px Arial';
            contexto.textAlign = 'center';
            contexto.fillText(
                idioma,
                centro + anchoBarra,
                canvas.height - 25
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

    await cargarIntercambios();
});
