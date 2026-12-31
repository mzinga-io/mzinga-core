import type { NextFunction, Request, Response } from 'express'

import passport from 'passport'

import type { SanitizedConfig } from '../../config/types'

export type MzingaAuthenticate = (req: Request, res: Response, next: NextFunction) => NextFunction

/**
 * Answers to a logged-in caller depend on who asks, so a shared cache (CDN,
 * reverse proxy) must not store them. The caller's own browser may, but asks
 * again before using them. Runs before the handlers: an endpoint can still set
 * its own `Cache-Control`.
 */
const setCacheHeaders = (req: Request, res: Response): void => {
  if (!req.user) return
  const current = String(res.getHeader('Cache-Control') ?? '')
  if (/\b(?:no-store|private)\b/i.test(current)) return
  res.setHeader('Cache-Control', 'private, no-cache')
}

export default (config: SanitizedConfig): MzingaAuthenticate => {
  const defaultMethods = ['jwt', 'anonymous']

  const methods = config.collections.reduce((enabledMethods, collection) => {
    if (typeof collection.auth === 'object') {
      const collectionMethods = [...enabledMethods]

      if (Array.isArray(collection.auth.strategies)) {
        collection.auth.strategies.forEach(({ name, strategy }) => {
          collectionMethods.unshift(`${collection.slug}-${name ?? strategy.name}`)
        })
      }

      if (collection.auth.useAPIKey) {
        collectionMethods.unshift(`${collection.slug}-api-key`)
      }

      return collectionMethods
    }

    return enabledMethods
  }, defaultMethods)

  const authenticate = passport.authenticate(methods, { session: false })

  return (req, res, next) =>
    authenticate(req, res, (err?: unknown) => {
      if (err) return next(err)
      setCacheHeaders(req, res)
      return next()
    })
}
