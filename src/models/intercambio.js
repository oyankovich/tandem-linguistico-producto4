import mongoose from 'mongoose';
import lastModified from './plugins/modified.js';

const { Schema } = mongoose;

export const TIPOS = ['Ofrezco idioma', 'Busco idioma'];
export const NIVELES = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
export const ESTADOS = ['pendiente', 'aceptado', 'rechazado'];

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REGEX_FECHA = /^\d{4}-\d{2}-\d{2}$/;

const esFechaReal = fecha => REGEX_FECHA.test(fecha)
    && !Number.isNaN(Date.parse(fecha))
    && new Date(fecha).toISOString().slice(0, 10) === fecha;

const capitalizar = texto => typeof texto === 'string'
    ? texto.trim().charAt(0).toUpperCase() + texto.trim().slice(1).toLowerCase()
    : texto;

const intercambioSchema = new Schema({
    titulo: {
        type: String,
        required: [true, 'El título es obligatorio'],
        trim: true,
        minlength: [3, 'El título debe tener entre 3 y 100 caracteres'],
        maxlength: [100, 'El título debe tener entre 3 y 100 caracteres']
    },
    email: {
        type: String,
        required: [true, 'El email es obligatorio'],
        trim: true,
        lowercase: true,
        match: [REGEX_EMAIL, 'El email no es válido']
    },
    fecha: {
        type: String,
        required: [true, 'La fecha es obligatoria'],
        trim: true,
        validate: [
            { validator: esFechaReal, message: 'La fecha debe tener el formato AAAA-MM-DD' },
            {
                validator(fecha) {
                    if (this && typeof this.isModified === 'function' && !this.isNew && !this.isModified('fecha')) {
                        return true;
                    }
                    return fecha >= new Date().toISOString().slice(0, 10);
                },
                message: 'La fecha no puede ser anterior a hoy'
            }
        ]
    },
    idioma: {
        type: String,
        required: [true, 'El idioma es obligatorio'],
        set: capitalizar,
        maxlength: [40, 'El idioma admite como máximo 40 caracteres']
    },
    nivel: {
        type: String,
        required: [true, 'El nivel es obligatorio'],
        trim: true,
        uppercase: true,
        enum: { values: NIVELES, message: `El nivel debe ser uno de: ${NIVELES.join(', ')}` }
    },
    descripcion: {
        type: String,
        required: [true, 'La descripción es obligatoria'],
        trim: true,
        minlength: [10, 'La descripción debe tener entre 10 y 500 caracteres'],
        maxlength: [500, 'La descripción debe tener entre 10 y 500 caracteres']
    },
    tipo: {
        type: String,
        required: [true, 'El tipo es obligatorio'],
        trim: true,
        enum: { values: TIPOS, message: `El tipo debe ser "${TIPOS[0]}" o "${TIPOS[1]}"` }
    },
    estado: { type: String, enum: ESTADOS, default: 'pendiente' },
    creadoPor: { type: String, required: true },
    creadoEn: { type: String, default: () => new Date().toISOString() },
    moderadoPor: { type: String, default: null },
    moderadoEn: { type: String, default: null },
    motivoRechazo: { type: String, trim: true, default: null }
},
    {
        timestamps: true,
        collection: 'intercambio'
    });

intercambioSchema.plugin(lastModified);

const Intercambio = mongoose.model('Intercambio', intercambioSchema);

export default Intercambio;