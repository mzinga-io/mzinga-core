/**
 * @jest-environment node
 */
import type { Payload } from 'mzinga'

import { exportJWK, generateKeyPair, SignJWT } from 'jose'

import { clearDiscoveryCache } from './settings'
import { OIDCStrategy } from './strategy'

const ISSUER = 'https://sso.example.test/realms/mzinga'
const USERINFO = 'https://sso.example.test/userinfo'

const fetchMock = jest.fn()
global.fetch = fetchMock as any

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

const makeStrategy = (env: Record<string, string>, payload = makePayload(), options = {}) => {
  process.env = { ...OLD_ENV, ...env }
  const strategy = new OIDCStrategy(payload, 'users', {
    loggerOptions: { level: 'silent' },
    ...options,
  })
  const outcome = { fail: jest.fn(), success: jest.fn() }
  Object.assign(strategy, outcome)
  return { outcome, payload, strategy }
}

const cookieReq = (token = 'access-token', url = '/users/me') => ({
  headers: { cookie: `idp_token=${token}` },
  url,
})

// Userinfo answers, in order; discovery is answered separately (see beforeEach).
let userinfoResponses: { json: () => Promise<unknown>; ok: boolean; status: number }[] = []
const userinfo = (claims: Record<string, unknown>, ok = true, status = 200) =>
  userinfoResponses.push({ json: async () => claims, ok, status })

const OLD_ENV = process.env

const KEYCLOAK_ENV = {
  OIDC_PROVIDER: 'keycloak',
  PAYLOAD_PUBLIC_OIDC_ISSUER: ISSUER,
  PAYLOAD_PUBLIC_OIDC_USER_INFO: USERINFO,
}

