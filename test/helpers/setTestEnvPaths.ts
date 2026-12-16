// Set config path and TS output path using test dir
import fs from 'fs'
import path from 'path'

export function setTestEnvPaths(dir) {
  const configPath = path.resolve(dir, 'config.ts')
  const outputPath = path.resolve(dir, 'payload-types.ts')
  if (fs.existsSync(configPath)) {
    process.env.MZINGA_CONFIG_PATH = configPath
    process.env.MZINGA_TS_OUTPUT_PATH = outputPath
    return true
  }
  return false
}
