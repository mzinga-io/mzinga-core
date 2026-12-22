type Env = Record<string, string | undefined>
type Logger = { warn: (message: string) => void }

/**
 * Server variables that Mzinga or its packages read under a `MZINGA_` name,
 * with the old `PAYLOAD_` name as a deprecated fallback.
 */
export const RENAMED_SERVER_VARIABLES = [
  'ANALYZE_BUNDLE',
  'CONFIG_PATH',
  'DROP_DATABASE',
  'LOG_LEVEL',
  'SECRET',
  'TEST_MONGO_URL',
  'TEST_MONGO_VERSION',
  'TS_OUTPUT_PATH',
] as const

export type DeprecatedVariable = { name: string; replacement: string }

/**
 * The deprecated names already reported, shared by every copy of this module
 * and by the plugins, so each name is reported once per process.
 */
const store = globalThis as unknown as Record<symbol, Set<string> | undefined>
const storeKey = Symbol.for('mzinga.deprecatedEnvWarnings')
const warned: Set<string> = store[storeKey] ?? (store[storeKey] = new Set<string>())

/** Only for tests. */
export const resetEnvDeprecationWarnings = (): void => warned.clear()

const isSet = (value: string | undefined): boolean => value !== undefined && value !== ''

const warn = (message: string, logger?: Logger): void => {
  if (logger) logger.warn(message)
  // eslint-disable-next-line no-console
  else console.warn(message)
}

/**
 * Logs `<name> is deprecated...` once per process. Returns `false` when the
 * name was already reported, by this function or by the startup report.
 */
export const warnDeprecatedEnvOnce = (
  name: string,
  replacement: string,
  logger?: Logger,
): boolean => {
  if (warned.has(name)) return false
  warned.add(name)
  warn(
    `${name} is deprecated, use ${replacement}. PAYLOAD_* names will be removed in Mzinga 3.0.`,
    logger,
  )
  return true
}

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
  warnDeprecatedEnvOnce(`PAYLOAD_${name}`, `MZINGA_${name}`, logger)
  return legacy
}

const replacementFor = (name: string): string | undefined => {
  if (name === 'PAYLOAD_PUBLIC_ENABLE_ZITADEL_PLUGIN') return 'MZINGA_PUBLIC_ENABLE_OIDC_PLUGIN'
  if (name.startsWith('PAYLOAD_PUBLIC_ZITADEL_')) {
    return `MZINGA_PUBLIC_OIDC_${name.slice('PAYLOAD_PUBLIC_ZITADEL_'.length)}`
  }
  if (name.startsWith('PAYLOAD_PUBLIC_')) {
    return `MZINGA_PUBLIC_${name.slice('PAYLOAD_PUBLIC_'.length)}`
  }
  const suffix = name.slice('PAYLOAD_'.length)
  if ((RENAMED_SERVER_VARIABLES as readonly string[]).includes(suffix)) return `MZINGA_${suffix}`
  return undefined
}

/**
 * Every deprecated variable set in `env`, with its replacement: the renamed
 * `PAYLOAD_*` server variables, every `PAYLOAD_PUBLIC_*` variable, and the
 * Zitadel names of `@mzinga/plugin-oidc`. Sorted by name.
 */
export const findDeprecatedEnv = (env: Env = process.env): DeprecatedVariable[] =>
  Object.keys(env)
    .filter((name) => name.startsWith('PAYLOAD_') && isSet(env[name]))
    .sort()
    .flatMap((name) => {
      const replacement = replacementFor(name)
      return replacement ? [{ name, replacement }] : []
    })

/**
 * Logs one warning that lists every deprecated variable set in `env` and not
 * reported yet, and marks them as reported so the reads that follow don't
 * warn again. Returns the variables it reported.
 */
export const reportDeprecatedEnv = (
  logger?: Logger,
  env: Env = process.env,
): DeprecatedVariable[] => {
  const found = findDeprecatedEnv(env).filter(({ name }) => !warned.has(name))
  if (found.length === 0) return found
  found.forEach(({ name }) => warned.add(name))
  const list = found.map(({ name, replacement }) => `${name} -> ${replacement}`).join(', ')
  warn(
    `Deprecated environment variables are set: ${list}. They still work in Mzinga 2.x and will be removed in Mzinga 3.0. Rename them in your deployment and in any code that reads them.`,
    logger,
  )
  return found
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
