import type { TypeWithID } from './collections/config/types'
import type { InitOptions } from './config/types'
import type { BaseDatabaseAdapter } from './database/types'
import type { RequestContext } from './express/types'
import type { TypeWithID as GlobalTypeWithID } from './globals/config/types'
import type { Payload as LocalPayload } from './mzinga'

import { initHTTP } from './initHTTP'
import { BasePayload } from './mzinga'

export { getPayload } from './mzinga'

require('isomorphic-fetch')

export class Payload extends BasePayload<GeneratedTypes> {
  async init(options: InitOptions): Promise<LocalPayload> {
    const payload = await initHTTP(options)
    Object.assign(this, payload)

    if (!options.disableOnInit) {
      if (typeof options.onInit === 'function') await options.onInit(this)
      if (typeof this.config.onInit === 'function') await this.config.onInit(this)
    }

    return payload
  }
}

const payload = new Payload()

export default payload
module.exports = payload

type GeneratedTypes = {
  collections: {
    [slug: number | string | symbol]: Record<string, unknown> & TypeWithID
  }
  globals: {
    [slug: number | string | symbol]: GlobalTypeWithID & Record<string, unknown>
  }
}

/**
 * The database adapter type of `payload.db`. Adapter packages augment this interface
 * (`declare module 'mzinga' { interface DatabaseAdapter { ... } }`) to describe their own adapter.
 * It must stay an interface: TypeScript 5.9 rejects augmenting a type alias.
 */
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
interface DatabaseAdapter extends BaseDatabaseAdapter {}

export type { DatabaseAdapter, GeneratedTypes, RequestContext }
