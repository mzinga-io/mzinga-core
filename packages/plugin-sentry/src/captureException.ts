import * as Sentry from '@sentry/node'

import { shouldCapture } from './shouldCapture'

export const captureException = (err: unknown, captureErrors?: number[]): void => {
  if (shouldCapture(err, captureErrors)) Sentry.captureException(err)
}
