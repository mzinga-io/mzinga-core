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
})
