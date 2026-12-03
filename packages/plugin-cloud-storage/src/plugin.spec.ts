import type { Config } from 'mzinga/config'

import type { Adapter, GeneratedAdapter } from './types'

import { cloudStorage } from './plugin'

const existingEndpoint = { handler: jest.fn(), method: 'get' as const, path: '/byslug/:slug' }

const baseConfig = (
  endpoints: 'none' | Config['collections'][number]['endpoints'] = [existingEndpoint],
) =>
  ({
    collections: [
      { ...(endpoints === 'none' ? {} : { endpoints }), fields: [], slug: 'files', upload: {} },
    ],
  }) as unknown as Config

const createAdapter =
  (withSigning = true): Adapter =>
  (): GeneratedAdapter => ({
    ...(withSigning ? { generateSignedURL: jest.fn() } : {}),
    generateURL: jest.fn(),
    handleDelete: jest.fn(),
    handleUpload: jest.fn(),
    staticHandler: jest.fn(),
  })

const getFiles = (config: Config) => config.collections.find((c) => c.slug === 'files')

describe('cloudStorage signedURLs option', () => {
  it('leaves endpoints untouched when signedURLs is not set', () => {
    const config = cloudStorage({ collections: { files: { adapter: createAdapter() } } })(
      baseConfig(),
    )
    expect(getFiles(config).endpoints).toEqual([existingEndpoint])
  })

  it('adds the signed-url endpoint before existing endpoints', () => {
    const config = cloudStorage({
      collections: { files: { adapter: createAdapter(), signedURLs: true } },
    })(baseConfig())

    const endpoints = getFiles(config).endpoints as any[]
    expect(endpoints.map((e) => e.path)).toEqual(['/:id/signed-url', '/byslug/:slug'])
  })

  it('works when the collection has no endpoints yet', () => {
    const config = cloudStorage({
      collections: { files: { adapter: createAdapter(), signedURLs: { expiresIn: 60 } } },
    })(baseConfig('none'))

    expect((getFiles(config).endpoints as any[]).map((e) => e.path)).toEqual(['/:id/signed-url'])
  })

  it('respects endpoints: false', () => {
    const config = cloudStorage({
      collections: { files: { adapter: createAdapter(), signedURLs: true } },
    })(baseConfig(false))

    expect(getFiles(config).endpoints).toBe(false)
  })

  it('fails fast when the adapter cannot sign URLs', () => {
    expect(() =>
      cloudStorage({
        collections: { files: { adapter: createAdapter(false), signedURLs: true } },
      })(baseConfig()),
    ).toThrow(/does not support signed URLs/)
  })
})
