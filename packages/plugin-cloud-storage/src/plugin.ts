import type { Config, Plugin } from 'mzinga/config'

import type { PluginOptions } from './types'

import { getSignedURLEndpoint, resolveSignedURLOptions } from './endpoints/signedURL'
import { getFields } from './fields/getFields'
import { getAfterDeleteHook } from './hooks/afterDelete'
import { getBeforeChangeHook } from './hooks/beforeChange'
import { extendWebpackConfig } from './webpack'

// This plugin extends all targeted collections by offloading uploaded files
// to cloud storage instead of solely storing files locally.

// It is based on an adapter approach, where adapters can be written for any cloud provider.
// Adapters are responsible for providing four actions that this plugin will use:
// 1. handleUpload, 2. handleDelete, 3. generateURL, 4. staticHandler
// Adapters can also provide generateSignedURL, which the optional signed-url endpoint uses.

// Optionally, the adapter can specify any Webpack config overrides if they are necessary.

const offloadUploads =
  (pluginOptions: PluginOptions) =>
  (incomingConfig: Config): Config => {
    const { collections: allCollectionOptions, enabled } = pluginOptions
    const config = { ...incomingConfig }

    const webpack = extendWebpackConfig({ config: incomingConfig, options: pluginOptions })

    config.admin = {
      ...(config.admin || {}),
      webpack,
    }

    // Return early if disabled. Only webpack config mods are applied.
    if (enabled === false) {
      return config
    }

    const initFunctions: Array<() => void> = []

    return {
      ...config,
      collections: (config.collections || []).map((existingCollection) => {
        const options = allCollectionOptions[existingCollection.slug]

        if (options?.adapter) {
          const adapter = options.adapter({
            collection: existingCollection,
            prefix: options.prefix,
          })

          if (adapter.onInit) initFunctions.push(adapter.onInit)

          const fields = getFields({
            adapter,
            collection: existingCollection,
            disablePayloadAccessControl: options.disablePayloadAccessControl,
            generateFileURL: options.generateFileURL,
            prefix: options.prefix,
          })

          const handlers = [
            ...(typeof existingCollection.upload === 'object' &&
            Array.isArray(existingCollection.upload.handlers)
              ? existingCollection.upload.handlers
              : []),
          ]

          if (!options.disablePayloadAccessControl) {
            handlers.push(adapter.staticHandler)
          }

          const signedURLOptions = resolveSignedURLOptions(options.signedURLs)

          if (signedURLOptions && !adapter.generateSignedURL) {
            throw new Error(
              `plugin-cloud-storage: signedURLs is enabled for collection "${existingCollection.slug}", but its adapter does not support signed URLs.`,
            )
          }

          // `endpoints: false` disables all REST endpoints for the collection; respect it.
          const endpoints =
            signedURLOptions && existingCollection.endpoints !== false
              ? [
                  getSignedURLEndpoint({
                    adapter,
                    collection: existingCollection,
                    options: signedURLOptions,
                  }),
                  ...(existingCollection.endpoints || []),
                ]
              : existingCollection.endpoints

          return {
            ...existingCollection,
            endpoints,
            fields,
            hooks: {
              ...(existingCollection.hooks || {}),
              afterDelete: [
                ...(existingCollection.hooks?.afterDelete || []),
                getAfterDeleteHook({ adapter, collection: existingCollection }),
              ],
              beforeChange: [
                ...(existingCollection.hooks?.beforeChange || []),
                getBeforeChangeHook({ adapter, collection: existingCollection }),
              ],
            },
            upload: {
              ...(typeof existingCollection.upload === 'object' ? existingCollection.upload : {}),
              disableLocalStorage:
                typeof options.disableLocalStorage === 'boolean'
                  ? options.disableLocalStorage
                  : true,
              handlers,
            },
          }
        }

        return existingCollection
      }),
      onInit: async (payload) => {
        initFunctions.forEach((fn) => fn())
        if (config.onInit) await config.onInit(payload)
      },
    }
  }

/**
 * Offloads the uploads of the collections named in `collections` to cloud storage.
 * Only upload collections are changed, and those are read at startup (they can't be
 * registered at runtime, LR3), so the per-collection hook (LR2) returns collections
 * registered at runtime unchanged.
 */
export const cloudStorage = (pluginOptions: PluginOptions): Plugin => {
  const plugin: Plugin = offloadUploads(pluginOptions)
  plugin.collection = (collection) => collection
  return plugin
}
