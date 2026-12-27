/**
 * @jest-environment node
 */
import type { Config, Plugin } from 'mzinga/config'

import { exportCollectionsPlugin } from './plugin'

jest.mock('./components/ExportListButtons', () => ({ ExportListButtons: () => null }))

describe('exportCollectionsPlugin', () => {
  let plugin: Plugin
  beforeEach(() => {
    plugin = exportCollectionsPlugin()
  })

  it('accepts an empty config', async () => {
    await expect(Promise.resolve(plugin({} as Config))).resolves.toBeDefined()
  })

  it('adds only the export endpoint', async () => {
    const config = await plugin({
      collections: [
        { slug: 'stories', fields: [] },
        { slug: 'users', fields: [] },
      ],
    } as Config)
    for (const collection of config.collections) {
      expect((collection.endpoints || []).map((e) => e.path)).toEqual(['/export'])
    }
  })

  it('skips disabled collections', async () => {
    const config = await exportCollectionsPlugin({ disabledCollections: ['users'] })({
      collections: [
        { slug: 'stories', fields: [] },
        { slug: 'users', fields: [] },
      ],
    } as Config)
    expect(config.collections.find((c) => c.slug === 'users').endpoints).toBeUndefined()
  })

  it('places the buttons where configured', async () => {
    const config = await exportCollectionsPlugin({ componentPlacement: 'AfterList' })({
      collections: [{ slug: 'stories', fields: [] }],
    } as Config)
    expect(config.collections[0].admin.components.AfterList).toHaveLength(1)
  })

  it('adds the export to a collection through the per-collection hook', () => {
    expect(typeof plugin.collection).toBe('function')
    const collection = plugin.collection({ slug: 'books', fields: [] }, {} as Config)
    expect(collection.endpoints.map((e) => e.path)).toEqual(['/export'])
    expect(collection.admin.components.BeforeListTable).toHaveLength(1)
  })

  it('adds the endpoint once when the hook runs after the plugin, as core does', async () => {
    const config = await plugin({ collections: [{ slug: 'stories', fields: [] }] } as Config)
    const collection = plugin.collection(config.collections[0], config)
    expect(collection.endpoints.map((e) => e.path)).toEqual(['/export'])
  })

  it('skips disabled collections in the hook', () => {
    const hook = exportCollectionsPlugin({ disabledCollections: ['books'] }).collection
    expect(hook({ slug: 'books', fields: [] }, {} as Config).endpoints).toBeUndefined()
  })

  it('keeps the components a collection already has there', () => {
    const Own = () => null
    const config = exportCollectionsPlugin()({
      collections: [
        { slug: 'posts', admin: { components: { BeforeListTable: [Own] } }, fields: [] },
      ],
    } as any) as any
    const { BeforeListTable } = config.collections[0].admin.components
    expect(BeforeListTable).toHaveLength(2)
    expect(BeforeListTable[0]).toBe(Own)
  })
})
