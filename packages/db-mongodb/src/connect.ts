/* eslint-disable @typescript-eslint/no-var-requires */
import type { ConnectOptions } from 'mongoose'
import type { Connect } from 'mzinga/database'

import mongoose from 'mongoose'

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
    this.connection = (await mongoose.connect(urlToConnect, connectionOptions)).connection

    const client = this.connection.getClient()

    if (!client.options.replicaSet) {
      this.transactionOptions = false
      this.beginTransaction = undefined
    }

    if (process.env.PAYLOAD_DROP_DATABASE === 'true') {
      this.payload.logger.info('---- DROPPING DATABASE ----')
      await mongoose.connection.dropDatabase()
      this.payload.logger.info('---- DROPPED DATABASE ----')
    }
    this.payload.logger.info(successfulConnectionMessage)
  } catch (err) {
    this.payload.logger.error(`Error: cannot connect to MongoDB. Details: ${err.message}`, err)
    process.exit(1)
  }
}
