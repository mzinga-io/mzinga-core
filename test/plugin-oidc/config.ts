import { OIDCStrategyPlugin } from '../../packages/plugin-oidc/src'
import { buildConfigWithDefaults } from '../buildConfigWithDefaults'
import { knownClientID, postsSlug, usersSlug } from './shared'

// The issuer, audience and redirect URI come from the environment, set by the
// test before the config loads (see int.spec.ts).
export default buildConfigWithDefaults({
  admin: {
    user: usersSlug,
  },
  collections: [
    {
      slug: usersSlug,
      auth: {
        useAPIKey: true,
      },
      fields: [
        {
          name: 'roles',
          type: 'select',
          defaultValue: ['public'],
          hasMany: true,
          options: ['admin', 'editor', 'public'],
        },
      ],
    },
    {
      slug: postsSlug,
      access: {
        read: ({ req }) => Boolean(req.user),
      },
      fields: [
        {
          name: 'title',
          type: 'text',
        },
      ],
    },
  ],
  plugins: [
    OIDCStrategyPlugin({
      serviceAccounts: {
        resolve: async ({ claims, roles }) =>
          claims.client_id === knownClientID
            ? { id: knownClientID, collection: usersSlug, email: 'svc@example.test', roles }
            : null,
      },
    }),
  ],
})
