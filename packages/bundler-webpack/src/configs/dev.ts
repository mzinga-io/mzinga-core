import type { SanitizedConfig } from 'mzinga/config'
import type { Configuration } from 'webpack'

import md5 from 'md5'
import webpack from 'webpack'

import { getBaseConfig } from './base'

export const getDevConfig = (mzingaConfig: SanitizedConfig): Configuration => {
  const baseConfig = getBaseConfig(mzingaConfig) as any

  let webpackConfig: Configuration = {
    ...baseConfig,
    cache: {
      type: 'filesystem',
      // version cache when there are changes to aliases
      buildDependencies: {
        config: [__filename],
      },
      version: md5(Object.entries(baseConfig.resolve.alias).join()),
    },
    devtool: 'inline-source-map',
    entry: {
      ...baseConfig.entry,
      main: [
        `${require.resolve('webpack-hot-middleware/client')}?path=${
          mzingaConfig.routes.admin
        }/__webpack_hmr`,
        ...(baseConfig.entry.main as string[]),
      ],
    },
    mode: 'development',
    module: {
      ...baseConfig.module,
      rules: [
        ...baseConfig.module.rules,
        {
          sideEffects: true,
          test: /\.(scss|css)$/,
          /*
           * The loaders here are run in reverse order. Here is how your loaders are being processed:
           * 1. sass-loader: This loader compiles your SCSS into CSS.
           * 2. postcss-loader: This loader applies postcss transformations (with preset-env plugin in your case).
           * 3. css-loader: This loader interprets @import and url() like import/require() and will resolve them.
           * 4. style-loader: This loader injects CSS into the DOM.
           */
          use: [
            require.resolve('style-loader'),
            {
              loader: require.resolve('css-loader'),
              options: {
                // Leave root-relative urls (served by the app) as they are
                url: { filter: (url: string) => !url.startsWith('/') },
                // css-loader 7 defaults to named exports; keep `import classes from './x.module.scss'` working
                modules: { auto: true, exportLocalsConvention: 'as-is', namedExport: false },
              },
            },
            {
              loader: require.resolve('postcss-loader'),
              options: {
                postcssOptions: {
                  plugins: [require.resolve('postcss-preset-env')],
                },
              },
            },
            {
              loader: require.resolve('sass-loader'),
              options: {
                sassOptions: {
                  // Mzinga's styles use `@use`; projects' own SCSS may still use `@import` (removed in Dart Sass 3)
                  silenceDeprecations: ['import'],
                },
              },
            },
          ],
        },
      ],
    },
    output: {
      filename: '[name].js',
      path: '/',
      publicPath: `${mzingaConfig.routes.admin}/`,
    },
    plugins: [...baseConfig.plugins, new webpack.HotModuleReplacementPlugin()],
    stats: 'errors-warnings',
  }

  if (mzingaConfig.admin.webpack && typeof mzingaConfig.admin.webpack === 'function') {
    webpackConfig = mzingaConfig.admin.webpack(webpackConfig)
  }

  return webpackConfig
}
