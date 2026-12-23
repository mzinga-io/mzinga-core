import type { Schema } from './types'

export type RefResolver = (definition: string) => string | undefined

const UNSUPPORTED_KEYWORDS = ['$schema', 'additionalProperties', 'definitions', 'id']
const PRIMITIVE_TYPES = 6

/**
 * Turns the JSON Schema of core (draft 4, with `const` and type lists) into an OpenAPI 3.0 schema.
 * `resolveRef` returns the component of a definition, or nothing when it isn't described: such an
 * alternative is dropped, so a relationship becomes the plain ID.
 */
export const toOpenAPISchema = (schema: any, resolveRef: RefResolver): Schema | undefined => {
  if (typeof schema?.$ref === 'string') {
    const name = resolveRef(schema.$ref.replace('#/definitions/', ''))
    return name ? { $ref: `#/components/schemas/${name}` } : undefined
  }

  const result: Schema = {}
  for (const [key, value] of Object.entries(schema ?? {})) {
    if (!UNSUPPORTED_KEYWORDS.includes(key)) result[key] = value
  }

  if (Array.isArray(schema?.type)) {
    const types: string[] = schema.type.filter((type: string) => type !== 'null')
    delete result.type
    if (schema.type.includes('null')) result.nullable = true
    if (types.length === 1) [result.type] = types
    else if (schema.type.length < PRIMITIVE_TYPES) result.oneOf = types.map((type) => ({ type }))
    // Every type is allowed (json fields): a schema without a type. `nullable` needs one.
    else delete result.nullable
  }

  if ('const' in result) {
    result.type = typeof result.const
    result.enum = [result.const]
    delete result.const
  }
  if (result.nullable && Array.isArray(result.enum) && !result.enum.includes(null)) {
    result.enum = [...result.enum, null]
  }

  for (const key of ['oneOf', 'anyOf', 'allOf'] as const) {
    if (!Array.isArray(schema?.[key])) continue
    const nullable = schema[key].some((option: any) => option.type === 'null')
    const options: Schema[] = schema[key]
      .filter((option: any) => option.type !== 'null')
      .map((option: any) => toOpenAPISchema(option, resolveRef))
      .filter(Boolean)
    delete result[key]
    if (nullable) {
      const typed = options.find((option) => option.type)
      if (typed) typed.nullable = true
    }
    if (options.length === 1) Object.assign(result, options[0])
    else if (options.length > 1) result[key] = options
  }

  if (Array.isArray(schema?.items)) {
    // A tuple (point fields): OpenAPI 3.0 has one schema for all items.
    result.items = toOpenAPISchema(schema.items[0], resolveRef) ?? {}
  } else if (schema?.items) {
    result.items = toOpenAPISchema(schema.items, resolveRef) ?? {}
  } else if (result.type === 'array') {
    result.items = {}
  }

  if (schema?.properties) {
    result.properties = {}
    for (const [name, property] of Object.entries(schema.properties)) {
      result.properties[name] = toOpenAPISchema(property, resolveRef) ?? {}
    }
  }

  if (!schema?.required?.length) delete result.required

  return result
}
