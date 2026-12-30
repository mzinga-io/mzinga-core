import type { Payload } from '../../..'
import type { SanitizedCollectionConfig, TypeWithID } from '../../../collections/config/types'
import type { MzingaRequest } from '../../../express/types'

type Args = {
  collection: SanitizedCollectionConfig
  doc: Record<string, unknown> & TypeWithID
  payload: Payload
  req: MzingaRequest
}

/** One write without hooks, like the counting itself: see `incrementLoginAttempts`. */
export const resetLoginAttempts = async ({
  collection,
  doc,
  payload,
  req,
}: Args): Promise<void> => {
  // Also without a lock: failed attempts before a successful login must not count towards the next one
  if (typeof doc.lockUntil !== 'string' && !(Number(doc.loginAttempts) > 0)) return
  await payload.db.updateOne({
    id: doc.id,
    collection: collection.slug,
    data: {
      lockUntil: null,
      loginAttempts: 0,
    },
    req,
  })
}
