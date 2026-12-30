import type { Payload } from '../../..'
import type { SanitizedCollectionConfig, TypeWithID } from '../../../collections/config/types'
import type { MzingaRequest } from '../../../express/types'

type Args = {
  collection: SanitizedCollectionConfig
  doc: Record<string, unknown> & TypeWithID
  payload: Payload
  req: MzingaRequest
}

/**
 * Adds one in the database, not to the number that was read before: that one can be out of date.
 */
export const incrementLoginAttempts = async ({
  collection,
  doc,
  payload,
  req,
}: Args): Promise<void> => {
  const {
    auth: { lockTime, maxLoginAttempts },
  } = collection
  const { slug } = collection

  const isLockOver =
    typeof doc.lockUntil === 'string' && new Date(doc.lockUntil).getTime() < Date.now()

  // Expired lock, restart the count. Only the first login after it finds the old lock.
  if (isLockOver) {
    try {
      await payload.db.updateOne({
        collection: slug,
        data: { lockUntil: null, loginAttempts: 0 },
        req,
        where: {
          and: [{ id: { equals: doc.id } }, { lockUntil: { equals: doc.lockUntil } }],
        },
      })
    } catch (error: unknown) {
      // The adapter also fails when nothing matches: then another login was first, and that's fine
      const current = await payload.db.findOne<Record<string, unknown> & TypeWithID>({
        collection: slug,
        req,
        where: { id: { equals: doc.id } },
      })
      if (!current || current.lockUntil === doc.lockUntil) throw error
    }
  } else if (doc.loginAttempts === null) {
    await payload.db.updateOne({
      id: doc.id,
      collection: slug,
      data: { loginAttempts: 0 },
      req,
    })
  }

  const counted = await payload.db.updateOne({
    id: doc.id,
    collection: slug,
    data: { $inc: { loginAttempts: 1 } },
    req,
  })

  // Lock the account if at max attempts and not already locked
  if (Number(counted.loginAttempts) >= maxLoginAttempts && !counted.lockUntil) {
    await payload.db.updateOne({
      id: doc.id,
      collection: slug,
      data: { lockUntil: new Date(Date.now() + lockTime) },
      req,
    })
  }
}
