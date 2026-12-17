/* eslint-disable no-param-reassign */
import type { SanitizedConfig } from 'mzinga/config'
// @ts-expect-error
import type { InlineConfig } from 'vite'

import image from '@rollup/plugin-image'
import react from '@vitejs/plugin-react'
import path from 'path'
import virtual from 'vite-plugin-virtual'
import { publicEnv } from 'mzinga/dist/utilities/env'

const mockModulePath = path.resolve(__dirname, './mocks/emptyModule.js')
const mockDotENVPath = path.resolve(__dirname, './mocks/dotENV.js')

export const getViteConfig = async (mzingaConfig: SanitizedConfig): Promise<InlineConfig> => {
  const { createLogger, searchForWorkspaceRoot } = await import('vite')
  const { default: getPort } = await import('get-port')

  const logger = createLogger('warn', { allowClearScreen: false, prefix: '[VITE-WARNING]' })
  const originalWarning = logger.warn
  logger.warn = (msg, options) => {
    // TODO: fix this? removed these warnings to make debugging easier
    if (msg.includes('Default and named imports from CSS files are deprecated')) return
    originalWarning(msg, options)
  }

  const hmrPort = await getPort()

  const absoluteAliases = {}

  const alias = [
    { find: '@mzinga/bundler-vite', replacement: path.resolve(__dirname, '../mock.js') },
    { find: '@mzinga/db-mongodb', replacement: path.resolve(__dirname, '../mock.js') },
    { find: 'path', replacement: require.resolve('path-browserify') },
    { find: 'mzinga-config', replacement: mzingaConfig.paths.rawConfig },
    { find: /payload$/, replacement: mockModulePath },
    { find: /mzinga$/, replacement: mockModulePath },
    { find: '~mzinga-user-css', replacement: mzingaConfig.admin.css },
    { find: '~react-toastify', replacement: 'react-toastify' },
    { find: 'dotenv', replacement: mockDotENVPath },
  ]

  if (mzingaConfig.admin.webpack && typeof mzingaConfig.admin.webpack === 'function') {
    const webpackConfig = mzingaConfig.admin.webpack({
      resolve: {
        alias: {},
      },
    })

    if (Object.keys(webpackConfig.resolve.alias).length > 0) {
      Object.entries(webpackConfig.resolve.alias).forEach(([source, target]) => {
        if (path.isAbsolute(source)) {
          absoluteAliases[source] = target
        } else {
          alias.push({
            find: source,
            replacement: target,
          })
        }
      })
    }
  }

  const define = {
    __dirname: '"/"',
    'module.hot': 'undefined',
    'process.argv': '[]',
    'process.cwd': 'function () { return "/" }',
    'process?.cwd': 'function () { return "/" }',
  }

  const exposed = publicEnv()
  Object.keys(process.env).forEach((key) => {
    define[`process.env.${key}`] = `''`
  })
  Object.entries(exposed).forEach(([key, val]) => {
    define[`process.env.${key}`] = JSON.stringify(val)
  })

  let viteConfig: InlineConfig = {
    base: mzingaConfig.routes.admin,
    build: {
      chunkSizeWarningLimit: 4000,
      emptyOutDir: true,
      outDir: mzingaConfig.admin.buildPath,
      rollupOptions: {
        plugins: [image()],
        treeshake: true,
      },
    },
    customLogger: logger,
    define,
    optimizeDeps: {
      exclude: [
        // Dependencies that need aliases should be excluded
        // from pre-bundling
        '@mzinga/bundler-vite',
        '@mzinga/db-mongodb',
        ...(Object.keys(absoluteAliases) || []),
      ],
      include: ['mzinga/components/root', 'react-dom/client'],
    },
    plugins: [
      {
        name: 'absolute-aliases',
        enforce: 'pre',
        resolveId(source, importer) {
          let fullSourcePath: string

          // TODO: need to handle this better. This is overly simple.
          if (source.startsWith('.')) {
            fullSourcePath = path.resolve(path.dirname(importer), source)

            if (fullSourcePath) {
              const exactMatch = absoluteAliases[fullSourcePath]
              if (exactMatch) return exactMatch

              const indexMatch = absoluteAliases[`${fullSourcePath}/index`]
              if (indexMatch) return indexMatch

              const withoutFileExtensionMatch =
                absoluteAliases[`${fullSourcePath.replace(/\.[^/.]+$/, '')}`]
              if (withoutFileExtensionMatch) return withoutFileExtensionMatch
            }
          }

          return null
        },
      },
      virtual({
        crypto: 'export default {}',
        http: 'export default {}',
        https: 'export default {}',
      }),
      react(),
    ],
    resolve: {
      alias,
    },
    root: path.resolve(__dirname, './'),
    server: {
      fs: {
        allow: [searchForWorkspaceRoot(process.cwd()), path.resolve(__dirname, '../../../mzinga')],
      },
      hmr: {
        port: hmrPort,
      },
      middlewareMode: true,
    },
  }

  if (mzingaConfig.admin.vite && typeof mzingaConfig.admin.vite === 'function') {
    viteConfig = mzingaConfig.admin.vite(viteConfig)
  }

  return viteConfig
}
