import type { SanitizedConfig } from 'mzinga/config'
import type { Configuration } from 'webpack'

import findNodeModules from 'find-node-modules'
import fs from 'fs'
import HtmlWebpackPlugin from 'html-webpack-plugin'
import path from 'path'
import webpack from 'webpack'
import { publicEnv } from 'mzinga/dist/utilities/env'

const mockModulePath = path.resolve(__dirname, '../mocks/emptyModule.js')
const mockDotENVPath = path.resolve(__dirname, '../mocks/dotENV.js')
const mockDBAdapterPath = path.resolve(__dirname, '../mocks/db-adapters.js')

const nodeModulesPaths = findNodeModules({ cwd: process.cwd(), relative: false })

export const getBaseConfig = (mzingaConfig: SanitizedConfig): Configuration => {
  let nodeModulesPath = nodeModulesPaths.find((p) => {
    const guess = path.resolve(p, 'mzinga/dist/admin')
    if (fs.existsSync(guess)) {
      return true
    }
    return false
  })

  if (!nodeModulesPath) {
    nodeModulesPath = process.cwd()
  }

  const adminFolderPath = path.resolve(nodeModulesPath, 'mzinga/dist/admin')

  const config: Configuration = {
    entry: {
      main: [adminFolderPath],
    },
    ignoreWarnings: [
      // react-datepicker loads its optional date-fns-tz peer with require(variable)
      { message: /Critical dependency/, module: /react-datepicker/ },
    ],
    module: {
      rules: [
        {
          exclude: /\/node_modules\/(?!.+\.tsx?$).*$/,
          test: /\.(t|j)sx?$/,
          use: [
            {
              loader: require.resolve('swc-loader'),
              options: {
                jsc: {
                  parser: {
                    syntax: 'typescript',
                    tsx: true,
                  },
                },
              },
            },
          ],
        },
        {
          oneOf: [
            {
              type: 'asset/resource',
              test: /\.(?:ico|gif|png|jpg|jpeg|woff(2)?|eot|ttf|otf|svg)$/i,
            },
          ],
        },
      ],
    },
    plugins: [
      new webpack.ProvidePlugin({ process: require.resolve('process/browser') }),
      new webpack.DefinePlugin(
        Object.fromEntries(
          Object.entries(publicEnv()).map(([key, val]) => [
            `process.env.${key}`,
            JSON.stringify(val),
          ]),
        ),
      ),
      new HtmlWebpackPlugin({
        filename: path.normalize('./index.html'),
        template: mzingaConfig.admin.indexHTML,
      }),
    ],
    resolve: {
      alias: {
        '@mzinga/bundler-webpack': mockModulePath,
        '@mzinga/db-mongodb': mockDBAdapterPath,
        dotenv: mockDotENVPath,
        path: require.resolve('path-browserify'),
        payload$: mockModulePath,
        mzinga$: mockModulePath,
        'mzinga-config': mzingaConfig.paths.rawConfig,
        'mzinga-user-css': mzingaConfig.admin.css,
      },
      extensions: ['.ts', '.tsx', '.js', '.json'],
      fallback: {
        crypto: false,
        http: false,
        https: false,
      },
      modules: ['node_modules', nodeModulesPath, path.resolve(__dirname, '../../node_modules')],
    },
  }

  return config
}
