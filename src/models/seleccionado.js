import mongoose from 'mongoose'

const { Schema } = mongoose

/**
 * Intercambio guardado en "Mi selección" de un usuario.
 * Solo se guarda la referencia al intercambio; sus datos se cargan con populate().
 */
const seleccionadoSchema = new Schema({
    usuarioId: {
        type: String,
        required: true
    },
    intercambio: {
        type: Schema.Types.ObjectId,
        ref: 'Intercambio',
        required: true
    }
}, {
    timestamps: true,
    collection: 'seleccionados'
})

// Índice único: un usuario no puede guardar el mismo intercambio dos veces
seleccionadoSchema.index({ usuarioId: 1, intercambio: 1 }, { unique: true })

const Seleccionado = mongoose.model('Seleccionado', seleccionadoSchema)

export default Seleccionado