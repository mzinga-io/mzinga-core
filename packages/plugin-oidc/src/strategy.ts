import type { Payload } from 'mzinga'

import type { JoseModule } from './jose'

import { readEnv } from 'mzinga/dist/utilities/env'
import { Strategy } from 'passport'
import { pino } from 'pino'

import type { RolesSourceConfig } from './roles'
import type { OIDCSettings } from './settings'
import type { FieldMapping, MissingRolesPolicy, OIDCClaims } from './userSync'

import { loadJose } from './jose'
import { readCookie } from './loginTransaction'
import { getByPath, readRolesSourceConfig } from './roles'
import { PROVIDER_PRESETS, readSettings, withDiscovery } from './settings'
import { ALLOWED_ALGORITHMS, CLOCK_TOLERANCE_SECONDS } from './tokenChecks'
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
  private jwks?: ReturnType<JoseModule['createRemoteJWKSet']>
  private jwksUri?: string
  readonly logger: pino.Logger
  readonly rolesConfig: RolesSourceConfig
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
    this.rolesConfig = readRolesSourceConfig(
      options.roles,
      process.env,
      this.logger,
      PROVIDER_PRESETS[this.settings.provider],
    )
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
      rolesConfig: this.rolesConfig,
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
    const user = await this.userForToken(idpToken)
    if (user === undefined) {
      this.fail()
      return
    }
    this.success(user)
  }

  /**
   * The Mzinga user of an access token, created or updated from the userinfo response.
   * `undefined` when the provider can't be asked or refuses the token, `null` when the
   * provider knows the user but Mzinga doesn't let them in.
   */
  async userForToken(idpToken: string): Promise<any> {
    const settings = await withDiscovery(this.settings)
    if (!settings.userInfoEndpoint) {
      this.logger.warn(
        'No userinfo endpoint configured (MZINGA_PUBLIC_OIDC_USER_INFO or MZINGA_PUBLIC_OIDC_ISSUER)',
      )
      return undefined
    }
    const response = await fetch(settings.userInfoEndpoint, {
      headers: { Authorization: `Bearer ${idpToken}` },
    })
    if (!response.ok) {
      this.logger.info(
        `The userinfo endpoint answered ${response.status}: the session cookie is ignored`,
      )
      return undefined
    }
    const claims = await this.withRolesFromAccessToken(idpToken, await response.json())
    return (await this.sync.resolveUser(claims)) || null
  }

  /**
   * Some providers put the roles claim in the access token only: Keycloak's
   * realm roles mapper, for one, leaves "Add to userinfo" off. When the roles
   * claim is missing from the userinfo response and the session token is a
   * JWT, the claim is read from the token, after checking it: signature
   * against the issuer's JWKS (asymmetric algorithms only), issuer, expiry,
   * the same `sub` as the userinfo response, and `azp` (when present) equal
   * to this client. Only the roles claim is taken from the token.
   */
  async withRolesFromAccessToken(token: string, claims: OIDCClaims): Promise<OIDCClaims> {
    const path = this.rolesConfig.source === 'claim' ? this.rolesConfig.claim : undefined
    if (!path || !claims || getByPath(claims, path) !== undefined) return claims
    if (token.split('.').length !== 3) return claims
    try {
      const settings = await withDiscovery(this.settings)
      if (!settings.issuer || !settings.jwksUri) return claims
      const { createRemoteJWKSet, jwtVerify } = loadJose()
      if (!this.jwks || this.jwksUri !== settings.jwksUri) {
        // Cached by jose; refetched when a token has an unknown `kid`.
        this.jwks = createRemoteJWKSet(new URL(settings.jwksUri))
        this.jwksUri = settings.jwksUri
      }
      const { payload } = await jwtVerify(token, this.jwks, {
        algorithms: ALLOWED_ALGORITHMS,
        clockTolerance: CLOCK_TOLERANCE_SECONDS,
        issuer: settings.issuer,
        requiredClaims: ['exp', 'sub'],
      })
      if (payload.sub !== claims.sub) {
        this.logger.warn('The session token and the userinfo response name different subjects')
        return claims
      }
      if (payload.azp !== undefined && settings.clientID && payload.azp !== settings.clientID) {
        this.logger.info('The session token was issued to another client: roles not read from it')
        return claims
      }
      const roles = getByPath(payload, path)
      // getByPath tries the whole path as a key first.
      return roles === undefined ? claims : { ...claims, [path]: roles }
    } catch (err) {
      this.logger.info(`Roles not read from the session token: ${describeError(err)}`)
      return claims
    }
  }
}

/** @deprecated Use `OIDCStrategy`. Will be removed in Mzinga 3.0. */
export const ZitadelStrategy = OIDCStrategy
