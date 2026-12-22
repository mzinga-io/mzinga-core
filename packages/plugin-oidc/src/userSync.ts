import type { Payload } from 'mzinga'

import crypto from 'crypto'

import type { RolesSourceConfig } from './roles'

import { extractProviderRoles } from './roles'

export type FieldMapping = {
  decode?: boolean
  from: string
  to: string
}

export type MissingRolesPolicy = 'default' | 'keep'

export type UserSyncLogger = {
  debug: (message: string) => void
  error: (message: string) => void
  warn: (message: string) => void
}

export type UserSyncOptions = {
  collectionSlug: string
  fieldsMappings?: FieldMapping[]
  /** Issuer stored next to `sub`. Without it users are matched by `sub` only (1.x behaviour). */
  issuer?: string
  logger: UserSyncLogger
  missingRolesPolicy?: MissingRolesPolicy
  /**
   * Maps provider roles (after `OIDC_ROLES_MAPPING`) to Mzinga roles, for
   * example through the `oidcAliases` of role records. Runs before unknown
   * roles are dropped.
   */
  resolveRoles?: (roles: string[], claims: OIDCClaims) => Promise<string[]> | string[]
  rolesConfig: RolesSourceConfig
  /** Name of the passport strategy, stored in `user._strategy` as `<collection>-<name>`. */
  strategyName: string
  /** Minimum minutes between two profile and role updates of the same user (0: every login). */
  syncIntervalMinutes?: number
}

export type OIDCClaims = Record<string, any> & { sub?: string }

/** Fields an identity provider must never set on a user. */
const PROTECTED_FIELDS = [
  '_id',
  '_strategy',
  '_verificationToken',
  '_verified',
  'apiKey',
  'apiKeyIndex',
  'collection',
  'createdAt',
  'enableAPIKey',
  'hash',
  'id',
  'lockUntil',
  'loginAttempts',
  'oidcIssuer',
  'oidcLastSync',
  'password',
  'resetPasswordExpiration',
  'resetPasswordToken',
  'roles',
  'salt',
  'sub',
  'updatedAt',
]

const describeError = (err: unknown): string =>
  err instanceof Error ? `${err.name}: ${err.message}` : String(err)

/** Mzinga's ValidationError for a unique email that is already taken. */
/** MongoDB write conflict (code 112) between concurrent transactions. */
const isWriteConflict = (err: any): boolean =>
  err?.code === 112 ||
  err?.codeName === 'WriteConflict' ||
  (Array.isArray(err?.errorLabels) && err.errorLabels.includes('TransientTransactionError')) ||
  /write conflict/i.test(String(err?.message || ''))

/** A value as stored: relationships by ID, `undefined` and `null` alike. */
const comparable = (value: unknown): string =>
  JSON.stringify(
    Array.isArray(value)
      ? value.map((v) => (v && typeof v === 'object' && 'id' in v ? (v as any).id : v))
      : (value ?? null),
  )

const isDuplicateEmailError = (err: any): boolean =>
  Array.isArray(err?.data) && err.data.some((d) => d?.field === 'email')

/**
 * Finds, creates and updates the Mzinga user for an OIDC identity. Used by the
 * cookie flow (userinfo claims) and by bearer tokens (access token claims).
 */
export class OIDCUserSync {
  constructor(
    private readonly payload: Payload,
    readonly options: UserSyncOptions,
  ) {}

  private get logger(): UserSyncLogger {
    return this.options.logger
  }

  private get slug(): string {
    return this.options.collectionSlug
  }

  createPassword(
    length = 32,
    wishlist = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz~!@-#$',
  ): string {
    return Array.from(crypto.randomFillSync(new Uint32Array(length)))
      .map((x) => wishlist[x % wishlist.length])
      .join('')
  }

