/**
 * @jest-environment node
 */
import type { Payload } from 'mzinga'

import { exportJWK, generateKeyPair, SignJWT } from 'jose'

import { isServiceAccountToken, OIDCBearerStrategy } from './bearer'
import { clearDiscoveryCache } from './settings'

const ISSUER = 'https://sso.example.test/realms/mzinga'
const JWKS_URI = `${ISSUER}/protocol/openid-connect/certs`
const INTROSPECTION_URI = `${ISSUER}/protocol/openid-connect/token/introspect`
const USERINFO_URI = `${ISSUER}/protocol/openid-connect/userinfo`
const AUDIENCE = 'mzinga-api'

const OLD_ENV = process.env

const fetchMock = jest.fn()
global.fetch = fetchMock as any

const BEARER_ENV = {
  OIDC_AUDIENCE: AUDIENCE,
  OIDC_PROVIDER: 'keycloak',
  PAYLOAD_PUBLIC_OIDC_ISSUER: ISSUER,
}

const makePayload = () =>
  ({
    collections: {
      users: {
        config: {
          fields: [
            { name: 'roles', defaultValue: ['public'], options: ['admin', 'editor', 'public'] },
            // Added by the plugin.
            { name: 'sub' },
            { name: 'oidcIssuer' },
            { name: 'oidcLastSync' },
            { name: 'email' },
            { name: 'firstName' },
          ],
        },
      },
    },
    create: jest.fn(async ({ data }) => ({ id: 'new-user', ...data })),
    find: jest.fn(async () => ({ docs: [] })),
    update: jest.fn(async ({ data, id }) => ({ id, ...data })),
  }) as unknown as Payload & { create: jest.Mock; find: jest.Mock; update: jest.Mock }

const makeStrategy = (env: Record<string, string>, options = {}, payload = makePayload()) => {
  process.env = { ...OLD_ENV, ...env }
  const strategy = new OIDCBearerStrategy(payload, 'users', {
    loggerOptions: { level: 'silent' },
    ...options,
  })
  const outcome = { fail: jest.fn(), success: jest.fn() }
  Object.assign(strategy, outcome)
  return { outcome, payload, strategy }
}

const bearerReq = (token: string) => ({ headers: { authorization: `Bearer ${token}` } })

const response = (body: unknown, status = 200) => ({
  json: async () => body,
  ok: status >= 200 && status < 300,
  status,
})

let keys: Awaited<ReturnType<typeof generateKeyPair>>
let otherKeys: Awaited<ReturnType<typeof generateKeyPair>>
let jwks: { keys: Record<string, unknown>[] }
let introspectionResult: Record<string, unknown>
let userinfoResult: Record<string, unknown> | undefined

const sign = (
  claims: Record<string, unknown> = {},
  {
    alg = 'RS256',
    audience = AUDIENCE,
    expiresIn = '5m',
    issuer = ISSUER,
    key = keys.privateKey as any,
    kid = 'key-1',
  }: {
    alg?: string
    audience?: string
    expiresIn?: number | string
    issuer?: string
    key?: any
    kid?: string
  } = {},
) => {
  const jwt = new SignJWT({ email: 'user@example.test', email_verified: true, ...claims })
    .setProtectedHeader({ alg, kid })
    .setIssuedAt()
    .setSubject(String(claims.sub ?? 'user-1'))
    .setExpirationTime(expiresIn)
  if (issuer) jwt.setIssuer(issuer)
  if (audience) jwt.setAudience(audience)
  return jwt.sign(key)
}

