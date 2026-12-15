import type { Payload } from '../../packages/mzinga/src'

export async function resetDB(_payload: Payload, collectionSlugs: string[]) {
  await _payload.db.collections[collectionSlugs[0]].db.dropDatabase()
}
