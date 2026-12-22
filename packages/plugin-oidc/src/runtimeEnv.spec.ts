/**
 * @jest-environment node
 */
import { readRuntimeLoginSettings } from './runtimeEnv'

describe('readRuntimeLoginSettings', () => {
  it('reads the deprecated Zitadel names, as a 0.x tenant sets them', () => {
    expect(
      readRuntimeLoginSettings({
        PAYLOAD_PUBLIC_ENABLE_ZITADEL_PLUGIN: '1',
        PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID: '123',
        PAYLOAD_PUBLIC_ZITADEL_REDIRECT_URI: 'https://admin.example.test/zitadel/redirect',
      }),
    ).toStrictEqual({
      enabled: true,
      loginUrl: 'https://admin.example.test/zitadel/login',
      provider: 'zitadel',
    })
  })

  it('prefers the OIDC names and a declared provider', () => {
    expect(
      readRuntimeLoginSettings({
        MZINGA_PUBLIC_ENABLE_OIDC_PLUGIN: 'true',
        MZINGA_PUBLIC_OIDC_CLIENT_ID: 'abc',
        MZINGA_PUBLIC_OIDC_PROVIDER: 'keycloak',
        MZINGA_PUBLIC_OIDC_REDIRECT_URI: 'https://admin.example.test/oauth/oidc/callback',
        PAYLOAD_PUBLIC_ZITADEL_REDIRECT_URI: 'https://old.example.test/zitadel/redirect',
      }),
    ).toStrictEqual({
      enabled: true,
      loginUrl: 'https://admin.example.test/oauth/oidc/login',
      provider: 'keycloak',
    })
  })

  it('is disabled without the flag, a client ID or a valid redirect URI', () => {
    const base = {
      PAYLOAD_PUBLIC_ENABLE_OIDC_PLUGIN: '1',
      PAYLOAD_PUBLIC_OIDC_CLIENT_ID: 'abc',
      PAYLOAD_PUBLIC_OIDC_REDIRECT_URI: 'https://admin.example.test/oauth/oidc/callback',
    }
    expect(
      readRuntimeLoginSettings({ ...base, PAYLOAD_PUBLIC_ENABLE_OIDC_PLUGIN: '0' }).enabled,
    ).toBe(false)
    expect(readRuntimeLoginSettings({ ...base, PAYLOAD_PUBLIC_OIDC_CLIENT_ID: ' ' }).enabled).toBe(
      false,
    )
    expect(
      readRuntimeLoginSettings({ ...base, PAYLOAD_PUBLIC_OIDC_REDIRECT_URI: 'not a url' }).enabled,
    ).toBe(false)
    expect(readRuntimeLoginSettings({}).enabled).toBe(false)
  })
})
