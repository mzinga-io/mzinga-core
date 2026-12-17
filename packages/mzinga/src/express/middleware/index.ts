import compression from 'compression'
import express from 'express'
import fileUpload from 'express-fileupload'
import { type Options as RateLimitOptions, rateLimit } from 'express-rate-limit'
import methodOverride from 'method-override'
import passport from 'passport'

import type { Payload } from '../../mzinga'

import localizationMiddleware from '../../localization/middleware'
import { addParsedQuery } from './addParsedQuery'
import authenticate from './authenticate'
import convertPayload from './convertPayload'
import corsHeaders from './corsHeaders'
import defaultPayload from './defaultPayload'
import { i18nMiddleware } from './i18n'
import identifyAPI from './identifyAPI'

const middleware = (payload: Payload): any => {
  const rateLimitOptions: Partial<RateLimitOptions> = {
    limit: payload.config.rateLimit.max,
    windowMs: payload.config.rateLimit.window,
  }

  if (typeof payload.config.rateLimit.skip === 'function')
    rateLimitOptions.skip = payload.config.rateLimit.skip as RateLimitOptions['skip']

  // express-rate-limit 5 treated `max: 0` as "no limit"; since v7 it blocks every request.
  // Keep the old behaviour: 0 turns rate limiting off.
  const rateLimiter = payload.config.rateLimit.max === 0 ? [] : [rateLimit(rateLimitOptions)]

  if (payload.config.express.middleware?.length) {
    payload.logger.warn(
      'express.middleware is deprecated. Please migrate to express.postMiddleware.',
    )
  }

  return [
    defaultPayload,
    ...(payload.config.express.preMiddleware || []),
    ...rateLimiter,
    passport.initialize(),
    i18nMiddleware(payload.config.i18n),
    identifyAPI('REST'),
    methodOverride('X-HTTP-Method-Override'),
    addParsedQuery({ arrayLimit: 1000, depth: 10, strictNullHandling: true }),
    express.urlencoded({ extended: true }),
    compression(payload.config.express.compression),
    localizationMiddleware,
    express.json(payload.config.express.json),
    fileUpload({
      parseNested: true,
      ...payload.config.upload,
    }),
    convertPayload,
    authenticate(payload.config),
    corsHeaders(payload.config),
    ...(payload.config.express.middleware || []),
    ...(payload.config.express.postMiddleware || []),
  ]
}

export default middleware
