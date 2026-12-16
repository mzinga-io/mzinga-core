import type { CollectionPermission, GlobalPermission } from '../../../auth'
import type { MzingaRequest } from '../../../express/types'

import isolateObjectProperty from '../../../utilities/isolateObjectProperty'
import { docAccess } from '../../operations/docAccess'

export type Resolver = (
  _: unknown,
  args: {
    id: number | string
  },
  context: {
    req: MzingaRequest
    res: Response
  },
) => Promise<CollectionPermission | GlobalPermission>

export function docAccessResolver(): Resolver {
  async function resolver(_, args, context) {
    return docAccess({
      id: args.id,
      req: isolateObjectProperty<MzingaRequest>(context.req, 'transactionID'),
    })
  }

  return resolver
}
