import { uuid } from './uuid'

const v4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('uuid', () => {
  it('returns a version 4 UUID', () => {
    expect(uuid()).toMatch(v4)
    expect(uuid()).not.toBe(uuid())
  })

  it('falls back to getRandomValues without randomUUID', () => {
    const randomUUID = globalThis.crypto.randomUUID
    Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: undefined })
    try {
      expect(uuid()).toMatch(v4)
    } finally {
      Object.defineProperty(globalThis.crypto, 'randomUUID', { configurable: true, value: randomUUID })
    }
  })
})
