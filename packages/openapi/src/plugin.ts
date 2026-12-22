import type { Config, Plugin } from 'mzinga/config'
import type { MzingaRequest } from 'mzinga/types'

import { getAccessResults } from 'mzinga/auth'

import type { DocumentOptions } from './types'

import { createOpenAPIDocument } from './createDocument'

export type OpenAPIPluginOptions = Pick<DocumentOptions, 'exclude' | 'info'> & {
  /** Also answer callers without a login, with what an anonymous caller can reach. */
  allowAnonymous?: boolean
  /** Path of the document under the API route. */
  path?: string
}

/**
 * Serves the description of the REST API, for the caller: it holds only the collections,
 * operations and fields that caller has permission for.
 */
export const openAPIPlugin =
  ({
    allowAnonymous = false,
    path = '/openapi.json',
    ...options
  }: OpenAPIPluginOptions = {}): Plugin =>
  (incomingConfig: Config): Config => ({
    ...incomingConfig,
    endpoints: [
      ...(incomingConfig.endpoints || []),
      {
        handler: async (req: MzingaRequest, res, next) => {
          try {
            if (!req.user && !allowAnonymous) {
              res.status(401).json({ errors: [{ message: 'Log in to read the API description.' }] })
              return
            }
            const permissions = await getAccessResults({ req })
            // Different for each caller.
            res.setHeader('Cache-Control', 'private, no-store')
            // The live configuration: it includes collections registered after startup.
            res.json(
              createOpenAPIDocument(req.payload.config, {
                ...options,
                defaultIDType: req.payload.db.defaultIDType,
                permissions,
              }),
            )
          } catch (error) {
            next(error)
          }
        },
        method: 'get',
        path,
      },
    ],
  })
