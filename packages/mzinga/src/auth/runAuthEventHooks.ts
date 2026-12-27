import type {
  AuthEvent,
  AuthEventUser,
  SanitizedCollectionConfig,
} from '../collections/config/types'
import type { MzingaRequest } from '../express/types'

type Args = {
  collection: SanitizedCollectionConfig
  event: AuthEvent
  method?: string
  reason?: string
  req: MzingaRequest
  /** Any user document: hooks only get its id, email and collection. */
  user?: null | { email?: unknown; id?: number | string }
}

const userForHooks = (collection: string, user: Args['user']): AuthEventUser | null =>
  user?.id === undefined || user?.id === null
    ? null
    : {
        id: user.id,
        collection,
        ...(typeof user.email === 'string' ? { email: user.email } : {}),
      }

/**
 * Runs the `afterAuthEvent` hooks of an auth collection, one after the other.
 *
 * The user document is reduced to id, email and collection: operations pass it as read from
 * the database, with the password hash and the reset token in it.
 */
export async function runAuthEventHooks({
  collection,
  event,
  method = 'password',
  reason,
  req,
  user,
}: Args): Promise<void> {
  for (const hook of collection.hooks?.afterAuthEvent || []) {
    await hook({
      collection,
      context: req.context,
      event,
      method,
      ...(reason ? { reason } : {}),
      req,
      user: userForHooks(collection.slug, user),
    })
  }
}
