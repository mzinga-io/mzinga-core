import type { ObjMap } from 'graphql/jsutils/ObjMap'
import type { GraphQLFieldConfig, GraphQLFieldResolver } from 'graphql/type/definition'

import type { MzingaRequest } from '../../express/types'

import isolateObjectProperty from '../../utilities/isolateObjectProperty'

type ResolverContext = { req: MzingaRequest }

function wrapCustomResolver<TSource, TArgs, TResult>(
  resolver: GraphQLFieldResolver<TSource, ResolverContext, TArgs, TResult>,
): GraphQLFieldResolver<TSource, ResolverContext, TArgs, TResult> {
  return (source, args, context, info) => {
    return resolver(
      source,
      args,
      { ...context, req: isolateObjectProperty(context.req, 'transactionID') },
      info,
    )
  }
}

export function wrapCustomFields<TSource>(
  fields: ObjMap<GraphQLFieldConfig<TSource, ResolverContext>>,
): ObjMap<GraphQLFieldConfig<TSource, ResolverContext>> {
  for (const key in fields) {
    if (fields[key].resolve) {
      fields[key].resolve = wrapCustomResolver(fields[key].resolve)
    }
  }
  return fields
}
