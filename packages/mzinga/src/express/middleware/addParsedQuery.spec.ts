import type { AddressInfo } from 'net'

import express from 'express'

import isolateObjectProperty from '../../utilities/isolateObjectProperty'
import mountEndpoints from '../mountEndpoints'
import { addParsedQuery, ensureRequestQuery } from './addParsedQuery'

const request = async (app: express.Express, path: string): Promise<unknown> => {
  const server = app.listen(0)
  try {
    const { port } = server.address() as AddressInfo
    const res = await fetch(`http://127.0.0.1:${port}${path}`)
    return await res.json()
  } finally {
    server.close()
  }
}

describe('addParsedQuery', () => {
  it('parses nested queries with qs and keeps changes to req.query (Express 5)', async () => {
    const app = express()
    app.use(addParsedQuery({ depth: 10, strictNullHandling: true }))
    app.get('/', (req, res) => {
      req.query.draft = 'true'
      req.query = { ...req.query, added: '1' }
      res.json(req.query)
    })

    expect(await request(app, '/?where[title][equals]=a&flag')).toEqual({
      added: '1',
      draft: 'true',
      flag: null,
      where: { title: { equals: 'a' } },
    })
  })
})

describe('ensureRequestQuery', () => {
  it('keeps an existing query object', () => {
    const query = { draft: 'false' }
    const req = { query }
    expect(ensureRequestQuery(req)).toBe(query)
    expect(req.query).toBe(query)
  })

  it('adds a query object to plain requests built without one', () => {
    const req: { query?: Record<string, unknown> } = {}
    ensureRequestQuery(req)
    req.query.draft = 'true'
    expect(req.query).toEqual({ draft: 'true' })
  })

  it('works through the request proxy used by the GraphQL resolvers', () => {
    const target = { locale: 'en' } as { locale: string; query?: Record<string, unknown> }
    const req = isolateObjectProperty(target, 'locale')
    ensureRequestQuery(req)
    req.query.draft = 'true'
    expect(target.query).toEqual({ draft: 'true' })
  })

  it('makes the Express 5 query getter writable on requests that skipped addParsedQuery', async () => {
    const app = express()
    app.get('/', (req, res) => {
      ensureRequestQuery(req)
      req.query.draft = 'true'
      res.json(req.query)
    })

    expect(await request(app, '/?locale=en')).toEqual({ draft: 'true', locale: 'en' })
  })
})

describe('mountEndpoints', () => {
  it('explains Express 4 route syntax that Express 5 rejects', () => {
    const app = express()
    const router = express.Router()
    expect(() =>
      mountEndpoints(app, router, [{ handler: () => undefined, method: 'get', path: '/:id?' }]),
    ).toThrow(/Endpoint GET "\/:id\?" has a path that Express 5 doesn't accept/)
  })

  it('mounts endpoints that use the Express 5 syntax', async () => {
    const app = express()
    const router = express.Router()
    mountEndpoints(app, router, [
      {
        handler: (req, res) => {
          res.json({ params: req.params })
        },
        method: 'get',
        path: '/files{/:id}/*splat',
      },
    ])
    app.use(router)

    expect(await request(app, '/files/a/b/c.png')).toEqual({
      params: { id: 'a', splat: ['b', 'c.png'] },
    })
  })
})
