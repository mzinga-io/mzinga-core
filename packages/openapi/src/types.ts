import type { Permissions } from 'mzinga/auth'

export type DocumentOptions = {
  /** ID type of the database adapter (`payload.db.defaultIDType`); `text` for MongoDB. */
  defaultIDType?: 'number' | 'text'
  /** Slugs of collections and globals to leave out. */
  exclude?: string[]
  info?: Partial<OpenAPIDocument['info']>
  /**
   * What the reader of the document may do, as returned by `getAccessResults`. Collections,
   * operations and fields without permission are left out. Without it everything is described:
   * don't show that document to people who may not see the whole configuration.
   */
  permissions?: Permissions
}

export type OpenAPIDocument = {
  components: {
    parameters: Record<string, unknown>
    responses: Record<string, unknown>
    schemas: Record<string, Schema>
    securitySchemes: Record<string, unknown>
  }
  info: { description?: string; title: string; version: string }
  openapi: '3.0.3'
  paths: Record<string, Record<string, Operation>>
  security: Record<string, string[]>[]
  servers: { url: string }[]
  tags: { description?: string; name: string }[]
}

export type Operation = {
  [key: string]: unknown
  description?: string
  operationId?: string
  parameters?: Record<string, unknown>[]
  requestBody?: Record<string, unknown>
  responses: Record<string, unknown>
  summary?: string
  tags?: string[]
}

/** The parts of OpenAPI 3.0 this package writes. */
export type Schema = {
  $ref?: string
  [key: string]: unknown
  items?: Schema
  nullable?: boolean
  oneOf?: Schema[]
  properties?: Record<string, Schema>
  required?: string[]
  type?: string
}
