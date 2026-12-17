import type { SanitizedConfig } from 'mzinga/config'

import webpack from 'webpack'

import { getProdConfig } from '../configs/prod'

type BuildAdminType = (options: { mzingaConfig: SanitizedConfig }) => Promise<void>

/**
 * Builds the admin UI. Resolves when webpack has finished; rejects when the
 * config can't be built or webpack reports errors, so `mzinga build` fails
 * instead of leaving an incomplete admin bundle behind.
 */
export const buildAdmin: BuildAdminType = async ({ mzingaConfig }) => {
  let webpackConfig: webpack.Configuration
  try {
    webpackConfig = getProdConfig(mzingaConfig)
  } catch (err) {
    console.error(err)
    throw new Error('Error: there was an error building the webpack prod config.')
  }

  await new Promise<void>((resolve, reject) => {
    webpack(webpackConfig, (err, stats) => {
      if (err) {
        console.error(err.message)
        reject(new Error('Error: the admin UI build failed.'))
        return
      }
      if (stats?.hasErrors()) {
        console.error(stats.toString({ chunks: false, colors: true }))
        reject(new Error('Error: the admin UI build failed, see the errors above.'))
        return
      }
      resolve()
    })
  })
}
