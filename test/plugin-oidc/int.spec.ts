import type { MockIdP } from './shared'

import payload from '../../packages/mzinga/src'
import { initPayloadTest } from '../helpers/configHelpers'
import { audience, knownClientID, postsSlug, startMockIdP, usersSlug } from './shared'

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