describe('OIDCStrategy', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    userinfoResponses = []
    clearDiscoveryCache()
    // Discovery for the issuer; the explicit userinfo endpoint still wins.
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('/.well-known/openid-configuration')) {
        return {
          json: async () => ({ issuer: ISSUER, userinfo_endpoint: `${ISSUER}/discovered` }),
          ok: true,
        }
      }
      if ((url === USERINFO || url === `${ISSUER}/discovered`) && userinfoResponses.length) {
        return userinfoResponses.shift()
      }
      throw new Error(`unexpected fetch ${url}`)
    })
  })
  afterAll(() => {
    process.env = OLD_ENV
  })

  it('leaves requests without the session cookie to the other strategies', async () => {
    const { outcome, strategy } = makeStrategy(KEYCLOAK_ENV)
    await strategy.authenticate({
      headers: { authorization: 'JWT mzinga-token' },
      url: '/users/me',
    })
    expect(outcome.fail).toHaveBeenCalled()
    expect(outcome.success).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("doesn't call the provider for the init endpoint", async () => {
    const { outcome, strategy } = makeStrategy(KEYCLOAK_ENV)
    await strategy.authenticate(cookieReq('t', '/users/init'))
    expect(outcome.fail).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('ignores a cookie the provider refuses', async () => {
    const { outcome, strategy } = makeStrategy(KEYCLOAK_ENV)
    userinfo({}, false, 401)
    await strategy.authenticate(cookieReq())
    expect(outcome.fail).toHaveBeenCalled()
    expect(outcome.success).not.toHaveBeenCalled()
  })

  it('uses the discovered userinfo endpoint when none is set', async () => {
    const { outcome, payload, strategy } = makeStrategy({
      ...KEYCLOAK_ENV,
      PAYLOAD_PUBLIC_OIDC_USER_INFO: '',
    })
    userinfo({ email: 'a@example.test', sub: 's-1' })
    await strategy.authenticate(cookieReq())
    expect(fetchMock.mock.calls.map((c) => c[0])).toContain(`${ISSUER}/discovered`)
    expect(payload.create).toHaveBeenCalled()
    expect(outcome.success).toHaveBeenCalledWith(expect.objectContaining({ id: 'new-user' }))
  })

  it('creates a user with Keycloak realm roles, the issuer, and no protected fields from the claims', async () => {
    const { outcome, payload, strategy } = makeStrategy(KEYCLOAK_ENV)
    userinfo({
      email: 'new@example.test',
      id: 'injected-id',
      password: 'injected',
      realm_access: { roles: ['editor', 'offline_access'] },
      roles: ['admin'],
      sub: 's-new',
    })
    await strategy.authenticate(cookieReq())
    const { data, disableVerificationEmail } = payload.create.mock.calls[0][0]
    expect(disableVerificationEmail).toBe(true)
    expect(data).toEqual(
      expect.objectContaining({
        email: 'new@example.test',
        oidcIssuer: ISSUER,
        roles: ['editor'],
        sub: 's-new',
      }),
    )
    expect(data.id).toBeUndefined()
    expect(data.password).not.toBe('injected')
    expect(outcome.success).toHaveBeenCalledWith(
      expect.objectContaining({ _strategy: 'users-oidc', collection: 'users', id: 'new-user' }),
    )
  })

  it('finds users by issuer and sub, and gives the issuer to users created before 2.0', async () => {
    const payload = makePayload()
    payload.find.mockResolvedValueOnce({ docs: [{ id: 'u-1', roles: ['admin'], sub: 's-1' }] })
    const { outcome, strategy } = makeStrategy(KEYCLOAK_ENV, payload)
    userinfo({ given_name: 'Ada', sub: 's-1' })
    await strategy.authenticate(cookieReq())
    expect(payload.find.mock.calls[0][0].where).toEqual({
      and: [
        { sub: { equals: 's-1' } },
        { or: [{ oidcIssuer: { equals: ISSUER } }, { oidcIssuer: { exists: false } }] },
      ],
    })
    const { data, id } = payload.update.mock.calls[0][0]
    expect(id).toBe('u-1')
    expect(data).toEqual(
      expect.objectContaining({ given_name: 'Ada', oidcIssuer: ISSUER, sub: 's-1' }),
    )
    // No realm roles in the claims and the "keep" policy: roles are left alone.
    expect(data.roles).toBeUndefined()
    expect(outcome.success).toHaveBeenCalledWith(expect.objectContaining({ id: 'u-1' }))
  })

  it('refuses the login when several users have the same sub', async () => {
    const payload = makePayload()
    payload.find.mockResolvedValueOnce({ docs: [{ id: 'a' }, { id: 'b' }] })
    const { outcome, strategy } = makeStrategy(KEYCLOAK_ENV, payload)
    userinfo({ sub: 's-dup' })
    await strategy.authenticate(cookieReq())
    expect(outcome.success).toHaveBeenCalledWith(null)
    expect(payload.update).not.toHaveBeenCalled()
  })

  it('links by email only when the email is verified and the user has no other issuer', async () => {
    const payload = makePayload()
    payload.find
      .mockResolvedValueOnce({ docs: [] })
      .mockResolvedValueOnce({ docs: [{ email: 'x@example.test', id: 'legacy' }] })
    const { outcome, strategy } = makeStrategy(KEYCLOAK_ENV, payload)
    userinfo({ email: 'x@example.test', email_verified: true, sub: 's-x' })
    await strategy.authenticate(cookieReq())
    expect(payload.update.mock.calls[0][0].id).toBe('legacy')
    expect(outcome.success).toHaveBeenCalledWith(expect.objectContaining({ id: 'legacy' }))
  })

  it('never links an account that belongs to another issuer', async () => {
    const payload = makePayload()
    payload.find.mockResolvedValueOnce({ docs: [] }).mockResolvedValueOnce({
      docs: [{ email: 'x@example.test', id: 'other', oidcIssuer: 'https://other.test' }],
    })
    payload.create.mockRejectedValueOnce(
      Object.assign(new Error('taken'), { data: [{ field: 'email' }] }),
    )
    const { outcome, strategy } = makeStrategy(KEYCLOAK_ENV, payload)
    userinfo({ email: 'x@example.test', email_verified: true, sub: 's-x' })
    await strategy.authenticate(cookieReq())
    expect(payload.update).not.toHaveBeenCalled()
    expect(outcome.success).toHaveBeenCalledWith(null)
  })

  it("doesn't search by an unverified email", async () => {
    const payload = makePayload()
    const { strategy } = makeStrategy(KEYCLOAK_ENV, payload)
    userinfo({ email: 'x@example.test', email_verified: false, sub: 's-x' })
    await strategy.authenticate(cookieReq())
    expect(payload.find).toHaveBeenCalledTimes(1)
    expect(payload.create).toHaveBeenCalled()
  })

  it('skips the update when the user was synced within OIDC_SYNC_INTERVAL_MINUTES', async () => {
    const payload = makePayload()
    payload.find.mockResolvedValueOnce({
      docs: [{ id: 'u-1', oidcIssuer: ISSUER, oidcLastSync: new Date().toISOString(), sub: 's-1' }],
    })
    const { outcome, strategy } = makeStrategy(
      { ...KEYCLOAK_ENV, OIDC_SYNC_INTERVAL_MINUTES: '5' },
      payload,
    )
    userinfo({ sub: 's-1' })
    await strategy.authenticate(cookieReq())
    expect(payload.update).not.toHaveBeenCalled()
    expect(outcome.success).toHaveBeenCalledWith(
      expect.objectContaining({ _strategy: 'users-oidc', id: 'u-1' }),
    )
  })

  it('matches by sub only when no issuer is configured (1.x behaviour)', async () => {
    const payload = makePayload()
    const { strategy } = makeStrategy({ PAYLOAD_PUBLIC_ZITADEL_USER_INFO: USERINFO }, payload)
    userinfo({ sub: 's-1' })
    await strategy.authenticate(cookieReq())
    expect(payload.find.mock.calls[0][0].where).toEqual({ sub: { equals: 's-1' } })
    expect(payload.create.mock.calls[0][0].data.oidcIssuer).toBeUndefined()
  })

  it('reads the Zitadel roles metadata with the Zitadel preset and applies the field mappings', async () => {
    const payload = makePayload()
    const { strategy } = makeStrategy(
      { OIDC_PROVIDER: 'zitadel', PAYLOAD_PUBLIC_OIDC_USER_INFO: USERINFO },
      payload,
      { fieldsMappings: [{ from: 'given_name', to: 'firstName' }] },
    )
    userinfo({
      given_name: 'Ada',
      sub: 's-z',
      'urn:zitadel:iam:user:metadata': { roles: Buffer.from('editor,unknown').toString('base64') },
    })
    await strategy.authenticate(cookieReq())
    const { data } = payload.create.mock.calls[0][0]
    expect(data.firstName).toBe('Ada')
    expect(data.roles).toEqual(['editor'])
  })

  it('continues without a user when the provider is unreachable', async () => {
    const { outcome, strategy } = makeStrategy({ PAYLOAD_PUBLIC_OIDC_USER_INFO: USERINFO })
    fetchMock.mockRejectedValueOnce(new Error('ECONNREFUSED'))
    await strategy.authenticate(cookieReq())
    expect(outcome.success).toHaveBeenCalledWith(null)
  })
})

describe('OIDCStrategy: concurrent requests', () => {
  const duplicateEmail = Object.assign(new Error('duplicate'), { data: [{ field: 'email' }] })
  beforeEach(() => {
    fetchMock.mockReset()
    userinfoResponses = []
    clearDiscoveryCache()
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('/.well-known/openid-configuration')) {
        return { json: async () => ({ issuer: ISSUER }), ok: true }
      }
      if (url === USERINFO && userinfoResponses.length) return userinfoResponses.shift()
      throw new Error(`unexpected fetch ${url}`)
    })
  })
  afterAll(() => {
    process.env = OLD_ENV
  })

  it('uses the user another request created meanwhile', async () => {
    const { outcome, payload, strategy } = makeStrategy(KEYCLOAK_ENV)
    payload.find
      .mockResolvedValueOnce({ docs: [] })
      .mockResolvedValueOnce({ docs: [{ id: 'u-raced', sub: 's-1' }] })
    payload.create.mockRejectedValueOnce(duplicateEmail)
    userinfo({ email: 'race@example.test', sub: 's-1' })
    await strategy.authenticate(cookieReq())
    expect(outcome.success).toHaveBeenCalledWith(expect.objectContaining({ id: 'u-raced' }))
  })

  it("doesn't write the user when nothing changed", async () => {
    const { outcome, payload, strategy } = makeStrategy(KEYCLOAK_ENV)
    const stored = {
      email: 'same@example.test',
      id: 'u-1',
      oidcIssuer: ISSUER,
      oidcLastSync: '2026-01-01T00:00:00.000Z',
      roles: [{ id: 'editor' }],
      sub: 's-1',
    }
    payload.find.mockResolvedValueOnce({ docs: [stored] })
    userinfo({ email: 'same@example.test', realm_access: { roles: ['editor'] }, sub: 's-1' })
    await strategy.authenticate(cookieReq())
    expect(payload.update).not.toHaveBeenCalled()
    expect(outcome.success).toHaveBeenCalledWith(expect.objectContaining({ id: 'u-1' }))
  })

  it('uses the stored user when a parallel request is writing it', async () => {
    const { outcome, payload, strategy } = makeStrategy(KEYCLOAK_ENV)
    payload.find.mockResolvedValueOnce({ docs: [{ id: 'u-1', sub: 's-1' }] })
    payload.update.mockRejectedValueOnce(
      Object.assign(new Error('Write conflict during plan execution'), { code: 112 }),
    )
    userinfo({ email: 'new@example.test', sub: 's-1' })
    await strategy.authenticate(cookieReq())
    expect(payload.update).toHaveBeenCalled()
    expect(outcome.success).toHaveBeenCalledWith(expect.objectContaining({ id: 'u-1' }))
  })

  it('still refuses when the email belongs to another identity', async () => {
    const { outcome, payload, strategy } = makeStrategy(KEYCLOAK_ENV)
    payload.create.mockRejectedValueOnce(duplicateEmail)
    userinfo({ email: 'taken@example.test', sub: 's-1' })
    await strategy.authenticate(cookieReq())
    expect(outcome.success).toHaveBeenCalledWith(null)
  })
})

