/**
 * @jest-environment node
 */
import type { Config } from 'mzinga/config'

import { OIDC_LOGIN_BUTTON_MARKER } from './components/LoginButton'
import { OIDCLoginButtonPlugin, OIDCStrategyPlugin, ZitadelStrategyPlugin } from './plugin'

const baseConfig = (): Config =>
  ({
    admin: { user: 'users' },
    collections: [
      {
        slug: 'users',
        auth: true,
        fields: [{ name: 'roles', type: 'select', options: ['admin'] }],
      },
      { slug: 'posts', fields: [] },
    ],
    i18n: { fallbackLng: 'en', resources: { en: { oidc: { 'login-with-sso': 'Custom label' } } } },
  }) as unknown as Config

describe('OIDCStrategyPlugin', () => {
  const OLD_ENV = process.env
  beforeEach(() => {
    process.env = {
      ...OLD_ENV,
      PAYLOAD_PUBLIC_OIDC_REDIRECT_URI: 'https://bo.example.test/oauth/oidc/callback',
    }
  })
  afterAll(() => {
    process.env = OLD_ENV
  })

  it('adds the strategy, the identity fields, the logout hook and the login button', () => {
    const config = OIDCStrategyPlugin()(baseConfig()) as Config
    const users = config.collections.find((c) => c.slug === 'users')
    expect(typeof users.auth === 'object' && users.auth.strategies.map((s) => s.name)).toEqual([
      'oidc',
    ])
    expect(users.fields.map((f) => ('name' in f ? f.name : ''))).toEqual([
      'roles',
      'sub',
      'oidcIssuer',
      'oidcLastSync',
    ])
    expect(users.hooks.afterLogout).toHaveLength(1)
    expect(config.admin.components.afterLogin).toHaveLength(1)
    expect(config.collections.find((c) => c.slug === 'posts').fields).toEqual([])
  })

  it('clears the session cookie on logout with the attributes it was set with', async () => {
    Object.assign(process.env, {
      PAYLOAD_PUBLIC_COOKIE_DOMAIN: 'example.test',
      PAYLOAD_PUBLIC_OIDC_COOKIE_NAME: 'sso_session',
      PAYLOAD_PUBLIC_OIDC_COOKIE_SAMESITE: 'strict',
      PAYLOAD_PUBLIC_OIDC_COOKIE_SECURE: 'true',
    })
    const config = OIDCStrategyPlugin()(baseConfig()) as Config
    const users = config.collections.find((c) => c.slug === 'users')
    const res = { clearCookie: jest.fn() }
    await users.hooks.afterLogout[0]({
      collection: { auth: { cookies: { domain: 'other.example.test' } } },
      res,
    } as any)
    expect(res.clearCookie).toHaveBeenCalledWith('sso_session', {
      domain: 'example.test',
      httpOnly: true,
      path: '/',
      sameSite: 'strict',
      secure: true,
    })
  })

  it('adds the bearer strategy when the issuer and an audience are set', () => {
    process.env.PAYLOAD_PUBLIC_OIDC_ISSUER = 'https://sso.example.test'
    const withoutAudience = OIDCStrategyPlugin()(baseConfig()) as Config
    const fromEnv =
      (process.env.OIDC_AUDIENCE = 'mzinga-api') && (OIDCStrategyPlugin()(baseConfig()) as Config)
    delete process.env.OIDC_AUDIENCE
    const fromOptions = OIDCStrategyPlugin({ auth: { audience: 'mzinga-api' } })(
      baseConfig(),
    ) as Config
    const names = (config: Config) => {
      const users = config.collections.find((c) => c.slug === 'users')
      return typeof users.auth === 'object' && users.auth.strategies.map((s) => s.name)
    }
    expect(names(withoutAudience)).toEqual(['oidc'])
    expect(names(fromEnv)).toEqual(['oidc', 'oidc-bearer'])
    expect(names(fromOptions)).toEqual(['oidc', 'oidc-bearer'])
  })

  it('keeps the other i18n settings and lets the config override the labels', () => {
    const config = OIDCStrategyPlugin()(baseConfig()) as Config
    expect(config.i18n.fallbackLng).toBe('en')
    expect(config.i18n.resources.en.oidc['login-with-sso']).toBe('Custom label')
    expect(config.i18n.resources.en.oidc['login-with-zitadel']).toBe('Login with Zitadel')
    expect(config.i18n.resources.it.oidc['login-with-keycloak']).toContain('Keycloak')
  })

  it("doesn't change the input config or add fields twice", () => {
    const input = baseConfig()
    const once = OIDCStrategyPlugin()(input) as Config
    const twice = OIDCStrategyPlugin()(once) as Config
    expect(input.collections[0].fields).toHaveLength(1)
    expect(twice.collections[0].fields).toHaveLength(4)
  })

  it('passes the login URL and a provider label to the button factory', () => {
    process.env.OIDC_PROVIDER = 'keycloak'
    const LoginButton = jest.fn(() => 'button')
    const config = OIDCStrategyPlugin({ ui: { beforeOrAfterLogin: 'before', LoginButton } })(
      baseConfig(),
    ) as Config
    expect(LoginButton).toHaveBeenCalledWith({
      loginButtonLabel: 'login-with-keycloak',
      loginUrl: 'https://bo.example.test/oauth/oidc/login',
    })
    expect(config.admin.components.beforeLogin).toEqual(['button'])
  })

  it('stays inactive without a redirect URI', () => {
    delete process.env.PAYLOAD_PUBLIC_OIDC_REDIRECT_URI
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const input = baseConfig()
    expect(OIDCStrategyPlugin()(input)).toBe(input)
    warn.mockRestore()
  })

  it('keeps the Zitadel name as an alias', () => {
    expect(ZitadelStrategyPlugin).toBe(OIDCStrategyPlugin)
  })
})

