import type { MzingaHandler, SanitizedConfig } from 'mzinga/config'

import type { Payload } from '../mzinga'

export interface MzingaBundler {
  build: (mzingaConfig: SanitizedConfig) => Promise<void> // used in `payload build`
  dev: (payload: Payload) => Promise<MzingaHandler> // this would be a typical Express middleware handler
  serve: (payload: Payload) => Promise<MzingaHandler> // serve built files in production
}

/** @deprecated Use `MzingaBundler`. The `Payload*` name will be removed in Mzinga 3.0. */
export type PayloadBundler = MzingaBundler
