import type { MockIdP } from './shared'

import payload from '../../packages/mzinga/src'
import { initPayloadTest } from '../helpers/configHelpers'
import {
  createLoginTransaction,
  serializeLoginTransaction,
} from '../../packages/plugin-oidc/src/loginTransaction'
import { OIDCRoutes } from '../../packages/plugin-oidc/src/routes'
import { audience, authEvents, knownClientID, postsSlug, startMockIdP, usersSlug } from './shared'

let apiUrl: string
let idp: MockIdP
const OLD_ENV = { ...process.env }

const me = async (headers: Record<string, string>) => {
  const response = await fetch(`${apiUrl}/${usersSlug}/me`, { headers })
  return { body: await response.json(), status: response.status }
}

const readPosts = async (headers: Record<string, string>) =>
  (await fetch(`${apiUrl}/${postsSlug}`, { headers })).status

describe('@mzinga/plugin-oidc with the Mzinga auth chain', () => {
  beforeAll(async () => {
    idp = await startMockIdP()
    Object.assign(process.env, {
      OIDC_AUDIENCE: audience,
      OIDC_PROVIDER: 'keycloak',
      PAYLOAD_PUBLIC_OIDC_ISSUER: idp.issuer,
      PAYLOAD_PUBLIC_OIDC_REDIRECT_URI: 'http://localhost:3000/oauth/oidc/callback',
    })
    const { serverURL } = await initPayloadTest({ __dirname, init: { local: false } })
    apiUrl = `${serverURL}/api`
  })

  afterAll(async () => {
    process.env = OLD_ENV
    await idp.close()
    if (typeof payload.db.destroy === 'function') {
      await payload.db.destroy(payload)
    }
  })

  describe('bearer tokens', () => {
    it('log in and create the user from a valid access token', async () => {
      const token = await idp.sign({
        email: 'bearer@example.test',
        email_verified: true,
        realm_access: { roles: ['editor', 'offline_access'] },
        sub: 'bearer-user',
      })
      const { body, status } = await me({ Authorization: `Bearer ${token}` })
      expect(status).toBe(200)
      expect(body.user).toMatchObject({ email: 'bearer@example.test', roles: ['editor'] })
      expect(await readPosts({ Authorization: `Bearer ${token}` })).toBe(200)

      const { docs } = await payload.find({
        collection: usersSlug,
        where: { sub: { equals: 'bearer-user' } },
      })
      expect(docs).toHaveLength(1)
      expect(docs[0]).toMatchObject({ oidcIssuer: idp.issuer, roles: ['editor'] })
    })

    it('read the profile from userinfo when the token has no email', async () => {
      const token = await idp.sign({ client_id: 'spa', sub: 'profile-less-user' })
      idp.userinfo.set(token, {
        email: 'profile-less@example.test',
        email_verified: true,
        sub: 'profile-less-user',
      })
      const { body } = await me({ Authorization: `Bearer ${token}` })
      expect(body.user).toMatchObject({ email: 'profile-less@example.test' })
    })

    it('refuse a token for another audience', async () => {
      const token = await idp.sign(
        { email: 'other-aud@example.test', email_verified: true, sub: 'other-aud' },
        { audience: 'another-api' },
      )
      const { body, status } = await me({ Authorization: `Bearer ${token}` })
      expect(status).toBe(200)
      expect(body.user).toBeNull()
      expect(await readPosts({ Authorization: `Bearer ${token}` })).toBe(403)
    })

    it('map service accounts through the resolver and refuse unknown ones', async () => {
      const known = await idp.sign({
        client_id: knownClientID,
        preferred_username: `service-account-${knownClientID}`,
        realm_access: { roles: ['editor'] },
        sub: 'svc-known',
      })
      const unknown = await idp.sign({
        client_id: 'unknown-client',
        preferred_username: 'service-account-unknown-client',
        sub: 'svc-unknown',
      })
      expect(await readPosts({ Authorization: `Bearer ${known}` })).toBe(200)
      expect(await readPosts({ Authorization: `Bearer ${unknown}` })).toBe(403)
      const { totalDocs } = await payload.find({
        collection: usersSlug,
        where: { sub: { in: ['svc-known', 'svc-unknown'] } },
      })
      expect(totalDocs).toBe(0)
    })
  })

  describe('the session cookie', () => {
    it('logs the user in through userinfo', async () => {
      idp.userinfo.set('cookie-access-token', {
        email: 'cookie@example.test',
        email_verified: true,
        realm_access: { roles: ['admin'] },
        sub: 'cookie-user',
      })
      const { body } = await me({ Cookie: 'idp_token=cookie-access-token' })
      expect(body.user).toMatchObject({ email: 'cookie@example.test', roles: ['admin'] })
    })
  })

  describe('the login callback', () => {
    const originalFetch = global.fetch
    afterEach(() => {
      global.fetch = originalFetch
    })

    const callback = async (accessToken: string) => {
      const routes: Record<string, any> = {}
      const secret = 'callback-secret'
      OIDCRoutes({ get: (path, handler) => (routes[path] = handler) } as any, undefined, {
        clientID: 'int-client',
        secret,
        tokenEndpoint: 'http://token.example.test/token',
      })
      global.fetch = ((url, init) =>
        String(url).startsWith('http://token.example.test')
          ? Promise.resolve(new Response(JSON.stringify({ access_token: accessToken })))
          : originalFetch(url, init)) as any
      const tx = createLoginTransaction('/admin')
      const res: any = {}
      for (const name of ['clearCookie', 'cookie', 'send', 'set', 'status', 'type'])
        res[name] = () => res
      res.redirect = (_, location) => (res.location = location)
      const req: any = {
        cookies: { idp_token_tx: serializeLoginTransaction(tx, secret) },
        query: { code: 'code', state: tx.state },
      }
      authEvents.length = 0
      await routes['/oauth/oidc/callback'](req, res)
      expect(req.user).toBeUndefined()
      return res.location
    }

    it('reports the login to the afterAuthEvent hooks, once', async () => {
      idp.userinfo.set('callback-token', {
        email: 'callback@example.test',
        email_verified: true,
        realm_access: { roles: ['editor'] },
        sub: 'callback-user',
      })
      expect(await callback('callback-token')).toBe('/admin')
      const login = {
        caller: 'callback@example.test',
        event: 'login',
        method: 'oidc',
        reason: undefined,
        user: 'callback@example.test',
      }
      expect(authEvents).toEqual([login])
      // Later requests of the session aren't logins.
      await me({ Cookie: 'idp_token=callback-token' })
      expect(authEvents).toEqual([login])
    })

    it('completes the login when the provider refuses the token afterwards', async () => {
      expect(await callback('unknown-token')).toBe('/admin')
      expect(authEvents).toEqual([])
    })
  })

  describe("Mzinga's own credentials keep working", () => {
    beforeAll(async () => {
      await payload.create({
        collection: usersSlug,
        data: {
          apiKey: 'oidc-int-test-api-key',
          email: 'local@example.test',
          enableAPIKey: true,
          password: 'local-password',
        },
      })
    })

    it('with a Mzinga token, as JWT and as Bearer', async () => {
      const response = await fetch(`${apiUrl}/${usersSlug}/login`, {
        body: JSON.stringify({ email: 'local@example.test', password: 'local-password' }),
        headers: { 'Content-Type': 'application/json' },
        method: 'POST',
      })
      const { token } = await response.json()
      expect(token).toBeTruthy()
      expect((await me({ Authorization: `JWT ${token}` })).body.user.email).toBe(
        'local@example.test',
      )
      expect((await me({ Authorization: `Bearer ${token}` })).body.user.email).toBe(
        'local@example.test',
      )
    })

    it('with an API key', async () => {
      const { body } = await me({ Authorization: `${usersSlug} API-Key oidc-int-test-api-key` })
      expect(body.user.email).toBe('local@example.test')
    })
  })
})
