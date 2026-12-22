import type { MzingaRequest } from '../express/types'
import type { TransactionToken } from './transactionParticipants'

import {
  finishToken,
  forgetOnRequest,
  getTrackedTransaction,
  leaveParticipants,
  legacyFinished,
  markRolledBack,
} from './transactionParticipants'

/**
 * Rolls back the transaction through the db adapter when an operation fails, and removes it
 * from req once no other operation uses it.
 *
 * When other operations still share the transaction, they are not committed: each of them
 * gets a TransactionRolledBackError from commitTransaction when it finishes, and their
 * database calls fail in the meantime. req.transactionID stays on the request until the last
 * of them has finished, so later operations on the request don't start a new transaction.
 *
 * Pass the token initTransaction returned, and the error, which becomes the `cause` of the
 * TransactionRolledBackError the other operations get. With a token the call is idempotent
 * and the commitTransaction in the operation's `finally` becomes a no-op, so the original
 * error propagates unchanged. Pass `false` (initTransaction returned false or threw) to roll
 * back the request's transaction without counting the caller as one of its operations.
 * Without a token, the transaction on req is used (the behaviour before tokens existed).
 */
export async function killTransaction(
  req: MzingaRequest,
  token?: TransactionToken | boolean,
  cause?: unknown,
): Promise<void> {
  const { payload } = req

  if (token && typeof token === 'object') {
    const state = finishToken(token)
    if (!state) return

    if (state.rolledBack) {
      // another operation rolled it back already: only count this one out
      if (leaveParticipants(state) === 0) forgetOnRequest(req, state.id)
      return
    }

    markRolledBack(state, cause)
    if (leaveParticipants(state) === 0) forgetOnRequest(req, state.id)
    await payload.db.rollbackTransaction(state.id)
    return
  }

  const { transactionID } = req
  if (!transactionID || transactionID instanceof Promise) return

  const state = getTrackedTransaction(transactionID)
  if (!state) {
    // untracked (begun outside initTransaction) or already finished
    await payload.db.rollbackTransaction(transactionID)
    delete req.transactionID
    return
  }

  if (token !== false && legacyFinished.get(req) === state) {
    // this request was already counted out by a commitTransaction(req) that threw
    legacyFinished.delete(req)
    return
  }

  const alreadyRolledBack = Boolean(state.rolledBack)
  if (!alreadyRolledBack) markRolledBack(state, cause)

  let remaining = state.participants
  if (token !== false) {
    // token-less callers are taken to be operations that joined with initTransaction
    remaining = leaveParticipants(state)
    legacyFinished.set(req, state)
  }
  if (!alreadyRolledBack) await payload.db.rollbackTransaction(transactionID)
  if (remaining === 0) delete req.transactionID
}
