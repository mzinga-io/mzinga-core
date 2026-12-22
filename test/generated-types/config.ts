import { buildConfigWithDefaults } from '../buildConfigWithDefaults'

/**
 * Config of the type-level test of the generated types (`pnpm test:types`).
 * Regenerate `payload-types.ts` with `pnpm dev:generate-types generated-types`.
 */
export default buildConfigWithDefaults({
  collections: [
    {
      slug: 'posts',
      fields: [
        { name: 'title', type: 'text', required: true },
        {
          name: 'status',
          type: 'select',
          options: ['draft', 'published'],
        },
      ],
    },
  ],
  globals: [
    {
      slug: 'settings',
      fields: [{ name: 'siteName', type: 'text', required: true }],
    },
  ],
})
