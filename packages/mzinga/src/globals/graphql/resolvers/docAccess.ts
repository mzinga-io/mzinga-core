import type { CollectionPermission, GlobalPermission } from '../../../auth'
import type { MzingaRequest } from '../../../express/types'
import type { SanitizedGlobalConfig } from '../../config/types'

import isolateObjectProperty from '../../../utilities/isolateObjectProperty'
import { docAccess } from '../../operations/docAccess'

export type Resolver = (
  _: unknown,
  context: {
    req: MzingaRequest
    res: Response
  },
) => Promise<CollectionPermission | GlobalPermission>

export function docAccessResolver(global: SanitizedGlobalConfig): Resolver {
  async function resolver(_, context) {
    return docAccess({
      globalConfig: global,
      req: isolateObjectProperty<MzingaRequest>(context.req, 'transactionID'),
    })
  }

  return resolver
}
