import type { MongooseAdapter } from '../index'

import { beginTransaction } from './beginTransaction'

const adapterWith = (transactionOptions: object) => {
  const startTransaction = jest.fn()
  const adapter = {
    connection: {
      getClient: () => ({ startSession: () => ({ inTransaction: () => false, startTransaction }) }),
    },
    payload: { logger: { warn: jest.fn() } },
    sessions: {},
    transactionOptions,
  } as unknown as MongooseAdapter
  return { adapter, startTransaction }
}

describe('beginTransaction', () => {
  it('reads from the primary whatever the connection read preference', async () => {
    const { adapter, startTransaction } = adapterWith({})
    const id = await beginTransaction.call(adapter)
    expect(typeof id).toBe('string')
    expect(startTransaction).toHaveBeenCalledWith({ readPreference: 'primary' })
  })

  it('keeps the configured transaction options', async () => {
    const { adapter, startTransaction } = adapterWith({ maxCommitTimeMS: 5000 })
    await beginTransaction.call(adapter)
    expect(startTransaction).toHaveBeenCalledWith({
      maxCommitTimeMS: 5000,
      readPreference: 'primary',
    })

    await beginTransaction.call(adapter, { readConcern: { level: 'snapshot' } })
    expect(startTransaction).toHaveBeenLastCalledWith({
      readConcern: { level: 'snapshot' },
      readPreference: 'primary',
    })
  })
})
