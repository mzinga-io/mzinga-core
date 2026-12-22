import type { MongooseAdapter } from './index'

import { serializeBySession } from './serializeBySession'

const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

const makeMethod = () => {
  let running = 0
  let maxRunning = 0
  const calls: string[] = []
  const method = jest.fn(async function (this: MongooseAdapter, args: { name: string }) {
    running += 1
    maxRunning = Math.max(maxRunning, running)
    await tick()
    calls.push(args.name)
    running -= 1
    if (args.name === 'fails') throw new Error('boom')
    return args.name
  })
  return { calls, maxRunning: () => maxRunning, method }
}

describe('serializeBySession', () => {
  const adapter = { sessions: { 'tx-1': {}, 'tx-2': {} } } as unknown as MongooseAdapter

  it('runs calls that share a transaction one after another, in order', async () => {
    const { calls, maxRunning, method } = makeMethod()
    const serialized = serializeBySession(method)
    const req = { transactionID: 'tx-1' }

    const results = await Promise.all(
      ['a', 'b', 'c'].map((name) => serialized.call(adapter, { name, req })),
    )

    expect(results).toEqual(['a', 'b', 'c'])
    expect(calls).toEqual(['a', 'b', 'c'])
    expect(maxRunning()).toBe(1)
  })

  it('waits for the transaction ID while it is still being created', async () => {
    const { maxRunning, method } = makeMethod()
    const serialized = serializeBySession(method)
    const req = { transactionID: Promise.resolve('tx-1') }

    await Promise.all(['a', 'b'].map((name) => serialized.call(adapter, { name, req })))

    expect(maxRunning()).toBe(1)
  })

  it('keeps calls in different transactions or without one concurrent', async () => {
    const { maxRunning, method } = makeMethod()
    const serialized = serializeBySession(method)

    await Promise.all([
      serialized.call(adapter, { name: 'a', req: { transactionID: 'tx-1' } }),
      serialized.call(adapter, { name: 'b', req: { transactionID: 'tx-2' } }),
      serialized.call(adapter, { name: 'c', req: {} }),
      serialized.call(adapter, { name: 'd' }),
    ])

    expect(maxRunning()).toBe(4)
  })

  it('goes on with the next call after one fails', async () => {
    const { method } = makeMethod()
    const serialized = serializeBySession(method)
    const req = { transactionID: 'tx-1' }

    const [failed, next] = await Promise.allSettled([
      serialized.call(adapter, { name: 'fails', req }),
      serialized.call(adapter, { name: 'next', req }),
    ])

    expect(failed.status).toBe('rejected')
    expect(next).toEqual({ status: 'fulfilled', value: 'next' })
  })
})
