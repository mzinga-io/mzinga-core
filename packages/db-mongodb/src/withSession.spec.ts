import type { MzingaRequest } from 'mzinga/types'

import { TransactionRolledBackError } from 'mzinga/errors'
import { commitTransaction } from 'mzinga/dist/utilities/commitTransaction'
import { initTransaction } from 'mzinga/dist/utilities/initTransaction'
import { killTransaction } from 'mzinga/dist/utilities/killTransaction'

import type { MongooseAdapter } from './index'

import { withSession } from './withSession'

describe('withSession', () => {
  const session = { id: 'session' }
  const adapter = { sessions: { 'tx-live': session } } as unknown as MongooseAdapter

  it('returns the session of the request transaction', async () => {
    const req = { transactionID: 'tx-live' } as MzingaRequest
    expect(await withSession(adapter, req)).toEqual({ session })
    expect(
      await withSession(adapter, { transactionID: Promise.resolve('tx-live') } as MzingaRequest),
    ).toEqual({
      session,
    })
  })

  it('runs without a session when there is no transaction or it is unknown', async () => {
    expect(await withSession(adapter, {} as MzingaRequest)).toEqual({})
    // e.g. a transaction begun with payload.db.beginTransaction() and already committed
    expect(await withSession(adapter, { transactionID: 'tx-gone' } as MzingaRequest)).toEqual({})
  })

  it('fails while operations share a transaction that one of them rolled back', async () => {
    const sessions: Record<string, unknown> = {}
    const db = {
      beginTransaction: async () => {
        sessions['tx-1'] = session
        return 'tx-1'
      },
      commitTransaction: async () => {},
      rollbackTransaction: async (id: string) => {
        delete sessions[id]
      },
      sessions,
    }
    const req = { payload: { db } } as unknown as MzingaRequest
    const adapterWithSessions = db as unknown as MongooseAdapter

    const outer = await initTransaction(req)
    const nested = await initTransaction(req)
    expect(await withSession(adapterWithSessions, req)).toEqual({ session })

    await killTransaction(req, nested, new Error('boom'))
    await expect(withSession(adapterWithSessions, req)).rejects.toBeInstanceOf(
      TransactionRolledBackError,
    )

    await expect(commitTransaction(req, outer)).rejects.toBeInstanceOf(TransactionRolledBackError)
    expect(req.transactionID).toBeUndefined()
    expect(
      await withSession(adapterWithSessions, { transactionID: 'tx-1' } as MzingaRequest),
    ).toEqual({})
  })
})
