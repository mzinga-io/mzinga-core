import type { Response } from 'express'

import type { MzingaRequest, RequestContext } from '../../../express/types'
import type { TypedCollections } from '../../../index'
import type { Payload } from '../../../mzinga'
import type { Result } from '../login'

import { APIError } from '../../../errors'
import { createLocalReq } from '../../../utilities/createLocalReq'
import login from '../login'

export type Options<TSlug extends keyof TypedCollections> = {
  collection: TSlug
  context?: RequestContext
  data: {
    email: string
    password: string
  }
  depth?: number
  fallbackLocale?: string
  locale?: string
  overrideAccess?: boolean
  req?: MzingaRequest
  res?: Response
  showHiddenFields?: boolean
}

async function localLogin<TSlug extends keyof TypedCollections>(
  payload: Payload,
  options: Options<TSlug>,
): Promise<{ user: TypedCollections[TSlug] } & Result> {
  const {
    collection: collectionSlug,
    data,
    depth,
    overrideAccess = true,
    res,
    showHiddenFields,
  } = options

  const collection = payload.collections[collectionSlug]

  if (!collection) {
    throw new APIError(
      `The collection with slug ${String(collectionSlug)} can't be found. Login Operation.`,
    )
  }

  const req = createLocalReq(options, payload)

  const args = {
    collection,
    data,
    depth,
    overrideAccess,
    req,
    res,
    showHiddenFields,
  }

  return login<TSlug>(args)
}

export default localLogin
