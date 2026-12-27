import type { Response } from 'express'

import type { Collection } from '../../collections/config/types'
import type { MzingaRequest } from '../../express/types'

import { APIError } from '../../errors'
import httpStatus from '../../utilities/httpStatus'
import { runAuthEventHooks } from '../runAuthEventHooks'

export type Arguments = {
  collection: Collection
  req: MzingaRequest
  res: Response
}

async function logout(incomingArgs: Arguments): Promise<string> {
  let args = incomingArgs
  const {
    collection,
    collection: { config: collectionConfig },
    req,
    req: {
      payload: { config },
      user,
    },
    res,
  } = incomingArgs

  if (!user) throw new APIError('No User', httpStatus.BAD_REQUEST)
  if (user.collection !== collectionConfig.slug)
    throw new APIError('Incorrect collection', httpStatus.FORBIDDEN)

  const cookieOptions = {
    domain: undefined,
    httpOnly: true,
    path: '/',
    sameSite: collectionConfig.auth.cookies.sameSite,
    secure: collectionConfig.auth.cookies.secure,
  }

  if (collectionConfig.auth.cookies.domain)
    cookieOptions.domain = collectionConfig.auth.cookies.domain

  await collection.config.hooks.afterLogout.reduce(async (priorHook, hook) => {
    await priorHook

    args =
      (await hook({
        collection: args.collection?.config,
        context: req.context,
        req,
        res,
      })) || args
  }, Promise.resolve())

  await runAuthEventHooks({ collection: collectionConfig, event: 'logout', req, user })

  res.clearCookie(`${config.cookiePrefix}-token`, cookieOptions)

  return req.t('authentication:loggedOutSuccessfully')
}

export default logout
