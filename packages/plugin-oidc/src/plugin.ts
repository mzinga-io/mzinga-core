import type { CollectionConfig } from 'mzinga/types'
import type { Config, Plugin } from 'mzinga/config'

import type { LoginButtonProps } from './components/LoginButton'
import type { RolesSourceConfig } from './roles'
import type { OIDCProvider, OIDCSettings } from './settings'
import type { ServiceAccountOptions } from './bearer'
import type { FieldMapping, MissingRolesPolicy, OIDCClaims } from './userSync'

import { OIDCBearerStrategy } from './bearer'
import { OIDC_LOGIN_BUTTON_MARKER, OIDCLoginButton } from './components/LoginButton'
import { loginUrlFor } from './loginUrl'
import { readProvider, readSettings } from './settings'
import { OIDCStrategy } from './strategy'

export type BeforeOrAfterLogin = 'after' | 'before'

export type OIDCUIConfig = {
  beforeOrAfterLogin?: BeforeOrAfterLogin
  /** Factory returning the button component; defaults to `OIDCLoginButton`. */
  LoginButton?: (props?: LoginButtonProps) => unknown
  /** Translation key (namespace `oidc`) or plain text. Defaults to a label for the provider. */
  loginButtonLabel?: string
}

export type OIDCAuthConfig = Partial<
  Pick<
    OIDCSettings,
    | 'audience'
    | 'authorizeEndpoint'
    | 'clientID'
    | 'introspection'
    | 'introspectionEndpoint'
    | 'issuer'
    | 'jwksUri'
    | 'organizationId'
    | 'redirectUri'
    | 'scope'
  >
>

export type OIDCStrategyPluginConfig = {
  /** Overrides of the `MZINGA_PUBLIC_OIDC_*` settings. */
  auth?: OIDCAuthConfig
  /** Copies userinfo claims to user fields; falls back to `OIDC_FIELDS_MAPPINGS`. */
  fieldsMappings?: FieldMapping[]
  loggerOptions?: any
  /**
   * What to do when the provider sends no known role: `keep` leaves the user's
   * roles unchanged (default), `default` resets them to the `roles` field's
   * defaultValue. Falls back to `OIDC_MISSING_ROLES_POLICY`.
   */
  missingRolesPolicy?: MissingRolesPolicy
  /**
   * Maps provider roles to Mzinga roles after `OIDC_ROLES_MAPPING`, for example
   * through role aliases. Applies to the login and to bearer tokens.
   */
  resolveRoles?: (args: { claims: OIDCClaims; payload: any; roles: string[] }) => Promise<string[]>
  /** Where roles come from; falls back to the `OIDC_ROLES_*` variables, then the provider preset. */
  roles?: Partial<RolesSourceConfig>
  /** Bearer tokens of service accounts (client credentials); refused unless `resolve` is set. */
  serviceAccounts?: ServiceAccountOptions
  ui?: OIDCUIConfig
}

export const LOGIN_BUTTON_LABELS: Record<OIDCProvider, string> = {
  generic: 'login-with-sso',
  keycloak: 'login-with-keycloak',
  zitadel: 'login-with-zitadel',
}

const TRANSLATIONS = {
  en: {
    'login-with-keycloak': 'Login with Keycloak',
    'login-with-sso': 'Login with single sign-on',
    'login-with-zitadel': 'Login with Zitadel',
  },
  it: {
    'login-with-keycloak': "Effettua l'accesso con Keycloak",
    'login-with-sso': "Effettua l'accesso con single sign-on",
    'login-with-zitadel': "Effettua l'accesso con Zitadel",
  },
}

