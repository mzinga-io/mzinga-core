import type { ErrorEvent } from '@sentry/node'
import type { Server } from 'http'
import type { AddressInfo } from 'net'

import * as Sentry from '@sentry/node'
import express from 'express'

import type { PluginOptions } from './types'

import { sentry } from './plugin'
import { shouldCapture } from './shouldCapture'
import { requestHandlerToDataCollection, startSentry } from './startSentry'

class StatusError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

describe('shouldCapture', () => {
  it('captures server errors and errors without a status', () => {
    expect(shouldCapture(new Error('no status'))).toBe(true)
    expect(shouldCapture(new StatusError('boom', 500))).toBe(true)
    expect(shouldCapture(new StatusError('bad gateway', 502))).toBe(true)
    expect(shouldCapture({ statusCode: '503' })).toBe(true)
  })

  it('skips client errors unless listed in captureErrors', () => {
    expect(shouldCapture(new StatusError('not found', 404))).toBe(false)
    expect(shouldCapture(new StatusError('not found', 404), [400, 404])).toBe(true)
    expect(shouldCapture({ output: { statusCode: 403 } }, [403])).toBe(true)
  })
})

describe('requestHandlerToDataCollection', () => {
  it('returns nothing without options', () => {
    expect(requestHandlerToDataCollection()).toEqual({})
    expect(requestHandlerToDataCollection({ ip: true, request: true, user: true })).toEqual({})
  })

  it('maps request: false and user: false', () => {
    expect(requestHandlerToDataCollection({ request: false, user: false })).toEqual({
      cookies: false,
      httpBodies: [],
      httpHeaders: false,
      urlQueryParams: false,
      userInfo: false,
    })
  })

  it('keeps only the listed request parts', () => {
    expect(requestHandlerToDataCollection({ request: ['headers', 'data'] })).toEqual({
      cookies: false,
      httpBodies: ['incomingRequest'],
      httpHeaders: true,
      urlQueryParams: false,
    })
  })
})

describe('startSentry with Express', () => {
  const events: ErrorEvent[] = []
  let server: Server
  let baseURL: string
  let pluginOptions: PluginOptions

  beforeAll(async () => {
    const app = express()
    app.get('/server-error', () => {
      throw new StatusError('server error from route', 500)
    })
    app.get('/not-found', () => {
      throw new StatusError('not found from route', 404)
    })
    app.get('/forbidden', () => {
      throw new StatusError('forbidden from route', 403)
    })

    pluginOptions = {
      dsn: 'https://public@sentry.example.com/1',
      options: {
        captureErrors: [403],
        init: {
          beforeSend: (event) => {
            events.push(event)
            return null
          },
          // Never send anything over the network.
          transport: () => ({
            flush: () => Promise.resolve(true),
            send: () => Promise.resolve({}),
          }),
        },
        requestHandler: { serverName: false },
      },
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    startSentry(pluginOptions, { express: app } as any)

    // Silence Express' default error output.
    app.use((err: StatusError, _req, res, _next) => {
      res.status(err.status || 500).end()
    })

    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => resolve())
    })
    baseURL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve))
    await Sentry.close()
  })

  beforeEach(() => {
    events.length = 0
  })

  it('initialises Sentry with the DSN', () => {
    expect(Sentry.isInitialized()).toBe(true)
    expect(Sentry.getClient()?.getOptions().dsn).toBe(pluginOptions.dsn)
  })

  it('captures route errors with the request and without the server name', async () => {
    const res = await fetch(`${baseURL}/server-error?q=1`)
    expect(res.status).toBe(500)
    await Sentry.flush(2000)

    expect(events).toHaveLength(1)
    expect(events[0].exception?.values?.[0]?.value).toBe('server error from route')
    expect(events[0].request?.url).toContain('/server-error')
    expect(events[0].server_name).toBeUndefined()
  })

  it('applies captureErrors to route errors', async () => {
    expect((await fetch(`${baseURL}/not-found`)).status).toBe(404)
    expect((await fetch(`${baseURL}/forbidden`)).status).toBe(403)
    await Sentry.flush(2000)

    expect(events.map((e) => e.exception?.values?.[0]?.value)).toEqual(['forbidden from route'])
  })

  it('captures errors passed to the afterError hook and keeps the existing hook', async () => {
    const existing = jest.fn(() => ({ response: { changed: true }, status: 418 }))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const config = sentry(pluginOptions)({ hooks: { afterError: existing } } as any)
    const afterError = config.hooks?.afterError

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = afterError?.(new StatusError('hook error', 500), {}, {}, null as any)
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    afterError?.(new StatusError('ignored 404', 404), {}, {}, null as any)
    await Sentry.flush(2000)

    expect(result).toEqual({ response: { changed: true }, status: 418 })
    expect(existing).toHaveBeenCalledTimes(2)
    expect(events.map((e) => e.exception?.values?.[0]?.value)).toEqual(['hook error'])
  })

  it('reuses a client that was initialised before Mzinga started', () => {
    const client = Sentry.getClient()
    const app = express()
    startSentry(
      { dsn: 'https://other@sentry.example.com/2' },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      { express: app } as any,
    )
    expect(Sentry.getClient()).toBe(client)
    expect(Sentry.getClient()?.getOptions().dsn).toBe(pluginOptions.dsn)
  })
})