describe('OIDCStrategy: roles from the session token', () => {
  const JWKS_URI = `${ISSUER}/certs`
  let keys: Awaited<ReturnType<typeof generateKeyPair>>
  let otherKeys: Awaited<ReturnType<typeof generateKeyPair>>
  let jwks: { keys: unknown[] }

  const sessionToken = (
    claims: Record<string, unknown> = {},
    { issuer = ISSUER, key = keys.privateKey }: { issuer?: string; key?: CryptoKey } = {},
  ) =>
    new SignJWT({ azp: 'mzinga-bo', realm_access: { roles: ['admin'] }, ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'key-1' })
      .setIssuedAt()
      .setIssuer(issuer)
      .setSubject(String(claims.sub ?? 's-1'))
      .setExpirationTime('5m')
      .sign(key)

  const ENV = { ...KEYCLOAK_ENV, PAYLOAD_PUBLIC_OIDC_CLIENT_ID: 'mzinga-bo' }

  beforeAll(async () => {
    keys = await generateKeyPair('RS256', { extractable: true })
    otherKeys = await generateKeyPair('RS256', { extractable: true })
    jwks = {
      keys: [{ ...(await exportJWK(keys.publicKey)), alg: 'RS256', kid: 'key-1', use: 'sig' }],
    }
  })

  beforeEach(() => {
    fetchMock.mockReset()
    userinfoResponses = []
    clearDiscoveryCache()
    fetchMock.mockImplementation(async (url: string) => {
      if (url.endsWith('/.well-known/openid-configuration')) {
        return { json: async () => ({ issuer: ISSUER, jwks_uri: JWKS_URI }), ok: true }
      }
      if (url === JWKS_URI) return { json: async () => jwks, ok: true, status: 200 }
      if (url === USERINFO && userinfoResponses.length) return userinfoResponses.shift()
      throw new Error(`unexpected fetch ${url}`)
    })
  })
  afterAll(() => {
    process.env = OLD_ENV
  })

  const createdRoles = (payload: { create: jest.Mock }) =>
    payload.create.mock.calls[0][0].data.roles

  it('reads the roles claim from the verified token when userinfo lacks it', async () => {
    const { outcome, payload, strategy } = makeStrategy(ENV)
    userinfo({ email: 'kc@example.test', sub: 's-1' })
    await strategy.authenticate(cookieReq(await sessionToken()))
    expect(createdRoles(payload)).toStrictEqual(['admin'])
    expect(outcome.success).toHaveBeenCalledWith(expect.objectContaining({ id: 'new-user' }))
  })

  it.each([
    ['signed with another key', () => sessionToken({}, { key: otherKeys.privateKey })],
    ['from another issuer', () => sessionToken({}, { issuer: 'https://other.example.test' })],
    ['for another subject', () => sessionToken({ sub: 's-2' })],
    ['issued to another client', () => sessionToken({ azp: 'other-client' })],
  ])('ignores the token roles when it is %s', async (_label, token) => {
    const { outcome, payload, strategy } = makeStrategy(ENV)
    userinfo({ email: 'kc@example.test', sub: 's-1' })
    await strategy.authenticate(cookieReq(await token()))
    // No roles read: the collection's default applies.
    expect(createdRoles(payload)).toBeUndefined()
    expect(outcome.success).toHaveBeenCalledWith(expect.objectContaining({ id: 'new-user' }))
  })

  it('prefers the userinfo claim and leaves the token alone', async () => {
    const { payload, strategy } = makeStrategy(ENV)
    userinfo({ email: 'kc@example.test', realm_access: { roles: ['editor'] }, sub: 's-1' })
    await strategy.authenticate(cookieReq(await sessionToken()))
    expect(createdRoles(payload)).toStrictEqual(['editor'])
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).not.toContain(JWKS_URI)
  })
})
