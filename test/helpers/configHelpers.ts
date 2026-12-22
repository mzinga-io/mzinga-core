import swcRegister from '@swc/register'
import { randomUUID as uuid } from 'crypto'
import express from 'express'
import path from 'path'
import shelljs from 'shelljs'

import type { Payload } from '../../packages/mzinga/src'
import type { InitOptions } from '../../packages/mzinga/src/config/types'

import payload from '../../packages/mzinga/src'

type Options = {
  __dirname: string
  init?: Partial<InitOptions>
}

type InitializedPayload = { payload: Payload; serverURL: string }

export async function initPayloadE2E(__dirname: string): Promise<InitializedPayload> {
  const webpackCachePath = path.resolve(__dirname, '../../node_modules/.cache/webpack')
  shelljs.rm('-rf', webpackCachePath)
  return initPayloadTest({
    __dirname,
    init: {
      local: false,
    },
  })
}

export async function initPayloadTest(options: Options): Promise<InitializedPayload> {
  const initOptions = {
    local: true,
    secret: uuid(),
    mongoURL: `mongodb://localhost/${uuid()}`,
    ...(options.init || {}),
  }

  process.env.MZINGA_DROP_DATABASE = 'true'
  process.env.NODE_ENV = 'test'
  process.env.MZINGA_CONFIG_PATH = path.resolve(options.__dirname, './config.ts')

  if (!initOptions?.local) {
    initOptions.express = express()
  }

  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore - bad @swc/register types
  swcRegister({
    sourceMaps: 'inline',
    jsc: {
      parser: {
        syntax: 'typescript',
        tsx: true,
      },
    },
    module: {
      type: 'commonjs',
    },
  })

  await payload.init(initOptions)

  const { default: getPort } = await import('get-port')
  const port = await getPort()
  if (initOptions.express) {
    initOptions.express.listen(port)
  }

  return { serverURL: `http://localhost:${port}`, payload }
}
