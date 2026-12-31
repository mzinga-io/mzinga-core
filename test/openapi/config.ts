import path from 'path'

import { openAPIPlugin } from '../../packages/openapi/src'
import { buildConfigWithDefaults } from '../buildConfigWithDefaults'
import { devUser } from '../credentials'

const isAdmin = ({ req }) => req.user?.role === 'admin'

export default buildConfigWithDefaults({
  collections: [
    {
      slug: 'users',
      access: { create: isAdmin, delete: isAdmin, read: isAdmin, update: isAdmin },
      auth: { useAPIKey: true },
      fields: [{ name: 'role', type: 'select', options: ['admin', 'reader'] }],
    },
    {
      slug: 'posts',
      access: { create: isAdmin, delete: isAdmin, read: () => true, update: isAdmin },
      admin: { description: 'Articles of the site' },
      endpoints: [
        {
          custom: { openapi: { operationId: 'posts_publish', summary: 'Publish a post' } },
          handler: (_req, res) => res.json({ message: 'ok' }),
          method: 'post',
          path: '/:id/publish',
        },
        { handler: (_req, res) => res.json({}), method: 'get', path: '/undocumented' },
      ],
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'status', type: 'select', options: ['open', 'closed'] },
        { name: 'kind', type: 'text', defaultValue: 'article', required: true },
        { name: 'internalNotes', type: 'text', access: { read: isAdmin, update: isAdmin } },
        { name: 'hiddenField', type: 'text', hidden: true },
        { name: 'author', type: 'relationship', relationTo: 'users' },
        { name: 'related', type: 'relationship', hasMany: true, relationTo: ['posts', 'media'] },
        { name: 'cover', type: 'upload', relationTo: 'media' },
        { name: 'place', type: 'point' },
        { name: 'data', type: 'json' },
        { name: 'body', type: 'richText' },
        {
          type: 'tabs',
          tabs: [
            { name: 'seo', fields: [{ name: 'heading', type: 'text' }] },
            { fields: [{ name: 'subtitle', type: 'text' }], label: 'More' },
          ],
        },
        {
          name: 'layout',
          type: 'blocks',
          blocks: [
            {
              slug: 'quote',
              fields: [{ name: 'text', type: 'textarea', required: true }],
              interfaceName: 'Quote',
            },
            { slug: 'link', fields: [{ name: 'url', type: 'text' }] },
          ],
        },
      ],
      versions: { drafts: true },
    },
    {
      slug: 'media',
      access: { read: () => true },
      fields: [{ name: 'alt', type: 'text' }],
      upload: { staticDir: path.resolve(__dirname, './media') },
    },
    {
      slug: 'secrets',
      access: { create: isAdmin, delete: isAdmin, read: isAdmin, update: isAdmin },
      fields: [{ name: 'value', type: 'text' }],
    },
    // Same singular name as `posts`.
    {
      slug: 'post',
      access: { read: () => true },
      fields: [{ name: 'title', type: 'text' }],
      graphQL: false,
    },
    { slug: 'no-rest', access: { read: () => true }, endpoints: false, fields: [] },
  ],
  globals: [
    {
      slug: 'settings',
      access: { read: () => true, update: isAdmin },
      fields: [{ name: 'siteName', type: 'text', required: true }],
    },
  ],
  onInit: async (payload) => {
    await payload.create({ collection: 'users', data: { ...devUser, role: 'admin' } })
    await payload.create({
      collection: 'users',
      data: { email: 'reader@example.com', password: 'test', role: 'reader' },
    })
  },
  plugins: [openAPIPlugin()],
})
