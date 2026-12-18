import mongoose from 'mongoose'

const { Schema } = mongoose

const userSchema = new Schema({
    nombre: {
        type: String,
        required: true,
        trim: true
    },
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: true
    },
    rol: {
        type: String,
        enum: [
            'admin',
            'usuario'
        ],
        default: 'usuario'
    },
    idiomaNativo: {
        type: String, 
        required: true,
        lowercase: true,
        trim: true
    }
}, {
    timestamps: true,
    collection: 'usuarios'
})

const Usuario = mongoose.model('Usuario', userSchema)

export default Usuario