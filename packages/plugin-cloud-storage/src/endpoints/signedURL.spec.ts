import type { PayloadRequest } from 'mzinga/types'

import type { GeneratedAdapter } from '../types'

import {
  buildContentDisposition,
  getSignedURLEndpoint,
  parseExpiresIn,
  resolveSignedURLOptions,
} from './signedURL'

const collection = { fields: [], slug: 'files', upload: {} }

const createAdapter = (): GeneratedAdapter & { generateSignedURL: jest.Mock } => ({
  generateSignedURL: jest.fn().mockResolvedValue('https://storage.example/signed'),
  generateURL: jest.fn(),
  handleDelete: jest.fn(),
  handleUpload: jest.fn(),
  staticHandler: jest.fn(),
})

const createRes = () => {
  const res: any = {}
  res.set = jest.fn().mockReturnValue(res)
  res.status = jest.fn().mockReturnValue(res)
  res.json = jest.fn().mockReturnValue(res)
  res.redirect = jest.fn().mockReturnValue(res)
  return res
}

const createReq = (query: Record<string, string> = {}, doc: unknown = null) => {
  const findByID = jest.fn().mockResolvedValue(
    doc ?? {
      id: 'doc-1',
      filename: 'report.pdf',
      prefix: 'tenant/files',
      sizes: { thumbnail: { filename: 'report-thumb.png' } },
    },
  )
  return {
    findByID,
    req: {
      params: { id: 'doc-1' },
      payload: { findByID },
      query,
      user: { id: 'user-1' },
    } as unknown as PayloadRequest,
  }
}

const run = async (
  query: Record<string, string> = {},
  {
    adapter = createAdapter(),
    doc = undefined as unknown,
    options = { expiresIn: 900, maxExpiresIn: 3600 },
  } = {},
) => {
  const endpoint = getSignedURLEndpoint({ adapter, collection, options })
  const { findByID, req } = createReq(query, doc)
  const res = createRes()
  const next = jest.fn()
  await (endpoint.handler as any)(req, res, next)
  return { adapter, findByID, next, req, res }
}

describe('resolveSignedURLOptions', () => {
  it('returns null when disabled', () => {
    expect(resolveSignedURLOptions(undefined)).toBeNull()
    expect(resolveSignedURLOptions(false)).toBeNull()
  })

  it('applies defaults for true', () => {
    expect(resolveSignedURLOptions(true)).toEqual({ expiresIn: 900, maxExpiresIn: 3600 })
  })

  it('caps maxExpiresIn at 7 days and expiresIn at maxExpiresIn', () => {
    expect(resolveSignedURLOptions({ expiresIn: 10_000_000, maxExpiresIn: 10_000_000 })).toEqual({
      expiresIn: 604800,
      maxExpiresIn: 604800,
    })
    expect(resolveSignedURLOptions({ expiresIn: 7200, maxExpiresIn: 60 })).toEqual({
      expiresIn: 60,
      maxExpiresIn: 60,
    })
  })

  it('rejects non-positive values', () => {
    expect(() => resolveSignedURLOptions({ expiresIn: 0 })).toThrow(/positive/)
    expect(() => resolveSignedURLOptions({ maxExpiresIn: -1 })).toThrow(/positive/)
  })
})

describe('parseExpiresIn', () => {
  const options = { expiresIn: 900, maxExpiresIn: 3600 }

  it('uses the default when missing', () => {
    expect(parseExpiresIn(undefined, options)).toBe(900)
    expect(parseExpiresIn('', options)).toBe(900)
  })

  it('accepts whole seconds within range', () => {
    expect(parseExpiresIn('1', options)).toBe(1)
    expect(parseExpiresIn('3600', options)).toBe(3600)
  })

  it.each(['0', '3601', '-5', '1.5', 'abc', '1e3', ' 60'])('rejects %p', (value) => {
    expect(() => parseExpiresIn(value, options)).toThrow(/between 1 and 3600/)
  })
})

