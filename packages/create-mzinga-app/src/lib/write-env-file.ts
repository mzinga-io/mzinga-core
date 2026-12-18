import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'path'

import type { ProjectTemplate } from '../types'

import { error, success } from '../utils/log'
import { renameEnvVariables } from './rename-env-variables'

/** Parse and swap .env.example values and write .env */
export async function writeEnvFile(args: {
  databaseUri: string
  payloadSecret: string
  projectDir: string
  template: ProjectTemplate
}): Promise<void> {
  const { databaseUri, payloadSecret, projectDir, template } = args
  try {
    if (template.type === 'starter' && fs.existsSync(path.join(projectDir, '.env.example'))) {
      // Parse .env file into key/value pairs
      const envFile = await fsp.readFile(path.join(projectDir, '.env.example'), 'utf8')
      const envWithValues: string[] = envFile
        .split('\n')
        .filter((e) => e)
        .map((line) => {
          if (line.startsWith('#') || !line.includes('=')) return line

          const split = line.split('=')
          const key = renameEnvVariables(split[0])
          let value = split[1]

          if (key === 'MONGODB_URI' || key === 'MONGO_URL' || key === 'DATABASE_URI') {
            value = databaseUri
          }
          if (key === 'MZINGA_SECRET') {
            value = payloadSecret
          }

          return `${key}=${value}`
        })

      // Write new .env file
      await fsp.writeFile(path.join(projectDir, '.env'), envWithValues.join('\n'))
    } else {
      const content = `MONGODB_URI=${databaseUri}\nMZINGA_SECRET=${payloadSecret}`
      await fsp.mkdir(projectDir, { recursive: true })
      await fsp.writeFile(`${projectDir}/.env`, content)
    }

    success('.env file created')
  } catch (err: unknown) {
    error('Unable to write .env file')
    if (err instanceof Error) {
      error(err.message)
    }
    process.exit(1)
  }
}
