import type { PayloadRequest } from '../express/types'

import { forgetParticipants } from './transactionParticipants'

/**
 * Rollback the transaction from the req using the db adapter and removes it from the req.
 * Operations still sharing it fail on their next database call.
 */
export async function killTransaction(req: PayloadRequest): Promise<void> {
  const { payload, transactionID } = req
  if (transactionID && !(transactionID instanceof Promise)) {
    forgetParticipants(transactionID)
    await payload.db.rollbackTransaction(req.transactionID)
    delete req.transactionID
  }
}
