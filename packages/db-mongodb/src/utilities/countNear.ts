import type { CollationOptions } from 'mongodb'

import type { CollectionModel } from '../types'

/**
 * Counts the documents matching a query that uses `near` ($near / $nearSphere).
 *
 * `countDocuments` runs a `$match` aggregation, which rejects $near. mongoose-paginate-v2
 * used to count such queries with `Model.count()` (`forceCountFn`), removed in mongoose 8,
 * and now falls back to `countDocuments`. The driver's `count` runs the `count` command,
 * which accepts $near. Like before, it runs outside the transaction: the `count` command
 * isn't allowed in one.
 */
export const countNear = (
  Model: CollectionModel,
  query: Record<string, unknown>,
  collation?: CollationOptions,
): Promise<number> => {
  const filter = Model.find(query).cast(Model)
  return Model.collection.count(filter, collation ? { collation } : {})
}
