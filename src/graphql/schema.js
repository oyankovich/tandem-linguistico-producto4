/**
 * @file Esquema raíz de GraphQL para la aplicación FullStack.
 * @description Ensambla las consultas (Query) y mutaciones (Mutation) de los módulos
 * de usuarios, intercambios y seleccionados.
 */

import { GraphQLSchema, GraphQLObjectType, GraphQLString } from 'graphql';

const Query = new GraphQLObjectType({
    name: 'Query',
    fields: {
        ping: {
            type: GraphQLString,
            description: 'Comprueba que el endpoint GraphQL está operativo.',
            resolve: () => 'prueba de ping exitosa'
        }
    }
});

export const schema = new GraphQLSchema({
    query: Query
});