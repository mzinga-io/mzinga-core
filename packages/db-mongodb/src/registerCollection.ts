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
 * Builds the models of a collection registered at runtime, replacing the
 * previous ones on update. Indexes are built by mongoose when `autoIndex` is on.
 */
export async function registerCollection(
  this: MongooseAdapter,
  collection: SanitizedCollectionConfig,
): Promise<void> {
  deleteModels(this, collection.slug)
  buildCollectionModels(this, collection)
  await this.collections[collection.slug].init()
  if (collection.versions) await this.versions[collection.slug].init()
}

/** Removes the models of a collection registered at runtime; documents are kept. */
export async function unregisterCollection(this: MongooseAdapter, slug: string): Promise<void> {
  deleteModels(this, slug)
}
