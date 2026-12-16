/* eslint-disable @typescript-eslint/no-var-requires */
import type { ConnectOptions } from 'mongoose'
import type { Connect } from 'mzinga/database'

import mongoose from 'mongoose'
import { readEnv } from 'mzinga/dist/utilities/env'

import type { MongooseAdapter } from '.'

export const connect: Connect = async function connect(this: MongooseAdapter, payload) {
  if (this.url === false) {
    return
  }

  if (!payload.local && typeof this.url !== 'string') {
    throw new Error('Error: missing MongoDB connection URL.')
  }

  let urlToConnect = this.url

  let successfulConnectionMessage = 'Connected to MongoDB server successfully!'

  const connectionOptions: { useFacet: undefined } & ConnectOptions = {
    autoIndex: true,
    ...this.connectOptions,
    useFacet: undefined,
  }

  if (process.env.NODE_ENV === 'test') {
    if (process.env.PAYLOAD_TEST_MONGO_URL) {
      urlToConnect = process.env.PAYLOAD_TEST_MONGO_URL
      // One database per test worker: parallel suites drop their database at startup.
      const worker = process.env.JEST_WORKER_ID || process.env.TEST_WORKER_INDEX
      if (worker) connectionOptions.dbName = `mzingatest_${worker}`
    } else {
      connectionOptions.dbName = 'payloadmemory'
      connectionOptions.connectTimeoutMS = 1000
      const { MongoMemoryReplSet } = require('mongodb-memory-server')

      // A single member: transactions work and there is no primary election
      // to wait for (three members failed writes with "not primary").
      this.mongoMemoryServer = await MongoMemoryReplSet.create({
        binary: {
          version: process.env.PAYLOAD_TEST_MONGO_VERSION || '6.0.14',
        },
        replSet: {
          count: 1,
          dbName: 'payloadmemory',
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
      const client = await mongoose.mongo.MongoClient.connect(urlToConnect)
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

    if (!client.options.replicaSet) {
      this.transactionOptions = false
      this.beginTransaction = undefined
    }

    this.payload.logger.info(successfulConnectionMessage)
  } catch (err) {
    this.payload.logger.error(`Error: cannot connect to MongoDB. Details: ${err.message}`, err)
    process.exit(1)
  }
}