/** Read-only identity fields the strategies write with the Local API. */
const identityFields: CollectionConfig['fields'] = [
  {
    name: 'sub',
    type: 'text',
    // Logins look users up by `sub`, so it must never be writable through the API.
    access: {
      create: () => false,
      update: () => false,
    },
    admin: {
      condition: (data) => Boolean(data?.sub),
      readOnly: true,
    },
    index: true,
  },
  {
    name: 'oidcIssuer',
    type: 'text',
    access: {
      create: () => false,
      update: () => false,
    },
    admin: {
      condition: (data) => Boolean(data?.oidcIssuer),
      readOnly: true,
    },
    index: true,
  },
  {
    name: 'oidcLastSync',
    type: 'date',
    access: {
      create: () => false,
      update: () => false,
    },
    admin: {
      hidden: true,
      readOnly: true,
    },
  },
]

const hasOIDCLoginButton = (config: Config): boolean =>
  ['beforeLogin', 'afterLogin'].some((placement) =>
    ((config.admin?.components?.[placement] as unknown[]) || []).some((component) =>
      Boolean(component && (component as any)[OIDC_LOGIN_BUTTON_MARKER]),
    ),
  )

/** The plugin's translations, without replacing the ones the config already has. */
const withTranslations = (config: Config): Config['i18n'] => {
  const resources = (config.i18n?.resources || {}) as Record<
    string,
    Record<string, Record<string, string>>
  >
  return {
    ...config.i18n,
    resources: {
      ...resources,
      en: { ...resources.en, oidc: { ...TRANSLATIONS.en, ...resources.en?.oidc } },
      it: { ...resources.it, oidc: { ...TRANSLATIONS.it, ...resources.it?.oidc } },
    },
  }
}

/** Adds `button` to the login page, unless an OIDC login button is already there. */
const withLoginButton = (config: Config, placement: string, button: unknown): Config['admin'] => {
  if (hasOIDCLoginButton(config)) {
    return config.admin
  }
  return {
    ...config.admin,
    components: {
      ...config.admin?.components,
      [placement]: [...((config.admin?.components?.[placement] as unknown[]) || []), button],
    },
  }
}

/**
 * Adds OpenID Connect login to the admin user collection: a login button, the
 * `OIDCStrategy` for the session cookie set by `OIDCRoutes`, the
 * `OIDCBearerStrategy` for provider access tokens (when an audience is set),
 * and the `sub`, `oidcIssuer` and `oidcLastSync` fields.
 */
