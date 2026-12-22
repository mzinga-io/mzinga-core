/* eslint-disable @typescript-eslint/no-var-requires */
import type { ConnectOptions } from 'mongoose'
import type { Connect } from 'mzinga/database'

import mongoose from 'mongoose'
import { readEnv } from 'mzinga/dist/utilities/env'
import os from 'os'

import type { MongooseAdapter } from '.'

import { supportsTransactions } from './supportsTransactions'

const REMOVED_DRIVER_OPTIONS = [
  'keepAlive',
  'keepAliveInitialDelay',
  'useCreateIndex',
  'useFindAndModify',
  'useNewUrlParser',
  'useUnifiedTopology',
]

// MongoDB driver 7 loads `os` with a dynamic `import()`, which fails inside vm
// sandboxes such as Jest's: the driver then sends empty client metadata and the
// server refuses the handshake ("Missing required sub-document 'driver'").
// Hand it the module directly.
const runtimeAdapters = { os }

export const connect: Connect = async function connect(this: MongooseAdapter, payload) {
  if (this.url === false) {
    return
  }

  if (!payload.local && typeof this.url !== 'string') {
    throw new Error('Error: missing MongoDB connection URL.')
  }

  let urlToConnect = this.url

  let successfulConnectionMessage = 'Connected to MongoDB server successfully!'

  // `useFacet` is an adapter option, not a driver one: MongoDB driver 7 rejects
  // options it doesn't know.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { useFacet, ...connectOptions } = this.connectOptions || {}
  const connectionOptions: ConnectOptions = {
    autoIndex: true,
    runtimeAdapters,
    ...connectOptions,
  }

  // These had no effect since driver 4 / mongoose 6 and driver 7 rejects them
  // ("option ... is not supported"). Drop them so old configs still start.
  for (const option of REMOVED_DRIVER_OPTIONS) {
    if (option in connectionOptions) {
      this.payload.logger.warn(
        `MongoDB connect option "${option}" is no longer supported by the driver and was ignored.`,
      )
      delete connectionOptions[option]
    }
  }

  if (process.env.NODE_ENV === 'test') {
    const testMongoURL = readEnv('TEST_MONGO_URL', this.payload.logger)
    if (testMongoURL) {
      urlToConnect = testMongoURL
      // One database per test worker: parallel suites drop their database at startup.
      const worker = process.env.JEST_WORKER_ID || process.env.TEST_WORKER_INDEX
      if (worker) connectionOptions.dbName = `mzingatest_${worker}`
    } else {
      connectionOptions.dbName = 'mzingamemory'
      connectionOptions.connectTimeoutMS = 1000
      const { MongoMemoryReplSet } = require('mongodb-memory-server')

      // A single member: transactions work and there is no primary election
      // to wait for (three members failed writes with "not primary").
      this.mongoMemoryServer = await MongoMemoryReplSet.create({
        binary: {
          version: readEnv('TEST_MONGO_VERSION', this.payload.logger) || '6.0.14',
        },
        replSet: {
          count: 1,
          dbName: 'mzingamemory',
          storageEngine: 'wiredTiger',
        },
      })

      urlToConnect = this.mongoMemoryServer.getUri()
      successfulConnectionMessage = 'Connected to in-memory MongoDB server successfully!'
    }
  }

  try {
    const dropDatabase = readEnv('DROP_DATABASE', this.payload.logger) === 'true'
    if (dropDatabase) {
      // Drop before mongoose connects: it then builds collections and indexes
      // on an empty database instead of racing the drop.
      this.payload.logger.info('---- DROPPING DATABASE ----')
      const client = await mongoose.mongo.MongoClient.connect(urlToConnect, { runtimeAdapters })
      await client.db(connectionOptions.dbName).dropDatabase()
      await client.close()
      this.payload.logger.info('---- DROPPED DATABASE ----')
    }

    this.connection = (await mongoose.connect(urlToConnect, connectionOptions)).connection

    if (dropDatabase) {
      // Wait for those builds: a transaction writing to a collection that is
      // still being created fails with "catalog changes".
      await Promise.all(
        Object.values(this.connection.models).map((model) =>
          model.init().catch((err) => {
            this.payload.logger.warn(`Index build for ${model.modelName} failed: ${err.message}`)
          }),
        ),
      )
    }

    const client = this.connection.getClient()

    // Transactions need a replica set or a sharded cluster: ask the server, because a
    // connection string can reach a replica set without naming it (`replicaSet=`).
    if (
      this.beginTransaction &&
      !(await supportsTransactions(this.connection.db.admin(), Boolean(client.options.replicaSet)))
    ) {
      this.transactionOptions = false
      this.beginTransaction = undefined
    }

    this.payload.logger.info(successfulConnectionMessage)
  } catch (err) {
    this.payload.logger.error({ err }, `Error: cannot connect to MongoDB. Details: ${err.message}`)
    process.exit(1)
  }
}
