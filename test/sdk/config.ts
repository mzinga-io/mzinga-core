import path from 'path'

import { openAPIPlugin } from '../../packages/openapi/src'
import { buildConfigWithDefaults } from '../buildConfigWithDefaults'
import { devUser } from '../credentials'

export const API_KEY = 'a1b2c3d4-0000-4000-8000-1234567890ab'

const isAdmin = ({ req }) => req.user?.role === 'admin'
const adminOnly = { create: isAdmin, delete: isAdmin, read: isAdmin, update: isAdmin }

export default buildConfigWithDefaults({
  collections: [
    {
      slug: 'users',
      access: adminOnly,
      auth: true,
      fields: [{ name: 'role', type: 'select', options: ['admin', 'reader'] }],
    },
    {
      slug: 'api-clients',
      access: adminOnly,
      auth: { disableLocalStrategy: true, useAPIKey: true },
      fields: [{ name: 'role', type: 'select', options: ['admin', 'reader'] }],
    },
    {
      slug: 'posts',
      access: { ...adminOnly, read: () => true },
      admin: { description: 'Articles of the site' },
      endpoints: [
        // As served by Mzinga Apps for custom entities with an `externalIdField`.
        {
          custom: {
            openapi: {
              operationId: 'posts_upsert',
              requestBody: {
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        docs: {
                          type: 'array',
                          items: {
                            type: 'object',
                            additionalProperties: true,
                            properties: { sku: { type: 'string' } },
                            required: ['sku'],
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          handler: (req, res) =>
            res.json({ body: req.body, key: req.headers['idempotency-key'] ?? null }),
          method: 'post',
          path: '/upsert',
        },
      ],
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'subtitle', type: 'text', localized: true },
        { name: 'status', type: 'select', options: ['open', 'closed'] },
        { name: 'publishedAt', type: 'date' },
        { name: 'author', type: 'relationship', relationTo: 'users' },
        { name: 'cover', type: 'upload', relationTo: 'media' },
        { name: 'seo', type: 'group', fields: [{ name: 'heading', type: 'text' }] },
      ],
      hooks: {
        beforeDelete: [
          async ({ id, req }) => {
            const { title } = await req.payload.findByID({ id, collection: 'posts', req })
            if (title === 'protected') throw new Error('This post is protected')
          },
        ],
      },
      versions: { drafts: true },
    },
    {
      slug: 'media',
      access: { ...adminOnly, read: () => true },
      fields: [{ name: 'alt', type: 'text' }],
      upload: { staticDir: path.resolve(__dirname, './media') },
    },
  ],
  globals: [
    {
      slug: 'settings',
      access: { read: () => true, update: isAdmin },
      fields: [{ name: 'siteName', type: 'text', required: true }],
    },
  ],
  localization: { defaultLocale: 'en', fallback: true, locales: ['en', 'it'] },
  onInit: async (payload) => {
    await payload.create({ collection: 'users', data: { ...devUser, role: 'admin' } })
    await payload.create({
      collection: 'users',
      data: { email: 'reader@example.com', password: 'test', role: 'reader' },
    })
    await payload.create({
      collection: 'api-clients',
      data: { apiKey: API_KEY, enableAPIKey: true, role: 'admin' },
    })
  },
  plugins: [openAPIPlugin()],
})
