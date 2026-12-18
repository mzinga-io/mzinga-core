import fs from 'node:fs'
import path from 'path'

import type { BundlerType, DbType, EditorType } from '../types'

type DbAdapterReplacement = {
  configReplacement: string[]
  importReplacement: string
  packageName: string
  version: string
}

type BundlerReplacement = {
  configReplacement: string
  importReplacement: string
  packageName: string
  version: string
}

type EditorReplacement = {
  configReplacement: string
  importReplacement: string
  packageName: string
  version: string
}

/**
 * The version range new projects get for `mzinga` and the `@mzinga/*`
 * packages. They are released together with create-mzinga-app, so this is
 * its own version.
 */
export const mzingaVersion = `^${
  JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../package.json'), 'utf8')).version
}`

const mongodbReplacement: DbAdapterReplacement = {
  importReplacement: "import { mongooseAdapter } from '@mzinga/db-mongodb'",
  packageName: '@mzinga/db-mongodb',
  // Replacement between `// database-adapter-config-start` and `// database-adapter-config-end`
  configReplacement: ['  db: mongooseAdapter({', '    url: process.env.DATABASE_URI,', '  }),'],
  version: mzingaVersion,
}

export const dbPackages: Record<DbType, DbAdapterReplacement> = {
  mongodb: mongodbReplacement,
}

const webpackReplacement: BundlerReplacement = {
  importReplacement: "import { webpackBundler } from '@mzinga/bundler-webpack'",
  packageName: '@mzinga/bundler-webpack',
  // Replacement of line containing `// bundler-config`
  configReplacement: '    bundler: webpackBundler(),',
  version: mzingaVersion,
}

const viteReplacement: BundlerReplacement = {
  configReplacement: '  bundler: viteBundler(),',
  importReplacement: "import { viteBundler } from '@mzinga/bundler-vite'",
  packageName: '@mzinga/bundler-vite',
  version: mzingaVersion,
}

export const bundlerPackages: Record<BundlerType, BundlerReplacement> = {
  vite: viteReplacement,
  webpack: webpackReplacement,
}

export const editorPackages: Record<EditorType, EditorReplacement> = {
  slate: {
    configReplacement: '  editor: slateEditor({}),',
    importReplacement: "import { slateEditor } from '@mzinga/richtext-slate'",
    packageName: '@mzinga/richtext-slate',
    version: mzingaVersion,
  },
}
