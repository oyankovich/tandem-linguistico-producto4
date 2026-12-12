/**
 * @file Configuración de conexión a MongoDB Atlas mediante Mongoose ODM.
 * @description Registra un plugin global para todos los esquemas (timestamps automáticos
 * y transformación de _id a id) y gestiona una conexión escalable con pool de conexiones.
 */

import mongoose from 'mongoose';

/**
 * Plugin global de Mongoose que se aplica a todos los modelos del proyecto.
 * Activa las marcas de tiempo automáticas (createdAt, updatedAt) y normaliza
 * la salida de documentos eliminando __v y exponiendo id en lugar de _id.
 * @param {mongoose.Schema} schema Esquema de Mongoose sobre el que se aplica el plugin.
 * @returns {void}
 */
function pluginGlobalNormalizacion(schema) {
    schema.set('timestamps', true);

    const transformar = (_, ret) => {
        if (ret._id) {
            ret.id = ret._id.toString();
            delete ret._id;
        }
        delete ret.__v;
        return ret;
    };

    schema.set('toJSON', { virtuals: true, transform: transformar });
    schema.set('toObject', { virtuals: true, transform: transformar });
}

// Se registra antes de importar cualquier modelo para garantizar herencia global
mongoose.plugin(pluginGlobalNormalizacion);

/**
 * Establece y reutiliza la conexión con MongoDB Atlas usando un pool escalable.
 * @returns {Promise<typeof mongoose>} Instancia conectada de Mongoose.
 * @throws {Error} Si falta MONGODB_URI o falla la autenticación con el clúster.
 */
export async function connectDB() {
    if (mongoose.connection.readyState === 1) {
        return mongoose;
    }

    const uri = process.env.MONGODB_URI;
    if (!uri) {
        throw new Error('Falta la variable de entorno MONGODB_URI');
    }

    await mongoose.connect(uri, {
        dbName: process.env.DB_NAME || 'tandemDB_p4',
        maxPoolSize: 10,
        minPoolSize: 2,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000
    });

    console.log(`Conectado a MongoDB Atlas (${mongoose.connection.name}) con Mongoose`);
    return mongoose;
}