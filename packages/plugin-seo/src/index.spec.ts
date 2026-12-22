import type { CollectionConfig, Config } from 'mzinga/config'

import seo from '.'

const config = { collections: [] } as unknown as Config
const pages: CollectionConfig = { slug: 'pages', fields: [{ name: 'title', type: 'text' }] }

const fieldNames = (collection: CollectionConfig) =>
  collection.fields.map((field) => ('name' in field ? field.name : field.type))

describe('seo plugin per-collection hook', () => {
  it('adds the meta group to a listed collection registered at runtime', () => {
    const plugin = seo({ collections: ['pages'] })
    expect(fieldNames(plugin.collection(pages, config))).toEqual(['title', 'meta'])
  })

  it('leaves collections that are not listed unchanged', () => {
    const plugin = seo({ collections: ['posts'] })
    expect(plugin.collection(pages, config)).toBe(pages)
  })

  it('is idempotent, in both layouts', () => {
    for (const tabbedUI of [false, true]) {
      const plugin = seo({ collections: ['pages'], tabbedUI })
      const once = plugin.collection(pages, config)
      expect(plugin.collection(once, config)).toBe(once)
    }
  })

  it('applies the same change through the plugin function and the hook', () => {
    const plugin = seo({ collections: ['pages'] })
    const built = plugin({ ...config, collections: [pages] }) as Config
    expect(built.collections[0]).toEqual(plugin.collection(pages, config))
  })
})
