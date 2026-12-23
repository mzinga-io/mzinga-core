import type { NextFunction, Request, Response } from 'express'

import passport from 'passport'

import type { SanitizedConfig } from '../../config/types'

import authenticate from './authenticate'

const run = ({
  cacheControl,
  error,
  user,
}: {
  cacheControl?: string
  error?: Error
  user?: unknown
}) => {
  jest
    .spyOn(passport, 'authenticate')
    .mockReturnValue((req: Request, _res: Response, next: NextFunction) => {
      req.user = user as Request['user']
      next(error)
    })
  const headers: Record<string, string> = {}
  if (cacheControl) headers['cache-control'] = cacheControl
  const res = {
    getHeader: (name: string) => headers[name.toLowerCase()],
    setHeader: (name: string, value: string) => {
      headers[name.toLowerCase()] = value
    },
  } as unknown as Response
  const next = jest.fn()
  authenticate({ collections: [] } as unknown as SanitizedConfig)({} as Request, res, next)
  expect(next).toHaveBeenCalledTimes(1)
  return { cacheControl: headers['cache-control'], next }
}

describe('authenticate', () => {
  afterEach(() => jest.restoreAllMocks())

  it('marks the answer to a logged-in caller as private', () => {
    expect(run({ user: { id: '1' } }).cacheControl).toBe('private, no-cache')
  })

  it('leaves the answer to an anonymous caller alone', () => {
    expect(run({}).cacheControl).toBeUndefined()
    expect(run({ cacheControl: 'public, max-age=60' }).cacheControl).toBe('public, max-age=60')
  })

  it('replaces an earlier public header for a logged-in caller', () => {
    expect(run({ cacheControl: 'public, max-age=60', user: { id: '1' } }).cacheControl).toBe(
      'private, no-cache',
    )
  })

  it.each(['no-store', 'private, max-age=60'])('keeps an earlier "%s"', (cacheControl) => {
    expect(run({ cacheControl, user: { id: '1' } }).cacheControl).toBe(cacheControl)
  })

  it('passes errors on', () => {
    const error = new Error('strategy failed')
    expect(run({ error }).next).toHaveBeenCalledWith(error)
  })
})
