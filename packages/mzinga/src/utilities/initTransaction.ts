import type { MzingaRequest } from '../express/types'
import type { TransactionToken } from './transactionParticipants'

import { joinParticipants, startParticipants } from './transactionParticipants'

export type { TransactionToken }

/**
 * Starts a new transaction using the db adapter with a random id and assigns it to
 * req.transactionID, or joins the transaction the request already has.
 * @returns a token when the caller must finish the transaction: pass it to
 * commitTransaction when the operation succeeds, or to killTransaction when it fails. The
 * transaction is committed once every operation that joined it has finished. False when
 * there's no transaction to manage, or the request carries one begun outside
 * initTransaction (its owner commits it). The token is truthy, so `if (shouldCommit)` works.
 * @throws TransactionRolledBackError when the request's transaction was already rolled back
 * by another operation that shares it.
 */
export async function initTransaction(req: MzingaRequest): Promise<TransactionToken | false> {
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
    let token: TransactionToken | false = false
    req.transactionID = payload.db.beginTransaction().then((transactionID) => {
      if (transactionID) {
        token = startParticipants(transactionID)
        req.transactionID = transactionID
      }

      return transactionID
    })
    if (!(await req.transactionID)) {
      delete req.transactionID
      return false
    }
    return token
  }
  return false
}