  /** Profile data from the claims, after `fieldsMappings`, without protected fields. */
  profileFrom(claims: OIDCClaims): Record<string, unknown> {
    const result: Record<string, unknown> = { ...claims }
    for (const mapping of this.options.fieldsMappings || []) {
      if (!(mapping.from && claims[mapping.from])) {
        continue
      }
      result[mapping.to] = mapping.decode
        ? Buffer.from(String(claims[mapping.from]), 'base64').toString('utf8')
        : claims[mapping.from]
    }
    for (const field of PROTECTED_FIELDS) {
      delete result[field]
    }
    return result
  }

  private getRolesField(): any {
    const fields: any[] = this.payload.collections?.[this.slug]?.config?.fields || []
    return fields.find((f) => f?.name === 'roles')
  }

  private getAllowedRoles(): string[] | undefined {
    const options = this.getRolesField()?.options
    if (!Array.isArray(options)) {
      return undefined
    }
    return options.map((o) => (typeof o === 'string' ? o : o?.value))
  }

  private getDefaultRoles(): string[] | undefined {
    const defaultValue = this.getRolesField()?.defaultValue
    const value = typeof defaultValue === 'function' ? defaultValue({}) : defaultValue
    if (value === undefined || value === null) {
      return undefined
    }
    return Array.isArray(value) ? value : [value]
  }

  /**
   * Returns the roles to store for the user, or undefined to leave them as
   * they are. Unknown roles are dropped with a warning instead of failing the
   * login.
   */
  async rolesFor(claims: OIDCClaims): Promise<string[] | undefined> {
    let roles = extractProviderRoles(claims, this.options.rolesConfig, this.logger)
    if (this.options.resolveRoles && roles.length) {
      roles = Array.from(new Set(await this.options.resolveRoles(roles, claims)))
    }
    const allowedRoles = this.getAllowedRoles()
    if (allowedRoles && roles.length) {
      const unknownRoles = roles.filter((r) => !allowedRoles.includes(r))
      if (unknownRoles.length) {
        this.logger.warn(
          `Ignoring unknown role(s) for sub = ${claims.sub}: ${unknownRoles.join(', ')}`,
        )
        roles = roles.filter((r) => allowedRoles.includes(r))
      }
    }
    if (roles.length) {
      return roles
    }
    if (this.options.missingRolesPolicy === 'default') {
      return this.getDefaultRoles()
    }
    return undefined
  }

  /**
   * Users with this `sub`: those of the configured issuer, plus users that have
   * a `sub` but no issuer yet (created before issuers were stored), which get
   * the issuer at this login.
   */
  async findBySub(claims: OIDCClaims): Promise<any[]> {
    const { issuer } = this.options
    const result = await this.payload.find({
      collection: this.slug,
      depth: 0,
      where: issuer
        ? {
            and: [
              { sub: { equals: claims.sub } },
              { or: [{ oidcIssuer: { equals: issuer } }, { oidcIssuer: { exists: false } }] },
            ],
          }
        : { sub: { equals: claims.sub } },
    })
    return result.docs || []
  }

  /**
   * Links an existing account by email only when the provider says the address
   * is verified. Otherwise anyone holding an unverified copy of an existing
   * user's email would take over that account and its roles. An account that
   * is already linked to another issuer is never relinked.
   */
  async findByVerifiedEmail(claims: OIDCClaims): Promise<any[]> {
    if (!claims.email || claims.email_verified !== true) {
      this.logger.debug('Skipping email search: the email is missing or not verified')
      return []
    }
    let docs: any[] = []
    try {
      const result = await this.payload.find({
        collection: this.slug,
        depth: 0,
        where: { email: { equals: claims.email } },
      })
      docs = result.docs || []
    } catch {
      // The collection may have no email field.
      return []
    }
    const { issuer } = this.options
    return docs.filter((doc) => {
      if (issuer && doc.oidcIssuer && doc.oidcIssuer !== issuer) {
        this.logger.warn(
          `Not linking sub = ${claims.sub} to user ${doc.id}: that user belongs to another identity provider`,
        )
        return false
      }
      return true
    })
  }

