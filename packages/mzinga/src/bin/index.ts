/* eslint-disable @typescript-eslint/no-floating-promises */
/* eslint-disable @typescript-eslint/no-var-requires */
const { register } = require('@swc-node/register/register')
import dotenv from 'dotenv'
import fs from 'fs'
import { getTsconfig as getTSconfig } from 'get-tsconfig'
import minimist from 'minimist'
import path from 'path'
import { findUpSync } from '../utilities/findUp'
import { generateGraphQLSchema } from './generateGraphQLSchema'
import { generateTypes } from './generateTypes'
import { migrate } from './migrate'
loadEnv()

// Allow disabling SWC for debugging
if (process.env.DISABLE_SWC !== 'true') {
  // `register()` takes TypeScript compiler options (it converts them to SWC options itself),
  // so pass the project's own: `paths`, `esModuleInterop`, `jsx`, ... apply to the config.
  register(readProjectCompilerOptions())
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
 * Reads the compiler options of the project's tsconfig: the file named by `SWC_NODE_PROJECT` or
 * `TS_NODE_PROJECT`, otherwise the nearest `tsconfig.json` from the current directory up.
 * Only the compiler options matter here, so errors about the file list (such as a solution
 * tsconfig with `"files": []`) are ignored. Without a tsconfig, swc-node's defaults apply.
 */
function readProjectCompilerOptions(): Record<string, unknown> {
  const tsConfigPath =
    process.env.SWC_NODE_PROJECT || process.env.TS_NODE_PROJECT || getTSconfig()?.path
  if (!tsConfigPath || !fs.existsSync(tsConfigPath)) return {}

  const ts = require('typescript')
  const configPath = path.resolve(tsConfigPath)
  const { config, error } = ts.readConfigFile(configPath, ts.sys.readFile)
  if (error) {
    console.warn(`Could not read ${configPath}, using default compiler options.`)
    return {}
  }

  const { options } = ts.parseJsonConfigFileContent(config, ts.sys, path.dirname(configPath))
  if (options.paths && !options.baseUrl) {
    // `paths` without `baseUrl` are relative to the tsconfig that declares them.
    options.baseUrl = options.pathsBasePath ?? path.dirname(configPath)
  }
  // Configs use default imports of CommonJS modules (`import path from 'path'`).
  options.esModuleInterop = options.esModuleInterop ?? true
  return options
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
