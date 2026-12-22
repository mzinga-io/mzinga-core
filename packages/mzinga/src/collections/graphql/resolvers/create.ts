/* eslint-disable no-param-reassign */
import type { Response } from 'express'

import type { TypedCollections } from '../../..'
import type { MzingaRequest } from '../../../express/types'
import type { Collection } from '../../config/types'
import type { CreateData } from '../../operations/create'

import { ensureRequestQuery } from '../../../express/middleware/addParsedQuery'
import isolateObjectProperty from '../../../utilities/isolateObjectProperty'
import create from '../../operations/create'

export type Resolver<TSlug extends keyof TypedCollections> = (
  _: unknown,
  args: {
    data: CreateData<TypedCollections[TSlug]>
    draft: boolean
    locale?: string
  },
  context: {
    req: MzingaRequest
    res: Response
  },
) => Promise<TypedCollections[TSlug]>

export default function createResolver<TSlug extends keyof TypedCollections>(
  collection: Collection,
): Resolver<TSlug> {
  return async function resolver(_, args, context) {
    let { req } = context
    const locale = req.locale
    req = isolateObjectProperty(req, 'locale')
    req.locale = args.locale || locale
    ensureRequestQuery(req)

    const draft: boolean =
      (args.draft ?? req.query?.draft === 'false')
        ? false
        : req.query?.draft === 'true'
          ? true
          : undefined
    if (typeof draft === 'boolean') req.query.draft = String(draft)

    context.req = req

    const options = {
      collection,
      data: args.data,
      depth: 0,
      draft: args.draft,
      req: isolateObjectProperty<MzingaRequest>(req, 'transactionID'),
    }

    const result = await create(options)

    return result
  }
}
