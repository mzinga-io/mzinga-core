import type { CollectionPermission } from '../../auth'
import type { MzingaRequest } from '../../express/types'
import type { AllOperations } from '../../types'
import type { TransactionToken } from '../../utilities/initTransaction'

import { commitTransaction } from '../../utilities/commitTransaction'
import { getEntityPolicies } from '../../utilities/getEntityPolicies'
import { initTransaction } from '../../utilities/initTransaction'
import { killTransaction } from '../../utilities/killTransaction'

const allOperations: AllOperations[] = ['create', 'read', 'update', 'delete']

type Arguments = {
  id: string
  req: MzingaRequest
}

export async function docAccess(args: Arguments): Promise<CollectionPermission> {
  const {
    id,
    req,
    req: {
      collection: { config },
    },
  } = args

  const collectionOperations = [...allOperations]

  if (
    config.auth &&
    typeof config.auth.maxLoginAttempts !== 'undefined' &&
    config.auth.maxLoginAttempts !== 0
  ) {
    collectionOperations.push('unlock')
  }

  if (config.versions) {
    collectionOperations.push('readVersions')
  }

  let shouldCommit: TransactionToken | false = false
  try {
    shouldCommit = await initTransaction(req)

    const result = await getEntityPolicies({
      id,
      entity: config,
      operations: collectionOperations,
      req,
      type: 'collection',
    })

    return result
  } catch (e: unknown) {
    await killTransaction(req, shouldCommit, e)
    throw e
  } finally {
    if (shouldCommit) await commitTransaction(req, shouldCommit)
  }
}
