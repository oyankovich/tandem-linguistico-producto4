import { GraphQLSchema, GraphQLObjectType, GraphQLString } from 'graphql';
import { userMutations } from './userMutations.js';
import { intercambiosQuery, intercambiosMutation } from './intercambios.js';

const Query = new GraphQLObjectType({
    name: 'Query',
    fields: {
        ping: {
            type: GraphQLString,
            description: 'Comprueba que el endpoint GraphQL está operativo.',
            resolve: () => 'prueba de ping exitosa'
        },
        ...intercambiosQuery
    }
});

const Mutation = new GraphQLObjectType({
    name: 'Mutation',
    fields: {
        ...userMutations,
        ...intercambiosMutation
    }
});

export const schema = new GraphQLSchema({
    query: Query,
    mutation: Mutation
});