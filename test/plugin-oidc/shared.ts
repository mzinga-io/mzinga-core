import type { JWTPayload } from 'jose'

import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import http from 'http'

export const usersSlug = 'users'
export const postsSlug = 'posts'
export const audience = 'mzinga-api'
export const knownClientID = 'known-client'

export type MockIdP = {
  close: () => Promise<void>
  issuer: string
  sign: (claims: JWTPayload, options?: { audience?: string; issuer?: string }) => Promise<string>
  /** Userinfo answers by access token (cookie flow and profile-less tokens). */
  userinfo: Map<string, Record<string, unknown>>
}

/** A minimal OpenID provider: discovery, JWKS and userinfo. */
export const startMockIdP = async (): Promise<MockIdP> => {
  const keys = await generateKeyPair('RS256')
  const jwk = { ...(await exportJWK(keys.publicKey)), alg: 'RS256', kid: 'test-key', use: 'sig' }
  const userinfo = new Map<string, Record<string, unknown>>()
  let issuer = ''

  const server = http.createServer((req, res) => {
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    }
    if (req.url === '/.well-known/openid-configuration') {
      return send(200, {
        authorization_endpoint: `${issuer}/authorize`,
        issuer,
        jwks_uri: `${issuer}/jwks`,
        token_endpoint: `${issuer}/token`,
        userinfo_endpoint: `${issuer}/userinfo`,
      })
    }
    if (req.url === '/jwks') return send(200, { keys: [jwk] })
    if (req.url === '/userinfo') {
      const token = String(req.headers.authorization || '').replace(/^Bearer /, '')
      const claims = userinfo.get(token)
      return claims ? send(200, claims) : send(401, { error: 'invalid_token' })
    }
    return send(404, { error: 'not_found' })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const address = server.address()
  issuer = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`

  return {
    close: () => new Promise((resolve) => server.close(() => resolve())),
    issuer,
    sign: (claims, options = {}) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
        .setIssuer(options.issuer ?? issuer)
        .setAudience(options.audience ?? audience)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(keys.privateKey),
    userinfo,
  }
}

/** Filled by the `afterAuthEvent` hook in config.ts. */
export const authEvents: Record<string, any>[] = []
