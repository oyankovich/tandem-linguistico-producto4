import mongoose from 'mongoose'

const { Schema } = mongoose

const intercambioSchema = new Schema({
   
}, {
    timestamps: true,
    collection: 'intercambio'
})

const Intercambio = mongoose.model('Intercambio', intercambioSchema)

export default Intercambio