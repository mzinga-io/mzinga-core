import type { NextFunction, Request, Response } from 'express'

import type { SanitizedConfig } from '../../config/types'

import corsHeaders from './corsHeaders'

const run = (cors: SanitizedConfig['cors'], origin?: string) => {
  const headers: Record<string, string> = {}
  const res = {
    header: (name: string, value: string) => {
      headers[name] = value
      return res
    },
    setHeader: (name: string, value: string) => {
      headers[name] = value
      return res
    },
  } as unknown as Response
  const req = { headers: { origin } } as unknown as Request
  const next = jest.fn() as unknown as NextFunction
  corsHeaders({ cors } as SanitizedConfig)(req, res, next)
  expect(next).toHaveBeenCalledTimes(1)
  return headers
}

describe('corsHeaders', () => {
  it('keeps the existing allowed headers', () => {
    const allowed = run('*')['Access-Control-Allow-Headers'].split(', ')
    expect(allowed).toEqual(
      expect.arrayContaining([
        'Origin',
        'X-Requested-With',
        'Content-Type',
        'Accept',
        'Authorization',
        'Content-Encoding',
        'x-apollo-tracing',
      ]),
    )
  })

  it('allows the event and idempotency request headers', () => {
    const allowed = run('*')['Access-Control-Allow-Headers'].split(', ')
    expect(allowed).toEqual(
      expect.arrayContaining([
        'X-Mzinga-Origin',
        'X-Mzinga-Hops',
        'X-Correlation-Id',
        'Idempotency-Key',
      ]),
    )
  })

  it('exposes the idempotent replay response header', () => {
    expect(run('*')['Access-Control-Expose-Headers']).toBe('Idempotent-Replayed')
  })

  it('sets the wildcard origin without credentials', () => {
    const headers = run('*', 'https://app.example.com')
    expect(headers['Access-Control-Allow-Origin']).toBe('*')
    expect(headers['Access-Control-Allow-Credentials']).toBeUndefined()
  })

  it('echoes a listed origin with credentials', () => {
    const headers = run(['https://app.example.com'], 'https://app.example.com')
    expect(headers['Access-Control-Allow-Origin']).toBe('https://app.example.com')
    expect(headers['Access-Control-Allow-Credentials']).toBe('true')
  })

  it('sets no origin for an unlisted origin', () => {
    const headers = run(['https://app.example.com'], 'https://other.example.com')
    expect(headers['Access-Control-Allow-Origin']).toBeUndefined()
  })

  it('sets no CORS headers when CORS is off', () => {
    expect(run(undefined as unknown as SanitizedConfig['cors'])).toEqual({})
  })
})
