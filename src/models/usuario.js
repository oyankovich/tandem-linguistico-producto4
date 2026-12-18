import mongoose from 'mongoose';
import lastModified from './plugins/modified.js';

const { Schema } = mongoose;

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
        default: null,
        lowercase: true,
        trim: true
    }
}, {
    timestamps: true,
    collection: 'usuarios'
});

userSchema.pre('save', async function () {
    // Comprobamos si es un registro //
    this.$locals.nuevo = this.isNew;

    // Normalizamos campos posibles, nombre y contraseña es erroneo normalizarlos //
    if (this.isModified('email') && this.email) {
        this.email = this.email.toLowerCase().trim();
    }

    if (this.isModified('idiomaNativo')) {
        this.idiomaNativo = this.idiomaNativo ? this.idiomaNativo.toLowerCase().trim() : null;
    }
});

userSchema.post('save', function (doc) {
    // Mensajes diferentes teniendo en cuenta si es registro o una actualizacion de campos //
    if (!doc.$locals.nuevo) {
        console.log(`Campos modificados correctamente para usuario: ${doc.nombre}`);
    } else {
        console.log(
            `Bienvenido ${doc.nombre}, gracias por registrarte con tu email: ${doc.email}`
        );
    }
});

userSchema.plugin(lastModified);

const Usuario = mongoose.model('Usuario', userSchema);

export default Usuario;