/**
 * @jest-environment node
 */
import { reportDeprecatedEnv } from 'mzinga/dist/utilities/env'

import {
  clearDiscoveryCache,
  discover,
  parseBoolean,
  readProvider,
  readSettings,
  resetDeprecationWarnings,
  withDiscovery,
} from './settings'

const fetchMock = jest.fn()
global.fetch = fetchMock as any

describe('readSettings', () => {
  beforeEach(() => resetDeprecationWarnings())

  it('prefers the new names over the deprecated Zitadel names', () => {
    const warn = jest.fn()
    const settings = readSettings(
      {
        PAYLOAD_PUBLIC_OIDC_CLIENT_ID: 'new',
        PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID: 'old',
        PAYLOAD_PUBLIC_ZITADEL_TOKEN_ENDPOINT: 'https://old.test/token',
      },
      { warn },
    )
    expect(settings.clientID).toBe('new')
    expect(settings.tokenEndpoint).toBe('https://old.test/token')
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('PAYLOAD_PUBLIC_ZITADEL_TOKEN_ENDPOINT is deprecated')
  })

  it('accepts the MZINGA_PUBLIC_ spelling first', () => {
    expect(
      readSettings({ MZINGA_PUBLIC_OIDC_CLIENT_ID: 'm', PAYLOAD_PUBLIC_OIDC_CLIENT_ID: 'p' })
        .clientID,
    ).toBe('m')
  })

  it('warns once per deprecated name', () => {
    const warn = jest.fn()
    readSettings({ PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID: 'old' }, { warn })
    readSettings({ PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID: 'old' }, { warn })
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it("doesn't warn again for a name Mzinga's startup report listed", () => {
    const warn = jest.fn()
    const env = { PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID: 'old' }
    reportDeprecatedEnv({ warn }, env)
    readSettings(env, { warn })
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain(
      'PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID -> MZINGA_PUBLIC_OIDC_CLIENT_ID',
    )
  })

  it('reads MZINGA_PUBLIC_ENABLE_OIDC_PLUGIN and MZINGA_PUBLIC_COOKIE_DOMAIN first', () => {
    const settings = readSettings({
      MZINGA_PUBLIC_COOKIE_DOMAIN: 'new.example.test',
      MZINGA_PUBLIC_ENABLE_OIDC_PLUGIN: 'true',
      PAYLOAD_PUBLIC_COOKIE_DOMAIN: 'old.example.test',
      PAYLOAD_PUBLIC_ENABLE_OIDC_PLUGIN: 'false',
    })
    expect(settings.enabled).toBe(true)
    expect(settings.cookieDomain).toBe('new.example.test')
  })

  it('names the MZINGA_PUBLIC_OIDC_ replacement of a Zitadel name', () => {
    const warn = jest.fn()
    readSettings({ PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID: 'old' }, { warn })
    expect(warn.mock.calls[0][0]).toContain('use MZINGA_PUBLIC_OIDC_CLIENT_ID')
  })

  it('reads the enable switch with the old name as fallback', () => {
    expect(readSettings({ PAYLOAD_PUBLIC_ENABLE_OIDC_PLUGIN: 'true' }).enabled).toBe(true)
    expect(readSettings({ PAYLOAD_PUBLIC_ENABLE_ZITADEL_PLUGIN: '1' }).enabled).toBe(true)
    expect(
      readSettings({
        PAYLOAD_PUBLIC_ENABLE_OIDC_PLUGIN: 'false',
        PAYLOAD_PUBLIC_ENABLE_ZITADEL_PLUGIN: 'true',
      }).enabled,
    ).toBe(false)
  })

  it('parses the cookie settings strictly', () => {
    expect(readSettings({ PAYLOAD_PUBLIC_OIDC_COOKIE_SECURE: 'false' }).cookieSecure).toBe(false)
    expect(readSettings({ PAYLOAD_PUBLIC_OIDC_COOKIE_SECURE: 'true' }).cookieSecure).toBe(true)
    expect(readSettings({ PAYLOAD_PUBLIC_OIDC_COOKIE_SAMESITE: 'Strict' }).cookieSameSite).toBe(
      'strict',
    )
    expect(readSettings({ PAYLOAD_PUBLIC_OIDC_COOKIE_SAMESITE: 'bogus' }).cookieSameSite).toBe(
      'lax',
    )
    expect(readSettings({}).cookieName).toBe('idp_token')
  })

  it('applies the provider preset defaults', () => {
    expect(readSettings({}).scope).toBe('openid email profile')
    expect(readSettings({ OIDC_PROVIDER: 'zitadel' }).scope).toContain(
      'urn:zitadel:iam:user:metadata',
    )
    expect(
      readSettings({ OIDC_PROVIDER: 'keycloak', PAYLOAD_PUBLIC_OIDC_SCOPE: 'openid' }).scope,
    ).toBe('openid')
    // The organisation only applies to Zitadel.
    expect(
      readSettings({ OIDC_PROVIDER: 'keycloak', PAYLOAD_PUBLIC_OIDC_ORGANIZATION_ID: 'org' })
        .organizationId,
    ).toBeUndefined()
  })

  it('reads the sync interval', () => {
    expect(readSettings({ OIDC_SYNC_INTERVAL_MINUTES: '10' }).syncIntervalMinutes).toBe(10)
    expect(readSettings({ OIDC_SYNC_INTERVAL_MINUTES: 'x' }).syncIntervalMinutes).toBe(0)
  })
})

describe('readProvider', () => {
  it('defaults to generic, or to zitadel when the Zitadel names are in use', () => {
    expect(readProvider({})).toBe('generic')
    expect(readProvider({ PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID: 'x' })).toBe('zitadel')
    expect(readProvider({ OIDC_PROVIDER: 'Keycloak', PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID: 'x' })).toBe(
      'keycloak',
    )
  })

  it('warns on unknown providers', () => {
    const warn = jest.fn()
    expect(readProvider({ OIDC_PROVIDER: 'okta' }, { warn })).toBe('generic')
    expect(warn).toHaveBeenCalled()
  })
})

describe('parseBoolean', () => {
  it('only accepts explicit true values', () => {
    expect(['1', 'true', 'TRUE', 'yes', 'on'].map((v) => parseBoolean(v))).toEqual([
      true,
      true,
      true,
      true,
      true,
    ])
    expect(['0', 'false', '', 'no'].map((v) => parseBoolean(v))).toEqual([
      false,
      false,
      false,
      false,
    ])
    expect(parseBoolean(undefined, true)).toBe(true)
  })
})

describe('discovery', () => {
  beforeEach(() => {
    fetchMock.mockReset()
    clearDiscoveryCache()
  })

  it('loads and caches the discovery document', async () => {
    fetchMock.mockResolvedValue({
      json: async () => ({ issuer: 'https://idp.test', jwks_uri: 'https://idp.test/keys' }),
      ok: true,
    })
    await discover('https://idp.test/')
    await discover('https://idp.test/')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toBe('https://idp.test/.well-known/openid-configuration')
  })

  it('rejects a document for another issuer', async () => {
    fetchMock.mockResolvedValue({ json: async () => ({ issuer: 'https://evil.test' }), ok: true })
    await expect(discover('https://idp.test')).rejects.toThrow('is for issuer')
  })

  it('keeps explicit endpoints over discovered ones', async () => {
    fetchMock.mockResolvedValue({
      json: async () => ({
        authorization_endpoint: 'https://idp.test/auth',
        issuer: 'https://idp.test',
        token_endpoint: 'https://idp.test/token',
      }),
      ok: true,
    })
    const settings = await withDiscovery({
      ...readSettings({}),
      issuer: 'https://idp.test',
      tokenEndpoint: 'https://proxy.test/token',
    })
    expect(settings.authorizeEndpoint).toBe('https://idp.test/auth')
    expect(settings.tokenEndpoint).toBe('https://proxy.test/token')
  })

  it('does nothing without an issuer', async () => {
    const settings = readSettings({})
    expect(await withDiscovery(settings)).toBe(settings)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
