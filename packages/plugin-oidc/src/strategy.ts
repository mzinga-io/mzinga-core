import type { Payload } from 'mzinga'

import { readEnv } from 'mzinga/dist/utilities/env'
import { Strategy } from 'passport'
import { pino } from 'pino'

import type { RolesSourceConfig } from './roles'
import type { OIDCSettings } from './settings'
import type { FieldMapping, MissingRolesPolicy, OIDCClaims } from './userSync'

import { readCookie } from './loginTransaction'
import { readRolesSourceConfig } from './roles'
import { PROVIDER_PRESETS, readSettings, withDiscovery } from './settings'
import { OIDCUserSync } from './userSync'

const describeError = (err: unknown): string =>
  err instanceof Error ? `${err.name}: ${err.message}` : String(err)

export type OIDCStrategyOptions = {
  fieldsMappings?: FieldMapping[]
  loggerOptions?: pino.LoggerOptions
  missingRolesPolicy?: MissingRolesPolicy
  /** Maps provider roles to Mzinga roles after `OIDC_ROLES_MAPPING`, for example through role aliases. */
  resolveRoles?: (args: {
    claims: OIDCClaims
    payload: Payload
    roles: string[]
  }) => Promise<string[]>
  /** Where roles come from; falls back to the OIDC_ROLES_* variables, then the provider preset. */
  roles?: Partial<RolesSourceConfig>
  /** Overrides of the settings read from the environment. */
  settings?: Partial<OIDCSettings>
}

/** Reads `OIDC_FIELDS_MAPPINGS`, a JSON array of `{ from, to, decode? }`. */
export const readFieldsMappings = (
  env: Record<string, string | undefined> = process.env,
  logger?: { warn: (message: string) => void },
): FieldMapping[] | undefined => {
  const raw = env.OIDC_FIELDS_MAPPINGS?.trim()
  if (!raw) return undefined
  try {
    const parsed = JSON.parse(raw)
    if (
      Array.isArray(parsed) &&
      parsed.every((m) => m && typeof m.from === 'string' && typeof m.to === 'string')
    ) {
      return parsed
    }
  } catch {
    // reported below
  }
  logger?.warn(
    'OIDC_FIELDS_MAPPINGS must be a JSON array of { "from": "...", "to": "..." }: ignored',
  )
  return undefined
}

/**
 * Cookie flow: reads the access token stored by `OIDCRoutes`, loads the
 * userinfo and logs the matching Mzinga user in (creating or updating it).
 * Requests without the cookie are left to the other strategies (Mzinga JWT,
 * API keys, bearer tokens).
 */
export class OIDCStrategy extends Strategy {
  readonly collectionSlug: string
  readonly logger: pino.Logger
  readonly settings: OIDCSettings
  readonly sync: OIDCUserSync

  constructor(
    readonly ctx: Payload,
    collectionSlug: string,
    options: OIDCStrategyOptions = {},
  ) {
    super()
    this.name = 'oidc'
    this.collectionSlug = collectionSlug
    this.logger = pino({
      level: readEnv('LOG_LEVEL') || 'info',
      name: 'oidc',
      ...options.loggerOptions,
    })
    this.settings = { ...readSettings(process.env, this.logger), ...options.settings }
    this.sync = new OIDCUserSync(ctx, {
      collectionSlug,
      fieldsMappings: options.fieldsMappings ?? readFieldsMappings(process.env, this.logger) ?? [],
      issuer: this.settings.issuer,
      logger: this.logger,
      missingRolesPolicy:
        options.missingRolesPolicy || (process.env.OIDC_MISSING_ROLES_POLICY as MissingRolesPolicy),
      resolveRoles: options.resolveRoles
        ? (roles, claims) => options.resolveRoles({ claims, payload: ctx, roles })
        : undefined,
      rolesConfig: readRolesSourceConfig(
        options.roles,
        process.env,
        this.logger,
        PROVIDER_PRESETS[this.settings.provider],
      ),
      strategyName: this.name,
      syncIntervalMinutes: this.settings.syncIntervalMinutes,
    })
  }

  /**
   * Passport doesn't await strategies, so an error escaping this method would
   * be an unhandled rejection, which stops the Node process. Every failure is
   * logged and the request continues without a user.
   */
  async authenticate(req: any): Promise<void> {
    try {
      await this.authenticateRequest(req)
    } catch (err) {
      this.logger.error(`Authentication failed, continuing without a user: ${describeError(err)}`)
      this.success(null)
    }
  }

  async authenticateRequest(req: any): Promise<void> {
    if (req.user) {
      this.success(req.user)
      return
    }
    // `init` only says whether a first user exists: no need to call the provider.
    if (req.url === `/${this.collectionSlug}/init`) {
      this.fail()
      return
    }
    const idpToken = readCookie(req, this.settings.cookieName)
    if (!idpToken) {
      // Not an OIDC session: let the next strategy try.
      this.fail()
      return
    }
    const settings = await withDiscovery(this.settings)
    if (!settings.userInfoEndpoint) {
      this.logger.warn(
        'No userinfo endpoint configured (PAYLOAD_PUBLIC_OIDC_USER_INFO or PAYLOAD_PUBLIC_OIDC_ISSUER)',
      )
      this.fail()
      return
    }
    const response = await fetch(settings.userInfoEndpoint, {
      headers: { Authorization: `Bearer ${idpToken}` },
    })
    if (!response.ok) {
      this.logger.info(
        `The userinfo endpoint answered ${response.status}: the session cookie is ignored`,
      )
      this.fail()
      return
    }
    const claims = await response.json()
    const user = await this.sync.resolveUser(claims)
    if (!user) {
      this.success(null)
      return
    }
    this.success(user)
  }
}

/** @deprecated Use `OIDCStrategy`. Will be removed in Mzinga 3.0. */
export const ZitadelStrategy = OIDCStrategy
