import type { Endpoint, SanitizedConfig } from 'mzinga/config'

import type { Entity } from './names'
import type { Operation } from './types'

type CustomPath = { method: string; operation: Operation; path: string }

const METHODS = ['delete', 'get', 'head', 'options', 'patch', 'post', 'put']

/** `/items/:id{/:version}` becomes `/items/{id}/{version}`. */
const toOpenAPIPath = (path: string): { names: string[]; path: string } => {
  const names: string[] = []
  const converted = path.replace(/[{}]/g, '').replace(/[:*](\w+)/g, (_, name: string) => {
    names.push(name)
    return `{${name}}`
  })
  return { names, path: converted }
}

/**
 * Custom endpoints appear only when they describe themselves: `custom.openapi` holds the OpenAPI
 * operation. Nothing else is known about them, not even who may call them.
 */
export const getCustomPaths = (config: SanitizedConfig, entities: Entity[]): CustomPath[] => {
  const describeEndpoints = (endpoints: Endpoint[] | undefined, base: string, tag?: string) =>
    (endpoints || []).flatMap((endpoint): CustomPath[] => {
      const custom = endpoint.custom?.openapi as Partial<Operation> | undefined
      const method = endpoint.method.toLowerCase()
      if (!custom || typeof custom !== 'object' || !METHODS.includes(method)) return []

      const { names, path } = toOpenAPIPath(endpoint.path === '/' ? '' : endpoint.path)
      const described = new Set(
        (custom.parameters ?? []).filter((entry) => entry.in === 'path').map((entry) => entry.name),
      )
      const operation: Operation = {
        ...(tag ? { tags: [tag] } : {}),
        ...custom,
        parameters: [
          ...names
            .filter((name) => !described.has(name))
            .map((name) => ({ name, in: 'path', required: true, schema: { type: 'string' } })),
          ...(custom.parameters ?? []),
        ],
        responses: custom.responses ?? { '200': { description: 'OK' } },
      }
      // `root` endpoints of the configuration are served outside the API route.
      if (endpoint.root && !base) operation.servers = [{ url: config.serverURL || '/' }]
      return [{ method, operation, path: `${base}${path}` || '/' }]
    })

  return [
    ...describeEndpoints(config.endpoints, ''),
    ...entities.flatMap((entity) =>
      describeEndpoints(
        entity.endpoints as Endpoint[],
        config.globals.includes(entity as any) ? `/globals/${entity.slug}` : `/${entity.slug}`,
        entity.slug,
      ),
    ),
  ]
}
