import type { Plugin } from '../../packages/mzinga/src/config/types'

import { buildConfigWithDefaults } from '../buildConfigWithDefaults'

export const postsSlug = 'posts'

/** Adds a `pluginTag` field to every collection through the per-collection hook (LR2). */
export const tagPlugin: Plugin = Object.assign((config) => config, {
  collection: (collection) => ({
    ...collection,
    fields: [
      ...(collection.fields || []),
      { name: 'pluginTag', type: 'text', defaultValue: 'tagged' },
    ],
  }),
})

/** A plugin without the hook: skipped for live collections, with a warning. */
const plainPlugin: Plugin = (config) => config

export default buildConfigWithDefaults({
  collections: [
    {
      slug: postsSlug,
      access: { read: () => true, create: () => true, update: () => true },
      fields: [{ name: 'title', type: 'text' }],
    },
  ],
  plugins: [tagPlugin, plainPlugin],
})
