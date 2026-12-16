import type { PayloadRequest } from '../express/types'

import { commitTransaction } from './commitTransaction'
import { initTransaction } from './initTransaction'
import { killTransaction } from './killTransaction'

const makeRequest = () => {
  let next = 0
  const db = {
    beginTransaction: jest.fn(async () => `tx-${++next}`),
    commitTransaction: jest.fn(async () => {}),
    rollbackTransaction: jest.fn(async () => {}),
  }
  const req = { payload: { db } } as unknown as PayloadRequest
  return { db, req }
}

/** Runs like an operation: joins the request's transaction, works, then finishes. */
const operation = async (req: PayloadRequest, work: () => Promise<void>) => {
  let shouldCommit = false
  try {
    shouldCommit = await initTransaction(req)
    await work()
  } catch (error: unknown) {
    await killTransaction(req)
    throw error
  } finally {
    if (shouldCommit) await commitTransaction(req)
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

describe('transactions shared by several operations', () => {
  it('commits once, after the last parallel operation finishes', async () => {
    const { db, req } = makeRequest()
    const order: string[] = []

    await Promise.all([
      operation(req, async () => {
        order.push('first done')
      }),
      operation(req, async () => {
        await tick()
        expect(db.commitTransaction).not.toHaveBeenCalled()
        order.push('second done')
      }),
    ])

    expect(db.beginTransaction).toHaveBeenCalledTimes(1)
    expect(db.commitTransaction).toHaveBeenCalledTimes(1)
    expect(db.commitTransaction).toHaveBeenCalledWith('tx-1')
    expect(order).toEqual(['first done', 'second done'])
    expect(req.transactionID).toBeUndefined()
  })

  it('lets the outer operation commit after nested ones', async () => {
    const { db, req } = makeRequest()

    await operation(req, async () => {
      await operation(req, async () => {})
      expect(db.commitTransaction).not.toHaveBeenCalled()
    })

    expect(db.commitTransaction).toHaveBeenCalledTimes(1)
  })

  it('leaves a transaction begun outside initTransaction to its owner', async () => {
    const { db, req } = makeRequest()
    req.transactionID = 'external'

    await operation(req, async () => {})

    expect(db.commitTransaction).not.toHaveBeenCalled()
    expect(req.transactionID).toBe('external')
  })

  it('rolls back once and does not commit when an operation fails', async () => {
    const { db, req } = makeRequest()

    await expect(
      Promise.all([
        operation(req, async () => {
          await tick()
        }),
        operation(req, async () => {
          throw new Error('boom')
        }),
      ]),
    ).rejects.toThrow('boom')
    await tick()

    expect(db.rollbackTransaction).toHaveBeenCalledWith('tx-1')
    expect(db.commitTransaction).not.toHaveBeenCalledWith('tx-1')
  })

  it('starts a new transaction for the next operation after a commit', async () => {
    const { db, req } = makeRequest()

    await operation(req, async () => {})
    await operation(req, async () => {})

    expect(db.commitTransaction.mock.calls).toEqual([['tx-1'], ['tx-2']])
  })
})
