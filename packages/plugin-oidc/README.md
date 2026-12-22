# @mzinga/plugin-oidc

OpenID Connect login for the Mzinga admin panel. Works with Zitadel, Keycloak and other OIDC providers.

- Authorization-code flow with PKCE and a `state` bound to a signed, httpOnly cookie.
- The access token is kept in an httpOnly cookie; each request loads the userinfo and logs the matching Mzinga user in.
- Users are found by issuer and `sub`, created on first login, and their profile and roles are kept in sync.
- Roles come from the Zitadel `roles` metadata or from any claim (Keycloak realm or client roles, groups), with an optional mapping.
- API clients can call the REST and GraphQL APIs with an access token from the provider (`Authorization: Bearer`), including service accounts.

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

Settings are read from environment variables; the plugin options (`auth`, `roles`, `fieldsMappings`, `missingRolesPolicy`, `resolveRoles`, `serviceAccounts`) override them. The `PAYLOAD_PUBLIC_` spelling of each `MZINGA_PUBLIC_` variable below (`PAYLOAD_PUBLIC_OIDC_ISSUER`, `PAYLOAD_PUBLIC_ENABLE_OIDC_PLUGIN`, ...) is still accepted in Mzinga 2.x, with a deprecation warning at startup; when both are set, the `MZINGA_PUBLIC_` value wins. The `PAYLOAD_PUBLIC_` names will be removed in Mzinga 3.0.

| Variable                                                                                                     | Description                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OIDC_PROVIDER`                                                                                              | Preset: `generic` (default), `zitadel` or `keycloak`. A preset only sets defaults (scope, roles source). Deployments that still use the `PAYLOAD_PUBLIC_ZITADEL_*` names get the `zitadel` preset unless this is set. |
| `MZINGA_PUBLIC_OIDC_ISSUER`                                                                                  | Issuer URL. The endpoints below are loaded from `<issuer>/.well-known/openid-configuration` (cached for an hour) unless set explicitly. Also stored on users next to `sub`.                                           |
| `MZINGA_PUBLIC_OIDC_CLIENT_ID`                                                                               | Client ID of the application in the provider (public client with PKCE).                                                                                                                                               |
| `MZINGA_PUBLIC_OIDC_REDIRECT_URI`                                                                            | Callback URL registered in the provider. Required.                                                                                                                                                                    |
| `MZINGA_PUBLIC_OIDC_AUTHORIZE_ENDPOINT`, `MZINGA_PUBLIC_OIDC_TOKEN_ENDPOINT`, `MZINGA_PUBLIC_OIDC_USER_INFO` | Explicit endpoints; override discovery.                                                                                                                                                                               |
| `MZINGA_PUBLIC_OIDC_SCOPE`                                                                                   | Requested scope. Default: `openid email profile`, plus `urn:zitadel:iam:user:metadata` with the Zitadel preset.                                                                                                       |
| `MZINGA_PUBLIC_OIDC_ORGANIZATION_ID`                                                                         | Zitadel preset only: adds the organisation scope to the login request.                                                                                                                                                |
| `MZINGA_PUBLIC_OIDC_COOKIE_NAME`                                                                             | Session cookie name (default `idp_token`).                                                                                                                                                                            |
| `MZINGA_PUBLIC_OIDC_COOKIE_SAMESITE`                                                                         | `lax` (default), `strict` or `none`.                                                                                                                                                                                  |
| `MZINGA_PUBLIC_OIDC_COOKIE_SECURE`                                                                           | `true` to set the `Secure` flag (only `true`, `1`, `yes` and `on` count as true).                                                                                                                                     |
| `MZINGA_PUBLIC_COOKIE_DOMAIN`                                                                                | Cookie domain.                                                                                                                                                                                                        |
| `MZINGA_PUBLIC_ENABLE_OIDC_PLUGIN`                                                                           | Switch read by the application to enable the plugin.                                                                                                                                                                  |
| `OIDC_FIELDS_MAPPINGS`                                                                                       | JSON array of `{ "from": "<claim>", "to": "<field>", "decode": false }`, used when the `fieldsMappings` option isn't passed.                                                                                          |
| `OIDC_SYNC_INTERVAL_MINUTES`                                                                                 | Minimum minutes between two profile and role checks of the same user (default `0`: on every request). The user is written only when something changed. The userinfo call still happens on every request.              |

### Roles

| Variable                    | Description                                                                                                                                                     |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OIDC_ROLES_SOURCE`         | `zitadel-metadata` (default of the Zitadel preset) or `claim` (default otherwise).                                                                              |
| `OIDC_ROLES_CLAIM`          | Claim path for `claim`: `realm_access.roles` (default of the Keycloak preset), `resource_access.<client>.roles`, `urn:zitadel:iam:org:project:roles`, `groups`. |
| `OIDC_ROLES_MAPPING`        | JSON object from provider roles to Mzinga roles, for example `{"realm-admin":"admin","staff":["editor"]}`. Unmapped roles pass through.                         |
| `OIDC_MISSING_ROLES_POLICY` | `keep` (default): no known role leaves the user's roles unchanged. `default`: resets them to the `roles` field's default value.                                 |

