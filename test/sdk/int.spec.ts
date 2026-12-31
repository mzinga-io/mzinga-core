import { mkdtemp, readFile, rm, writeFile } from 'fs/promises'
import os from 'os'
import path from 'path'

import type { Collections, Globals } from './mzinga-types'

import payload from '../../packages/mzinga/src'
import { createClient, MzingaError } from '../../packages/sdk/src'
import { main } from '../../packages/sdk/src/cli'
import { devUser } from '../credentials'
import { initPayloadTest } from '../helpers/configHelpers'
import { API_KEY } from './config'

let url: string
let folder: string

const connect = (options = {}) =>
  createClient<Collections, Globals>({ apiKey: API_KEY, url, ...options })
const failure = async (promise: Promise<unknown>): Promise<MzingaError> =>
  promise.then(
    () => {
      throw new Error('Expected the request to fail')
    },
    (error) => error,
  )

const command = async (
  args: string[],
  env: Record<string, string> = { MZINGA_API_KEY: API_KEY },
) => {
  const output: string[] = []
  const write = (text: string) => output.push(text)
  const code = await main(args, { env, error: write, log: write })
  return { code, output: output.join('\n') }
}

describe('sdk', () => {
  beforeAll(async () => {
    const { serverURL } = await initPayloadTest({ __dirname, init: { local: false } })
    url = serverURL
    folder = await mkdtemp(path.join(os.tmpdir(), 'mzinga-sdk-'))
  })

  afterAll(async () => {
    await rm(folder, { force: true, recursive: true })
    await rm(path.resolve(__dirname, './media'), { force: true, recursive: true })
    if (typeof payload.db.destroy === 'function') await payload.db.destroy(payload)
  })

  it('creates, reads, changes and deletes a document', async () => {
    const client = connect({ url: `${url}/` })
    const post = await client.create('posts', { status: 'open', title: 'First' }, { depth: 0 })
    expect(post.title).toBe('First')
    expect(await client.findByID('posts', post.id)).toMatchObject({ id: post.id, status: 'open' })

    const changed = await client.update('posts', post.id, { seo: { heading: 'Heading' } })
    expect(changed).toMatchObject({ seo: { heading: 'Heading' }, title: 'First' })

    expect((await client.delete('posts', post.id)).id).toBe(post.id)
    const error = await failure(client.findByID('posts', post.id))
    expect(error).toBeInstanceOf(MzingaError)
    expect(error.status).toBe(404)
  })

  it('queries', async () => {
    const client = connect()
    const date = new Date('2026-01-02T03:04:05.000Z')
    for (const title of ['q & a', 'q=1', 'q3']) {
      await client.create('posts', {
        publishedAt: title === 'q3' ? undefined : date.toISOString(),
        seo: { heading: 'query' },
        title,
      })
    }
    const mine = { 'seo.heading': { equals: 'query' } }
    const titles = async (where: object) =>
      (await client.find('posts', { sort: 'title', where: { ...mine, ...where } })).docs.map(
        ({ title }) => title,
      )

    expect(await titles({ title: { equals: 'q & a' } })).toStrictEqual(['q & a'])
    expect(await titles({ title: { in: ['q=1', 'q3'] } })).toStrictEqual(['q3', 'q=1'])
    expect(await titles({ publishedAt: { equals: date } })).toStrictEqual(['q & a', 'q=1'])
    expect(await titles({ publishedAt: { equals: null } })).toStrictEqual(['q3'])
    expect(
      await titles({ or: [{ title: { equals: 'q3' } }, { title: { like: '&' } }] }),
    ).toStrictEqual(['q & a', 'q3'])
    expect(await client.count('posts', { where: mine })).toBe(3)
    const page = await client.find('posts', { limit: 2, page: 2, sort: 'title', where: mine })
    expect(page).toMatchObject({ hasPrevPage: true, page: 2, totalDocs: 3 })
    expect(page.docs).toHaveLength(1)
    await client.deleteMany('posts', { where: mine })
  })

  it('uses locales', async () => {
    const client = connect()
    const { id } = await client.create('posts', { subtitle: 'Hello', title: 'Locales' })
    const read = async (options: object) => (await client.findByID('posts', id, options)).subtitle
    expect(await read({ locale: 'it' })).toBe('Hello')
    expect(await read({ fallbackLocale: 'none', locale: 'it' })).toBeFalsy()
    await client.update('posts', id, { subtitle: 'Ciao' }, { locale: 'it' })
    expect(await read({ locale: 'it' })).toBe('Ciao')
    expect(await read({})).toBe('Hello')
    await client.delete('posts', id)
  })

  it('changes many documents and reports the ones that failed', async () => {
    const client = connect()
    const where = { status: { equals: 'closed' } }
    for (const title of ['one', 'two', 'protected']) {
      await client.create('posts', { status: 'closed', title })
    }
    const updated = await client.updateMany('posts', { seo: { heading: 'x' } }, { where })
    expect([updated.docs.length, updated.errors]).toStrictEqual([3, []])

    const deleted = await client.deleteMany('posts', { where })
    expect(deleted.docs).toHaveLength(2)
    expect(deleted.errors).toHaveLength(1)
    const failed = await client.deleteMany('posts', { where })
    expect([failed.docs.length, failed.errors.length]).toStrictEqual([0, 1])
    expect(await client.count('posts', { where })).toBe(1)
  })

  it('never turns a missing value into a request for everything', async () => {
    const send = jest.fn()
    const client = connect({ fetch: send })
    const missing = undefined as unknown as string
    await expect(async () => client.delete('posts', missing)).rejects.toThrow(TypeError)
    await expect(async () => client.delete('posts', '')).rejects.toThrow(TypeError)
    await expect(async () => client.deleteMany('posts', { where: {} })).rejects.toThrow(TypeError)
    await expect(async () =>
      client.updateMany('posts', { title: 'x' }, { where: { title: { equals: missing } } }),
    ).rejects.toThrow(TypeError)
    expect(send).not.toHaveBeenCalled()
  })

  it('reads and restores versions, and drafts', async () => {
    const client = connect()
    const { id } = await client.create('posts', { _status: 'published', title: 'Before' })
    await client.update('posts', id, { title: 'Draft' }, { draft: true })
    expect((await client.findByID('posts', id)).title).toBe('Before')
    expect((await client.findByID('posts', id, { draft: true })).title).toBe('Draft')
    await client.updateMany(
      'posts',
      { title: 'Newer draft' },
      { draft: true, where: { id: { equals: id } } },
    )
    expect((await client.findByID('posts', id)).title).toBe('Before')
    await client.update('posts', id, { _status: 'published', title: 'After' })

    const { docs } = await client.findVersions('posts', { where: { parent: { equals: id } } })
    const before = docs.find(({ version }) => version.title === 'Before')
    expect((await client.restoreVersion('posts', before.id)).title).toBe('Before')
    await client.delete('posts', id)
  })

  it('uploads and replaces a file', async () => {
    const client = connect()
    const text = (content: string) => new Blob([content], { type: 'text/plain' })
    const media = await client.create(
      'media',
      { alt: 'Città' },
      { file: text('one'), filename: 'note.txt' },
    )
    expect(media).toMatchObject({ alt: 'Città', filename: 'note.txt', filesize: 3 })
    const replaced = await client.update(
      'media',
      media.id,
      {},
      { file: new File(['longer'], 'other.txt', { type: 'text/plain' }) },
    )
    expect(replaced).toMatchObject({ alt: 'Città', filesize: 6 })
    await expect(client.create('media', {}, { file: text('one') })).rejects.toThrow('filename')
  })

  it('reads and changes a global', async () => {
    const client = connect()
    expect((await client.updateGlobal('settings', { siteName: 'Site' })).siteName).toBe('Site')
    expect((await client.getGlobal('settings')).siteName).toBe('Site')
  })

  it('logs in without changing its own credentials', async () => {
    const anonymous = connect({ apiKey: undefined })
    const { email, password } = devUser
    const { token, user } = await anonymous.login('users', { email, password })
    expect(user.email).toBe(email)
    expect((await failure(anonymous.create('posts', { title: 'No' }))).status).toBe(403)

    const session = anonymous.withToken(token)
    expect((await session.me('users')).email).toBe(email)
    expect((await session.refreshToken('users')).token).toEqual(expect.any(String))
    const wrong = await failure(anonymous.login('users', { email, password: 'wrong' }))
    expect(wrong.status).toBe(401)
    // An API key is replaced, not sent along.
    expect((await connect().withToken(token).me('users')).email).toBe(email)
  })

  it('sends upserts and custom requests', async () => {
    const client = connect()
    const docs = [{ sku: 'a', title: 'A' }]
    const answer: unknown = await client.upsert('posts', docs, { idempotencyKey: 'key-1' })
    expect(answer).toStrictEqual({ body: { docs }, key: 'key-1' })
    expect(await client.request('/posts/count')).toHaveProperty('totalDocs')
  })

  it('explains errors', async () => {
    const invalid = await failure(connect().create('posts', {} as { title: string }))
    expect(invalid.status).toBe(400)
    expect(invalid.errors[0].data).toEqual([expect.objectContaining({ field: 'title' })])
    const page = await failure(connect({ apiRoute: '/admin' }).find('posts'))
    expect(page.message).toContain("isn't JSON")
  })

  describe('mzinga-sdk generate', () => {
    // The committed file is what `test/sdk/usage.ts` is type-checked with.
    it('writes the committed types', async () => {
      const file = path.resolve(__dirname, './mzinga-types.ts')
      const args = ['generate', '--url', url, '--out', file]
      if (process.env.UPDATE_TYPES) await command(args)
      expect(await command([...args, '--check'])).toStrictEqual({
        code: 0,
        output: `${file} is up to date`,
      })
    })

    it('writes only what the credentials can reach, and notices changes', async () => {
      const file = path.join(folder, 'new', 'types.ts')
      const { token } = await connect().login('users', {
        email: 'reader@example.com',
        password: 'test',
      })
      const env = { MZINGA_TOKEN: token, MZINGA_URL: url }
      const args = ['generate', '--out', file]
      expect((await command([...args, '--check'], env)).output).toContain('missing')
      expect((await command(args, env)).code).toBe(0)
      const types = await readFile(file, 'utf8')
      expect(types).toContain('doc: Post')
      expect(types).not.toMatch(/create:|update:|role/)

      expect((await command([...args, '--check'], env)).code).toBe(0)
      await writeFile(file, `${types}\n`)
      expect(await command([...args, '--check'], env)).toMatchObject({
        code: 1,
        output: expect.stringContaining('out of date'),
      })
    })

    it('explains what is wrong, without the key', async () => {
      const args = ['generate', '--url', url, '--out', path.join(folder, 'x.ts')]
      const wrong = await command(args, { MZINGA_API_KEY: 'wrong-key' })
      expect(wrong.code).toBe(1)
      expect(wrong.output).toContain('refused the credentials')
      expect(wrong.output).not.toContain('wrong-key')
      expect((await command(args, {})).output).toContain('MZINGA_API_KEY')
      expect((await command([])).output).toContain('Usage')
      expect((await command([...args, '--nope'])).code).toBe(1)
    })
  })
})
