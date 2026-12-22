import type { NextFunction, Request, Response } from 'express'

import type { SanitizedConfig } from '../../config/types'

/**
 * Request headers browsers may send cross-origin. Besides the usual ones, this
 * allows the headers Mzinga reads for event origin, loop protection and
 * correlation, and the Idempotency-Key used by idempotent writes.
 */
export const corsAllowedHeaders = [
  'Origin',
  'X-Requested-With',
  'Content-Type',
  'Accept',
  'Authorization',
  'Content-Encoding',
  'x-apollo-tracing',
  'X-Mzinga-Origin',
  'X-Mzinga-Hops',
  'X-Correlation-Id',
  'Idempotency-Key',
]

/** Response headers browsers may read cross-origin. */
export const corsExposedHeaders = ['Idempotent-Replayed']

export default (config: SanitizedConfig) => (req: Request, res: Response, next: NextFunction) => {
  if (config.cors) {
    res.header('Access-Control-Allow-Methods', 'PUT, PATCH, POST, GET, DELETE, OPTIONS')
    res.header('Access-Control-Allow-Headers', corsAllowedHeaders.join(', '))
    res.header('Access-Control-Expose-Headers', corsExposedHeaders.join(', '))

    if (config.cors === '*') {
      res.setHeader('Access-Control-Allow-Origin', '*')
    } else if (Array.isArray(config.cors) && config.cors.indexOf(req.headers.origin) > -1) {
      res.header('Access-Control-Allow-Credentials', 'true')
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin)
    }
  }

  next()
}
