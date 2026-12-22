import { supportsTransactions } from './supportsTransactions'

const admin = (reply: Record<string, unknown> | Error) => ({
  command: async () => {
    if (reply instanceof Error) throw reply
    return reply
  },
})

describe('supportsTransactions', () => {
  it('is true for a replica set member, named in the connection string or not', async () => {
    expect(
      await supportsTransactions(admin({ isWritablePrimary: true, setName: 'rs0' }), false),
    ).toBe(true)
  })

  it('is true for a sharded cluster', async () => {
    expect(await supportsTransactions(admin({ msg: 'isdbgrid' }), false)).toBe(true)
  })

  it('is false for a standalone server', async () => {
    expect(await supportsTransactions(admin({ isWritablePrimary: true }), true)).toBe(false)
  })

  it("falls back to the connection string when the server can't be asked", async () => {
    expect(await supportsTransactions(admin(new Error('not authorized')), true)).toBe(true)
    expect(await supportsTransactions(admin(new Error('not authorized')), false)).toBe(false)
  })
})
