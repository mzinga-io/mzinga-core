import type { Collection } from '../../collections/config/types'
import type { MzingaRequest } from '../../express/types'
import type { TransactionToken } from '../../utilities/initTransaction'

import { APIError } from '../../errors'
import { commitTransaction } from '../../utilities/commitTransaction'
import httpStatus from '../../utilities/httpStatus'
import { initTransaction } from '../../utilities/initTransaction'
import { killTransaction } from '../../utilities/killTransaction'

export type Args = {
  collection: Collection
  req: MzingaRequest
  token: string
}

async function verifyEmail(args: Args): Promise<boolean> {
  const { collection, req, token } = args
  if (!Object.prototype.hasOwnProperty.call(args, 'token')) {
    throw new APIError('Missing required data.', httpStatus.BAD_REQUEST)
  }

  let shouldCommit: TransactionToken | false = false
  try {
    shouldCommit = await initTransaction(req)

    const user = await req.payload.db.findOne<any>({
      collection: collection.config.slug,
      req,
      where: {
        _verificationToken: { equals: token },
      },
    })

    if (!user) throw new APIError('Verification token is invalid.', httpStatus.BAD_REQUEST)
    if (user && user._verified === true)
      throw new APIError('This account has already been activated.', httpStatus.ACCEPTED)

    await req.payload.db.updateOne({
      id: user.id,
      collection: collection.config.slug,
      data: {
        ...user,
        _verificationToken: null,
        _verified: true,
      },
      req,
    })

    return true
  } catch (error: unknown) {
    await killTransaction(req, shouldCommit, error)
    throw error
  } finally {
    if (shouldCommit) await commitTransaction(req, shouldCommit)
  }
}

export default verifyEmail