  private isFresh(doc: any, claims: OIDCClaims): boolean {
    const minutes = this.options.syncIntervalMinutes || 0
    if (!minutes || !doc.oidcLastSync || doc.sub !== claims.sub) {
      return false
    }
    if (this.options.issuer && doc.oidcIssuer !== this.options.issuer) {
      return false
    }
    const last = new Date(doc.oidcLastSync).getTime()
    return Number.isFinite(last) && Date.now() - last < minutes * 60 * 1000
  }

  /**
   * Whether `data` would change a field of the stored user. Claims that aren't
   * fields of the collection and the sync timestamp don't count; relationship
   * values are compared by ID.
   */
  changes(existing: any, data: Record<string, unknown>): boolean {
    const fields = new Set(
      (this.payload.collections?.[this.slug]?.config?.fields || [])
        .map((field: any) => field?.name)
        .filter(Boolean),
    )
    return Object.entries(data).some(
      ([name, value]) =>
        name !== 'oidcLastSync' &&
        fields.has(name) &&
        comparable(existing?.[name]) !== comparable(value),
    )
  }

  private identityFields(claims: OIDCClaims, roles: string[] | undefined): Record<string, unknown> {
    return {
      ...(roles ? { roles } : {}),
      ...(this.options.issuer ? { oidcIssuer: this.options.issuer } : {}),
      oidcLastSync: new Date().toISOString(),
      sub: claims.sub,
    }
  }

  private asAuthenticated(doc: any): any {
    return { ...doc, _strategy: `${this.slug}-${this.options.strategyName}`, collection: this.slug }
  }

  /**
   * Returns the authenticated user for the claims (found, linked or created),
   * or null when the login must be refused.
   */
  async resolveUser(claims: OIDCClaims): Promise<any> {
    if (!claims?.sub) {
      this.logger.error("The identity has no 'sub': refusing to log in")
      return null
    }
    let docs = await this.findBySub(claims)
    if (!docs.length) {
      docs = await this.findByVerifiedEmail(claims)
    }
    if (docs.length > 1) {
      this.logger.error(`Found ${docs.length} users for sub = ${claims.sub}: refusing to log in`)
      return null
    }
    const roles = await this.rolesFor(claims)
    if (docs.length) {
      const existing = docs[0]
      if (this.isFresh(existing, claims)) {
        return this.asAuthenticated(existing)
      }
      const data = { ...this.profileFrom(claims), ...this.identityFields(claims, roles) }
      if (!this.changes(existing, data)) {
        // Nothing to sync: no write, so parallel requests don't conflict.
        return this.asAuthenticated(existing)
      }
      this.logger.debug(`User found (id = ${existing.id}). Updating it`)
      try {
        const updated = await this.payload.update({
          collection: this.slug,
          data,
          id: existing.id,
        })
        return this.asAuthenticated(updated)
      } catch (err) {
        if (!isWriteConflict(err)) throw err
        // A parallel request of the same session is writing the same sync:
        // the identity is confirmed, so the stored user is used as it is.
        this.logger.debug(`Concurrent update of user ${existing.id}: using the stored user`)
        return this.asAuthenticated(existing)
      }
    }
    try {
      const created = await this.payload.create({
        collection: this.slug,
        data: {
          ...this.profileFrom(claims),
          ...this.identityFields(claims, roles),
          password: this.createPassword(),
        },
        disableVerificationEmail: true,
      })
      this.logger.debug(`No user found. Created one (id = ${created.id})`)
      return this.asAuthenticated(created)
    } catch (err) {
      if (isDuplicateEmailError(err)) {
        // Another request for the same identity (the admin panel sends
        // several at once after the first login) created the user meanwhile.
        const raced = await this.findBySub(claims)
        if (raced.length === 1) {
          return this.asAuthenticated(raced[0])
        }
        this.logger.error(
          `Refusing login for sub = ${claims.sub}: another user already has this email, ` +
            "and the identity provider doesn't report it as verified, so the accounts aren't linked. " +
            "Verify the email in the identity provider, or set 'sub' on the existing user.",
        )
        return null
      }
      throw new Error(`Cannot create the user for sub = ${claims.sub}: ${describeError(err)}`)
    }
  }
}
