import type { TransactionOptions } from 'mongodb'
import type { BeginTransaction } from 'mzinga/database'

import { randomUUID as uuid } from 'crypto'
import { APIError } from 'mzinga/errors'

import type { MongooseAdapter } from '../index'

export const beginTransaction: BeginTransaction = async function beginTransaction(
  this: MongooseAdapter,
  options: TransactionOptions,
) {
  if (!this.connection) {
    throw new APIError('beginTransaction called while no connection to the database exists')
  }

  const client = this.connection.getClient()
  const id = uuid()

  if (!this.sessions[id]) {
    this.sessions[id] = client.startSession() as any
  }
  if (this.sessions[id].inTransaction()) {
    this.payload.logger.warn('beginTransaction called while transaction already exists')
  } else {
    this.sessions[id].startTransaction(options || (this.transactionOptions as TransactionOptions))
  }

  return id
}
