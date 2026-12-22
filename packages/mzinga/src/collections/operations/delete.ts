import type { TypedCollections } from '../..'
import type { AccessResult } from '../../config/types'
import type { MzingaRequest } from '../../express/types'
import type { Where } from '../../types'
import type { TransactionToken } from '../../utilities/initTransaction'
import type { BeforeOperationHook, Collection } from '../config/types'

import executeAccess from '../../auth/executeAccess'
import { combineQueries } from '../../database/combineQueries'
import { validateQueryPaths } from '../../database/queryValidation/validateQueryPaths'
import { APIError } from '../../errors'
import { afterRead } from '../../fields/hooks/afterRead'
import { deleteUserPreferences } from '../../preferences/deleteUserPreferences'
import { deleteAssociatedFiles } from '../../uploads/deleteAssociatedFiles'
import { commitTransaction } from '../../utilities/commitTransaction'
import httpStatus from '../../utilities/httpStatus'
import { initTransaction } from '../../utilities/initTransaction'
import { killTransaction } from '../../utilities/killTransaction'
import { deleteCollectionVersions } from '../../versions/deleteCollectionVersions'
import { buildAfterOperation } from './utils'

export type Arguments = {
  collection: Collection
  depth?: number
  overrideAccess?: boolean
  req: MzingaRequest
  showHiddenFields?: boolean
  where: Where
}

async function deleteOperation<TSlug extends keyof TypedCollections>(
  incomingArgs: Arguments,
): Promise<{
  docs: TypedCollections[TSlug][]
  errors: {
    id: TypedCollections[TSlug]['id']
    message: string
  }[]
}> {
  let args = incomingArgs

  let shouldCommit: TransactionToken | false = false
  try {
    shouldCommit = await initTransaction(args.req)
    // /////////////////////////////////////
    // beforeOperation - Collection
    // /////////////////////////////////////

    await args.collection.config.hooks.beforeOperation.reduce(
      async (priorHook: BeforeOperationHook | Promise<void>, hook: BeforeOperationHook) => {
        await priorHook

        args =
          (await hook({
            args,
            collection: args.collection.config,
            context: args.req.context,
            operation: 'delete',
            req: args.req,
          })) || args
      },
      Promise.resolve(),
    )

    const {
      collection: { config: collectionConfig },
      depth,
      overrideAccess,
      req: {
        fallbackLocale,
        locale,
        payload: { config },
        payload,
        t,
      },
      req,
      showHiddenFields,
      where,
    } = args

    if (!where) {
      throw new APIError("Missing 'where' query of documents to delete.", httpStatus.BAD_REQUEST)
    }

    // /////////////////////////////////////
    // Access
    // /////////////////////////////////////

    let accessResult: AccessResult

    if (!overrideAccess) {
      accessResult = await executeAccess({ req }, collectionConfig.access.delete)
    }

    await validateQueryPaths({
      collectionConfig,
      overrideAccess,
      req,
      where,
    })

    const fullWhere = combineQueries(where, accessResult)

    // /////////////////////////////////////
    // Retrieve documents
    // /////////////////////////////////////

    const dbArgs = {
      collection: collectionConfig.slug,
      locale,
      req,
      where: fullWhere,
    }
    let docs
    if (collectionConfig?.db?.find) {
      const result = await collectionConfig.db.find<TypedCollections[TSlug]>(dbArgs)
      docs = result.docs
    } else {
      const result = await payload.db.find<TypedCollections[TSlug]>(dbArgs)
      docs = result.docs
    }

    const errors = []
    // Documents removed from the database, also when a later hook failed
    const deletedIDs = []

    /* eslint-disable no-param-reassign */
    const promises = docs.map(async (doc) => {
      let result

      const { id } = doc

      try {
        // /////////////////////////////////////
        // beforeDelete - Collection
        // /////////////////////////////////////

        await collectionConfig.hooks.beforeDelete.reduce(async (priorHook, hook) => {
          await priorHook

          return hook({
            id,
            collection: collectionConfig,
            context: req.context,
            req,
          })
        }, Promise.resolve())

        await deleteAssociatedFiles({
          collectionConfig,
          config,
          doc,
          overrideDelete: true,
          t,
        })

        // /////////////////////////////////////
        // Delete versions
        // /////////////////////////////////////

        if (collectionConfig.versions) {
          await deleteCollectionVersions({
            id,
            slug: collectionConfig.slug,
            payload,
            req,
          })
        }

        // /////////////////////////////////////
        // Delete document
        // /////////////////////////////////////

        const deleteOneArgs = {
          collection: collectionConfig.slug,
          req,
          where: {
            id: {
              equals: id,
            },
          },
        }
        if (collectionConfig?.db?.deleteOne) {
          await collectionConfig.db.deleteOne(deleteOneArgs)
        } else {
          await payload.db.deleteOne(deleteOneArgs)
        }
        deletedIDs.push(id)

        // /////////////////////////////////////
        // afterRead - Fields
        // /////////////////////////////////////

        result = await afterRead({
          collection: collectionConfig,
          context: req.context,
          depth,
          doc: result || doc,
          draft: undefined,
          fallbackLocale,
          global: null,
          locale,
          overrideAccess,
          req,
          showHiddenFields,
        })

        // /////////////////////////////////////
        // afterRead - Collection
        // /////////////////////////////////////

        await collectionConfig.hooks.afterRead.reduce(async (priorHook, hook) => {
          await priorHook

          result =
            (await hook({
              collection: collectionConfig,
              context: req.context,
              doc: result || doc,
              req,
            })) || result
        }, Promise.resolve())

        // /////////////////////////////////////
        // afterDelete - Collection
        // /////////////////////////////////////

        await collectionConfig.hooks.afterDelete.reduce(async (priorHook, hook) => {
          await priorHook

          result =
            (await hook({
              id,
              collection: collectionConfig,
              context: req.context,
              doc: result,
              req,
            })) || result
        }, Promise.resolve())

        // /////////////////////////////////////
        // 8. Return results
        // /////////////////////////////////////

        return result
      } catch (error) {
        errors.push({
          id: doc.id,
          message: error.message,
        })
      }
      return null
    })

    const awaitedDocs = await Promise.all(promises)

    // /////////////////////////////////////
    // Delete Preferences
    // /////////////////////////////////////

    await deleteUserPreferences({
      collectionConfig,
      ids: deletedIDs,
      payload,
      req,
    })

    let result = {
      docs: awaitedDocs.filter(Boolean),
      errors,
    }

    // /////////////////////////////////////
    // afterOperation - Collection
    // /////////////////////////////////////

    result = await buildAfterOperation<TypedCollections[TSlug]>({
      args,
      collection: collectionConfig,
      operation: 'delete',
      result,
    })

    return result
  } catch (error: unknown) {
    await killTransaction(args.req, shouldCommit, error)
    throw error
  } finally {
    if (shouldCommit) await commitTransaction(args.req, shouldCommit)
  }
}

export default deleteOperation
