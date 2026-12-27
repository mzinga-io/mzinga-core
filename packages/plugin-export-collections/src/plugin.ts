import type { CollectionPluginHook, Config, Plugin } from 'mzinga/config'
import type { CollectionConfig } from 'mzinga/types'

import type { ExportCollectionsPluginConfig } from './types'

import { ExportListButtons } from './components/ExportListButtons'
import { createExportHandler } from './exportHandler'

export const EXPORT_ENDPOINT_PATH = '/export'

const hasExportEndpoint = (collection: CollectionConfig): boolean =>
  (collection.endpoints || []).some(
    (endpoint) => endpoint.path === EXPORT_ENDPOINT_PATH && endpoint.method === 'get',
  )

/**
 * Adds CSV and JSON export buttons to the list view of every collection and a
 * `GET /api/<collection>/export` endpoint that applies the collection's access
 * control. Collections registered at runtime get them too, through the
 * per-collection hook.
 */
export const exportCollectionsPlugin = (
  pluginConfig: ExportCollectionsPluginConfig = {},
): Plugin => {
  const disabledCollections = pluginConfig.disabledCollections || []
  const componentPlacement = pluginConfig.componentPlacement || 'BeforeListTable'
  const handler = createExportHandler(pluginConfig)

  // Idempotent: core runs it after the plugin function as well.
  const addExport: CollectionPluginHook = (collection) => {
    if (disabledCollections.includes(collection.slug) || hasExportEndpoint(collection)) {
      return collection
    }
    return {
      ...collection,
      admin: {
        ...collection.admin,
        components: {
          ...collection.admin?.components,
          [componentPlacement]: [
            ...(collection.admin?.components?.[componentPlacement] || []),
            ExportListButtons,
          ],
        },
      },
      endpoints: (collection.endpoints || []).concat([
        {
          handler,
          method: 'get',
          path: EXPORT_ENDPOINT_PATH,
        },
      ]),
    }
  }

  const plugin: Plugin = (incomingConfig: Config): Config => ({
    ...incomingConfig,
    collections: (incomingConfig.collections || []).map((collection) =>
      addExport(collection, incomingConfig),
    ),
  })
  plugin.collection = addExport
  return plugin
}
