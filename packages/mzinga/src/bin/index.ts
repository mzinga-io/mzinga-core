/* eslint-disable @typescript-eslint/no-floating-promises */
/* eslint-disable @typescript-eslint/no-var-requires */
const { register } = require('@swc-node/register/register')
import dotenv from 'dotenv'
import fs from 'fs'
import { getTsconfig as getTSconfig } from 'get-tsconfig'
import minimist from 'minimist'
import path from 'path'
import * as ts from 'typescript'
import { findUpSync } from '../utilities/findUp'
import { generateGraphQLSchema } from './generateGraphQLSchema'
import { generateTypes } from './generateTypes'
import { migrate } from './migrate'
loadEnv()

const tsConfig = getTSconfig()

// const swcOptions = {
//   ignore: [
//     /.*[\\/]node_modules[\\/].*/, // parse everything besides files within node_modules
//   ],
//   jsc: {
//     baseUrl: path.resolve(),
//     parser: {
//       syntax: 'typescript',
//       tsx: true,
//     },
//     paths: undefined,
//   },
//   module: {
//     type: 'commonjs',
//   },
//   sourceMaps: 'inline',
// }
const swcOptions = {
  ignore: ['node_modules'],
  baseUrl: path.resolve(),
  parser: {
    syntax: 'typescript',
    tsx: true,
  },
  paths: undefined,
  module: ts.ModuleKind.CommonJS,
  sourceMaps: 'inline',
}

if (tsConfig?.config?.compilerOptions?.paths) {
  swcOptions.paths = tsConfig.config.compilerOptions.paths

  if (tsConfig?.config?.compilerOptions?.baseUrl) {
    swcOptions.baseUrl = path.resolve(tsConfig.config.compilerOptions.baseUrl)
  }
}

// Allow disabling SWC for debugging
if (process.env.DISABLE_SWC !== 'true') {
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  register({
    extensions: ['.ts', '.tsx'],
    swc: swcOptions,
    cache: true,
  })
}

const { build } = require('./build')

const args = minimist(process.argv.slice(2))

const scriptIndex = args._.findIndex((x) => x === 'build')

const script = scriptIndex === -1 ? args._[0] : args._[scriptIndex]
if (script) {
  if (script.startsWith('migrate')) {
    migrate(args).then(() => process.exit(0))
  } else {
    switch (script.toLowerCase()) {
      case 'build': {
        // A failed admin build must fail the command (and the CI image build).
        build().catch((err) => {
          console.error(err instanceof Error ? err.message : err)
          process.exit(1)
        })
        break
      }

      case 'generate:types': {
        generateTypes()
        break
      }

      case 'generate:graphqlschema': {
        generateGraphQLSchema()
        break
      }

      default:
        console.log(`Unknown script "${script}".`)
        break
    }
  }
} else {
  console.error('No mzinga script specified. Did you mean to run `mzinga migrate`?')
}

/**
 * Try to find user's .env and load it
 */
function loadEnv() {
  const envPath = findUpSync('.env')

  if (envPath) {
    dotenv.config({ path: envPath })
  } else {
    const cwdPath = path.resolve(process.cwd(), '.env')
    if (fs.existsSync(cwdPath)) {
      dotenv.config({
        path: cwdPath,
      })
    }
  }
}
