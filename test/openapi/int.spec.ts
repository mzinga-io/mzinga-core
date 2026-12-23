import SwaggerParser from '@apidevtools/swagger-parser'
import Ajv from 'ajv'

import type { OpenAPIDocument } from '../../packages/openapi/src'

import payload from '../../packages/mzinga/src'
import { createOpenAPIDocument } from '../../packages/openapi/src'
import { devUser } from '../credentials'
import { initPayloadTest } from '../helpers/configHelpers'

let api: string
let adminToken: string
let readerToken: string
let admin: OpenAPIDocument
let reader: OpenAPIDocument

const call = async (path: string, { body, method = 'GET', token }: any = {}) => {
  const response = await fetch(`${api}${path}`, {
    body: body && JSON.stringify(body),
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `JWT ${token}` } : {}),
    },
    method,
  })
  return { body: await response.json(), headers: response.headers, status: response.status }
}

const login = async (email: string, password: string): Promise<string> =>
  (await call('/users/login', { body: { email, password }, method: 'POST' })).body.token

/** Checks a value against a schema of the document. */
const problems = (document: OpenAPIDocument, schema: any, value: unknown) => {
  const ajv = new Ajv({ logger: false, strict: false })
  // OpenAPI's `nullable` works next to `type` in Ajv; references need the components around them.
  const validate = ajv.compile({ ...schema, components: document.components })
  return validate(value) ? [] : validate.errors
}

const responseSchema = (document: OpenAPIDocument, path: string, method: string, status: string) =>
  (document.paths[path][method].responses as any)[status].content['application/json'].schema

