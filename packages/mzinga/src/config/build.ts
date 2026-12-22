/* eslint-disable no-use-before-define */
/* eslint-disable no-nested-ternary */
import type { Config, Plugin, SanitizedConfig } from './types'

import { sanitizeConfig } from './sanitize'

/** Runs the plugin's per-collection hook, if any, on every collection (LR2). */
const applyCollectionHook = (plugin: Plugin, config: Config): Config =>
  typeof plugin.collection === 'function'
    ? {
        ...config,
        collections: (config.collections || []).map((collection) =>
          plugin.collection(collection, config),
        ),
      }
    : config

/**
 * @description Builds and validates Mzinga configuration
 * @param config Mzinga Config
 * @returns Built and sanitized Mzinga Config
 */
export async function buildConfig(config: Config): Promise<SanitizedConfig> {
  if (Array.isArray(config.plugins)) {
    const configAfterPlugins = await config.plugins.reduce(async (acc, plugin) => {
      const configAfterPlugin = await plugin(await acc)
      return applyCollectionHook(plugin, configAfterPlugin)
    }, Promise.resolve(config))

    const sanitizedConfig = sanitizeConfig(configAfterPlugins)

    return sanitizedConfig
  }

  return sanitizeConfig(config)
}
