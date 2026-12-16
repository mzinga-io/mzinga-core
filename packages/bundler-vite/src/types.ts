import type { Payload } from 'mzinga'
import type { MzingaHandler, SanitizedConfig } from 'mzinga/config'

export interface MzingaBundler {
  build: (mzingaConfig: SanitizedConfig) => Promise<void> // used in `payload build`
  dev: (payload: Payload) => Promise<MzingaHandler> // this would be a typical Express middleware handler
  serve: (payload: Payload) => Promise<MzingaHandler> // serve built files in production
}
