import type { Schema } from './types'

const query = (name: string, schema: Schema, description: string) => ({
  name,
  description,
  in: 'query',
  schema,
})

const where = {
  name: 'where',
  description:
    'Conditions by field and operator, for example `where[title][equals]=Hello`. Combine them with `where[or][0]…` and `where[and][0]…`.',
  explode: true,
  in: 'query',
  schema: { $ref: '#/components/schemas/Where' },
  style: 'deepObject',
}

export const parameters = {
  id: { name: 'id', in: 'path', required: true, schema: { type: 'string' } },
  depth: query(
    'depth',
    { type: 'integer', minimum: 0 },
    'How many levels of related documents to include; with 0 they are IDs.',
  ),
  draft: query('draft', { type: 'boolean' }, 'Read or save the draft, without required fields.'),
  fallbackLocale: query(
    'fallback-locale',
    { type: 'string' },
    'Locale used for fields without a value in `locale`; `none` turns it off.',
  ),
  limit: query('limit', { type: 'integer', minimum: 0 }, 'Documents per page; 0 for all.'),
  locale: query('locale', { type: 'string' }, 'Locale of the localized fields.'),
  page: query('page', { type: 'integer', minimum: 1 }, 'Page number, from 1.'),
  requiredWhere: { ...where, required: true },
  sort: query('sort', { type: 'string' }, 'Field to sort by; `-field` for descending order.'),
  where,
}

const error = (description: string) => ({
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } },
  description,
})

export const responses = {
  BadRequest: error('Invalid request; for a validation error `data` lists the fields'),
  Forbidden: error('Not allowed'),
  NotFound: error('Not found'),
  Unauthorized: error('Wrong credentials, or the account is locked'),
}

export const schemas: Record<string, Schema> = {
  Error: {
    type: 'object',
    properties: {
      errors: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            data: {},
            message: { type: 'string' },
          },
          required: ['message'],
        },
      },
    },
    required: ['errors'],
  },
  Where: {
    type: 'object',
    additionalProperties: true,
    example: { title: { equals: 'Hello' } },
    properties: {
      and: { type: 'array', items: { $ref: '#/components/schemas/Where' } },
      or: { type: 'array', items: { $ref: '#/components/schemas/Where' } },
    },
  },
}
