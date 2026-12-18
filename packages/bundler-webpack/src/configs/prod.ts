import type { SanitizedConfig } from 'mzinga/config'
import type { Configuration } from 'webpack'

import MiniCSSExtractPlugin from 'mini-css-extract-plugin'
import { readEnv } from 'mzinga/dist/utilities/env'
import { SwcMinifyWebpackPlugin } from 'swc-minify-webpack-plugin'
import { BundleAnalyzerPlugin } from 'webpack-bundle-analyzer'

import { getBaseConfig } from './base'

export const getProdConfig = (mzingaConfig: SanitizedConfig): Configuration => {
  const baseConfig = getBaseConfig(mzingaConfig) as any

  let webpackConfig: Configuration = {
    ...baseConfig,
    mode: 'production',
    module: {
      ...baseConfig.module,
      rules: [
        ...baseConfig.module.rules,
        {
          sideEffects: true,
          test: /\.(scss|css)$/,
          use: [
            MiniCSSExtractPlugin.loader,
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
    optimization: {
      minimizer: [new SwcMinifyWebpackPlugin()],
      splitChunks: {
        cacheGroups: {
          styles: {
            name: 'styles',
            chunks: 'all',
            enforce: true,
            test: /\.(sa|sc|c)ss$/,
          },
        },
      },
    },
    output: {
      chunkFilename: '[name].[chunkhash].js',
      filename: '[name].[chunkhash].js',
      path: mzingaConfig.admin.buildPath,
      publicPath: `${mzingaConfig.routes.admin}/`,
    },
    plugins: [
      ...baseConfig.plugins,
      new MiniCSSExtractPlugin({
        filename: '[name].[contenthash].css',
        ignoreOrder: true,
      }),
      ...(readEnv('ANALYZE_BUNDLE') ? [new BundleAnalyzerPlugin()] : []),
    ],
    stats: 'errors-only',
  }

  if (mzingaConfig.admin.webpack && typeof mzingaConfig.admin.webpack === 'function') {
    webpackConfig = mzingaConfig.admin.webpack(webpackConfig)
  }

  return webpackConfig
}
