import type { ClientSession } from 'mongoose'

import type { MongooseAdapter } from './index'

// The last queued call for each session. Held weakly: the entry goes with the session.
const queues = new WeakMap<ClientSession, Promise<unknown>>()

/**
 * MongoDB sessions don't support concurrent operations: two commands sent at once in the
 * same transaction fail ("Given transaction number ... does not match any in-progress
 * transactions") and abort it. Operations that share a request, such as parallel local API
 * calls or Promise.all in a hook, share its session, so the adapter runs their database
 * calls one after another. Calls without a transaction still run concurrently.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdapterMethod = (this: MongooseAdapter, args: any) => Promise<any>

export function serializeBySession<Method extends AdapterMethod>(method: Method): Method {
  return async function serialized(this: MongooseAdapter, args: Parameters<Method>[0]) {
    let transactionID: unknown = args?.req?.transactionID
    if (transactionID instanceof Promise) transactionID = await transactionID
    const session =
      typeof transactionID === 'string' || typeof transactionID === 'number'
        ? this.sessions[transactionID]
        : undefined

    if (!session) return method.call(this, args)

    const previous = queues.get(session) ?? Promise.resolve()
    const run = previous.then(() => method.call(this, args))
    queues.set(
      session,
      run.then(
        () => undefined,
        () => undefined,
      ),
    )
    return run
  } as Method
}
