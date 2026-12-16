import passport from 'passport'

import type { Payload } from '../mzinga'

import apiKeyStrategy from '../auth/strategies/apiKey'

export default function initCollectionsHTTP(ctx: Payload): void {
  ctx.config.collections.forEach((collection) => {
    if (collection.auth) {
      const { config } = ctx.collections[collection.slug]

      if (collection.auth.useAPIKey) {
        passport.use(`${config.slug}-api-key`, apiKeyStrategy(ctx, config))
      }

      if (Array.isArray(collection.auth.strategies)) {
        collection.auth.strategies.forEach(({ name, strategy }, index) => {
          const passportStrategy = typeof strategy === 'object' ? strategy : strategy(ctx)
          passport.use(`${config.slug}-${name ?? index}`, passportStrategy)
        })
      }
    }

    ctx.collectionsRegistry.mount(collection)
  })

  // One dispatcher for every collection, so collections registered at runtime get routes too.
  ctx.router.use('/:slug', ctx.collectionsRegistry.dispatcher())
}