describe('OIDCBearerStrategy', () => {
  beforeAll(async () => {
    keys = await generateKeyPair('RS256', { extractable: true })
    otherKeys = await generateKeyPair('RS256', { extractable: true })
    jwks = {
      keys: [{ ...(await exportJWK(keys.publicKey)), alg: 'RS256', kid: 'key-1', use: 'sig' }],
    }
  })

  beforeEach(() => {
    fetchMock.mockReset()
    clearDiscoveryCache()
    introspectionResult = { active: false }
    userinfoResult = undefined
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/.well-known/openid-configuration')) {
        return response({
          introspection_endpoint: INTROSPECTION_URI,
          issuer: ISSUER,
          jwks_uri: JWKS_URI,
          userinfo_endpoint: USERINFO_URI,
        })
      }
      if (url === JWKS_URI) return response(jwks)
      if (url === INTROSPECTION_URI && init?.method === 'POST') return response(introspectionResult)
      if (url === USERINFO_URI) return userinfoResult ? response(userinfoResult) : response({}, 401)
      throw new Error(`unexpected fetch ${url}`)
    })
  })

  afterAll(() => {
    process.env = OLD_ENV
  })

  it('leaves requests without a bearer token to the other strategies', async () => {
    const { outcome, strategy } = makeStrategy(BEARER_ENV)
    await strategy.authenticate({ headers: { authorization: 'users API-Key abc' } })
    await strategy.authenticate({ headers: {} })
    expect(outcome.fail).toHaveBeenCalledTimes(2)
    expect(outcome.success).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('is disabled without an audience', async () => {
    const { outcome, strategy } = makeStrategy({ ...BEARER_ENV, OIDC_AUDIENCE: '' })
    expect(strategy.enabled).toBe(false)
    await strategy.authenticate(bearerReq(await sign()))
    expect(outcome.fail).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("leaves Mzinga's own tokens and other issuers' tokens to the jwt strategy", async () => {
    const { outcome, strategy } = makeStrategy(BEARER_ENV)
    const secret = new TextEncoder().encode('mzinga-secret-mzinga-secret-mzinga')
    await strategy.authenticate(
      bearerReq(await sign({}, { alg: 'HS256', issuer: '', key: secret })),
    )
    await strategy.authenticate(bearerReq(await sign({}, { issuer: 'https://other.example.test' })))
    await strategy.authenticate(bearerReq('not-a-jwt'))
    expect(outcome.fail).toHaveBeenCalledTimes(3)
    expect(outcome.success).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('accepts a valid access token and syncs the user with its roles', async () => {
    const { outcome, payload, strategy } = makeStrategy(BEARER_ENV)
    await strategy.authenticate(
      bearerReq(await sign({ realm_access: { roles: ['editor', 'offline_access'] } })),
    )
    expect(fetchMock.mock.calls.map((c) => c[0])).toContain(JWKS_URI)
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'users',
        data: expect.objectContaining({ oidcIssuer: ISSUER, roles: ['editor'], sub: 'user-1' }),
      }),
    )
    expect(outcome.success).toHaveBeenCalledWith(
      expect.objectContaining({ _strategy: 'users-oidc-bearer', id: 'new-user' }),
    )
  })

  it('accepts the audience in an array', async () => {
    const { outcome, strategy } = makeStrategy(BEARER_ENV)
    const token = await new SignJWT({ email: 'user@example.test', email_verified: true })
      .setProtectedHeader({ alg: 'RS256', kid: 'key-1' })
      .setIssuer(ISSUER)
      .setAudience(['account', AUDIENCE])
      .setSubject('user-1')
      .setExpirationTime('5m')
      .sign(keys.privateKey)
    await strategy.authenticate(bearerReq(token))
    expect(outcome.success).toHaveBeenCalledWith(expect.objectContaining({ id: 'new-user' }))
  })

  it.each([
    ['another audience', () => sign({}, { audience: 'another-api' })],
    ['no audience', () => sign({}, { audience: '' })],
    ['an expired token', () => sign({}, { expiresIn: Math.floor(Date.now() / 1000) - 120 })],
    ['an unknown signing key', () => sign({}, { key: otherKeys.privateKey })],
    [
      'a symmetric algorithm',
      () =>
        sign(
          {},
          { alg: 'HS256', key: new TextEncoder().encode('client-secret-client-secret-1234') },
        ),
    ],
  ])('refuses %s without falling back to another strategy', async (_, makeToken) => {
    const { outcome, payload, strategy } = makeStrategy(BEARER_ENV)
    await strategy.authenticate(bearerReq(await makeToken()))
    expect(outcome.success).toHaveBeenCalledWith(null)
    expect(outcome.fail).not.toHaveBeenCalled()
    expect(payload.create).not.toHaveBeenCalled()
  })

  it('ends unauthenticated when the JWKS cannot be fetched', async () => {
    const { outcome, strategy } = makeStrategy(BEARER_ENV)
    fetchMock.mockImplementation(async () => {
      throw new Error('network down')
    })
    await strategy.authenticate(bearerReq(await sign()))
    expect(outcome.success).toHaveBeenCalledWith(null)
  })

  it('applies resolveRoles before filtering unknown roles', async () => {
    const resolveRoles = jest.fn(async ({ roles }) =>
      roles.map((role: string) => (role === 'content-manager' ? 'editor' : role)),
    )
    const { payload, strategy } = makeStrategy(BEARER_ENV, { resolveRoles })
    await strategy.authenticate(
      bearerReq(await sign({ realm_access: { roles: ['content-manager', 'unknown'] } })),
    )
    expect(resolveRoles).toHaveBeenCalledWith(
      expect.objectContaining({ payload, roles: ['content-manager', 'unknown'] }),
    )
    expect(payload.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ roles: ['editor'] }) }),
    )
  })

  describe('tokens without a profile', () => {
    // Zitadel access tokens: client_id, no email.
    const profileLessToken = (sub = 'user-1') =>
      sign({ client_id: 'mzinga', email: undefined, email_verified: undefined, sub })

    it('read the profile from userinfo with the token, once per token', async () => {
      userinfoResult = {
        email: 'user@example.test',
        email_verified: true,
        iss: 'https://ignored.example.test',
        sub: 'user-1',
      }
      const { outcome, payload, strategy } = makeStrategy(BEARER_ENV)
      const token = await profileLessToken()
      await strategy.authenticate(bearerReq(token))
      await strategy.authenticate(bearerReq(token))
      const calls = fetchMock.mock.calls.filter((c) => c[0] === USERINFO_URI)
      expect(calls).toHaveLength(1)
      expect(calls[0][1].headers.Authorization).toBe(`Bearer ${token}`)
      expect(payload.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            email: 'user@example.test',
            oidcIssuer: ISSUER,
            sub: 'user-1',
          }),
        }),
      )
      expect(outcome.success).toHaveBeenCalledWith(expect.objectContaining({ id: 'new-user' }))
    })

    it('ignore a userinfo answer for another subject', async () => {
      userinfoResult = { email: 'other@example.test', email_verified: true, sub: 'someone-else' }
      const { outcome, payload, strategy } = makeStrategy(BEARER_ENV)
      await strategy.authenticate(bearerReq(await profileLessToken()))
      expect(payload.create).not.toHaveBeenCalled()
      expect(outcome.success).toHaveBeenCalledWith(null)
    })
  })

  describe('service accounts', () => {
    const serviceToken = () =>
      sign({
        client_id: 'reporting',
        email: undefined,
        preferred_username: 'service-account-reporting',
        realm_access: { roles: ['editor'] },
        sub: 'svc-1',
      })

    it('tells service-account tokens apart', () => {
      expect(isServiceAccountToken({ preferred_username: 'service-account-x', sub: 'a' })).toBe(
        true,
      )
      expect(isServiceAccountToken({ client_id: 'x', sub: 'a' })).toBe(true)
      expect(isServiceAccountToken({ client_id: 'x', email: 'a@example.test', sub: 'a' })).toBe(
        false,
      )
      expect(isServiceAccountToken({ email: 'a@example.test', sub: 'a' })).toBe(false)
      expect(isServiceAccountToken({ sub: 'a' })).toBe(true)
    })

    it('refuses them without a resolver and never creates a user', async () => {
      const { outcome, payload, strategy } = makeStrategy(BEARER_ENV)
      await strategy.authenticate(bearerReq(await serviceToken()))
      expect(outcome.success).toHaveBeenCalledWith(null)
      expect(payload.create).not.toHaveBeenCalled()
    })

    it('returns the principal of the resolver, with the mapped roles', async () => {
      const resolve = jest.fn(async ({ claims, roles }) => ({
        collection: 'api-clients',
        id: claims.client_id,
        roles,
      }))
      const { outcome, payload, strategy } = makeStrategy(BEARER_ENV, {
        serviceAccounts: { resolve },
      })
      await strategy.authenticate(bearerReq(await serviceToken()))
      expect(resolve).toHaveBeenCalledWith(expect.objectContaining({ payload, roles: ['editor'] }))
      expect(outcome.success).toHaveBeenCalledWith({
        collection: 'api-clients',
        id: 'reporting',
        roles: ['editor'],
      })
      expect(payload.create).not.toHaveBeenCalled()
    })
  })

  describe('opaque tokens', () => {
    const INTROSPECTION_ENV = {
      ...BEARER_ENV,
      OIDC_CLIENT_SECRET: 'test-secret',
      OIDC_INTROSPECTION: 'true',
      PAYLOAD_PUBLIC_OIDC_CLIENT_ID: 'mzinga',
    }

    it('are left to the other strategies without introspection', async () => {
      const { outcome, strategy } = makeStrategy(BEARER_ENV)
      await strategy.authenticate(bearerReq('opaque-token'))
      expect(outcome.fail).toHaveBeenCalled()
      expect(fetchMock).not.toHaveBeenCalled()
    })

    it('are introspected with the client credentials and cached', async () => {
      introspectionResult = {
        active: true,
        aud: AUDIENCE,
        email: 'user@example.test',
        email_verified: true,
        exp: Math.floor(Date.now() / 1000) + 300,
        iss: ISSUER,
        sub: 'user-1',
      }
      const { outcome, strategy } = makeStrategy(INTROSPECTION_ENV)
      await strategy.authenticate(bearerReq('opaque-token'))
      await strategy.authenticate(bearerReq('opaque-token'))
      const calls = fetchMock.mock.calls.filter((c) => c[0] === INTROSPECTION_URI)
      expect(calls).toHaveLength(1)
      expect(calls[0][1].headers.Authorization).toBe(
        `Basic ${Buffer.from('mzinga:test-secret').toString('base64')}`,
      )
      expect(calls[0][1].body).toContain('token=opaque-token')
      expect(outcome.success).toHaveBeenCalledTimes(2)
      expect(outcome.success).toHaveBeenCalledWith(expect.objectContaining({ id: 'new-user' }))
    })

    it.each([
      ['inactive', { active: false }],
      ['for another audience', { active: true, aud: 'another-api', sub: 'user-1' }],
      ['from another issuer', { active: true, iss: 'https://other.example.test', sub: 'user-1' }],
      ['expired', { active: true, exp: Math.floor(Date.now() / 1000) - 120, sub: 'user-1' }],
    ])('are refused when %s', async (_, result) => {
      introspectionResult = result
      const { outcome, payload, strategy } = makeStrategy(INTROSPECTION_ENV)
      await strategy.authenticate(bearerReq('opaque-token'))
      expect(outcome.success).toHaveBeenCalledWith(null)
      expect(payload.create).not.toHaveBeenCalled()
    })
  })
})