describe('buildContentDisposition', () => {
  it('encodes plain names', () => {
    expect(buildContentDisposition('attachment', 'report.pdf')).toBe(
      `attachment; filename="report.pdf"; filename*=UTF-8''report.pdf`,
    )
  })

  it('escapes quotes and non-ASCII characters', () => {
    expect(buildContentDisposition('inline', 'résumé "final" (1).pdf')).toBe(
      `inline; filename="r_sum_ _final_ (1).pdf"; filename*=UTF-8''r%C3%A9sum%C3%A9%20%22final%22%20%281%29.pdf`,
    )
  })
})

describe('signed-url endpoint', () => {
  it('is mounted as GET /:id/signed-url', () => {
    const endpoint = getSignedURLEndpoint({
      adapter: createAdapter(),
      collection,
      options: { expiresIn: 900, maxExpiresIn: 3600 },
    })
    expect(endpoint.method).toBe('get')
    expect(endpoint.path).toBe('/:id/signed-url')
  })

  it('reads the document with access control and returns the signed URL', async () => {
    const { adapter, findByID, next, req, res } = await run()

    expect(findByID).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'doc-1',
        collection: 'files',
        depth: 0,
        overrideAccess: false,
        req,
        user: req.user,
      }),
    )
    expect(adapter.generateSignedURL).toHaveBeenCalledWith({
      collection,
      contentDisposition: undefined,
      expiresIn: 900,
      filename: 'report.pdf',
      prefix: 'tenant/files',
    })
    expect(res.set).toHaveBeenCalledWith('Cache-Control', 'no-store')
    expect(res.status).toHaveBeenCalledWith(200)
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        expiresIn: 900,
        filename: 'report.pdf',
        url: 'https://storage.example/signed',
      }),
    )
    const { expiresAt } = res.json.mock.calls[0][0]
    expect(Date.parse(expiresAt) - Date.now()).toBeGreaterThan(890_000)
    expect(next).not.toHaveBeenCalled()
  })

  it('signs an image size when size is passed', async () => {
    const { adapter } = await run({ size: 'thumbnail' })
    expect(adapter.generateSignedURL).toHaveBeenCalledWith(
      expect.objectContaining({ filename: 'report-thumb.png' }),
    )
  })

  it('returns 404 for an unknown size', async () => {
    const { adapter, next } = await run({ size: 'missing' })
    expect(adapter.generateSignedURL).not.toHaveBeenCalled()
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 404 }))
  })

  it('returns 404 when the document has no file', async () => {
    const { next } = await run({}, { doc: { id: 'doc-1' } })
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 404 }))
  })

  it('passes expiresIn and a content disposition to the adapter', async () => {
    const { adapter, res } = await run({ disposition: 'attachment', expiresIn: '60' })
    expect(adapter.generateSignedURL).toHaveBeenCalledWith(
      expect.objectContaining({
        contentDisposition: `attachment; filename="report.pdf"; filename*=UTF-8''report.pdf`,
        expiresIn: 60,
      }),
    )
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ expiresIn: 60 }))
  })

  it.each([{ expiresIn: '7200' }, { disposition: 'download' }])(
    'rejects invalid query %p with 400 before reading the document',
    async (query) => {
      const { adapter, findByID, next } = await run(query)
      expect(findByID).not.toHaveBeenCalled()
      expect(adapter.generateSignedURL).not.toHaveBeenCalled()
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 400 }))
    },
  )

  it('redirects when redirect=true', async () => {
    const { res } = await run({ redirect: 'true' })
    expect(res.set).toHaveBeenCalledWith('Cache-Control', 'no-store')
    expect(res.redirect).toHaveBeenCalledWith(302, 'https://storage.example/signed')
    expect(res.json).not.toHaveBeenCalled()
  })

  it('does not sign when access control rejects the read', async () => {
    const adapter = createAdapter()
    const endpoint = getSignedURLEndpoint({
      adapter,
      collection,
      options: { expiresIn: 900, maxExpiresIn: 3600 },
    })
    const { findByID, req } = createReq()
    const accessError = Object.assign(new Error('Not Found'), { status: 404 })
    findByID.mockRejectedValueOnce(accessError)
    const next = jest.fn()

    await (endpoint.handler as any)(req, createRes(), next)

    expect(adapter.generateSignedURL).not.toHaveBeenCalled()
    expect(next).toHaveBeenCalledWith(accessError)
  })
})
