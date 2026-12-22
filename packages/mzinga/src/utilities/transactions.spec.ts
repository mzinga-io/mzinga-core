import type { MzingaRequest } from '../express/types'

import TransactionRolledBackError from '../errors/TransactionRolledBackError'
import ValidationError from '../errors/ValidationError'
import { commitTransaction } from './commitTransaction'
import { initTransaction } from './initTransaction'
import { killTransaction } from './killTransaction'
import { assertTransactionNotRolledBack, countTrackedTransactions } from './transactionParticipants'

const makeRequest = () => {
  let next = 0
  const db = {
    beginTransaction: jest.fn(async () => `tx-${++next}`),
    commitTransaction: jest.fn(async (_id?: unknown) => {}),
    rollbackTransaction: jest.fn(async (_id?: unknown) => {}),
  }
  const req = { payload: { db } } as unknown as MzingaRequest
  return { db, req }
}

/** Runs like an operation: joins the request's transaction, works, then finishes. */
const operation = async <T = void>(req: MzingaRequest, work: () => Promise<T>): Promise<T> => {
  let shouldCommit: Awaited<ReturnType<typeof initTransaction>> = false
  try {
    shouldCommit = await initTransaction(req)
    return await work()
  } catch (error: unknown) {
    await killTransaction(req, shouldCommit, error)
    throw error
  } finally {
    if (shouldCommit) await commitTransaction(req, shouldCommit)
  }
}