- The Zitadel `roles` metadata is a base64 value holding a comma-separated list or a JSON array.
- At login, a roles claim missing from the userinfo response is read from the access token, when it's a JWT that passes the checks of bearer tokens (signature, issuer, expiry) with the same `sub` and, if it names one, this client as `azp`. Keycloak's realm roles reach the access token but not userinfo by default.
- A claim value can be an array, a comma-separated string, a JSON array in a string, or an object whose keys are the roles (Zitadel project roles).
- Roles that aren't options of the user collection's `roles` field are dropped with a warning; the login continues.
- With the generic preset and no `OIDC_ROLES_*` settings, no roles are read and users keep the roles they have.
- `resolveRoles` maps roles in code after `OIDC_ROLES_MAPPING`, for example to apply role aliases stored in a collection. It applies to logins and to bearer tokens:

```ts
OIDCStrategyPlugin({
  resolveRoles: async ({ payload, roles }) => {
    const { docs } = await payload.find({ collection: 'role-aliases', limit: 100 })
    return roles.map((role) => docs.find((alias) => alias.name === role)?.role ?? role)
  },
})
```

### Users and identities

- The plugin adds three read-only fields to the user collection: `sub`, `oidcIssuer` and `oidcLastSync`. They can't be written through the API.
- Users are found by `sub` and issuer. Users that have a `sub` but no issuer (created before 2.0) are matched to the configured issuer and get it at their next login. Without a configured issuer, users are matched by `sub` only.
- An existing account is linked by email only when the provider marks the email as verified, and never when that account already belongs to another issuer.
- Logins are refused when several users match the same identity, and when a new user's email is already taken by an unlinked account.
- Claims never overwrite protected fields (`id`, `password`, `roles`, `sub`, API keys, login attempts and similar).

### Bearer tokens

API clients can send an access token issued by the provider: `Authorization: Bearer <token>`. The bearer strategy is added when both the issuer and an audience are configured.

