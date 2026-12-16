/* eslint-disable @typescript-eslint/no-var-requires */
import type { MzingaBundler } from '../../mzinga/dist/bundlers/types'

import { buildAdmin } from './scripts/build'
import { devAdmin } from './scripts/dev'
import { serveAdmin } from './scripts/serve'

export const webpackBundler: () => MzingaBundler = () => ({
  build: async (mzingaConfig) => buildAdmin({ mzingaConfig }),
  dev: async (payload) => devAdmin({ payload }),
  serve: async (payload) => serveAdmin({ payload }),
})
