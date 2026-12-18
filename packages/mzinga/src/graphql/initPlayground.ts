import type { Request, Response } from 'express'

import type { Payload } from '../mzinga'

import { graphiqlHTML } from './graphiqlHTML'

/**
 * Serves GraphiQL at `routes.graphQLPlayground`: always outside production, and in
 * production unless `graphQL.disablePlaygroundInProduction` is true (the default).
 */
function initPlayground(ctx: Payload): void {
  const { config } = ctx
  if (
    process.env.NODE_ENV === 'production' &&
    (config.graphQL.disable || config.graphQL.disablePlaygroundInProduction)
  ) {
    return
  }

  const html = graphiqlHTML({
    endpoint: `${config.routes.api}${config.routes.graphQL}`,
    title: 'GraphiQL',
  })

  ctx.router.get(config.routes.graphQLPlayground, (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.send(html)
  })
}

export default initPlayground
