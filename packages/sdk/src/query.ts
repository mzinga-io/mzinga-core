// The server reads at most 1000 parameters and silently drops the rest.
const MAX_PARAMETERS = 1000

type Value =
  boolean | Date | null | number | string | undefined | Value[] | { [name: string]: Value }

const append = (parts: string[], key: string, value: Value): void => {
  if (value === undefined) {
    // Dropping the condition would match more documents than asked for.
    throw new TypeError(`${key} is undefined: remove the condition or give it a value`)
  }
  if (value === null) {
    parts.push(encodeURIComponent(key))
  } else if (value instanceof Date) {
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(value.toISOString())}`)
  } else if (Array.isArray(value)) {
    if (value.length === 0) {
      throw new TypeError(`${key} is an empty list: the server would ignore the condition`)
    }
    value.forEach((item, index) => append(parts, `${key}[${index}]`, item))
  } else if (typeof value === 'object') {
    if (Object.keys(value).length === 0) {
      throw new TypeError(`${key} is empty: remove it or add a condition`)
    }
    Object.entries(value).forEach(([name, item]) => append(parts, `${key}[${name}]`, item))
  } else {
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
}

/** Query string in the format the API reads: `where[title][equals]=Hello`. */
export const toQueryString = (query: Record<string, unknown>): string => {
  const parts: string[] = []
  for (const [key, value] of Object.entries(query)) {
    const isEmpty = value && typeof value === 'object' && Object.keys(value).length === 0
    if (value !== undefined && !isEmpty) append(parts, key, value as Value)
  }
  if (parts.length > MAX_PARAMETERS) {
    throw new RangeError(
      `The query has ${parts.length} values and the server reads only ${MAX_PARAMETERS}: split it into smaller requests`,
    )
  }
  return parts.length > 0 ? `?${parts.join('&')}` : ''
}
