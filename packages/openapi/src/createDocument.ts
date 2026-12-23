import type { CollectionPermission, GlobalPermission } from 'mzinga/auth'
import type { SanitizedConfig } from 'mzinga/config'
import type { SanitizedCollectionConfig, SanitizedGlobalConfig } from 'mzinga/types'

import { entityToJSONSchema } from 'mzinga/utilities'

import type { Entity } from './names'
import type { Purpose } from './selectFields'
import type { DocumentOptions, OpenAPIDocument, Operation, Schema } from './types'

import { getCustomPaths } from './customEndpoints'
import { getSchemaNames } from './names'
import { selectFields } from './selectFields'
import { parameters, responses, schemas } from './shared'
import { toOpenAPISchema } from './toOpenAPISchema'

const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` })
const param = (name: string) => ({ $ref: `#/components/parameters/${name}` })
const response = (name: string) => ({ $ref: `#/components/responses/${name}` })
const json = (schema: Schema) => ({ 'application/json': { schema } })
const ok = (schema: Schema, description = 'OK') => ({ content: json(schema), description })
const object = (
  properties: Record<string, Schema>,
  required = Object.keys(properties),
): Schema => ({
  type: 'object',
  properties,
  // OpenAPI doesn't allow an empty list.
  ...(required.length > 0 ? { required } : {}),
})
const string: Schema = { type: 'string' }

const ERRORS = { '400': response('BadRequest'), '403': response('Forbidden') }
const ERRORS_BY_ID = { ...ERRORS, '404': response('NotFound') }

const page = (schema: Schema): Schema =>
  object(
    {
      docs: { type: 'array', items: schema },
      hasNextPage: { type: 'boolean' },
      hasPrevPage: { type: 'boolean' },
      limit: { type: 'integer' },
      nextPage: { type: 'integer', nullable: true },
      page: { type: 'integer' },
      pagingCounter: { type: 'integer' },
      prevPage: { type: 'integer', nullable: true },
      totalDocs: { type: 'integer' },
      totalPages: { type: 'integer' },
    },
    ['docs', 'hasNextPage', 'hasPrevPage', 'limit', 'pagingCounter', 'totalDocs', 'totalPages'],
  )

const describe = (entity: Entity): string | undefined => {
  const description = entity.admin?.description as unknown
  if (typeof description === 'string') return description
  const english = (description as Record<string, unknown>)?.en
  return typeof english === 'string' ? english : undefined
}

/**
 * Describes the REST API of a configuration in OpenAPI 3.0. With `permissions` it holds only what
 * that caller can reach.
 */
