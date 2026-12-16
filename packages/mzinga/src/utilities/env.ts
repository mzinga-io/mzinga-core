type Env = Record<string, string | undefined>
type Logger = { warn: (message: string) => void }

const warned = new Set<string>()

/** Only for tests. */
export const resetEnvDeprecationWarnings = (): void => warned.clear()

const isSet = (value: string | undefined): boolean => value !== undefined && value !== ''

/**
 * Reads `MZINGA_<name>`, then the deprecated `PAYLOAD_<name>`, which logs one
 * warning per name. `PAYLOAD_*` names will be removed in Mzinga 3.0.
 */
export const readEnv = (
  name: string,
  logger?: Logger,
  env: Env = process.env,
): string | undefined => {
  const value = env[`MZINGA_${name}`]
  if (isSet(value)) return value
  const legacy = env[`PAYLOAD_${name}`]
  if (!isSet(legacy)) return undefined
  if (!warned.has(name)) {
    warned.add(name)
    const message = `PAYLOAD_${name} is deprecated, use MZINGA_${name}. PAYLOAD_* names will be removed in Mzinga 3.0.`
    if (logger) logger.warn(message)
    // eslint-disable-next-line no-console
    else console.warn(message)
  }
  return legacy
}

/**
 * The variables exposed to the admin bundle: every `MZINGA_PUBLIC_*` and
 * `PAYLOAD_PUBLIC_*` variable, under both names, so client code can read
 * either. The `MZINGA_PUBLIC_*` value wins when both are set.
 */
export const publicEnv = (env: Env = process.env): Record<string, string> => {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || !key.startsWith('PAYLOAD_PUBLIC_')) continue
    const name = key.slice('PAYLOAD_PUBLIC_'.length)
    result[`PAYLOAD_PUBLIC_${name}`] = value
    result[`MZINGA_PUBLIC_${name}`] = value
  }
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined || !key.startsWith('MZINGA_PUBLIC_')) continue
    const name = key.slice('MZINGA_PUBLIC_'.length)
    result[`MZINGA_PUBLIC_${name}`] = value
    result[`PAYLOAD_PUBLIC_${name}`] = value
  }
  return result
}
