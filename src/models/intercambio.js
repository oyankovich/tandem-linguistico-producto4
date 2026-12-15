import mongoose from 'mongoose'

const { Schema } = mongoose

const userSchema = new Schema({
   
}, {
    timestamps: true,
    collection: 'usuarios'
})

const Intercambio = mongoose.model('Intercambio', intercambioSchema)

export default Intercambio