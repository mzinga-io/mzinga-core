import type { RequestHandler } from 'express'
import type { IParseOptions, ParsedQs } from 'qs'

import { parse as parseQueryString } from 'qs'
import { parse as parseUrl } from 'url'

// eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents
type QueryStringOptions = IParseOptions & { decoder?: never | undefined }

/**
 * Sets `req.query` on the request itself.
 *
 * In Express 5 `req.query` is a getter on the request prototype: assigning it throws, and every
 * read parses the URL again, so changes made to the returned object are lost. Defining an own,
 * writable property shadows the getter: later reads return the same object, and code that
 * assigns or changes `req.query` (hooks, GraphQL resolvers, plugins) keeps working.
 * Works on plain request objects too.
 */
export function setRequestQuery(req: object, query: ParsedQs): void {
  Object.defineProperty(req, 'query', {
    configurable: true,
    enumerable: true,
    value: query,
    writable: true,
  })
}

/**
 * Makes sure `req.query` is an object that can be changed, without parsing the URL again when
 * it already is one (`addParsedQuery` ran, or `req` is a plain object).
 */
export function ensureRequestQuery(req: { query?: unknown }): ParsedQs {
  const descriptor = Object.getOwnPropertyDescriptor(req, 'query')
  if (descriptor && 'value' in descriptor && descriptor.value && descriptor.writable) {
    return descriptor.value as ParsedQs
  }
  const query = (req.query && typeof req.query === 'object' ? { ...req.query } : {}) as ParsedQs
  setRequestQuery(req, query)
  return query
}

export function addParsedQuery(options?: QueryStringOptions): RequestHandler {
  return (req, res, next) => {
    const url = parseUrl(req.url)
    setRequestQuery(req, parseQueryString(url.query, options))
    next()
  }
}
