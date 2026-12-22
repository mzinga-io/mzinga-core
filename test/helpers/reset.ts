import type { Payload } from '../../packages/mzinga/src'

/**
 * Drops the test database and creates the collections again, so the seeds'
 * parallel transactions don't race to create them ("already in use").
 */
export async function resetDB(_payload: Payload, collectionSlugs: string[]) {
  const { db } = _payload.db.collections[collectionSlugs[0]]
  await db.dropDatabase()
  await Promise.all(
    Object.values(db.models).map(async (model) => {
      // Discriminators (globals) share their base model's collection.
      if (model.baseModelName) return
      await db.db.createCollection(model.collection.collectionName).catch((err) => {
        if (err?.code !== 48) throw err // 48: NamespaceExists
      })
    }),
  )
}
