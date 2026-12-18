import fs from 'fs'
import path from 'path'

import { readEnv } from '../utilities/env'
import { findUpSync } from '../utilities/findUp'

const requireJSON = require('json-easy-strip')

/**
 * Returns the source and output paths from the nearest tsconfig.json file.
 * If no tsconfig.json file is found, returns the current working directory.
 * @returns An object containing the source and output paths.
 */
const getTSConfigPaths = (): { outPath: string; srcPath: string } => {
  const tsConfigPath = findUpSync('tsconfig.json')

  if (!tsConfigPath) {
    return { outPath: process.cwd(), srcPath: process.cwd() }
  }
  try {
    // Read the file as a string and remove trailing commas and comments
    const tsConfig = requireJSON.strip(
      fs
        .readFileSync(tsConfigPath, 'utf-8')
        .replace(/,\s*\]/g, ']')
        .replace(/,\s*\}/g, '}'),
    )

    const srcPath = tsConfig.compilerOptions?.rootDir || process.cwd()
    const outPath = tsConfig.compilerOptions?.outDir || process.cwd()

    return { outPath, srcPath }
  } catch (error) {
    console.error(`Error parsing tsconfig.json: ${error}`) // Do not throw the error, as we can still continue with the other config path finding methods
    return { outPath: process.cwd(), srcPath: process.cwd() }
  }
}

/**
 * Searches for a Mzinga configuration file.
 * @returns The absolute path to the Mzinga configuration file.
 * @throws An error if no configuration file is found.
 */
const findConfig = (logger?: { warn: (message: string) => void }): string => {
  // If the developer has specified a config path,
  // format it if relative and use it directly if absolute
  const configPath = readEnv('CONFIG_PATH', logger)
  if (configPath) {
    if (path.isAbsolute(configPath)) {
      return configPath
    }

    return path.resolve(process.cwd(), configPath)
  }

  const { outPath, srcPath } = getTSConfigPaths()

  const searchPaths = process.env.NODE_ENV === 'production' ? [outPath, srcPath] : [srcPath]

  // eslint-disable-next-line no-restricted-syntax
  for (const searchPath of searchPaths) {
    const configPath = findUpSync(
      (dir) => {
        const payloadTsPath = path.join(dir, 'payload.config.ts')
        const hasPayloadTS = fs.existsSync(payloadTsPath)
        if (hasPayloadTS) {
          return payloadTsPath
        }
        const mzingaTsPath = path.join(dir, 'mzinga.config.ts')
        const hasMZingaTS = fs.existsSync(mzingaTsPath)
        if (hasMZingaTS) {
          return mzingaTsPath
        }

        const payloadJsPath = path.join(dir, 'payload.config.js')
        const hasPayloadJS = fs.existsSync(payloadJsPath)
        if (hasPayloadJS) {
          return payloadJsPath
        }
        const mzingaJsPath = path.join(dir, 'mzinga.config.js')
        const hasMZingaJS = fs.existsSync(mzingaJsPath)
        if (hasMZingaJS) {
          return mzingaJsPath
        }

        return undefined
      },
      { cwd: searchPath },
    )

    if (configPath) {
      return configPath
    }
  }

  // If no config file is found in the directories defined by tsconfig.json,
  // try searching in the 'src' and 'dist' directory as a last resort, as they are most commonly used
  if (process.env.NODE_ENV === 'production') {
    const distConfigPath = findUpSync(
      ['payload.config.js', 'payload.config.ts', 'mzinga.config.js', 'mzinga.config.ts'],
      {
        cwd: path.resolve(process.cwd(), 'dist'),
      },
    )

    if (distConfigPath) return distConfigPath
  } else {
    const srcConfigPath = findUpSync(
      ['payload.config.js', 'payload.config.ts', 'mzinga.config.js', 'mzinga.config.ts'],
      {
        cwd: path.resolve(process.cwd(), 'src'),
      },
    )

    if (srcConfigPath) return srcConfigPath
  }

  throw new Error(
    'Error: cannot find the Mzinga config. Create a file called "mzinga.config.ts" or "mzinga.config.js" ("payload.config.ts" and "payload.config.js" are found too) at the root of your current working directory, or set MZINGA_CONFIG_PATH.',
  )
}

export default findConfig