export const createOpenAPIDocument = (
  config: SanitizedConfig,
  options: DocumentOptions = {},
): OpenAPIDocument => {
  const { defaultIDType: idType = 'text', exclude = [], info, permissions } = options
  const names = getSchemaNames(config)
  const collections = config.collections.filter(({ slug }) => !exclude.includes(slug))
  const globals = config.globals.filter(({ slug }) => !exclude.includes(slug))

  const collectionAccess = (slug: string) => permissions?.collections?.[slug]
  const can = (
    access: CollectionPermission | GlobalPermission | undefined,
    operation: string,
  ): boolean => !permissions || Boolean((access as any)?.[operation]?.permission)

  const nameBySlug = new Map(
    collections
      .filter(({ slug }) => can(collectionAccess(slug), 'read'))
      .map((collection) => [collection.slug, names.get(collection)]),
  )

  const document: OpenAPIDocument = {
    components: {
      parameters: { ...parameters },
      responses: { ...responses },
      schemas: { ...schemas },
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          description: 'The `token` of the login response.',
          scheme: 'bearer',
        },
        cookieAuth: {
          name: `${config.cookiePrefix}-token`,
          type: 'apiKey',
          description: 'Set by the login. Browsers must call from an allowed origin (`csrf`).',
          in: 'cookie',
        },
      },
    },
    info: { title: 'Mzinga REST API', version: '1', ...info },
    openapi: '3.0.3',
    paths: {},
    // `{}`: anonymous. Each collection decides who can do what.
    security: [{ bearerAuth: [] }, { cookieAuth: [] }, {}],
    servers: [{ url: `${config.serverURL || ''}${config.routes.api}` }],
    tags: [],
  }

  const apiKeyCollections = config.collections.filter(({ auth }) => auth?.useAPIKey)
  if (apiKeyCollections.length > 0) {
    const formats = apiKeyCollections.map(({ slug }) => `\`${slug} API-Key <key>\``).join(' or ')
    document.components.securitySchemes.apiKeyAuth = {
      name: 'Authorization',
      type: 'apiKey',
      description: `The whole header value: ${permissions ? '`<collection> API-Key <key>`' : formats}`,
      in: 'header',
    }
    document.security.splice(2, 0, { apiKeyAuth: [] })
  }

  const entitySchema = (
    entity: Entity,
    purpose: Purpose,
    access?: CollectionPermission | GlobalPermission,
  ): Schema => {
    const definitions = new Map<string, any>()
    const isCollection = config.collections.includes(entity as SanitizedCollectionConfig)
    const fields = selectFields(entity.fields, purpose, access?.fields)
    const source = entityToJSONSchema(config, { ...entity, fields }, definitions, idType)
    // Definitions of rich text editors; documents and requests can need different ones.
    const definitionName = (name: string) =>
      `${names.get(entity)}_${purpose}_${name.replace(/\W/g, '')}`

    const convert = (schema: any) =>
      toOpenAPISchema(schema, (name) => {
        if (definitions.has(name)) return definitionName(name)
        // A request holds the ID of a related document, never the document.
        return purpose === 'read' ? nameBySlug.get(name) : undefined
      })

    definitions.forEach((definition, name) => {
      document.components.schemas[definitionName(name)] = convert(definition)
    })

    const schema = convert(source)
    delete schema.title
    const properties = schema.properties ?? {}
    const drop = (name: string) => {
      delete properties[name]
      schema.required = schema.required?.filter((required) => required !== name)
    }

    if (purpose === 'read') {
      drop('password')
      if (!isCollection) drop('id')
      const description = describe(entity)
      if (description) schema.description = description
    } else {
      const customID = entity.fields.some((field) => 'name' in field && field.name === 'id')
      if (purpose === 'update' || !customID) drop('id')
      drop('createdAt')
      drop('updatedAt')
      if (purpose === 'create' && properties.password) {
        schema.required = [...new Set([...(schema.required ?? []), 'password'])]
      }
    }
    if (!schema.required?.length || purpose === 'update') delete schema.required

    return schema
  }

  const versionSchema = (name: string, isCollection: boolean): Schema => {
    const { required: _, ...content } = document.components.schemas[name]
    const { id: __, ...properties } = content.properties ?? {}
    return object(
      {
        id: string,
        ...(isCollection ? { parent: { type: idType === 'number' ? 'number' : 'string' } } : {}),
        createdAt: { type: 'string', format: 'date-time' },
        updatedAt: { type: 'string', format: 'date-time' },
        // Without the ID, which is `parent`. A draft can lack required fields.
        version: { ...content, properties },
      },
      ['id', 'createdAt', 'updatedAt', 'version'],
    )
  }

  const add = (path: string, method: string, operation: Operation) => {
    document.paths[path] = { ...document.paths[path], [method]: operation }
  }

  const addVersions = (
    entity: Entity,
    base: string,
    operationPrefix: string,
    access?: CollectionPermission | GlobalPermission,
  ) => {
    if (!entity.versions || !can(access, 'readVersions')) return
    const name = names.get(entity)
    const tags = [entity.slug]
    document.components.schemas[`${name}Version`] = versionSchema(
      name,
      !base.startsWith('/globals/'),
    )
    document.components.schemas[`${name}VersionPage`] = page(ref(`${name}Version`))

    add(`${base}/versions`, 'get', {
      operationId: `${operationPrefix}_findVersions`,
      parameters: ['where', 'sort', 'limit', 'page', 'depth', 'locale', 'fallbackLocale'].map(
        param,
      ),
      responses: { '200': ok(ref(`${name}VersionPage`)), ...ERRORS },
      summary: 'List versions',
      tags,
    })
    add(`${base}/versions/{id}`, 'get', {
      operationId: `${operationPrefix}_findVersionByID`,
      parameters: ['id', 'depth', 'locale', 'fallbackLocale'].map(param),
      responses: { '200': ok(ref(`${name}Version`)), ...ERRORS_BY_ID },
      summary: 'Get a version',
      tags,
    })
    if (can(access, 'update')) {
      add(`${base}/versions/{id}`, 'post', {
        operationId: `${operationPrefix}_restoreVersion`,
        parameters: ['id', 'depth'].map(param),
        responses: { '200': ok(object({ doc: ref(name), message: string })), ...ERRORS_BY_ID },
        summary: 'Restore a version',
        tags,
      })
    }
  }

  const addCollection = (collection: SanitizedCollectionConfig) => {
    const { slug } = collection
    const access = collectionAccess(slug)
    const name = names.get(collection)
    const tags = [slug]
    const base = `/${slug}`
    const allowed = ['create', 'read', 'update', 'delete'].filter((operation) =>
      can(access, operation),
    )
    if (allowed.length === 0) return

    document.tags.push({ name: slug, description: describe(collection) })
    document.components.schemas[name] = entitySchema(collection, 'read', access)
    const doc = ref(name)
    const written = object({ doc, message: string })
    const drafts = collection.versions?.drafts ? ['draft'] : []

    const requestBody = (purpose: 'create' | 'update') => {
      const input = `${name}${purpose === 'create' ? 'CreateInput' : 'UpdateInput'}`
      document.components.schemas[input] = entitySchema(collection, purpose, access)
      if (!collection.upload) return { content: json(ref(input)), required: true }
      const form = object(
        {
          _payload: { type: 'string', description: `The other fields as JSON (${input}).` },
          file: { type: 'string', format: 'binary' },
        },
        purpose === 'create' ? ['file'] : [],
      )
      return {
        content: {
          'multipart/form-data': { schema: form },
          ...(purpose === 'update' ? json(ref(input)) : {}),
        },
        required: true,
      }
    }

    if (can(access, 'read')) {
      document.components.schemas[`${name}Page`] = page(doc)
      add(base, 'get', {
        operationId: `${slug}_find`,
        parameters: [
          'where',
          'sort',
          'limit',
          'page',
          'depth',
          'locale',
          'fallbackLocale',
          ...drafts,
        ].map(param),
        responses: { '200': ok(ref(`${name}Page`)), ...ERRORS },
        summary: 'List documents',
        tags,
      })
      add(`${base}/count`, 'get', {
        operationId: `${slug}_count`,
        parameters: [param('where')],
        responses: { '200': ok(object({ totalDocs: { type: 'integer' } })), ...ERRORS },
        summary: 'Count documents',
        tags,
      })
      add(`${base}/{id}`, 'get', {
        operationId: `${slug}_findByID`,
        parameters: ['id', 'depth', 'locale', 'fallbackLocale', ...drafts].map(param),
        responses: { '200': ok(doc), ...ERRORS_BY_ID },
        summary: 'Get a document',
        tags,
      })
    }

    if (can(access, 'create')) {
      add(base, 'post', {
        operationId: `${slug}_create`,
        parameters: ['depth', 'locale', 'fallbackLocale', ...drafts].map(param),
        requestBody: requestBody('create'),
        responses: { '201': ok(written, 'Created'), ...ERRORS },
        summary: 'Create a document',
        tags,
      })
    }

    const bulk = (failure: string) => {
      document.components.schemas[`${name}BulkResult`] = object({
        docs: { type: 'array', items: doc },
        errors: {
          type: 'array',
          items: object({ id: {}, message: string }),
        },
        message: string,
      })
      return {
        ...ERRORS,
        '200': ok(ref(`${name}BulkResult`)),
        '400': ok(
          { oneOf: [ref(`${name}BulkResult`), ref('Error')] },
          `Invalid request, or some documents could not be ${failure}: see \`errors\``,
        ),
      }
    }

    if (can(access, 'update')) {
      const body = requestBody('update')
      add(`${base}/{id}`, 'patch', {
        operationId: `${slug}_updateByID`,
        parameters: ['id', 'depth', 'locale', 'fallbackLocale', ...drafts].map(param),
        requestBody: body,
        responses: { '200': ok(written), ...ERRORS_BY_ID },
        summary: 'Update a document',
        tags,
      })
      add(base, 'patch', {
        operationId: `${slug}_update`,
        parameters: ['requiredWhere', 'depth', 'locale', 'fallbackLocale', ...drafts].map(param),
        requestBody: body,
        responses: bulk('updated'),
        summary: 'Update every document that matches a query',
        tags,
      })
    }

    if (can(access, 'delete')) {
      add(`${base}/{id}`, 'delete', {
        operationId: `${slug}_deleteByID`,
        parameters: ['id', 'depth'].map(param),
        responses: { '200': ok(doc, 'The deleted document'), ...ERRORS_BY_ID },
        summary: 'Delete a document',
        tags,
      })
      add(base, 'delete', {
        operationId: `${slug}_delete`,
        parameters: ['requiredWhere', 'depth'].map(param),
        responses: {
          ...bulk('deleted'),
          '207': ok(
            ref(`${name}BulkResult`),
            'Some documents were deleted and some could not be: see `errors`',
          ),
        },
        summary: 'Delete every document that matches a query',
        tags,
      })
    }

    addVersions(collection, base, slug, access)
  }

  const addAuth = (collection: SanitizedCollectionConfig) => {
    const { slug } = collection
    const base = `/${slug}`
    const tags = [slug]
    const user = document.components.schemas[names.get(collection)]
      ? ref(names.get(collection))
      : { type: 'object' }
    const exp: Schema = { type: 'integer', description: 'When the token expires (Unix time).' }

    if (!collection.auth.disableLocalStrategy) {
      add(`${base}/login`, 'post', {
        operationId: `${slug}_login`,
        requestBody: { content: json(object({ email: string, password: string })), required: true },
        responses: {
          '200': ok(object({ exp, message: string, token: string, user }, ['message'])),
          '401': response('Unauthorized'),
        },
        summary: 'Log in',
        tags,
      })
    }
    add(`${base}/me`, 'get', {
      operationId: `${slug}_me`,
      parameters: [param('depth')],
      responses: {
        '200': ok(
          object({ collection: string, exp, token: string, user: { ...user } }, []),
          'The logged-in user; `user` is null without a login',
        ),
        '403': response('Forbidden'),
      },
      summary: 'Get the logged-in user',
      tags,
    })
    add(`${base}/refresh-token`, 'post', {
      operationId: `${slug}_refreshToken`,
      responses: {
        '200': ok(object({ exp, message: string, refreshedToken: string, user })),
        '403': response('Forbidden'),
      },
      summary: 'Get a new token before the current one expires',
      tags,
    })
    add(`${base}/logout`, 'post', {
      operationId: `${slug}_logout`,
      responses: { '200': ok(object({ message: string })), '400': response('BadRequest') },
      summary: 'Log out',
      tags,
    })
  }

  const addGlobal = (global: SanitizedGlobalConfig) => {
    const { slug } = global
    const access = permissions?.globals?.[slug]
    const canRead = can(access, 'read')
    const canUpdate = can(access, 'update')
    if (!canRead && !canUpdate) return

    const name = names.get(global)
    const base = `/globals/${slug}`
    const tags = [slug]
    const drafts = global.versions?.drafts ? ['draft'] : []
    document.tags.push({ name: slug, description: describe(global) })
    document.components.schemas[name] = entitySchema(global, 'read', access)

    if (canRead) {
      add(base, 'get', {
        operationId: `globals_${slug}_find`,
        parameters: ['depth', 'locale', 'fallbackLocale', ...drafts].map(param),
        responses: { '200': ok(ref(name)), ...ERRORS },
        summary: 'Get the global',
        tags,
      })
    }
    if (canUpdate) {
      document.components.schemas[`${name}UpdateInput`] = entitySchema(global, 'update', access)
      add(base, 'post', {
        operationId: `globals_${slug}_update`,
        parameters: ['depth', 'locale', 'fallbackLocale', ...drafts].map(param),
        requestBody: { content: json(ref(`${name}UpdateInput`)), required: true },
        responses: { '200': ok(object({ message: string, result: ref(name) })), ...ERRORS },
        summary: 'Update the global',
        tags,
      })
    }
    addVersions(global, base, `globals_${slug}`, access)
  }

  // `endpoints: false` turns off the REST API of a collection or global.
  const served = collections.filter(({ endpoints }) => (endpoints as unknown) !== false)
  served.forEach(addCollection)
  served.filter(({ auth }) => auth).forEach(addAuth)
  globals.filter(({ endpoints }) => (endpoints as unknown) !== false).forEach(addGlobal)

  getCustomPaths(config, [...served, ...globals]).forEach(({ method, operation, path }) =>
    add(path, method, operation),
  )

  return document
}
