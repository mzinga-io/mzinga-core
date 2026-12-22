/* eslint-disable no-param-reassign */
import type { Response } from 'express'

import type { MzingaRequest } from '../../../express/types'
import type { Collection } from '../../config/types'

import isolateObjectProperty from '../../../utilities/isolateObjectProperty'
import restoreVersion from '../../operations/restoreVersion'

export type Resolver = (
  _: unknown,
  args: {
    id: number | string
  },
  context: {
    req: MzingaRequest
    res: Response
  },
) => Promise<Document>

export default function restoreVersionResolver(collection: Collection): Resolver {
  async function resolver(_, args, context) {
    const options = {
      id: args.id,
      collection,
      depth: 0,
      req: isolateObjectProperty<MzingaRequest>(context.req, 'transactionID'),
    }

    const result = await restoreVersion(options)
    return result
  }

  return resolver
}
