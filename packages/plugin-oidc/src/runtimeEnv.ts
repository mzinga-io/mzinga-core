// Browser-safe: no Node.js modules here, the admin bundle imports this file.
import { loginUrlFor } from './loginUrl'

export type RuntimeEnv = Record<string, string | undefined>

/**
 * The settings the login button needs, read when the admin panel runs.
 *
 * The admin bundle is usually built once, without the tenant's variables (for
 * example in a container image), so the button can't rely on values captured
 * at build time. In the browser the variables come from `window._env_`, which
 * the backoffice container writes at startup with the `PAYLOAD_PUBLIC_*` names
 * (and `MZINGA_PUBLIC_*` copied to them).
 */
export type RuntimeLoginSettings = {
  enabled: boolean
  loginUrl?: string
  provider: RuntimeProvider
}

export type RuntimeProvider = 'generic' | 'keycloak' | 'zitadel'

const nonEmpty = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

const parseBoolean = (value: string | undefined): boolean =>
  value !== undefined && ['1', 'on', 'true', 'yes'].includes(value.trim().toLowerCase())

/** `window._env_` in the browser, else `process.env` (server, tests). */
export const getRuntimeEnv = (): RuntimeEnv => {
  const fromWindow = typeof window !== 'undefined' ? (window as any)._env_ : undefined
  if (fromWindow && typeof fromWindow === 'object') {
    return fromWindow
  }
  return typeof process !== 'undefined' && process.env ? process.env : {}
}

/** `MZINGA_PUBLIC_<name>`, then `PAYLOAD_PUBLIC_<name>`. */
const readPublic = (env: RuntimeEnv, name: string): string | undefined =>
  nonEmpty(env[`MZINGA_PUBLIC_${name}`]) ?? nonEmpty(env[`PAYLOAD_PUBLIC_${name}`])

/** OIDC name first, then the deprecated Zitadel name. */
const readOIDC = (env: RuntimeEnv, suffix: string): string | undefined =>
  readPublic(env, `OIDC_${suffix}`) ?? readPublic(env, `ZITADEL_${suffix}`)

export const readRuntimeLoginSettings = (
  env: RuntimeEnv = getRuntimeEnv(),
): RuntimeLoginSettings => {
  const enabledValue = readPublic(env, 'ENABLE_OIDC_PLUGIN')
  const enabled = parseBoolean(enabledValue ?? readPublic(env, 'ENABLE_ZITADEL_PLUGIN'))
  const redirectUri = readOIDC(env, 'REDIRECT_URI')
  const clientID = readOIDC(env, 'CLIENT_ID')
  const declared = readPublic(env, 'OIDC_PROVIDER')?.toLowerCase()
  const usesZitadelNames = Object.keys(env).some(
    (name) => /^(?:MZINGA|PAYLOAD)_PUBLIC_ZITADEL_/.test(name) && nonEmpty(env[name]) !== undefined,
  )
  const provider: RuntimeProvider =
    declared === 'generic' || declared === 'keycloak' || declared === 'zitadel'
      ? declared
      : usesZitadelNames
        ? 'zitadel'
        : 'generic'
  const loginUrl = redirectUri ? loginUrlFor(redirectUri) : undefined
  return {
    // Same condition as the server: enabled, with a client ID and a login route.
    enabled: enabled && Boolean(clientID) && Boolean(loginUrl),
    loginUrl,
    provider,
  }
}
