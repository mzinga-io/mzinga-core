import type { ClientSession } from 'mongoose'
import type { MzingaRequest } from 'mzinga/types'

import { assertTransactionNotRolledBack } from 'mzinga/database'

import type { MongooseAdapter } from './index'

/**
 * returns the session belonging to the transaction of the req.session if exists
 * @returns ClientSession
 * @throws TransactionRolledBackError when the request's transaction was rolled back by
 * another operation that shares it: without the session, the call would otherwise run
 * outside any transaction and its writes would be kept.
 */
export async function withSession(
  db: MongooseAdapter,
  req: MzingaRequest,
): Promise<{ session: ClientSession } | object> {
  if (!req) return {}

  let transactionID = req.transactionID

  if (transactionID instanceof Promise) {
    transactionID = await req.transactionID
  }

  if (transactionID === undefined || transactionID === null) return {}

  const session = db.sessions[transactionID]
  if (session) return { session }

  assertTransactionNotRolledBack(transactionID)
  return {}
}
