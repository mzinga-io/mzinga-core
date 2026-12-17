import type { Express, Router } from 'express'

import type { Endpoint } from '../config/types'

import InvalidConfiguration from '../errors/InvalidConfiguration'

function mountEndpoints(express: Express, router: Router, endpoints: Endpoint[]): void {
  endpoints.forEach((endpoint) => {
    try {
      if (!endpoint.root) {
        router[endpoint.method](endpoint.path, endpoint.handler)
      } else {
        express[endpoint.method](endpoint.path, endpoint.handler)
      }
    } catch (err) {
      // Express 5 (path-to-regexp 8) rejects Express 4 route syntax when the route is added.
      if (err?.constructor?.name !== 'PathError') throw err
      throw new InvalidConfiguration(
        `Endpoint ${endpoint.method.toUpperCase()} "${endpoint.path}" has a path that Express 5 doesn't accept: ${err.message}. Name wildcards ("/*splat" or "/{*splat}" instead of "*"), write optional parameters as "{/:param}" instead of "/:param?", and don't use regular expressions or the characters ( ) [ ] ? + ! in paths.`,
      )
    }
  })
}

export default mountEndpoints
