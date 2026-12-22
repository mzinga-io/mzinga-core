import type { SanitizedCollectionConfig } from 'mzinga/types'

import mongoose from 'mongoose'

import type { MongooseAdapter } from '.'

import { buildCollectionModels } from './init'

const deleteModels = (adapter: MongooseAdapter, slug: string): void => {
  const names = [adapter.collections[slug]?.modelName, adapter.versions[slug]?.modelName]
  for (const name of names) {
    if (name && mongoose.modelNames().includes(name)) mongoose.deleteModel(name)
  }
  delete adapter.collections[slug]
  delete adapter.versions[slug]
}

/**
 * MongoDB codes for an index that exists with the same name or keys but other
 * options (for example a TTL added to `createdAt_1` by an operator).
 */
const EXISTING_INDEX_CONFLICTS = new Set([85, 86])

export const isExistingIndexConflict = (err: unknown): boolean =>
  EXISTING_INDEX_CONFLICTS.has((err as { code?: number })?.code) ||
  ['IndexKeySpecsConflict', 'IndexOptionsConflict'].includes(
    (err as { codeName?: string })?.codeName,
  )

/**
 * Builds the model's indexes. An index that already exists with other options
 * is kept as it is and reported, as at startup (where index builds don't stop
 * the collection); any other error is thrown.
 */
const initModel = async (adapter: MongooseAdapter, model: mongoose.Model<any>): Promise<void> => {
  try {
    await model.init()
  } catch (err) {
    if (!isExistingIndexConflict(err)) throw err
    adapter.payload?.logger?.warn(
      `Index build for ${model.modelName}: an index with the same name or keys and other options already exists; it is kept. ${(err as Error).message}`,
    )
  }
}

/**
 * Builds the models of a collection registered at runtime, replacing the
 * previous ones on update. Indexes are built by mongoose when `autoIndex` is on.
 */
export async function registerCollection(
  this: MongooseAdapter,
  collection: SanitizedCollectionConfig,
): Promise<void> {
  deleteModels(this, collection.slug)
  buildCollectionModels(this, collection)
  await initModel(this, this.collections[collection.slug])
  if (collection.versions) await initModel(this, this.versions[collection.slug])
}

/** Removes the models of a collection registered at runtime; documents are kept. */
export async function unregisterCollection(this: MongooseAdapter, slug: string): Promise<void> {
  deleteModels(this, slug)
}
