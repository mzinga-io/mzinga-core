import type { MzingaRequest } from '../../express/types'
import type { AllOperations } from '../../types'
import type { TransactionToken } from '../../utilities/initTransaction'
import type { Permissions } from '../types'

import { commitTransaction } from '../../utilities/commitTransaction'
import { getEntityPolicies } from '../../utilities/getEntityPolicies'
import { joinTransaction } from '../../utilities/initTransaction'
import { killTransaction } from '../../utilities/killTransaction'

const allOperations: AllOperations[] = ['create', 'read', 'update', 'delete']

type Arguments = {
  req: MzingaRequest
}

async function accessOperation(args: Arguments): Promise<Permissions> {
  const {
    req,
    req: {
      payload: { config },
      user,
    },
  } = args

  const results = {} as Permissions

  const isLoggedIn = !!user
  const userCollectionConfig =
    user && user.collection
      ? config.collections.find((collection) => collection.slug === user.collection)
      : null

  if (userCollectionConfig) {
    results.canAccessAdmin = userCollectionConfig.access.admin
      ? await userCollectionConfig.access.admin(args)
      : isLoggedIn
  } else {
    results.canAccessAdmin = false
  }

  let shouldCommit: TransactionToken | false = false
  try {
    shouldCommit = await joinTransaction(req)
    await Promise.all(
      config.collections.map(async (collection) => {
        const collectionOperations = [...allOperations]

        if (
          collection.auth &&
          typeof collection.auth.maxLoginAttempts !== 'undefined' &&
          collection.auth.maxLoginAttempts !== 0
        ) {
          collectionOperations.push('unlock')
        }

        if (collection.versions) {
          collectionOperations.push('readVersions')
        }

        const collectionPolicy = await getEntityPolicies({
          entity: collection,
          operations: collectionOperations,
          req,
          type: 'collection',
        })
        results.collections = {
          ...results.collections,
          [collection.slug]: collectionPolicy,
        }
      }),
    )

    await Promise.all(
      config.globals.map(async (global) => {
        const globalOperations: AllOperations[] = ['read', 'update']

        if (global.versions) {
          globalOperations.push('readVersions')
        }

        const globalPolicy = await getEntityPolicies({
          entity: global,
          operations: globalOperations,
          req,
          type: 'global',
        })
        results.globals = {
          ...results.globals,
          [global.slug]: globalPolicy,
        }
      }),
    )

    return results
  } catch (e: unknown) {
    await killTransaction(req, shouldCommit, e)
    throw e
  } finally {
    if (shouldCommit) await commitTransaction(req, shouldCommit)
  }
}

export default accessOperation
