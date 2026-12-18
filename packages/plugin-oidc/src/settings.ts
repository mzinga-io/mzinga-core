/**
 * OIDC settings: environment variables (new names first, the Zitadel names
 * as deprecated fallback), provider presets and issuer discovery.
 */

import { resetEnvDeprecationWarnings, warnDeprecatedEnvOnce } from 'mzinga/dist/utilities/env'

export type OIDCProvider = 'generic' | 'keycloak' | 'zitadel'

export type OIDCSettings = {
  audience?: string
  authorizeEndpoint?: string
  clientID?: string
  clientSecret?: string
  cookieDomain?: string
  cookieName: string
  cookieSameSite: 'lax' | 'none' | 'strict'
  cookieSecure: boolean
  /** `true` when the plugin is switched on (`MZINGA_PUBLIC_ENABLE_OIDC_PLUGIN`). */
  enabled: boolean
  introspection: boolean
  introspectionEndpoint?: string
  issuer?: string
  jwksUri?: string
  /** Zitadel only: adds the organisation scope to the login request. */
  organizationId?: string
  provider: OIDCProvider
  redirectUri?: string
  scope: string
  /** Minimum minutes between two profile and role updates of the same user (0: every request). */
  syncIntervalMinutes: number
  tokenEndpoint?: string
  userInfoEndpoint?: string
}

type Env = Record<string, string | undefined>

type Logger = { warn: (message: string) => void }

export const DEFAULT_COOKIE_NAME = 'idp_token'

export const ZITADEL_DEFAULT_SCOPE = 'openid email profile urn:zitadel:iam:user:metadata'
export const GENERIC_DEFAULT_SCOPE = 'openid email profile'

/**
 * Public settings: `MZINGA_PUBLIC_OIDC_<NAME>`, then the deprecated
 * `PAYLOAD_PUBLIC_OIDC_<NAME>` and `PAYLOAD_PUBLIC_ZITADEL_<NAME>`.
 */
const PUBLIC_SETTINGS = {
  authorizeEndpoint: 'AUTHORIZE_ENDPOINT',
  clientID: 'CLIENT_ID',
  cookieName: 'COOKIE_NAME',
  cookieSameSite: 'COOKIE_SAMESITE',
  cookieSecure: 'COOKIE_SECURE',
  organizationId: 'ORGANIZATION_ID',
  redirectUri: 'REDIRECT_URI',
  tokenEndpoint: 'TOKEN_ENDPOINT',
  userInfoEndpoint: 'USER_INFO',
} as const

/**
 * Warns once per name. Shares the set with Mzinga's startup report, so a
 * name it already listed isn't reported again.
 */
const warnOnce = (logger: Logger | undefined, name: string, replacement: string) => {
  if (logger) warnDeprecatedEnvOnce(name, replacement, logger)
}

/** Only for tests. */
export const resetDeprecationWarnings = (): void => resetEnvDeprecationWarnings()

const nonEmpty = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim()
  return trimmed ? trimmed : undefined
}

/** Reads the first set name; warns once when only a deprecated name is set. */
export const readPublicSetting = (
  suffix: string,
  env: Env = process.env,
  logger?: Logger,
): string | undefined => {
  const current = `MZINGA_PUBLIC_OIDC_${suffix}`
  const value = nonEmpty(env[current]) ?? nonEmpty(env[`PAYLOAD_PUBLIC_OIDC_${suffix}`])
  if (value !== undefined) return value
  const legacyName = `PAYLOAD_PUBLIC_ZITADEL_${suffix}`
  const legacy = nonEmpty(env[legacyName])
  if (legacy !== undefined) warnOnce(logger, legacyName, current)
  return legacy
}

export const parseBoolean = (value: string | undefined, fallback = false): boolean => {
  if (value === undefined) return fallback
  return ['1', 'on', 'true', 'yes'].includes(value.trim().toLowerCase())
}

const parseSameSite = (value: string | undefined): OIDCSettings['cookieSameSite'] => {
  const normalised = value?.trim().toLowerCase()
  return normalised === 'strict' || normalised === 'none' ? normalised : 'lax'
}

const usesLegacyZitadelNames = (env: Env): boolean =>
  Object.keys(env).some((name) => name.startsWith('PAYLOAD_PUBLIC_ZITADEL_') && nonEmpty(env[name]))

/**
 * `OIDC_PROVIDER` selects the preset. Without it, deployments that still use
 * the Zitadel variable names keep the Zitadel defaults they had in 1.x.
 */
export const readProvider = (env: Env = process.env, logger?: Logger): OIDCProvider => {
  const raw = nonEmpty(env.OIDC_PROVIDER)?.toLowerCase()
  if (raw === 'generic' || raw === 'keycloak' || raw === 'zitadel') return raw
  if (raw) logger?.warn(`Unknown OIDC_PROVIDER '${raw}': using 'generic'`)
  if (!raw && usesLegacyZitadelNames(env)) return 'zitadel'
  return 'generic'
}

export type ProviderPreset = {
  rolesClaim?: string
  rolesSource?: 'claim' | 'zitadel-metadata'
  scope: string
}

export const PROVIDER_PRESETS: Record<OIDCProvider, ProviderPreset> = {
  generic: { scope: GENERIC_DEFAULT_SCOPE },
  keycloak: {
    rolesClaim: 'realm_access.roles',
    rolesSource: 'claim',
    scope: GENERIC_DEFAULT_SCOPE,
  },
  zitadel: { rolesSource: 'zitadel-metadata', scope: ZITADEL_DEFAULT_SCOPE },
}

