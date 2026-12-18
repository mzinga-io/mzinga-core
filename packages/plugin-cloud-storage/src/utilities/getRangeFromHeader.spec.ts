import type { BlockBlobClient } from '@azure/storage-blob'

import getRangeFromHeader from './getRangeFromHeader'

const client = (contentLength?: number) =>
  ({ getProperties: () => Promise.resolve({ contentLength }) }) as unknown as BlockBlobClient

const full = { end: undefined, start: 0 }

describe('getRangeFromHeader', () => {
  it('returns the full range without a header or size', async () => {
    expect(await getRangeFromHeader(client(100))).toEqual(full)
    expect(await getRangeFromHeader(client(undefined), 'bytes=0-9')).toEqual(full)
  })

  it('returns a single byte range', async () => {
    expect(await getRangeFromHeader(client(100), 'bytes=0-9')).toEqual({ end: 9, start: 0 })
    expect(await getRangeFromHeader(client(100), 'bytes=90-')).toEqual({ end: 99, start: 90 })
    expect(await getRangeFromHeader(client(100), 'bytes=-10')).toEqual({ end: 99, start: 90 })
    expect(await getRangeFromHeader(client(100), 'bytes=50-500')).toEqual({ end: 99, start: 50 })
  })

  it('falls back to the full range for unsupported, malformed or unsatisfiable ranges', async () => {
    expect(await getRangeFromHeader(client(100), 'bytes=0-9,20-29')).toEqual(full)
    expect(await getRangeFromHeader(client(100), 'items=0-9')).toEqual(full)
    expect(await getRangeFromHeader(client(100), 'bytes=abc')).toEqual(full)
    expect(await getRangeFromHeader(client(100), 'bytes=200-300')).toEqual(full)
  })
})
