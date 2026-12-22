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

/**
 * For read operations: joins the transaction the request already has, so a read that runs
 * inside a write (a hook, a nested operation) sees the write's changes. Starts none
 * otherwise: the read runs outside any transaction and follows the connection's read
 * preference, so frontend reads can go to the secondaries while writes go to the primary.
 * @returns a token to pass to commitTransaction or killTransaction when it joined a
 * transaction, false otherwise.
 * @throws TransactionRolledBackError when the request's transaction was already rolled back
 * by another operation that shares it.
 */
export async function joinTransaction(req: MzingaRequest): Promise<TransactionToken | false> {
  const { transactionID } = req
  if (transactionID instanceof Promise) {
    const id = await transactionID
    return id ? joinParticipants(id) : false
  }
  if (transactionID) {
    return joinParticipants(transactionID)
  }
  return false
}
