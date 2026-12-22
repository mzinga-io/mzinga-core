import type { MzingaRequest } from '../../../express/types'

import isolateObjectProperty from '../../../utilities/isolateObjectProperty'
import init from '../../operations/init'

function initResolver(collection: string) {
  async function resolver(_, args, context) {
    const options = {
      collection,
      req: isolateObjectProperty<MzingaRequest>(context.req, 'transactionID'),
    }

    return init(options)
  }

  return resolver
}

export default initResolver
