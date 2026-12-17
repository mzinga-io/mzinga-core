type ErrorWithStatus = {
  output?: { statusCode?: number | string }
  status?: number | string
  statusCode?: number | string
}

const getStatus = (error: unknown): number | undefined => {
  if (!error || typeof error !== 'object') return undefined
  const { output, status, statusCode } = error as ErrorWithStatus
  const raw = status ?? statusCode ?? output?.statusCode
  const parsed = typeof raw === 'string' ? parseInt(raw, 10) : raw
  return typeof parsed === 'number' && Number.isInteger(parsed) ? parsed : undefined
}

/**
 * Server errors (status 500 and above, or no status at all) are always captured.
 * Other statuses are captured only when listed in `captureErrors`.
 */
export const shouldCapture = (error: unknown, captureErrors?: number[]): boolean => {
  const status = getStatus(error)
  if (status === undefined || status >= 500) return true
  return Boolean(captureErrors?.includes(status))
}