| Variable                      | Description                                                                                                                                                             |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OIDC_AUDIENCE`               | Required. The audience the access tokens must carry (Keycloak: add an audience mapper to the client; Zitadel: the project ID). Tokens for another audience are refused. |
| `OIDC_JWKS_URI`               | Keys used to verify JWT access tokens. Default: `jwks_uri` from discovery.                                                                                              |
| `OIDC_INTROSPECTION`          | `true` to accept opaque (non-JWT) tokens through the introspection endpoint.                                                                                            |
| `OIDC_INTROSPECTION_ENDPOINT` | Default: `introspection_endpoint` from discovery.                                                                                                                       |
| `OIDC_CLIENT_SECRET`          | Client secret used to call the introspection endpoint, with `MZINGA_PUBLIC_OIDC_CLIENT_ID`. Keep it in a secret.                                                        |

- JWT access tokens are verified locally: signature with an asymmetric algorithm (RS, PS, ES or EdDSA; `none` and HMAC are refused), issuer, audience, expiry and not-before, with 30 seconds of clock tolerance.
- Opaque tokens are introspected with the client credentials; results are cached for up to 60 seconds, never beyond the token's expiry.
- A token from the configured issuer that fails a check ends the request unauthenticated. Tokens from other issuers, Mzinga's own tokens and API keys are left to the other strategies.
- The token's claims find, create and sync the user as a login does, with the same rules for identities and roles. When the token has no `email` claim (Zitadel access tokens never do), the profile is read from the userinfo endpoint with the same token, at most once a minute per token.
- A token that still has no email, or has a Keycloak `service-account-` username, belongs to a service account (client credentials). Service accounts never create users, and are refused unless `serviceAccounts.resolve` returns a principal:

```ts
OIDCStrategyPlugin({
  serviceAccounts: {
    // Optional: replaces the default test described above.
    isServiceAccount: (claims) => claims.client_id === 'reporting',
    resolve: async ({ claims, payload, roles }) => {
      const { docs } = await payload.find({
        collection: 'api-clients',
        where: { clientId: { equals: claims.client_id ?? claims.sub } },
      })
      return docs[0] ? { ...docs[0], collection: 'api-clients', roles } : null
    },
  },
})
```

## Migrating from `@newesissrl/payload-zitadel-plugin`

| 1.x                                                                        | 2.0                                                                                                   |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `@newesissrl/payload-zitadel-plugin/dist/plugins/ZitadelStrategyPlugin`    | `OIDCStrategyPlugin` from `@mzinga/plugin-oidc` (`ZitadelStrategyPlugin` stays as a deprecated alias) |
| `@newesissrl/payload-zitadel-plugin/dist/routes` (`ZitadelRoutes`)         | `OIDCRoutes` (`ZitadelRoutes` alias)                                                                  |
| `@newesissrl/payload-zitadel-plugin/dist/components/LoginButton`           | `OIDCLoginButton`; the `ui.LoginButton` option is now optional                                        |
| `ZitadelStrategy`                                                          | `OIDCStrategy`; its constructor takes `(payload, collectionSlug, options)`                            |
| `PAYLOAD_PUBLIC_ZITADEL_CLIENT_ID`                                         | `MZINGA_PUBLIC_OIDC_CLIENT_ID`                                                                        |
| `PAYLOAD_PUBLIC_ZITADEL_REDIRECT_URI`                                      | `MZINGA_PUBLIC_OIDC_REDIRECT_URI`                                                                     |
| `PAYLOAD_PUBLIC_ZITADEL_AUTHORIZE_ENDPOINT`                                | `MZINGA_PUBLIC_OIDC_AUTHORIZE_ENDPOINT` (or discovery with `MZINGA_PUBLIC_OIDC_ISSUER`)               |
| `PAYLOAD_PUBLIC_ZITADEL_TOKEN_ENDPOINT`                                    | `MZINGA_PUBLIC_OIDC_TOKEN_ENDPOINT` (or discovery)                                                    |
| `PAYLOAD_PUBLIC_ZITADEL_USER_INFO`                                         | `MZINGA_PUBLIC_OIDC_USER_INFO` (or discovery)                                                         |
| `PAYLOAD_PUBLIC_ZITADEL_ORGANIZATION_ID`                                   | `MZINGA_PUBLIC_OIDC_ORGANIZATION_ID` (Zitadel preset)                                                 |
| `PAYLOAD_PUBLIC_ZITADEL_COOKIE_NAME`, `_COOKIE_SAMESITE`, `_COOKIE_SECURE` | `MZINGA_PUBLIC_OIDC_COOKIE_NAME`, `_COOKIE_SAMESITE`, `_COOKIE_SECURE`                                |
| `PAYLOAD_PUBLIC_ENABLE_ZITADEL_PLUGIN`                                     | `MZINGA_PUBLIC_ENABLE_OIDC_PLUGIN`                                                                    |
| Translation namespace `zitadel`, key `login-with-zitadel`                  | Namespace `oidc`; keys `login-with-zitadel`, `login-with-keycloak`, `login-with-sso`                  |

The old variable names (the Zitadel names and the `PAYLOAD_PUBLIC_OIDC_*` spelling) keep working in 2.x and are listed in one deprecation warning at startup; when both are set, the new name wins. They will be removed in Mzinga 3.0.

Behaviour changes:

- Requests without the OIDC session cookie are left to Mzinga's own strategies (JWT, API keys) instead of being handled by the plugin.
- `MZINGA_PUBLIC_OIDC_COOKIE_SECURE=false` (and its old names) now turns the `Secure` flag off (1.x treated any non-empty value as true).
- Set `MZINGA_PUBLIC_OIDC_ISSUER` before the first login on 2.0 so existing users get their issuer stored.
- The plugin no longer replaces the whole `i18n` config.

## Licence

Apache-2.0, like the package it replaces.
