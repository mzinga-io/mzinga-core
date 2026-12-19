import type { GlobalPermission } from '../../auth'
import type { MzingaRequest } from '../../express/types'
import type { AllOperations } from '../../types'
import type { TransactionToken } from '../../utilities/initTransaction'
import type { SanitizedGlobalConfig } from '../config/types'

import { commitTransaction } from '../../utilities/commitTransaction'
import { getEntityPolicies } from '../../utilities/getEntityPolicies'
import { joinTransaction } from '../../utilities/initTransaction'
import { killTransaction } from '../../utilities/killTransaction'

type Arguments = {
  globalConfig: SanitizedGlobalConfig
  req: MzingaRequest
}

export async function docAccess(args: Arguments): Promise<GlobalPermission> {
  const { globalConfig, req } = args

  const globalOperations: AllOperations[] = ['read', 'update']

  if (globalConfig.versions) {
    globalOperations.push('readVersions')
  }

  let shouldCommit: TransactionToken | false = false
  try {
    shouldCommit = await joinTransaction(req)
    const result = await getEntityPolicies({
      entity: globalConfig,
      operations: globalOperations,
      req,
      type: 'global',
    })
    return result
  } catch (e: unknown) {
    await killTransaction(req, shouldCommit, e)
    throw e
  } finally {
    if (shouldCommit) await commitTransaction(req, shouldCommit)
  }
}
