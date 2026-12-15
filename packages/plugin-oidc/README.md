# @mzinga/plugin-oidc

OpenID Connect login for the Mzinga admin panel. Works with Zitadel, Keycloak and other OIDC providers.

- Authorization-code flow with PKCE and a `state` bound to a signed, httpOnly cookie.
- The access token is kept in an httpOnly cookie; each request loads the userinfo and logs the matching Mzinga user in.
- Users are found by issuer and `sub`, created on first login, and their profile and roles are kept in sync.
- Roles come from the Zitadel `roles` metadata or from any claim (Keycloak realm or client roles, groups), with an optional mapping.

This package replaces `@newesissrl/payload-zitadel-plugin` (see [Migrating](#migrating-from-newesissrlpayload-zitadel-plugin)).

## Install

```sh
pnpm add @mzinga/plugin-oidc
```

```ts
// mzinga.config.ts
import { buildConfig } from 'mzinga/config'
import { OIDCStrategyPlugin } from '@mzinga/plugin-oidc'

export default buildConfig({
  // ...
  plugins: [
    OIDCStrategyPlugin({
      fieldsMappings: [
        { from: 'given_name', to: 'firstName' },
        { from: 'family_name', to: 'lastName' },
      ],
    }),
  ],
})
```

```ts
// server.ts: mount the login and callback routes on your Express app
import { OIDCRoutes } from '@mzinga/plugin-oidc'

OIDCRoutes(app)
```

The login route is the sibling `login` path of the redirect URI: with `https://admin.example.com/oauth/oidc/callback` as redirect URI, the button links to `https://admin.example.com/oauth/oidc/login`.

## Configuration

Settings are read from environment variables; the plugin options (`auth`, `roles`, `fieldsMappings`, `missingRolesPolicy`) override them. `MZINGA_PUBLIC_OIDC_*` is accepted as well as `PAYLOAD_PUBLIC_OIDC_*`.

| Variable | Description |
| --- | --- |
| `OIDC_PROVIDER` | Preset: `generic` (default), `zitadel` or `keycloak`. A preset only sets defaults (scope, roles source). Deployments that still use the `PAYLOAD_PUBLIC_ZITADEL_*` names get the `zitadel` preset unless this is set. |
| `PAYLOAD_PUBLIC_OIDC_ISSUER` | Issuer URL. The endpoints below are loaded from `<issuer>/.well-known/openid-configuration` (cached for an hour) unless set explicitly. Also stored on users next to `sub`. |
| `PAYLOAD_PUBLIC_OIDC_CLIENT_ID` | Client ID of the application in the provider (public client with PKCE). |
| `PAYLOAD_PUBLIC_OIDC_REDIRECT_URI` | Callback URL registered in the provider. Required. |
| `PAYLOAD_PUBLIC_OIDC_AUTHORIZE_ENDPOINT`, `PAYLOAD_PUBLIC_OIDC_TOKEN_ENDPOINT`, `PAYLOAD_PUBLIC_OIDC_USER_INFO` | Explicit endpoints; override discovery. |
| `PAYLOAD_PUBLIC_OIDC_SCOPE` | Requested scope. Default: `openid email profile`, plus `urn:zitadel:iam:user:metadata` with the Zitadel preset. |
| `PAYLOAD_PUBLIC_OIDC_ORGANIZATION_ID` | Zitadel preset only: adds the organisation scope to the login request. |
| `PAYLOAD_PUBLIC_OIDC_COOKIE_NAME` | Session cookie name (default `idp_token`). |
| `PAYLOAD_PUBLIC_OIDC_COOKIE_SAMESITE` | `lax` (default), `strict` or `none`. |
| `PAYLOAD_PUBLIC_OIDC_COOKIE_SECURE` | `true` to set the `Secure` flag (only `true`, `1`, `yes` and `on` count as true). |
| `PAYLOAD_PUBLIC_COOKIE_DOMAIN` | Cookie domain. |
| `PAYLOAD_PUBLIC_ENABLE_OIDC_PLUGIN` | Switch read by the application to enable the plugin. |
| `OIDC_FIELDS_MAPPINGS` | JSON array of `{ "from": "<claim>", "to": "<field>", "decode": false }`, used when the `fieldsMappings` option isn't passed. |
| `OIDC_SYNC_INTERVAL_MINUTES` | Minimum minutes between two profile and role updates of the same user (default `0`: on every request). The userinfo call still happens on every request. |

### Roles

| Variable | Description |
| --- | --- |
| `OIDC_ROLES_SOURCE` | `zitadel-metadata` (default of the Zitadel preset) or `claim` (default otherwise). |
| `OIDC_ROLES_CLAIM` | Claim path for `claim`: `realm_access.roles` (default of the Keycloak preset), `resource_access.<client>.roles`, `urn:zitadel:iam:org:project:roles`, `groups`. |
| `OIDC_ROLES_MAPPING` | JSON object from provider roles to Mzinga roles, for example `{"realm-admin":"admin","staff":["editor"]}`. Unmapped roles pass through. |
| `OIDC_MISSING_ROLES_POLICY` | `keep` (default): no known role leaves the user's roles unchanged. `default`: resets them to the `roles` field's default value. |

- The Zitadel `roles` metadata is a base64 value holding a comma-separated list or a JSON array.
- A claim value can be an array, a comma-separated string, a JSON array in a string, or an object whose keys are the roles (Zitadel project roles).
- Roles that aren't options of the user collection's `roles` field are dropped with a warning; the login continues.
- With the generic preset and no `OIDC_ROLES_*` settings, no roles are read and users keep the roles they have.

### Users and identities

- The plugin adds three read-only fields to the user collection: `sub`, `oidcIssuer` and `oidcLastSync`. They can't be written through the API.
- Users are found by `sub` and issuer. Users that have a `sub` but no issuer (created before 2.0) are matched to the configured issuer and get it at their next login. Without a configured issuer, users are matched by `sub` only.
- An existing account is linked by email only when the provider marks the email as verified, and never when that account already belongs to another issuer.
- Logins are refused when several users match the same identity, and when a new user's email is already taken by an unlinked account.
- Claims never overwrite protected fields (`id`, `password`, `roles`, `sub`, API keys, login attempts and similar).

## Migrating from `@newesissrl/payload-zitadel-plugin`

| 1.x | 2.0 |
| --- | --- |
| `@newesissrl/payload-zitadel-plugin/dist/plugins/ZitadelStrategyPlugin` | `OIDCStrategyPlugin` from `@mzinga/plugin-oidc` (`ZitadelStrategyPlugin` stays as a deprecated alias) |
| `@newesissrl/payload-zitadel-plugin/dist/routes` (`ZitadelRoutes`) | `OIDCRoutes` (`ZitadelRoutes` alias) |
| `@newesissrl/payload-zitadel-plugin/dist/components/LoginButton` | `OIDCLoginButton`; the `ui.LoginButton` option is now optional |
| `ZitadelStrategy` | `OIDCStrategy`; its constructor takes `(payload, collectionSlug, options)` |
| `PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID` | `PAYLOAD_PUBLIC_OIDC_CLIENT_ID` |
| `PAYLOAD_PUBLIC_ZITADEL_REDIRECT_URI` | `PAYLOAD_PUBLIC_OIDC_REDIRECT_URI` |
| `PAYLOAD_PUBLIC_ZITADEL_AUTHORIZE_ENDPOINT` | `PAYLOAD_PUBLIC_OIDC_AUTHORIZE_ENDPOINT` (or discovery with `PAYLOAD_PUBLIC_OIDC_ISSUER`) |
| `PAYLOAD_PUBLIC_ZITADEL_TOKEN_ENDPOINT` | `PAYLOAD_PUBLIC_OIDC_TOKEN_ENDPOINT` (or discovery) |
| `PAYLOAD_PUBLIC_ZITADEL_USER_INFO` | `PAYLOAD_PUBLIC_OIDC_USER_INFO` (or discovery) |
| `PAYLOAD_PUBLIC_ZITADEL_ORGANIZATION_ID` | `PAYLOAD_PUBLIC_OIDC_ORGANIZATION_ID` (Zitadel preset) |
| `PAYLOAD_PUBLIC_ZITADEL_COOKIE_NAME`, `_COOKIE_SAMESITE`, `_COOKIE_SECURE` | `PAYLOAD_PUBLIC_OIDC_COOKIE_NAME`, `_COOKIE_SAMESITE`, `_COOKIE_SECURE` |
| `PAYLOAD_PUBLIC_ENABLE_ZITADEL_PLUGIN` | `PAYLOAD_PUBLIC_ENABLE_OIDC_PLUGIN` |
| Translation namespace `zitadel`, key `login-with-zitadel` | Namespace `oidc`; keys `login-with-zitadel`, `login-with-keycloak`, `login-with-sso` |

The old variable names keep working in 2.x and log one deprecation warning each at startup; when both are set, the new name wins. They will be removed in Mzinga 3.0.

Behaviour changes:

- Requests without the OIDC session cookie are left to Mzinga's own strategies (JWT, API keys) instead of being handled by the plugin.
- `PAYLOAD_PUBLIC_*_COOKIE_SECURE=false` now turns the `Secure` flag off (1.x treated any non-empty value as true).
- Set `PAYLOAD_PUBLIC_OIDC_ISSUER` before the first login on 2.0 so existing users get their issuer stored.
- The plugin no longer replaces the whole `i18n` config.

## Licence

Apache-2.0, like the package it replaces.
