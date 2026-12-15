import type { Config, Plugin } from 'mzinga/config'

import type { ExportCollectionsPluginConfig } from './types'

import { ExportListButtons } from './components/ExportListButtons'
import { createExportHandler } from './exportHandler'

export const EXPORT_ENDPOINT_PATH = '/export'

/**
 * Adds CSV and JSON export buttons to the list view of every collection and a
 * `GET /api/<collection>/export` endpoint that applies the collection's access
 * control.
 */
export const exportCollectionsPlugin =
  (pluginConfig: ExportCollectionsPluginConfig = {}): Plugin =>
  (incomingConfig: Config): Config => {
    const disabledCollections = pluginConfig.disabledCollections || []
    const componentPlacement = pluginConfig.componentPlacement || 'BeforeListTable'
    const handler = createExportHandler(pluginConfig)

    return {
      ...incomingConfig,
      collections: (incomingConfig.collections || []).map((collection) => {
        if (disabledCollections.includes(collection.slug)) {
          return collection
        }
        return {
          ...collection,
          admin: {
            ...collection.admin,
            components: {
              ...collection.admin?.components,
              [componentPlacement]: [ExportListButtons],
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
      }),
    }
  }
