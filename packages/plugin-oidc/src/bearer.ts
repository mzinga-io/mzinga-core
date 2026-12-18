import type { Payload } from 'mzinga'
import type { JoseModule, JWTPayload } from './jose'

import crypto from 'crypto'
import { readEnv } from 'mzinga/dist/utilities/env'
import { Strategy } from 'passport'
import { pino } from 'pino'

import type { RolesSourceConfig } from './roles'
import type { OIDCSettings } from './settings'
import type { FieldMapping, MissingRolesPolicy, OIDCClaims } from './userSync'

import { loadJose } from './jose'
import { readRolesSourceConfig } from './roles'
import { PROVIDER_PRESETS, readSettings, withDiscovery } from './settings'
import { readFieldsMappings } from './strategy'
import { OIDCUserSync } from './userSync'

/** Asymmetric algorithms only: no `none`, no HMAC (the client secret is not a signing key). */
export const ALLOWED_ALGORITHMS = [
  'RS256',
  'RS384',
  'RS512',
  'PS256',
  'PS384',
  'PS512',
  'ES256',
  'ES384',
  'ES512',
  'EdDSA',
]

const CLOCK_TOLERANCE_SECONDS = 30
const TOKEN_CACHE_MS = 60 * 1000
const TOKEN_CACHE_MAX = 1000

export type ServiceAccountOptions = {
  /** Tells service-account tokens apart from user tokens. Defaults to `isServiceAccountToken`. */
  isServiceAccount?: (claims: OIDCClaims) => boolean
  /**
   * Returns the principal for a service account (for example an `api-clients`
   * document, with `collection` set), or null to refuse the token. Without a
   * resolver, service-account tokens are refused.
   */
  resolve?: (args: { claims: OIDCClaims; payload: Payload; roles: string[] }) => Promise<any>
}

export type OIDCBearerStrategyOptions = {
  fieldsMappings?: FieldMapping[]
  loggerOptions?: pino.LoggerOptions
  missingRolesPolicy?: MissingRolesPolicy
  /** Maps provider roles to Mzinga roles after `OIDC_ROLES_MAPPING`, for example through role aliases. */
  resolveRoles?: (args: {
    claims: OIDCClaims
    payload: Payload
    roles: string[]
  }) => Promise<string[]>
  roles?: Partial<RolesSourceConfig>
  serviceAccounts?: ServiceAccountOptions
  settings?: Partial<OIDCSettings>
}

/**
 * Default test, run after the userinfo lookup: Keycloak service accounts have
 * a `service-account-` username, and no human user comes without an email
 * (Zitadel machine users, Keycloak clients). Override with
 * `serviceAccounts.isServiceAccount` when needed.
 */
export const isServiceAccountToken = (claims: OIDCClaims): boolean =>
  String(claims.preferred_username || '').startsWith('service-account-') || !claims.email

const describeError = (err: unknown): string =>
  err instanceof Error ? `${err.name}: ${err.message}` : String(err)

const readBearer = (req: any): string | undefined => {
  const header: string | undefined = req?.get?.('Authorization') ?? req?.headers?.authorization
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return undefined
  const token = header.slice('Bearer '.length).trim()
  return token || undefined
}

const looksLikeJWT = (token: string): boolean => token.split('.').length === 3

const tokenKey = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('base64url')

/** Small per-token cache: entries live at most `TOKEN_CACHE_MS`, never beyond the token's expiry. */
class TokenCache<T> {
  private entries = new Map<string, { expires: number; value: T }>()

  get(token: string, now: number): { value: T } | undefined {
    const entry = this.entries.get(tokenKey(token))
    return entry && entry.expires > now ? { value: entry.value } : undefined
  }

  set(token: string, value: T, exp: unknown, now: number): void {
    if (this.entries.size >= TOKEN_CACHE_MAX) {
      this.entries.delete(this.entries.keys().next().value)
    }
    const expires =
      typeof exp === 'number' ? Math.min(now + TOKEN_CACHE_MS, exp * 1000) : now + TOKEN_CACHE_MS
    this.entries.set(tokenKey(token), { expires, value })
  }
}

