import type { SanitizedCollectionConfig } from 'mzinga/types'

import mongoose from 'mongoose'

import type { MongooseAdapter } from './index'

import { isExistingIndexConflict, registerCollection } from './registerCollection'

const indexError = (code: number, codeName: string) =>
  Object.assign(
    new Error('An equivalent index already exists with the same name but different options'),
    {
      code,
      codeName,
    },
  )

const adapterFor = (initError?: Error) => {
  const warn = jest.fn()
  const adapter = {
    collectionOptions: {},
    collections: {},
    payload: { collections: {}, config: {}, logger: { warn } },
    versions: {},
  } as unknown as MongooseAdapter
  const init = jest.spyOn(mongoose.Model, 'init').mockImplementation(() => {
    return (initError ? Promise.reject(initError) : Promise.resolve()) as any
  })
  return { adapter, init, warn }
}

const collection = (slug: string) =>
  ({
    slug,
    fields: [{ name: 'title', type: 'text' }],
    timestamps: true,
  }) as unknown as SanitizedCollectionConfig

describe('registerCollection', () => {
  afterEach(() => {
    jest.restoreAllMocks()
    for (const name of mongoose.modelNames()) mongoose.deleteModel(name)
  })

  it('recognises index conflicts by code or code name', () => {
    expect(isExistingIndexConflict(indexError(85, 'IndexOptionsConflict'))).toBe(true)
    expect(isExistingIndexConflict(indexError(86, 'IndexKeySpecsConflict'))).toBe(true)
    expect(isExistingIndexConflict({ codeName: 'IndexOptionsConflict' })).toBe(true)
    expect(isExistingIndexConflict(new Error('network'))).toBe(false)
    expect(isExistingIndexConflict(undefined)).toBe(false)
  })

  it('keeps a collection whose index exists with other options, with a warning', async () => {
    const { adapter, warn } = adapterFor(indexError(85, 'IndexOptionsConflict'))
    await expect(registerCollection.call(adapter, collection('jobs-ttl'))).resolves.toBeUndefined()
    expect(adapter.collections['jobs-ttl']).toBeDefined()
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('already exists; it is kept'))
  })

  it('still fails on other errors', async () => {
    const { adapter, warn } = adapterFor(new Error('connection closed'))
    await expect(registerCollection.call(adapter, collection('jobs-other'))).rejects.toThrow(
      'connection closed',
    )
    expect(warn).not.toHaveBeenCalled()
  })
})
