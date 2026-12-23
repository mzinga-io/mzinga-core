import { mkdir, readFile, writeFile } from 'fs/promises'
import path from 'path'
import { parseArgs } from 'util'

import type { OpenAPIDocument } from './generateTypes'

import { createClient } from './client'
import { MzingaError } from './error'
import { generateTypes } from './generateTypes'

const HELP = `Usage: mzinga-sdk generate --out <file> [options]

Writes the TypeScript types of the collections and globals of a Mzinga instance.

  --out <file>             File to write, for example src/mzinga-types.ts
  --url <address>          Address of the instance. Default: MZINGA_URL
  --check                  Write nothing; fail if the file isn't up to date
  --key-collection <slug>  Collection of the API key. Default: api-clients
  --api-route <path>       Path of the REST API. Default: /api
  --help                   Show this text

The credentials come from the environment, never from the command line:
  MZINGA_API_KEY           Key of an API client
  MZINGA_TOKEN             Or the token of a login

The types hold only what these credentials have permission for: use the API client of your
application.
`

type IO = {
  env: Record<string, string | undefined>
  error: (text: string) => void
  log: (text: string) => void
}

/** Runs the command and returns the exit code. */
export const main = async (args: string[], { env, error, log }: IO): Promise<number> => {
  try {
    const { positionals, values } = parseArgs({
      allowPositionals: true,
      args,
      options: {
        'api-route': { type: 'string' },
        check: { type: 'boolean' },
        help: { type: 'boolean', short: 'h' },
        'key-collection': { type: 'string' },
        out: { type: 'string' },
        url: { type: 'string' },
      },
    })
    if (values.help) {
      log(HELP)
      return 0
    }
    if (positionals.length !== 1 || positionals[0] !== 'generate') {
      error(HELP)
      return 1
    }
    const { out } = values
    const url = values.url ?? env.MZINGA_URL
    if (!out) throw new Error('--out is missing: the file to write')
    if (!url) throw new Error('--url (or MZINGA_URL) is missing: the address of the instance')
    if (!env.MZINGA_API_KEY && !env.MZINGA_TOKEN) {
      throw new Error('Set MZINGA_API_KEY to the key of an API client, or MZINGA_TOKEN')
    }

    const client = createClient({
      apiKey: env.MZINGA_API_KEY || undefined,
      apiKeyCollection: values['key-collection'],
      apiRoute: values['api-route'],
      token: env.MZINGA_TOKEN || undefined,
      url,
    })
    const document = await client.request<OpenAPIDocument>('/openapi.json')
    const types = generateTypes(document)

    if (values.check) {
      const current = await readFile(out, 'utf8').catch(() => null)
      if (current?.replace(/\r\n/g, '\n') === types) {
        log(`${out} is up to date`)
        return 0
      }
      error(`${out} is ${current === null ? 'missing' : 'out of date'}: run mzinga-sdk generate`)
      return 1
    }

    await mkdir(path.dirname(path.resolve(out)), { recursive: true })
    await writeFile(out, types)
    log(`Wrote ${out}`)
    return 0
  } catch (e) {
    if (e instanceof MzingaError && e.status === 404) {
      error('The instance has no API description: it needs Mzinga 2.2 or later')
    } else if (e instanceof MzingaError && (e.status === 401 || e.status === 403)) {
      error('The instance refused the credentials: check MZINGA_API_KEY and --key-collection')
    } else {
      const { cause, message } = e as Error
      error(cause instanceof Error ? `${message}: ${cause.message}` : message)
    }
    return 1
  }
}

export const run = async (): Promise<void> => {
  /* eslint-disable no-console */
  process.exitCode = await main(process.argv.slice(2), {
    env: process.env,
    error: (text) => console.error(text),
    log: (text) => console.log(text),
  })
}
