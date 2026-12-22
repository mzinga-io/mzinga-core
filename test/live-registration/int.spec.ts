import type { CollectionConfig } from '../../packages/mzinga/src/collections/config/types'

import payload from '../../packages/mzinga/src'
import { initPayloadTest } from '../helpers/configHelpers'
import { postsSlug } from './config'

let apiUrl: string

const open = { create: () => true, delete: () => true, read: () => true, update: () => true }

const books: CollectionConfig = {
  slug: 'books',
  access: open,
  fields: [
    { name: 'title', type: 'text', required: true },
    { name: 'post', type: 'relationship', relationTo: postsSlug },
    { name: 'sequel', type: 'relationship', relationTo: 'books' },
  ],
}

const rest = async (path: string, init?: RequestInit) => {
  const response = await fetch(`${apiUrl}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  })
  return { body: await response.json().catch(() => null), status: response.status }
}

const graphQL = async (query: string) => {
  const response = await fetch(`${apiUrl}/graphql`, {
    body: JSON.stringify({ query }),
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  })
  return response.json()
}

describe('Live collection registration', () => {
  beforeAll(async () => {
    const { serverURL } = await initPayloadTest({ __dirname, init: { local: false } })
    apiUrl = `${serverURL}/api`
  })

  afterAll(async () => {
    if (typeof payload.db.destroy === 'function') {
      await payload.db.destroy(payload)
    }
  })

  it('applies per-collection plugin hooks to collections in the config', () => {
    const fields = payload.collections[postsSlug].config.fields.map((f) => 'name' in f && f.name)
    expect(fields).toContain('pluginTag')
  })

  describe('register', () => {
    let registered: string[]

    beforeAll(async () => {
      registered = []
      payload.collectionsRegistry.on('registered', (c) => registered.push(c.slug))
      await payload.collectionsRegistry.register(books)
    })

    it('emits an event and lists the collection as live', () => {
      expect(registered).toEqual(['books'])
      expect(payload.collectionsRegistry.liveSlugs).toEqual(['books'])
    })

    it('runs the per-collection plugin hooks', () => {
      const fields = payload.collections.books.config.fields.map((f) => 'name' in f && f.name)
      expect(fields).toContain('pluginTag')
    })

    it('serves the Local API, REST and GraphQL', async () => {
      const post = await payload.create({ collection: postsSlug, data: { title: 'A post' } })
      const local = await payload.create({
        collection: 'books',
        data: { post: post.id, title: 'Local' },
      })
      expect(local.pluginTag).toBe('tagged')

      const created = await rest('/books', {
        body: JSON.stringify({ sequel: local.id, title: 'REST' }),
        method: 'POST',
      })
      expect(created.status).toBe(201)

      const list = await rest('/books?sort=title&depth=1')
      expect(list.status).toBe(200)
      expect(list.body.docs.map((d) => d.title)).toEqual(['Local', 'REST'])
      expect(list.body.docs[0].post.title).toBe('A post')
      expect(list.body.docs[1].sequel.title).toBe('Local')

      const result = await graphQL('{ Books(sort: "title") { docs { title pluginTag } } }')
      expect(result.errors).toBeUndefined()
      expect(result.data.Books.docs).toEqual([
        { pluginTag: 'tagged', title: 'Local' },
        { pluginTag: 'tagged', title: 'REST' },
      ])
    })

    it('validates like a configured collection', async () => {
      const response = await rest('/books', { body: JSON.stringify({}), method: 'POST' })
      expect(response.status).toBe(400)
    })

    it('keeps the routes of configured collections and other API routes', async () => {
      expect((await rest(`/${postsSlug}`)).status).toBe(200)
      expect((await rest('/access')).status).toBe(200)
      expect((await rest('/not-a-collection')).status).toBe(404)
    })
  })

  describe('refuses', () => {
    it.each([
      ['an auth collection', { slug: 'members', auth: true, fields: [] }],
      ['an upload collection', { slug: 'files', fields: [], upload: true }],
      ['an existing slug', { slug: postsSlug, fields: [] }],
      ['a reserved route', { slug: 'access', fields: [] }],
      [
        'a relationship to a missing collection',
        { slug: 'broken', fields: [{ name: 'x', type: 'relationship', relationTo: 'missing' }] },
      ],
      ['an invalid field', { slug: 'invalid', fields: [{ name: 'x', type: 'no-such-type' }] }],
    ])('%s, without changing anything', async (_, config) => {
      const before = payload.config.collections.map((c) => c.slug)
      await expect(
        payload.collectionsRegistry.register(config as CollectionConfig),
      ).rejects.toThrow()
      expect(payload.config.collections.map((c) => c.slug)).toEqual(before)
      expect((await graphQL('{ Books { totalDocs } }')).errors).toBeUndefined()
    })

    it('to update or remove a configured collection', async () => {
      await expect(
        payload.collectionsRegistry.update({ slug: postsSlug, fields: [] }),
      ).rejects.toThrow(/restart/)
      await expect(payload.collectionsRegistry.unregister(postsSlug)).rejects.toThrow(/restart/)
    })
  })

  describe('update', () => {
    it('adds a field without losing documents', async () => {
      await payload.collectionsRegistry.update({
        ...books,
        fields: [...books.fields, { name: 'isbn', type: 'text', defaultValue: 'none' }],
      })
      const created = await rest('/books', {
        body: JSON.stringify({ isbn: '978-0', title: 'Updated' }),
        method: 'POST',
      })
      expect(created.body.doc.isbn).toBe('978-0')
      const { totalDocs } = await payload.find({ collection: 'books' })
      expect(totalDocs).toBe(3)
      const result = await graphQL(
        '{ Books(where: { isbn: { equals: "978-0" } }) { docs { title } } }',
      )
      expect(result.data.Books.docs).toEqual([{ title: 'Updated' }])
    })

    it('keeps the previous version when the new one is invalid', async () => {
      await expect(
        payload.collectionsRegistry.update({
          ...books,
          fields: [{ name: 'x', type: 'relationship', relationTo: 'missing' }],
        }),
      ).rejects.toThrow()
      expect((await rest('/books')).body.totalDocs).toBe(3)
    })
  })

  describe('concurrency', () => {
    it('applies parallel registrations one at a time', async () => {
      await Promise.all(
        ['shelves', 'authors'].map((slug) =>
          payload.collectionsRegistry.register({
            slug,
            access: open,
            fields: [{ name: 'name', type: 'text' }],
          }),
        ),
      )
      expect((await rest('/shelves')).status).toBe(200)
      expect((await rest('/authors')).status).toBe(200)
      const result = await graphQL('{ Shelves { totalDocs } Authors { totalDocs } }')
      expect(result.errors).toBeUndefined()
    })
  })

  describe('unregister', () => {
    it('refuses while another collection refers to it', async () => {
      await payload.collectionsRegistry.register({
        slug: 'reviews',
        access: open,
        fields: [{ name: 'book', type: 'relationship', relationTo: 'books' }],
      })
      await expect(payload.collectionsRegistry.unregister('books')).rejects.toThrow(/reviews/)
      await payload.collectionsRegistry.unregister('reviews')
    })

    it('removes routes and the GraphQL type, and keeps the documents', async () => {
      await payload.collectionsRegistry.unregister('books')
      expect((await rest('/books')).status).toBe(404)
      expect((await graphQL('{ Books { totalDocs } }')).errors).toBeDefined()
      expect(payload.collections.books).toBeUndefined()
      const stored = await (payload.db as any).connection.db.collection('books').countDocuments()
      expect(stored).toBe(3)
    })

    it('can register the collection again and find the documents', async () => {
      await payload.collectionsRegistry.register(books)
      expect((await rest('/books')).body.totalDocs).toBe(3)
    })
  })
})