export const readSettings = (env: Env = process.env, logger?: Logger): OIDCSettings => {
  const provider = readProvider(env, logger)
  const read = (key: keyof typeof PUBLIC_SETTINGS) =>
    readPublicSetting(PUBLIC_SETTINGS[key], env, logger)

  const enabledValue =
    nonEmpty(env.MZINGA_PUBLIC_ENABLE_OIDC_PLUGIN) ??
    nonEmpty(env.PAYLOAD_PUBLIC_ENABLE_OIDC_PLUGIN)
  let enabled = parseBoolean(enabledValue)
  if (
    enabledValue === undefined &&
    nonEmpty(env.PAYLOAD_PUBLIC_ENABLE_ZITADEL_PLUGIN) !== undefined
  ) {
    warnOnce(logger, 'PAYLOAD_PUBLIC_ENABLE_ZITADEL_PLUGIN', 'MZINGA_PUBLIC_ENABLE_OIDC_PLUGIN')
    enabled = parseBoolean(env.PAYLOAD_PUBLIC_ENABLE_ZITADEL_PLUGIN)
  }

  const syncInterval = Number(nonEmpty(env.OIDC_SYNC_INTERVAL_MINUTES) ?? 0)

  return {
    audience: nonEmpty(env.OIDC_AUDIENCE),
    authorizeEndpoint: read('authorizeEndpoint'),
    clientID: read('clientID'),
    clientSecret: nonEmpty(env.OIDC_CLIENT_SECRET),
    cookieDomain:
      nonEmpty(env.MZINGA_PUBLIC_COOKIE_DOMAIN) ?? nonEmpty(env.PAYLOAD_PUBLIC_COOKIE_DOMAIN),
    cookieName: read('cookieName') ?? DEFAULT_COOKIE_NAME,
    cookieSameSite: parseSameSite(read('cookieSameSite')),
    cookieSecure: parseBoolean(read('cookieSecure')),
    enabled,
    introspection: parseBoolean(env.OIDC_INTROSPECTION),
    introspectionEndpoint: nonEmpty(env.OIDC_INTROSPECTION_ENDPOINT),
    issuer: nonEmpty(env.MZINGA_PUBLIC_OIDC_ISSUER) ?? nonEmpty(env.PAYLOAD_PUBLIC_OIDC_ISSUER),
    jwksUri: nonEmpty(env.OIDC_JWKS_URI),
    organizationId: provider === 'zitadel' ? read('organizationId') : undefined,
    provider,
    redirectUri: read('redirectUri'),
    scope:
      nonEmpty(env.MZINGA_PUBLIC_OIDC_SCOPE) ??
      nonEmpty(env.PAYLOAD_PUBLIC_OIDC_SCOPE) ??
      PROVIDER_PRESETS[provider].scope,
    syncIntervalMinutes: Number.isFinite(syncInterval) && syncInterval > 0 ? syncInterval : 0,
    tokenEndpoint: read('tokenEndpoint'),
    userInfoEndpoint: read('userInfoEndpoint'),
  }
}

export type DiscoveryDocument = {
  authorization_endpoint?: string
  introspection_endpoint?: string
  issuer?: string
  jwks_uri?: string
  token_endpoint?: string
  userinfo_endpoint?: string
}

const DISCOVERY_TTL_MS = 60 * 60 * 1000
const discoveryCache = new Map<string, { document: DiscoveryDocument; expires: number }>()

/** Only for tests. */
export const clearDiscoveryCache = (): void => discoveryCache.clear()

/** Loads `<issuer>/.well-known/openid-configuration`, cached for an hour. */
export const discover = async (issuer: string, now = Date.now()): Promise<DiscoveryDocument> => {
  const cached = discoveryCache.get(issuer)
  if (cached && cached.expires > now) return cached.document
  const url = `${issuer.replace(/\/+$/, '')}/.well-known/openid-configuration`
  const response = await fetch(url, { headers: { Accept: 'application/json' } })
  if (!response.ok) {
    throw new Error(`OIDC discovery failed: ${url} answered ${response.status}`)
  }
  const document = (await response.json()) as DiscoveryDocument
  if (document.issuer && document.issuer.replace(/\/+$/, '') !== issuer.replace(/\/+$/, '')) {
    throw new Error(`OIDC discovery failed: ${url} is for issuer ${document.issuer}`)
  }
  discoveryCache.set(issuer, { document, expires: now + DISCOVERY_TTL_MS })
  return document
}

/**
 * Fills the endpoints that aren't set explicitly from the issuer's discovery
 * document. Explicit settings always win. Without an issuer the settings are
 * returned unchanged.
 */
export const withDiscovery = async (settings: OIDCSettings): Promise<OIDCSettings> => {
  if (!settings.issuer) return settings
  const document = await discover(settings.issuer)
  return {
    ...settings,
    authorizeEndpoint: settings.authorizeEndpoint ?? document.authorization_endpoint,
    introspectionEndpoint: settings.introspectionEndpoint ?? document.introspection_endpoint,
    jwksUri: settings.jwksUri ?? document.jwks_uri,
    tokenEndpoint: settings.tokenEndpoint ?? document.token_endpoint,
    userInfoEndpoint: settings.userInfoEndpoint ?? document.userinfo_endpoint,
  }
}
