// @ts-expect-error
import type { InlineConfig } from 'vite'

import type { MzingaBundler } from './types'

import { buildAdmin } from './scripts/build'
import { devAdmin } from './scripts/dev'
import { serveAdmin } from './scripts/serve'

export const viteBundler: (viteConfig?: InlineConfig) => MzingaBundler = (viteConfig) => ({
  build: async (mzingaConfig) => buildAdmin({ mzingaConfig, viteConfig }),
  dev: async (payload) => devAdmin({ payload, viteConfig }),
  serve: async (payload) => serveAdmin({ payload }),
})
