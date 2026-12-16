import type { PayloadRequest } from '../express/types'

import { forgetParticipants, leaveParticipants } from './transactionParticipants'

/**
 * Called by an operation that joined the request's transaction when it finishes. Commits
 * through the db adapter and removes transactionID from req once no other operation uses
 * the transaction. When the commit fails, the transaction is rolled back and removed too.
 */
export async function commitTransaction(req: PayloadRequest): Promise<void> {
  const { payload, transactionID } = req

  if (transactionID && !(transactionID instanceof Promise)) {
    if (leaveParticipants(transactionID) > 0) return
  }

  try {
    await payload.db.commitTransaction(transactionID)
  } catch (error: unknown) {
    if (transactionID && !(transactionID instanceof Promise)) {
      forgetParticipants(transactionID)
      await payload.db.rollbackTransaction(transactionID)
    }
    delete req.transactionID
    throw error
  }
  delete req.transactionID
}