describe('OIDCLoginButtonPlugin', () => {
  const OLD_ENV = process.env
  beforeEach(() => {
    process.env = { ...OLD_ENV }
    delete process.env.PAYLOAD_PUBLIC_OIDC_REDIRECT_URI
  })
  afterAll(() => {
    process.env = OLD_ENV
  })

  it('adds only the button and the labels, even without settings at build time', () => {
    const input = baseConfig()
    const config = OIDCLoginButtonPlugin()(input) as Config
    const [button] = config.admin.components.afterLogin as any[]
    expect(button[OIDC_LOGIN_BUTTON_MARKER]).toBe(true)
    expect(config.collections).toBe(input.collections)
    expect(config.i18n.resources.en.oidc['login-with-zitadel']).toBe('Login with Zitadel')
    expect(config.i18n.resources.en.oidc['login-with-sso']).toBe('Custom label')
  })

  it('is added once, and OIDCStrategyPlugin adds no second button', () => {
    process.env.PAYLOAD_PUBLIC_OIDC_REDIRECT_URI = 'https://bo.example.test/oauth/oidc/callback'
    const withButton = OIDCLoginButtonPlugin()(OIDCLoginButtonPlugin()(baseConfig())) as Config
    const config = OIDCStrategyPlugin()(withButton) as Config
    expect(config.admin.components.afterLogin).toHaveLength(1)
    const users = config.collections.find((c) => c.slug === 'users')
    expect(
      (users.auth as { strategies: { name: string }[] }).strategies.map((s) => s.name),
    ).toStrictEqual(['oidc'])
  })

  it("doesn't add a second button after OIDCStrategyPlugin", () => {
    process.env.PAYLOAD_PUBLIC_OIDC_REDIRECT_URI = 'https://bo.example.test/oauth/oidc/callback'
    const config = OIDCLoginButtonPlugin()(OIDCStrategyPlugin()(baseConfig())) as Config
    expect(config.admin.components.afterLogin).toHaveLength(1)
  })
})
