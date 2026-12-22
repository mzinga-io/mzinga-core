import { randomUUID as uuid } from 'crypto'
import fs from 'fs'
// graphql-request 7 is an ES module with a CommonJS build; TypeScript 5.2 reports TS1479.
// @ts-ignore TS1479
import { GraphQLClient } from 'graphql-request'
import path from 'path'

import type { MongooseAdapter } from '../../packages/db-mongodb/src'
import type { TypeWithID } from '../../packages/mzinga/src/collections/config/types'
import type { MzingaRequest } from '../../packages/mzinga/src/express/types'
import type { CustomSchema } from './payload-types'

import payload from '../../packages/mzinga/src'
import { TransactionRolledBackError, ValidationError } from '../../packages/mzinga/src/errors'
import { migrate } from '../../packages/mzinga/src/bin/migrate'
import { commitTransaction } from '../../packages/mzinga/src/utilities/commitTransaction'
import { initTransaction } from '../../packages/mzinga/src/utilities/initTransaction'
import { devUser } from '../credentials'
import { initPayloadTest } from '../helpers/configHelpers'
import removeFiles from '../helpers/removeFiles'

describe('database', () => {
  let serverURL
  let client: GraphQLClient
  let token: string
  const collection = 'posts'
  const title = 'title'
  let user: TypeWithID & Record<string, unknown>

  beforeAll(async () => {
    const init = await initPayloadTest({ __dirname, init: { local: false } })
    serverURL = init.serverURL
    const url = `${serverURL}/api/graphql`
    client = new GraphQLClient(url)

    const loginResult = await payload.login({
      collection: 'users',
      data: {
        email: devUser.email,
        password: devUser.password,
      },
    })

    if (loginResult.token) token = loginResult.token
    user = loginResult.user
  })

  describe('migrations', () => {
    afterAll(() => {
      removeFiles(path.normalize(payload.db.migrationDir))
    })

    it('should run migrate:create', async () => {
      const args = {
        _: ['migrate:create', 'test'],
        forceAcceptWarning: true,
      }
      await migrate(args)

      // read files names in migrationsDir
      const migrationFile = path.normalize(fs.readdirSync(payload.db.migrationDir)[0])
      expect(migrationFile).toContain('_test')
    })

    it('should run migrate', async () => {
      const args = {
        _: ['migrate'],
      }
      await migrate(args)
      const { docs } = await payload.find({
        collection: 'payload-migrations',
      })
      const migration = docs[0]
      expect(migration.name).toContain('_test')
      expect(migration.batch).toStrictEqual(1)
    })

    it('should run migrate:status', async () => {
      let error
      const args = {
        _: ['migrate:status'],
      }
      try {
        await migrate(args)
      } catch (e) {
        error = e
      }
      expect(error).toBeUndefined()
    })

    it('should run migrate:fresh', async () => {
      const args = {
        _: ['migrate:fresh'],
        forceAcceptWarning: true,
      }
      await migrate(args)
      const { docs } = await payload.find({
        collection: 'payload-migrations',
      })
      const migration = docs[0]
      expect(migration.name).toContain('_test')
      expect(migration.batch).toStrictEqual(1)
    })

    // known issue: https://github.com/mzinga-io/mzinga-core/issues/4597
    it.skip('should run migrate:down', async () => {
      let error
      const args = {
        _: ['migrate:down'],
      }
      try {
        await migrate(args)
      } catch (e) {
        error = e
      }
      expect(error).toBeUndefined()
    })

    // known issue: https://github.com/mzinga-io/mzinga-core/issues/4597
    it.skip('should run migrate:refresh', async () => {
      let error
      const args = {
        _: ['migrate:refresh'],
      }
      try {
        await migrate(args)
      } catch (e) {
        error = e
      }
      expect(error).toBeUndefined()
    })
  })

  describe('schema', () => {
    it('should use custom dbNames', () => {
      expect(payload.db).toBeDefined()

      const db: MongooseAdapter = payload.db

      expect(db.collections['custom-schema'].modelName).toStrictEqual('customs')
      expect(db.versions['custom-schema'].modelName).toStrictEqual('_customs_versions')
      expect(db.versions.global.modelName).toStrictEqual('_customGlobal_versions')
    })
  })

  describe('transactions', () => {
    describe('local api', () => {
      it('should commit multiple operations in isolation', async () => {
        const req = {
          payload,
          user,
        } as MzingaRequest

        await initTransaction(req)

        const first = await payload.create({
          collection,
          data: {
            title,
          },
          req,
        })

        await expect(() =>
          payload.findByID({
            id: first.id,
            collection,
            // omitting req for isolation
          }),
        ).rejects.toThrow('The requested resource was not found.')

        const second = await payload.create({
          collection,
          data: {
            title,
          },
          req,
        })

        await commitTransaction(req)
        expect(req.transactionID).toBeUndefined()

        const firstResult = await payload.findByID({
          id: first.id,
          collection,
          req,
        })
        const secondResult = await payload.findByID({
          id: second.id,
          collection,
          req,
        })

        expect(firstResult.id).toStrictEqual(first.id)
        expect(secondResult.id).toStrictEqual(second.id)
      })

      it('should commit multiple operations async', async () => {
        const req = {
          payload,
          user,
        } as MzingaRequest

        let first
        let second

        const firstReq = payload
          .create({
            collection,
            data: {
              title,
            },
            req,
          })
          .then((res) => {
            first = res
          })

        const secondReq = payload
          .create({
            collection,
            data: {
              title,
            },
            req,
          })
          .then((res) => {
            second = res
          })

        await Promise.all([firstReq, secondReq])

        await commitTransaction(req)
        expect(req.transactionID).toBeUndefined()

        const firstResult = await payload.findByID({
          id: first.id,
          collection,
          req,
        })
        const secondResult = await payload.findByID({
          id: second.id,
          collection,
          req,
        })

        expect(firstResult.id).toStrictEqual(first.id)
        expect(secondResult.id).toStrictEqual(second.id)
      })

      it('should not start a transaction for a read', async () => {
        const req = { payload, user } as MzingaRequest
        const begin = jest.spyOn(payload.db, 'beginTransaction')
        try {
          await payload.find({ collection, req })
          await payload.count({ collection, req })
          await payload.findGlobal({ slug: 'global', req })
          // reads outside a write follow the connection's read preference (TX1)
          expect(begin).not.toHaveBeenCalled()
          expect(req.transactionID).toBeUndefined()
        } finally {
          begin.mockRestore()
        }
      })

      it('should read inside the transaction of a write', async () => {
        const req = { payload, user } as MzingaRequest
        await initTransaction(req)

        const created = await payload.create({ collection, data: { title }, req })
        // the read joins the request's transaction and sees the uncommitted document
        const found = await payload.findByID({ id: created.id, collection, req })
        expect(found.id).toStrictEqual(created.id)
        await expect(() => payload.findByID({ id: created.id, collection })).rejects.toThrow(
          'The requested resource was not found.',
        )

        await commitTransaction(req)
        expect(req.transactionID).toBeUndefined()
        expect((await payload.findByID({ id: created.id, collection })).id).toStrictEqual(
          created.id,
        )
      })

      it('should rollback operations on failure', async () => {
        const req = {
          payload,
          user,
        } as MzingaRequest

        await initTransaction(req)

        const first = await payload.create({
          collection,
          data: {
            title,
          },
          req,
        })

        try {
          await payload.create({
            collection,
            data: {
              throwAfterChange: true,
              title,
            },
            req,
          })
        } catch (error: unknown) {
          // catch error and carry on
        }

        // the request keeps the rolled-back transaction until every operation that shared it
        // has finished, so later operations on it don't run outside any transaction
        expect(req.transactionID).toBeTruthy()

        // the operation that began the transaction learns that it was rolled back
        await expect(commitTransaction(req)).rejects.toThrow(TransactionRolledBackError)
        expect(req.transactionID).toBeUndefined()

        await expect(() =>
          payload.findByID({
            id: first.id,
            collection,
            req,
          }),
        ).rejects.toThrow('The requested resource was not found.')
      })

      describe('when a nested operation fails and the hook that ran it catches the error', () => {
        it.each(['same', 'child', 'parallel'] as const)(
          'fails the parent create and saves nothing (%s request)',
          async (requestMode) => {
            const title = `nested-${requestMode}-${uuid()}`
            let error: unknown

            await payload
              .create({
                collection: 'nested-failures',
                data: { requestMode, title },
              })
              .catch((caught: unknown) => {
                error = caught
              })

            expect(error).toBeInstanceOf(TransactionRolledBackError)
            expect((error as TransactionRolledBackError).cause).toBeInstanceOf(ValidationError)

            const parents = await payload.find({
              collection: 'nested-failures',
              where: { title: { equals: title } },
            })
            expect(parents.totalDocs).toBe(0)

            const siblings = await payload.find({
              collection,
              where: { title: { equals: `${title}-sibling` } },
            })
            expect(siblings.totalDocs).toBe(0)
          },
        )

        it('fails the parent create in a transaction the caller manages', async () => {
          const title = `nested-manual-${uuid()}`
          const req = { payload, user } as MzingaRequest
          const transaction = await initTransaction(req)

          await expect(
            payload.create({
              collection: 'nested-failures',
              data: { requestMode: 'child', title },
              req,
            }),
          ).rejects.toThrow(TransactionRolledBackError)
          await expect(commitTransaction(req, transaction)).rejects.toThrow(
            TransactionRolledBackError,
          )

          const parents = await payload.find({
            collection: 'nested-failures',
            where: { title: { equals: title } },
          })
          expect(parents.totalDocs).toBe(0)
        })
      })
    })
  })

  describe('existing data', () => {
    let existingDataDoc: CustomSchema

    beforeAll(async () => {
      if (payload.db.name === 'mongoose') {
        const Model = payload.db.collections['custom-schema']

        const [doc] = await Model.create(
          [
            {
              text: 'hello',
              localizedText: {
                en: 'goodbye',
              },
              noFieldDefined: 'hi',
              isoDate: new Date('2024-07-24T12:00:00Z'),
              array: [
                {
                  id: uuid(),
                  noFieldDefined: 'hi',
                  isoDate: new Date('2024-07-24T12:00:00Z'),
                  text: 'hello',
                  localizedText: {
                    en: 'goodbye',
                  },
                },
              ],
              blocks: [
                {
                  id: uuid(),
                  blockType: 'block',
                  noFieldDefined: 'hi',
                  isoDate: new Date('2024-07-24T12:00:00Z'),
                  text: 'hello',
                  localizedText: {
                    en: 'goodbye',
                  },
                },
              ],
            },
          ],
          { lean: true },
        )

        const result = doc.toObject()
        result.id = result._id.toString()
        existingDataDoc = result
      }
    })

    it('should allow storage of existing data', async () => {
      expect(payload.db).toBeDefined()

      if (payload.db.name === 'mongoose') {
        expect(existingDataDoc.noFieldDefined).toStrictEqual('hi')
        expect(existingDataDoc.array[0].noFieldDefined).toStrictEqual('hi')
        expect(existingDataDoc.blocks[0].noFieldDefined).toStrictEqual('hi')

        const docWithExistingData = await payload.findByID({
          collection: 'custom-schema',
          id: existingDataDoc.id,
        })

        expect(docWithExistingData.noFieldDefined).toStrictEqual('hi')
        expect(docWithExistingData.array[0].noFieldDefined).toStrictEqual('hi')
        expect(docWithExistingData.blocks[0].noFieldDefined).toStrictEqual('hi')

        expect(docWithExistingData.isoDate instanceof Date).toBeTruthy()
        expect(docWithExistingData.array[0].isoDate instanceof Date).toBeTruthy()
        expect(docWithExistingData.blocks[0].isoDate instanceof Date).toBeTruthy()
      }
    })

    it('should maintain existing data while updating', async () => {
      expect(payload.db).toBeDefined()

      if (payload.db.name === 'mongoose') {
        const result = await payload.update({
          id: existingDataDoc.id,
          collection: 'custom-schema',
          data: {
            text: 'hola',
            localizedText: 'adios',
            array: [
              {
                id: existingDataDoc.array[0].id,
                text: 'hola',
                localizedText: 'adios',
              },
            ],
            blocks: [
              {
                blockType: 'block',
                id: existingDataDoc.blocks[0].id,
                text: 'hola',
                localizedText: 'adios',
              },
            ],
          },
        })

        expect(result.text).toStrictEqual('hola')
        expect(result.array[0].text).toStrictEqual('hola')
        expect(result.blocks[0].text).toStrictEqual('hola')
        expect(result.localizedText).toStrictEqual('adios')
        expect(result.array[0].localizedText).toStrictEqual('adios')
        expect(result.blocks[0].localizedText).toStrictEqual('adios')

        expect(result.noFieldDefined).toStrictEqual('hi')
        expect(result.array[0].noFieldDefined).toStrictEqual('hi')
        expect(result.blocks[0].noFieldDefined).toStrictEqual('hi')

        expect(result.isoDate instanceof Date).toBeTruthy()
        expect(result.array[0].isoDate instanceof Date).toBeTruthy()
        expect(result.blocks[0].isoDate instanceof Date).toBeTruthy()
      }
    })
  })
})
