/* eslint-disable no-param-reassign */
import type { Response } from 'express'

import type { TypedCollections } from '../../..'
import type { MzingaRequest } from '../../../express/types'
import type { Collection } from '../../config/types'

import { ensureRequestQuery } from '../../../express/middleware/addParsedQuery'
import isolateObjectProperty from '../../../utilities/isolateObjectProperty'
import updateByID from '../../operations/updateByID'

export type Resolver<TSlug extends keyof TypedCollections> = (
  _: unknown,
  args: {
    autosave: boolean
    data: TypedCollections[TSlug]
    draft: boolean
    id: number | string
    locale?: string
  },
  context: {
    req: MzingaRequest
    res: Response
  },
) => Promise<TypedCollections[TSlug]>

export default function updateResolver<TSlug extends keyof TypedCollections>(
  collection: Collection,
): Resolver<TSlug> {
  async function resolver(_, args, context) {
    let { req } = context
    const locale = req.locale
    const fallbackLocale = req.fallbackLocale
    req = isolateObjectProperty(req, 'locale')
    req = isolateObjectProperty(req, 'fallbackLocale')
    req.locale = args.locale || locale
    req.fallbackLocale = args.fallbackLocale || fallbackLocale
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
      id: args.id,
      autosave: args.autosave,
      collection,
      data: args.data,
      depth: 0,
      draft: args.draft,
      req: isolateObjectProperty<MzingaRequest>(req, 'transactionID'),
    }

    const result = await updateByID<TSlug>(options)

    return result
  }

  return resolver
}
