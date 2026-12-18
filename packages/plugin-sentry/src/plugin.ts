import type { Config } from 'mzinga/config'

import type { PluginOptions } from './types'

import { captureException } from './captureException'
import { startSentry } from './startSentry'
import { extendWebpackConfig } from './webpack'

export const sentry =
  (pluginOptions: PluginOptions) =>
  (incomingConfig: Config): Config => {
    const config = { ...incomingConfig }
    const webpack = extendWebpackConfig(incomingConfig)

    config.admin = {
      ...(config.admin || {}),
      webpack,
    }

    if (pluginOptions.enabled === false || !pluginOptions.dsn) {
      return config
    }

    const existingAfterError = incomingConfig.hooks?.afterError

    config.hooks = {
      ...(incomingConfig.hooks || {}),
      afterError: (err, response, context, collection) => {
        captureException(err, pluginOptions.options?.captureErrors)
        if (existingAfterError) return existingAfterError(err, response, context, collection)
      },
    }

    config.onInit = async (payload) => {
      if (incomingConfig.onInit) await incomingConfig.onInit(payload)
      startSentry(pluginOptions, payload)
    }

    return config
  }