const audienceMatches = (aud: unknown, audience: string): boolean =>
  Array.isArray(aud) ? aud.includes(audience) : aud === audience

/**
 * `Authorization: Bearer <access token>` issued by the configured OIDC
 * provider (J1). JWT access tokens are verified locally against the issuer's
 * JWKS (signature, issuer, mandatory audience, expiry and not-before); opaque
 * tokens are introspected when `OIDC_INTROSPECTION=true`. Tokens from another
 * issuer, Mzinga's own JWTs and API keys are left to the other strategies.
 */
export class OIDCBearerStrategy extends Strategy {
  private introspectionCache = new TokenCache<OIDCClaims | null>()
  private jwks?: ReturnType<JoseModule['createRemoteJWKSet']>
  private jwksUri?: string
  private userinfoCache = new TokenCache<OIDCClaims>()
  readonly logger: pino.Logger
  readonly settings: OIDCSettings
  readonly sync: OIDCUserSync

  constructor(
    readonly ctx: Payload,
    readonly collectionSlug: string,
    private readonly options: OIDCBearerStrategyOptions = {},
  ) {
    super()
    this.name = 'oidc-bearer'
    this.logger = pino({
      level: readEnv('LOG_LEVEL') || 'info',
      name: 'oidc-bearer',
      ...options.loggerOptions,
    })
    this.settings = { ...readSettings(process.env, this.logger), ...options.settings }
    if (!this.settings.issuer || !this.settings.audience) {
      this.logger.warn(
        'Bearer tokens are disabled: set PAYLOAD_PUBLIC_OIDC_ISSUER and OIDC_AUDIENCE',
      )
    }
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

  get enabled(): boolean {
    return Boolean(this.settings.issuer && this.settings.audience)
  }

  /** Passport doesn't await strategies: never let an error escape. */
  async authenticate(req: any): Promise<void> {
    try {
      await this.authenticateRequest(req)
    } catch (err) {
      this.logger.error(
        `Bearer authentication failed, continuing without a user: ${describeError(err)}`,
      )
      this.success(null)
    }
  }

  async authenticateRequest(req: any): Promise<void> {
    if (req.user) {
      this.success(req.user)
      return
    }
    const token = readBearer(req)
    if (!token || !this.enabled) {
      this.fail()
      return
    }
    let claims: OIDCClaims | null
    if (looksLikeJWT(token)) {
      let unverified: JWTPayload
      try {
        unverified = loadJose().decodeJwt(token)
      } catch {
        this.fail()
        return
      }
      if (unverified.iss !== this.settings.issuer) {
        // Mzinga's own JWT, or a token for someone else: not ours to judge.
        this.fail()
        return
      }
      claims = await this.verifyJWT(token)
    } else if (this.settings.introspection) {
      claims = await this.introspect(token)
    } else {
      this.fail()
      return
    }
    if (!claims) {
      this.success(null)
      return
    }
    const principal = await this.resolvePrincipal(await this.withUserinfo(token, claims))
    this.success(principal || null)
  }

  private async getJWKS(): Promise<ReturnType<JoseModule['createRemoteJWKSet']>> {
    const settings = await withDiscovery(this.settings)
    if (!settings.jwksUri) {
      throw new Error('No JWKS URI: set PAYLOAD_PUBLIC_OIDC_ISSUER (discovery) or OIDC_JWKS_URI')
    }
    if (!this.jwks || this.jwksUri !== settings.jwksUri) {
      // Cached by jose; refetched when a token has an unknown `kid`.
      this.jwks = loadJose().createRemoteJWKSet(new URL(settings.jwksUri))
      this.jwksUri = settings.jwksUri
    }
    return this.jwks
  }

  async verifyJWT(token: string): Promise<OIDCClaims | null> {
    const { errors, jwtVerify } = loadJose()
    try {
      const { payload } = await jwtVerify(token, await this.getJWKS(), {
        algorithms: ALLOWED_ALGORITHMS,
        audience: this.settings.audience,
        clockTolerance: CLOCK_TOLERANCE_SECONDS,
        issuer: this.settings.issuer,
        requiredClaims: ['exp', 'sub'],
      })
      return payload as OIDCClaims
    } catch (err) {
      if (err instanceof errors.JOSEError) {
        this.logger.info(`Bearer token refused: ${err.code}`)
        return null
      }
      throw err
    }
  }

  async introspect(token: string, now = Date.now()): Promise<OIDCClaims | null> {
    const cached = this.introspectionCache.get(token, now)
    if (cached) return cached.value
    const settings = await withDiscovery(this.settings)
    if (!settings.introspectionEndpoint || !settings.clientID || !settings.clientSecret) {
      throw new Error(
        'Introspection needs the introspection endpoint, PAYLOAD_PUBLIC_OIDC_CLIENT_ID and OIDC_CLIENT_SECRET',
      )
    }
    const response = await fetch(settings.introspectionEndpoint, {
      body: new URLSearchParams({ token, token_type_hint: 'access_token' }).toString(),
      headers: {
        Authorization: `Basic ${Buffer.from(
          `${encodeURIComponent(settings.clientID)}:${encodeURIComponent(settings.clientSecret)}`,
        ).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      method: 'POST',
    })
    if (!response.ok) {
      throw new Error(`The introspection endpoint answered ${response.status}`)
    }
    const result = await response.json()
    const nowSeconds = Math.floor(now / 1000)
    let claims: OIDCClaims | null = result
    if (result?.active !== true || !result.sub) {
      claims = null
    } else if (
      typeof result.exp === 'number' &&
      result.exp + CLOCK_TOLERANCE_SECONDS < nowSeconds
    ) {
      claims = null
    } else if (result.iss && result.iss !== settings.issuer) {
      claims = null
    } else if (result.aud !== undefined && !audienceMatches(result.aud, settings.audience)) {
      claims = null
    }
    if (!claims) this.logger.info('Bearer token refused by introspection')
    this.introspectionCache.set(token, claims, claims?.exp, now)
    return claims
  }

  /**
   * Access tokens often carry no profile (Zitadel never puts the email in
   * them): when the email is missing, the profile comes from the userinfo
   * endpoint, called with the token itself. The verified token claims
   * (`sub`, `iss`, `aud`, `exp`) always win.
   */
  async withUserinfo(token: string, claims: OIDCClaims, now = Date.now()): Promise<OIDCClaims> {
    if (claims.email) return claims
    const cached = this.userinfoCache.get(token, now)
    if (cached) return cached.value
    const settings = await withDiscovery(this.settings)
    let merged = claims
    if (settings.userInfoEndpoint) {
      const response = await fetch(settings.userInfoEndpoint, {
        headers: { Authorization: `Bearer ${token}` },
      })
      const info = response.ok ? await response.json() : undefined
      if (!response.ok) {
        this.logger.info(
          `Userinfo answered ${response.status} for a bearer token of sub = ${claims.sub}`,
        )
      } else if (info?.sub !== claims.sub) {
        this.logger.warn(`Userinfo returned another subject for sub = ${claims.sub}: ignored`)
      } else {
        merged = {
          ...claims,
          ...info,
          aud: claims.aud,
          exp: claims.exp,
          iss: claims.iss,
          sub: claims.sub,
        }
      }
    }
    this.userinfoCache.set(token, merged, claims.exp, now)
    return merged
  }

  /** A stored user (J2) or, for service accounts, the resolver's principal (J3). */
  async resolvePrincipal(claims: OIDCClaims): Promise<any> {
    const isServiceAccount = (
      this.options.serviceAccounts?.isServiceAccount || isServiceAccountToken
    )(claims)
    if (!isServiceAccount) {
      return this.sync.resolveUser(claims)
    }
    const resolve = this.options.serviceAccounts?.resolve
    if (!resolve) {
      this.logger.info(
        `Service-account token for sub = ${claims.sub} refused: no resolver configured`,
      )
      return null
    }
    const roles = (await this.sync.rolesFor(claims)) || []
    return resolve({ claims, payload: this.ctx, roles })
  }
}
