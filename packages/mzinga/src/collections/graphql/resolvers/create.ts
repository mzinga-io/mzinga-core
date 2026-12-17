/* eslint-disable no-param-reassign */
import type { Response } from 'express'
import type { MarkOptional } from 'ts-essentials'

import type { GeneratedTypes } from '../../..'
import type { MzingaRequest } from '../../../express/types'
import type { Collection } from '../../config/types'

import { ensureRequestQuery } from '../../../express/middleware/addParsedQuery'
import isolateObjectProperty from '../../../utilities/isolateObjectProperty'
import create from '../../operations/create'

export type Resolver<TSlug extends keyof GeneratedTypes['collections']> = (
  _: unknown,
  args: {
    data: MarkOptional<
      GeneratedTypes['collections'][TSlug],
      'createdAt' | 'id' | 'sizes' | 'updatedAt'
    >
    draft: boolean
    locale?: string
  },
  context: {
    req: MzingaRequest
    res: Response
  },
) => Promise<GeneratedTypes['collections'][TSlug]>

export default function createResolver<TSlug extends keyof GeneratedTypes['collections']>(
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
