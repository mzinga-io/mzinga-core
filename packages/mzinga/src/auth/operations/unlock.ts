import type { Collection } from '../../collections/config/types'
import type { MzingaRequest } from '../../express/types'
import type { TransactionToken } from '../../utilities/initTransaction'

import { APIError } from '../../errors'
import { commitTransaction } from '../../utilities/commitTransaction'
import { initTransaction } from '../../utilities/initTransaction'
import { killTransaction } from '../../utilities/killTransaction'
import executeAccess from '../executeAccess'
import { runAuthEventHooks } from '../runAuthEventHooks'
import { resetLoginAttempts } from '../strategies/local/resetLoginAttempts'

export type Args = {
  collection: Collection
  data: {
    email: string
  }
  overrideAccess?: boolean
  req: MzingaRequest
}

async function unlock(args: Args): Promise<boolean> {
  if (!Object.prototype.hasOwnProperty.call(args.data, 'email')) {
    throw new APIError('Missing email.')
  }

  const {
    collection: { config: collectionConfig },
    overrideAccess,
    req: { locale, payload },
    req,
  } = args

  let shouldCommit: TransactionToken | false = false
  try {
    shouldCommit = await initTransaction(req)

    // /////////////////////////////////////
    // Access
    // /////////////////////////////////////

    if (!overrideAccess) {
      await executeAccess({ req }, collectionConfig.access.unlock)
    }

    const options = { ...args }

    const { data } = options

    // /////////////////////////////////////
    // Unlock
    // /////////////////////////////////////

    if (!data.email) {
      throw new APIError('Missing email.')
    }

    const user = await req.payload.db.findOne<any>({
      collection: collectionConfig.slug,
      locale,
      req,
      where: { email: { equals: data.email.toLowerCase() } },
    })

    let result

    if (user) {
      await resetLoginAttempts({
        collection: collectionConfig,
        doc: user,
        payload: req.payload,
        req,
      })
      await runAuthEventHooks({ collection: collectionConfig, event: 'accountUnlocked', req, user })
      result = true
    } else {
      result = null
    }

    return result
  } catch (error: unknown) {
    await killTransaction(req, shouldCommit, error)
    throw error
  } finally {
    if (shouldCommit) await commitTransaction(req, shouldCommit)
  }
}

export default unlock