/** The same, written before tokens existed: commit and kill without the token. */
const legacyOperation = async (req: MzingaRequest, work: () => Promise<void>) => {
  let shouldCommit: unknown = false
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

/** The Payload v2 pattern: commit at the end of `try`, kill in `catch`. */
const payloadV2Operation = async (req: MzingaRequest, work: () => Promise<void>) => {
  try {
    const shouldCommit = await initTransaction(req)
    await work()
    if (shouldCommit) await commitTransaction(req)
  } catch (error: unknown) {
    await killTransaction(req)
    throw error
  }
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

const validationError = () => new ValidationError([{ field: 'title', message: 'required' }])

afterEach(() => {
  // nothing stays tracked once every operation has finished
  expect(countTrackedTransactions()).toBe(0)
})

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

  it('commits a nested operation that runs on a child request', async () => {
    const { db, req } = makeRequest()

    await operation(req, async () => {
      await operation(Object.create(req), async () => {})
      expect(db.commitTransaction).not.toHaveBeenCalled()
    })

    expect(db.commitTransaction.mock.calls).toEqual([['tx-1']])
    expect(req.transactionID).toBeUndefined()
  })

  it('leaves a transaction begun outside initTransaction to its owner', async () => {
    const { db, req } = makeRequest()
    req.transactionID = 'external'

    await operation(req, async () => {})

    expect(db.commitTransaction).not.toHaveBeenCalled()
    expect(req.transactionID).toBe('external')
  })

  it('still rolls back a transaction begun outside initTransaction when an operation fails', async () => {
    const { db, req } = makeRequest()
    req.transactionID = 'external'

    await expect(
      operation(req, async () => {
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')

    expect(db.rollbackTransaction.mock.calls).toEqual([['external']])
    expect(db.commitTransaction).not.toHaveBeenCalled()
    // an external transaction is never treated as rolled back by a participant
    expect(() => assertTransactionNotRolledBack('external')).not.toThrow()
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

    expect(db.rollbackTransaction.mock.calls).toEqual([['tx-1']])
    expect(db.commitTransaction).not.toHaveBeenCalled()
  })

  it('starts a new transaction for the next operation after a commit', async () => {
    const { db, req } = makeRequest()

    await operation(req, async () => {})
    await operation(req, async () => {})

    expect(db.commitTransaction.mock.calls).toEqual([['tx-1'], ['tx-2']])
  })

  it('rolls back and removes the transaction when the commit fails', async () => {
    const { db, req } = makeRequest()
    db.commitTransaction.mockRejectedValueOnce(new Error('commit failed'))

    await expect(operation(req, async () => {})).rejects.toThrow('commit failed')

    expect(db.rollbackTransaction.mock.calls).toEqual([['tx-1']])
    expect(req.transactionID).toBeUndefined()
  })
})

describe('an operation whose shared transaction another operation rolled back', () => {
  it.each([
    ['the same request', (req: MzingaRequest) => req],
    ['a child request', (req: MzingaRequest) => Object.create(req) as MzingaRequest],
  ])(
    'fails when a nested operation on %s fails and the parent catches the error',
    async (_, nestedRequest) => {
      const { db, req } = makeRequest()
      const original = validationError()
      let caught: unknown

      const parent = operation(req, async () => {
        try {
          await operation(nestedRequest(req), async () => {
            throw original
          })
        } catch (error: unknown) {
          // like a hook that only logs the error
          caught = error
        }
        return 'saved'
      })

      await expect(parent).rejects.toBeInstanceOf(TransactionRolledBackError)
      await expect(parent).rejects.toMatchObject({
        cause: original,
        message: expect.stringContaining(original.message),
        status: 500,
      })
      // the operation that failed first keeps its own error
      expect(caught).toBe(original)
      expect(db.rollbackTransaction.mock.calls).toEqual([['tx-1']])
      expect(db.commitTransaction).not.toHaveBeenCalled()
      expect(req.transactionID).toBeUndefined()
    },
  )

  it('fails a parallel sibling and leaves the failing operation its original error', async () => {
    const { db, req } = makeRequest()
    const original = validationError()

    const [sibling, failing] = await Promise.allSettled([
      operation(req, async () => {
        await tick()
        return 'saved'
      }),
      operation(req, async () => {
        throw original
      }),
    ])

    expect(failing).toEqual({ reason: original, status: 'rejected' })
    expect((failing as PromiseRejectedResult).reason.status).toBe(400)
    expect(sibling.status).toBe('rejected')
    expect((sibling as PromiseRejectedResult).reason).toBeInstanceOf(TransactionRolledBackError)
    expect((sibling as PromiseRejectedResult).reason.cause).toBe(original)
    expect(db.rollbackTransaction).toHaveBeenCalledTimes(1)
    expect(db.commitTransaction).not.toHaveBeenCalled()
    expect(req.transactionID).toBeUndefined()
  })

  it('fails a sibling that fails for its own reason with that error, without a second rollback', async () => {
    const { db, req } = makeRequest()
    const own = new Error('own failure')

    const [sibling, failing] = await Promise.allSettled([
      operation(req, async () => {
        await tick()
        throw own
      }),
      operation(req, async () => {
        throw new Error('boom')
      }),
    ])

    expect((failing as PromiseRejectedResult).reason.message).toBe('boom')
    expect((sibling as PromiseRejectedResult).reason).toBe(own)
    expect(db.rollbackTransaction).toHaveBeenCalledTimes(1)
  })

  it('stops later operations on the request instead of starting a new transaction', async () => {
    const { db, req } = makeRequest()
    let later: unknown

    await expect(
      operation(req, async () => {
        await operation(req, async () => {
          throw new Error('boom')
        }).catch(() => {})

        // the request still carries the dead transaction: no new one is started
        expect(req.transactionID).toBe('tx-1')
        expect(() => assertTransactionNotRolledBack('tx-1')).toThrow(TransactionRolledBackError)
        later = await operation(req, async () => 'written').catch((error: unknown) => error)
      }),
    ).rejects.toBeInstanceOf(TransactionRolledBackError)

    expect(later).toBeInstanceOf(TransactionRolledBackError)
    expect(db.beginTransaction).toHaveBeenCalledTimes(1)
    expect(db.commitTransaction).not.toHaveBeenCalled()
    expect(() => assertTransactionNotRolledBack('tx-1')).not.toThrow()
    expect(req.transactionID).toBeUndefined()
  })

  it('treats a second commit or kill with the same token as a no-op', async () => {
    const { db, req } = makeRequest()

    const token = await initTransaction(req)
    await commitTransaction(req, token)
    await killTransaction(req, token, new Error('after the commit'))
    await commitTransaction(req, token)

    expect(db.commitTransaction.mock.calls).toEqual([['tx-1']])
    expect(db.rollbackTransaction).not.toHaveBeenCalled()
  })

  it('does nothing for a commit with a false token', async () => {
    const { db, req } = makeRequest()
    req.transactionID = 'external'

    await commitTransaction(req, false)

    expect(db.commitTransaction).not.toHaveBeenCalled()
    expect(req.transactionID).toBe('external')
  })

  it('lets an operation that failed before joining roll back without counting itself out', async () => {
    const { db, req } = makeRequest()

    await expect(
      operation(req, async () => {
        await operation(req, async () => {})
        // initTransaction returned false or threw: the operation passes false
        await killTransaction(req, false, new Error('before joining'))
        expect(db.rollbackTransaction.mock.calls).toEqual([['tx-1']])
      }),
    ).rejects.toMatchObject({ cause: { message: 'before joining' } })

    expect(req.transactionID).toBeUndefined()
  })
})

describe('callers that pass no token', () => {
  it('commit as before when nothing fails', async () => {
    const { db, req } = makeRequest()

    await legacyOperation(req, async () => {
      await operation(req, async () => {})
      await payloadV2Operation(req, async () => {})
    })

    expect(db.commitTransaction.mock.calls).toEqual([['tx-1']])
    expect(req.transactionID).toBeUndefined()
  })

  it('commit and roll back a transaction they began themselves', async () => {
    const { db, req } = makeRequest()

    await initTransaction(req)
    await operation(req, async () => {})
    await commitTransaction(req)

    await initTransaction(req)
    await killTransaction(req)

    expect(db.commitTransaction.mock.calls).toEqual([['tx-1']])
    expect(db.rollbackTransaction.mock.calls).toEqual([['tx-2']])
    expect(req.transactionID).toBeUndefined()
  })

  it.each([
    ['try/catch/finally', legacyOperation],
    ['Payload v2', payloadV2Operation],
  ])('keep their own error when they fail first (%s pattern, child request)', async (_, nested) => {
    const { req } = makeRequest()
    const original = validationError()
    let caught: unknown

    await expect(
      operation(req, async () => {
        await nested(Object.create(req), async () => {
          throw original
        }).catch((error: unknown) => {
          caught = error
        })
      }),
    ).rejects.toBeInstanceOf(TransactionRolledBackError)

    expect(caught).toBe(original)
    expect(req.transactionID).toBeUndefined()
  })

  it.each([
    ['try/catch/finally', legacyOperation],
    ['Payload v2', payloadV2Operation],
  ])(
    'get the error when another operation rolled their transaction back (%s pattern)',
    async (_, outer) => {
      const { db, req } = makeRequest()

      await expect(
        outer(req, async () => {
          await operation(Object.create(req), async () => {
            throw new Error('boom')
          }).catch(() => {})
        }),
      ).rejects.toBeInstanceOf(TransactionRolledBackError)

      expect(db.commitTransaction).not.toHaveBeenCalled()
      expect(req.transactionID).toBeUndefined()
    },
  )

  it('fail when they commit a transaction a nested operation rolled back', async () => {
    const { db, req } = makeRequest()

    // like the migrations before tokens: begin, run operations, commit
    await initTransaction(req)
    await operation(req, async () => {
      throw new Error('boom')
    }).catch(() => {})

    await expect(commitTransaction(req)).rejects.toBeInstanceOf(TransactionRolledBackError)
    expect(db.commitTransaction).not.toHaveBeenCalled()
    expect(req.transactionID).toBeUndefined()
  })
})
