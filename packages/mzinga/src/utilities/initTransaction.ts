import type { PayloadRequest } from '../express/types'

import { joinParticipants, startParticipants } from './transactionParticipants'

/**
 * Starts a new transaction using the db adapter with a random id and assigns it to
 * req.transactionID, or joins the transaction the request already has.
 * @returns true when the caller must call commitTransaction (or killTransaction) when it
 * finishes; the transaction is committed once every operation that joined it has finished.
 * False when there's no transaction to manage, or the request carries one begun outside
 * initTransaction (its owner commits it).
 */
export async function initTransaction(req: PayloadRequest): Promise<boolean> {
  const { payload, transactionID } = req
  if (transactionID instanceof Promise) {
    // wait for whoever else is already creating the transaction, then join it
    return joinParticipants(await transactionID)
  }

  if (transactionID) {
    return joinParticipants(transactionID)
  }
  if (typeof payload.db.beginTransaction === 'function') {
    // create a new transaction
    req.transactionID = payload.db.beginTransaction().then((transactionID) => {
      if (transactionID) {
        startParticipants(transactionID)
        req.transactionID = transactionID
      }

      return transactionID
    })
    if (!(await req.transactionID)) {
      delete req.transactionID
      return false
    }
    return true
  }
  return false
}