describe('openapi', () => {
  beforeAll(async () => {
    const { serverURL } = await initPayloadTest({ __dirname, init: { local: false } })
    api = `${serverURL}/api`
    adminToken = await login(devUser.email, devUser.password)
    readerToken = await login('reader@example.com', 'test')
    admin = (await call('/openapi.json', { token: adminToken })).body
    reader = (await call('/openapi.json', { token: readerToken })).body
  })

  afterAll(async () => {
    if (typeof payload.db.destroy === 'function') await payload.db.destroy(payload)
  })

  it('needs a login and is not cached', async () => {
    expect((await call('/openapi.json')).status).toBe(401)
    const { headers, status } = await call('/openapi.json', { token: readerToken })
    expect(status).toBe(200)
    expect(headers.get('cache-control')).toContain('no-store')
  })

  it('is valid OpenAPI, for each caller and for the whole configuration', async () => {
    const whole = createOpenAPIDocument(payload.config)
    for (const document of [admin, reader, whole]) {
      await SwaggerParser.validate(structuredClone(document) as any)
      const ids = Object.values(document.paths).flatMap((methods) =>
        Object.values(methods).map(({ operationId }) => operationId),
      )
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  describe('permissions', () => {
    it('leaves out collections, operations and fields without permission', () => {
      expect(Object.keys(admin.paths)).toContain('/secrets')
      expect(Object.keys(reader.paths['/posts'])).toStrictEqual(['get'])
      expect(admin.components.schemas.Post.properties).toHaveProperty('internalNotes')
      expect(reader.components.schemas.Post.properties).not.toHaveProperty('internalNotes')
      expect(reader.paths).not.toHaveProperty('/globals/settings.post')
    })

    it('names nothing the caller has no access to', () => {
      const text = JSON.stringify(reader)
      expect(text).not.toMatch(/secret/i)
      expect(text).not.toContain('internalNotes')
      expect(text).not.toContain('PostCreateInput')
      // Related documents of a collection that can't be read are IDs.
      expect(reader.components.schemas.Post.properties.author).toStrictEqual({
        type: 'string',
        nullable: true,
      })
    })

    it('never shows hidden fields', () => {
      for (const document of [admin, reader]) {
        const text = JSON.stringify(document)
        expect(text).not.toMatch(/hiddenField|"salt"|"hash"|apiKeyIndex|resetPasswordToken/)
        expect(document.components.schemas.User?.properties?.password).toBeUndefined()
      }
    })

    it('leaves out collections without a REST API and undocumented endpoints', () => {
      expect(JSON.stringify(admin)).not.toMatch(/no-rest|undocumented/)
      expect(admin.paths['/posts/{id}/publish'].post).toMatchObject({
        operationId: 'posts_publish',
        parameters: [{ name: 'id', in: 'path' }],
      })
    })
  })

  describe('schemas', () => {
    it('gives each collection its own name, the same for every caller', () => {
      const name = (document: OpenAPIDocument, path: string) =>
        responseSchema(document, path, 'get', '200').$ref
      expect(name(admin, '/posts')).not.toBe(name(admin, '/post'))
      expect(name(admin, '/post')).toBe(name(reader, '/post'))
    })

    it('asks only for what a request needs', () => {
      const { PostCreateInput, PostUpdateInput, UserCreateInput } = admin.components.schemas
      expect(PostCreateInput.required).toStrictEqual(['title'])
      expect(PostCreateInput.properties).not.toHaveProperty('id')
      expect(PostCreateInput.properties).not.toHaveProperty('createdAt')
      expect(PostUpdateInput.required).toBeUndefined()
      expect(UserCreateInput.required).toEqual(expect.arrayContaining(['email', 'password']))
      // Related documents are sent as IDs.
      expect(PostCreateInput.properties.cover).toMatchObject({ type: 'string' })
    })
  })

  it('matches the responses of the API', async () => {
    const created = await call('/posts', {
      body: {
        body: [{ children: [{ text: 'Hello' }] }],
        data: { any: ['thing'] },
        layout: [{ blockType: 'quote', text: 'Quote' }, { blockType: 'link' }],
        place: [10, 20],
        seo: { heading: 'Heading' },
        status: 'open',
        title: 'First',
      },
      method: 'POST',
      token: adminToken,
    })
    expect(created.status).toBe(201)
    const id = created.body.doc.id
    const minimal = await call('/posts', {
      body: { related: [{ relationTo: 'posts', value: id }], title: 'Second' },
      method: 'POST',
      token: adminToken,
    })
    expect(minimal.status).toBe(201)

    const check = async (
      document: OpenAPIDocument,
      path: string,
      url: string,
      { body, method = 'GET', status = 200, token }: any,
    ) => {
      const result = await call(url, { body, method, token })
      expect([url, result.status]).toStrictEqual([url, status])
      const schema = responseSchema(document, path, method.toLowerCase(), String(status))
      expect([url, problems(document, schema, result.body)]).toStrictEqual([url, []])
      return result.body
    }

    const post = responseSchema(admin, '/posts', 'post', '201')
    expect(problems(admin, post, created.body)).toStrictEqual([])
    expect(problems(admin, post, minimal.body)).toStrictEqual([])

    for (const [document, token] of [
      [admin, adminToken],
      [reader, readerToken],
    ] as const) {
      await check(document, '/posts', '/posts?depth=2', { token })
      await check(document, '/posts/{id}', `/posts/${id}?depth=0`, { token })
      await check(document, '/posts/count', '/posts/count', { token })
    }
    await check(admin, '/users/me', '/users/me', { token: adminToken })
    expect((await call('/users/me', { token: readerToken })).status).toBe(403)

    const as = { token: adminToken }
    await check(admin, '/users', '/users', as)
    const versions = await check(admin, '/posts/versions', '/posts/versions', as)
    const versionURL = `/posts/versions/${versions.docs[0].id}`
    await check(admin, '/posts/versions/{id}', versionURL, as)
    await check(admin, '/posts/versions/{id}', versionURL, { ...as, method: 'POST' })
    const patch = { ...as, body: { title: 'Changed' }, method: 'PATCH' }
    await check(admin, '/posts/{id}', `/posts/${id}`, patch)
    const all = '/posts?where[title][exists]=true'
    await check(admin, '/posts', all, patch)
    const global = '/globals/settings'
    await check(admin, global, global, { ...as, body: { siteName: 'Site' }, method: 'POST' })
    await check(admin, global, global, as)
    await check(admin, '/posts/{id}', `/posts/${id}`, { ...as, method: 'DELETE' })
    await check(admin, '/posts', all, { ...as, method: 'DELETE' })
    const login = { body: { email: devUser.email, password: devUser.password }, method: 'POST' }
    await check(admin, '/users/login', '/users/login', login)
    await check(admin, '/users/refresh-token', '/users/refresh-token', { ...as, method: 'POST' })

    const missing = await call(`/posts/${id}`, as)
    expect(missing.status).toBe(404)
    expect(problems(admin, admin.components.schemas.Error, missing.body)).toStrictEqual([])
  })
})