const addOIDCStrategy =
  (pluginConfig: OIDCStrategyPluginConfig = {}) =>
  (incomingConfig: Config): Config => {
    const userSlug = incomingConfig.admin?.user
    const userCollection = incomingConfig.collections?.find((c) => c.slug === userSlug)
    if (!userCollection) {
      return incomingConfig
    }
    const redirectUri =
      pluginConfig.auth?.redirectUri ||
      process.env.MZINGA_PUBLIC_OIDC_REDIRECT_URI ||
      process.env.PAYLOAD_PUBLIC_OIDC_REDIRECT_URI ||
      process.env.PAYLOAD_PUBLIC_ZITADEL_REDIRECT_URI
    const loginUrl = redirectUri ? loginUrlFor(redirectUri) : undefined
    if (!loginUrl) {
      // eslint-disable-next-line no-console
      console.warn(
        'OIDC plugin: no valid redirect URI (MZINGA_PUBLIC_OIDC_REDIRECT_URI), the plugin is not active',
      )
      return incomingConfig
    }

    const provider = readProvider(process.env)
    const createButton = pluginConfig.ui?.LoginButton || OIDCLoginButton
    const placement = `${pluginConfig.ui?.beforeOrAfterLogin || 'after'}Login`
    const loginButton = createButton({
      loginButtonLabel: pluginConfig.ui?.loginButtonLabel || LOGIN_BUTTON_LABELS[provider],
      loginUrl,
    })
    const settingsOverrides: Partial<OIDCSettings> = Object.fromEntries(
      Object.entries(pluginConfig.auth || {}).filter(([, value]) => value !== undefined),
    )

    const existingFieldNames = new Set(
      (userCollection.fields || []).map((field) => ('name' in field ? field.name : undefined)),
    )
    const auth = typeof userCollection.auth === 'object' ? userCollection.auth : {}
    const strategyOptions = {
      fieldsMappings: pluginConfig.fieldsMappings,
      loggerOptions: pluginConfig.loggerOptions,
      missingRolesPolicy: pluginConfig.missingRolesPolicy,
      resolveRoles: pluginConfig.resolveRoles,
      roles: pluginConfig.roles,
      settings: settingsOverrides,
    }
    // Bearer tokens need the issuer and an audience to check them against (J1).
    const bearerSettings = { ...readSettings(process.env), ...settingsOverrides }
    const bearerStrategies =
      bearerSettings.issuer && bearerSettings.audience
        ? [
            {
              name: 'oidc-bearer',
              strategy: (ctx) =>
                new OIDCBearerStrategy(ctx, userSlug, {
                  ...strategyOptions,
                  serviceAccounts: pluginConfig.serviceAccounts,
                }),
            },
          ]
        : []

    const collection: CollectionConfig = {
      ...userCollection,
      auth: {
        ...auth,
        strategies: [
          ...(auth.strategies || []),
          {
            name: 'oidc',
            strategy: (ctx) => new OIDCStrategy(ctx, userSlug, strategyOptions),
          },
          ...bearerStrategies,
        ],
      },
      fields: [
        ...(userCollection.fields || []),
        ...identityFields.filter(
          (field) => !existingFieldNames.has('name' in field ? field.name : undefined),
        ),
      ],
      hooks: {
        ...userCollection.hooks,
        afterLogout: [
          ...(userCollection.hooks?.afterLogout || []),
          async ({ res }) => {
            // Same name and attributes as the cookie set by `OIDCRoutes`, or
            // browsers keep it (a cookie is deleted only on a domain match).
            const settings = { ...readSettings(process.env), ...settingsOverrides }
            res.clearCookie(settings.cookieName, {
              domain: settings.cookieDomain,
              httpOnly: true,
              path: '/',
              sameSite: settings.cookieSameSite,
              secure: settings.cookieSecure,
            })
          },
        ],
      },
    }

    return {
      ...incomingConfig,
      admin: withLoginButton(incomingConfig, placement, loginButton),
      collections: incomingConfig.collections.map((c) => (c.slug === userSlug ? collection : c)),
      i18n: withTranslations(incomingConfig),
    }
  }

/** @deprecated Use `OIDCStrategyPlugin`. Will be removed in Mzinga 3.0. */
/**
 * Only the users collection (`admin.user`) is changed, and auth collections are read
 * at startup (they can't be registered at runtime, LR3), so the per-collection hook
 * (LR2) returns collections registered at runtime unchanged.
 */
export const OIDCStrategyPlugin = (pluginConfig: OIDCStrategyPluginConfig = {}): Plugin => {
  const plugin: Plugin = addOIDCStrategy(pluginConfig)
  plugin.collection = (collection) => collection
  return plugin
}

export const ZitadelStrategyPlugin = OIDCStrategyPlugin

/**
 * Adds only the login button and its labels: no strategy, routes or fields.
 *
 * For admin bundles built without the tenant's variables (a container image
 * used by several tenants): the button reads them when the admin panel runs
 * (`window._env_`) and shows only where single sign-on is enabled. Add it to
 * every build; `OIDCStrategyPlugin` doesn't add a second button.
 */
export const OIDCLoginButtonPlugin = (ui: OIDCUIConfig = {}): Plugin => {
  const plugin: Plugin = (incomingConfig: Config): Config => {
    const createButton = ui.LoginButton || OIDCLoginButton
    const button = createButton(
      ui.loginButtonLabel ? { loginButtonLabel: ui.loginButtonLabel } : {},
    )
    return {
      ...incomingConfig,
      admin: withLoginButton(incomingConfig, `${ui.beforeOrAfterLogin || 'after'}Login`, button),
      i18n: withTranslations(incomingConfig),
    }
  }
  plugin.collection = (collection) => collection
  return plugin
}

/** @deprecated Use `OIDCStrategyPluginConfig`. Will be removed in Mzinga 3.0. */
export type ZitadelStrategyPluginConfig = OIDCStrategyPluginConfig
