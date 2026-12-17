import type { MzingaRequest } from '../express/types'
import type { TransactionToken } from './transactionParticipants'

import TransactionRolledBackError from '../errors/TransactionRolledBackError'
import {
  finishToken,
  forgetOnRequest,
  getTrackedTransaction,
  leaveParticipants,
  legacyFinished,
} from './transactionParticipants'

async function commitThroughAdapter(
  req: MzingaRequest,
  transactionID: MzingaRequest['transactionID'],
  forget: () => void,
): Promise<void> {
  const { payload } = req
  try {
    await payload.db.commitTransaction(transactionID)
  } catch (error: unknown) {
    if (transactionID && !(transactionID instanceof Promise)) {
      await payload.db.rollbackTransaction(transactionID)
    }
    forget()
    throw error
  }
  forget()
}

/**
 * Called by an operation that joined the request's transaction when it finishes. Commits
 * through the db adapter and removes transactionID from req once no other operation uses
 * the transaction. When the commit fails, the transaction is rolled back and removed too.
 *
 * Pass the token initTransaction returned: the commit then applies to the transaction the
 * operation joined, whichever request object it ends with, and a second call is a no-op.
 * Without a token, the transaction on req is used (the behaviour before tokens existed).
 *
 * @throws TransactionRolledBackError when another operation that shared the transaction
 * rolled it back: nothing this operation wrote was saved, so it must not report success.
 */
export async function commitTransaction(
  req: MzingaRequest,
  token?: TransactionToken | boolean,
): Promise<void> {
  if (token === false) return

  if (token && typeof token === 'object') {
    const state = finishToken(token)
    if (!state) return

    const remaining = leaveParticipants(state)
    if (state.rolledBack) {
      if (remaining === 0) forgetOnRequest(req, state.id)
      throw new TransactionRolledBackError(state.rolledBack.cause)
    }
    if (remaining > 0) return

    await commitThroughAdapter(req, state.id, () => forgetOnRequest(req, state.id))
    return
  }

  const { transactionID } = req
  const state = getTrackedTransaction(transactionID)

  if (state) {
    if (legacyFinished.get(req) === state) {
      // this request was already counted out by killTransaction(req)
      legacyFinished.delete(req)
      return
    }
    const remaining = leaveParticipants(state)
    if (state.rolledBack) {
      legacyFinished.set(req, state)
      if (remaining === 0) forgetOnRequest(req, state.id)
      throw new TransactionRolledBackError(state.rolledBack.cause)
    }
    if (remaining > 0) return
  }

  await commitThroughAdapter(req, transactionID, () => {
    delete req.transactionID
  })
}
