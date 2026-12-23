import type {
  AnyCollections,
  AnyGlobals,
  BulkResult,
  ClientOptions,
  Doc,
  FileOptions,
  FindOptions,
  ID,
  Input,
  LoginResult,
  Page,
  ReadOptions,
  RequestOptions,
  SlugWith,
  UpsertOptions,
  UpsertResult,
  Version,
  Where,
  WriteOptions,
} from './types'

import { MzingaError } from './error'
import { toQueryString } from './query'

type Answer = { body: any; status: number }

type SendOptions = RequestOptions & {
  /** A plain value is sent as JSON. */
  body?: unknown
  headers?: Record<string, string>
  method?: string
  query?: Record<string, unknown>
}

const segment = (value: ID): string => {
  // `/posts/` is the whole collection: an empty ID must never reach it.
  if (value === undefined || value === null || value === '') throw new TypeError('The ID is empty')
  return encodeURIComponent(String(value))
}

const readQuery = ({ depth, draft, fallbackLocale, locale }: ReadOptions) => ({
  depth,
  draft: draft || undefined,
  'fallback-locale': fallbackLocale,
  locale,
})

/**
 * An update keeps the status of the document: without this, a draft of a published document
 * would be published.
 */
const withStatus = <T>(data: T, { draft }: WriteOptions): T =>
  draft ? { _status: 'draft', ...data } : data

const requireWhere = (where: unknown): void => {
  if (!where || Object.keys(where).length === 0) {
    throw new TypeError('A bulk operation needs a `where` with at least one condition')
  }
}

export class MzingaClient<Collections = AnyCollections, Globals = AnyGlobals> {
  private readonly base: string
  private readonly options: ClientOptions

  constructor(options: ClientOptions) {
    if (options.apiKey && options.token) throw new TypeError('Use `apiKey` or `token`, not both')
    this.options = options
    this.base = `${options.url.replace(/\/+$/, '')}${options.apiRoute ?? '/api'}`
  }

  /** Number of documents that match. */
  async count<S extends SlugWith<Collections, 'read'>>(
    collection: S,
    { init, where }: Pick<FindOptions<Doc<Collections, S>>, 'init' | 'where'> = {},
  ): Promise<number> {
    const { totalDocs } = await this.request(`/${collection}/count`, { init, query: { where } })
    return totalDocs
  }

  /** Creates a document; with `file` in an upload collection. */
  async create<S extends SlugWith<Collections, 'create'>>(
    collection: S,
    data: Input<Collections, S, 'create'>,
    options: FileOptions & WriteOptions = {},
  ): Promise<Doc<Collections, S>> {
    const { doc } = await this.request(`/${collection}`, {
      body: this.write(withStatus(data, options), options),
      init: options.init,
      method: 'POST',
      query: readQuery(options),
    })
    return doc
  }

  /** Deletes a document and returns it. */
  delete<S extends SlugWith<Collections, 'delete'>>(
    collection: S,
    id: ID,
    { depth, init }: Pick<ReadOptions, 'depth' | 'init'> = {},
  ): Promise<Doc<Collections, S>> {
    const path = `/${collection}/${segment(id)}`
    return this.request(path, { init, method: 'DELETE', query: { depth } })
  }

  /** Deletes every document that matches `where`. Check `errors` in the result. */
  deleteMany<S extends SlugWith<Collections, 'delete'>>(
    collection: S,
    {
      depth,
      init,
      where,
    }: Pick<ReadOptions, 'depth' | 'init'> & { where: Where<Doc<Collections, S>> },
  ): Promise<BulkResult<Doc<Collections, S>>> {
    requireWhere(where)
    return this.bulk(`/${collection}`, { init, method: 'DELETE', query: { depth, where } })
  }

  /** A page of documents. */
  find<S extends SlugWith<Collections, 'read'>>(
    collection: S,
    options: FindOptions<Doc<Collections, S>> = {},
  ): Promise<Page<Doc<Collections, S>>> {
    const { init, limit, page, sort, where } = options
    const query = { ...readQuery(options), limit, page, sort, where }
    return this.request(`/${collection}`, { init, query })
  }

  /** One document; a missing one is a `MzingaError` with status 404. */
  findByID<S extends SlugWith<Collections, 'read'>>(
    collection: S,
    id: ID,
    options: ReadOptions = {},
  ): Promise<Doc<Collections, S>> {
    const path = `/${collection}/${segment(id)}`
    return this.request(path, { init: options.init, query: readQuery(options) })
  }

  /** Versions of the documents; `where: { parent: { equals: id } }` for one document. */
  findVersions<S extends SlugWith<Collections, 'versions'>>(
    collection: S,
    options: Omit<FindOptions, 'draft'> = {},
  ): Promise<Page<Version<Doc<Collections, S>>>> {
    const { init, limit, page, sort, where } = options
    const query = { ...readQuery(options), limit, page, sort, where }
    return this.request(`/${collection}/versions`, { init, query })
  }

  getGlobal<S extends SlugWith<Globals, 'read'>>(
    global: S,
    options: ReadOptions = {},
  ): Promise<Doc<Globals, S>> {
    return this.request(`/globals/${global}`, { init: options.init, query: readQuery(options) })
  }

  /** Logs a user in. The client keeps its own credentials: use `withToken` to act as the user. */
  login<S extends SlugWith<Collections, 'login'>>(
    collection: S,
    credentials: { email: string; password: string },
    { init }: RequestOptions = {},
  ): Promise<LoginResult<Doc<Collections, S>>> {
    return this.request(`/${collection}/login`, { body: credentials, init, method: 'POST' })
  }

  async logout<S extends SlugWith<Collections, 'login'>>(
    collection: S,
    { init }: RequestOptions = {},
  ): Promise<void> {
    await this.request(`/${collection}/logout`, { init, method: 'POST' })
  }

  /** The logged-in user, or null. */
  async me<S extends SlugWith<Collections, 'login'>>(
    collection: S,
    { depth, init }: Pick<ReadOptions, 'depth' | 'init'> = {},
  ): Promise<Doc<Collections, S> | null> {
    const { user } = await this.request(`/${collection}/me`, { init, query: { depth } })
    return user ?? null
  }

  /** A new token, before the current one expires. */
  async refreshToken<S extends SlugWith<Collections, 'login'>>(
    collection: S,
    { init }: RequestOptions = {},
  ): Promise<LoginResult<Doc<Collections, S>>> {
    const { exp, refreshedToken, user } = await this.request(`/${collection}/refresh-token`, {
      init,
      method: 'POST',
    })
    return { exp, token: refreshedToken, user }
  }

  /** Any other endpoint of the API, for example a custom one. `path` starts after `/api`. */
  async request<T = any>(path: string, options: SendOptions = {}): Promise<T> {
    return this.check(await this.send(path, options), path, options.method)
  }

  /** Makes a version the current content of its document. */
  async restoreVersion<S extends SlugWith<Collections, 'versions'>>(
    collection: S,
    versionID: ID,
    { depth, init }: Pick<ReadOptions, 'depth' | 'init'> = {},
  ): Promise<Doc<Collections, S>> {
    const path = `/${collection}/versions/${segment(versionID)}`
    const { doc } = await this.request(path, { init, method: 'POST', query: { depth } })
    return doc
  }

  /** Changes the given fields of a document, or its file. */
  async update<S extends SlugWith<Collections, 'update'>>(
    collection: S,
    id: ID,
    data: Input<Collections, S, 'update'>,
    options: FileOptions & WriteOptions = {},
  ): Promise<Doc<Collections, S>> {
    const { doc } = await this.request(`/${collection}/${segment(id)}`, {
      body: this.write(withStatus(data, options), options),
      init: options.init,
      method: 'PATCH',
      query: readQuery(options),
    })
    return doc
  }

  async updateGlobal<S extends SlugWith<Globals, 'update'>>(
    global: S,
    data: Input<Globals, S, 'update'>,
    options: WriteOptions = {},
  ): Promise<Doc<Globals, S>> {
    const { result } = await this.request(`/globals/${global}`, {
      body: withStatus(data, options),
      init: options.init,
      method: 'POST',
      query: readQuery(options),
    })
    return result
  }

  /** Changes every document that matches `where`. Check `errors` in the result. */
  updateMany<S extends SlugWith<Collections, 'update'>>(
    collection: S,
    data: Input<Collections, S, 'update'>,
    options: WriteOptions & { where: Where<Doc<Collections, S>> },
  ): Promise<BulkResult<Doc<Collections, S>>> {
    requireWhere(options.where)
    return this.bulk(`/${collection}`, {
      body: withStatus(data, options),
      init: options.init,
      method: 'PATCH',
      query: { ...readQuery(options), where: options.where },
    })
  }

  /**
   * Creates, updates or deletes documents by external ID, at most 500 per call. For custom entities
   * of Mzinga Apps with an `externalIdField`. Check `failed` and `results`.
   */
  upsert<S extends SlugWith<Collections, 'upsert'>>(
    collection: S,
    docs: Input<Collections, S, 'upsert'>[],
    { events, idempotencyKey, init }: UpsertOptions = {},
  ): Promise<UpsertResult> {
    return this.request(`/${collection}/upsert`, {
      body: { docs, events },
      headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
      init,
      method: 'POST',
    })
  }

  /** The same client with the token of a login, instead of its own credentials. */
  withToken(token: string): MzingaClient<Collections, Globals> {
    return new MzingaClient({ ...this.options, apiKey: undefined, token })
  }

  private async bulk<D>(path: string, options: SendOptions): Promise<BulkResult<D>> {
    const { body, status } = await this.send(path, options)
    // Some documents failed (400, or 207 for a delete): the answer says which.
    if (Array.isArray(body?.docs) && Array.isArray(body?.errors)) return body
    return this.check({ body, status }, path, options.method)
  }

  private check({ body, status }: Answer, path: string, method = 'GET'): any {
    if (status >= 200 && status < 300) return body
    const errors = Array.isArray(body?.errors)
      ? body.errors
      : [{ message: typeof body?.message === 'string' ? body.message : 'Unexpected answer' }]
    throw new MzingaError(status, errors, `${method} ${path}`)
  }

  private async send(
    path: string,
    { body, headers, init, method = 'GET', query = {} }: SendOptions,
  ): Promise<Answer> {
    const { apiKey, apiKeyCollection = 'api-clients', credentials, token } = this.options
    const isForm = body instanceof FormData
    const all = new Headers({ Accept: 'application/json', ...this.options.headers })
    if (apiKey) all.set('Authorization', `${apiKeyCollection} API-Key ${apiKey}`)
    if (token) all.set('Authorization', `JWT ${token}`)
    if (body !== undefined && !isForm) all.set('Content-Type', 'application/json')
    new Headers(init?.headers).forEach((value, name) => all.set(name, value))
    Object.entries(headers ?? {}).forEach(([name, value]) => all.set(name, value))

    // Called without `this`: browsers refuse `fetch` as a method of another object.
    const send = this.options.fetch ?? fetch
    const response = await send(`${this.base}${path}${toQueryString(query)}`, {
      ...(credentials ? { credentials } : {}),
      ...init,
      body: isForm ? body : body === undefined ? undefined : JSON.stringify(body),
      headers: all,
      method,
    })
    const text = await response.text()
    try {
      return { body: text ? JSON.parse(text) : null, status: response.status }
    } catch {
      // A proxy's error page, or an address that isn't the API.
      const message = `The answer isn't JSON: is ${this.base} the API of a Mzinga instance?`
      throw new MzingaError(response.status, [{ message }], `${method} ${path}`)
    }
  }

  private write(data: unknown, { file, filename }: FileOptions): unknown {
    if (!file) return data
    const form = new FormData()
    form.append('_payload', JSON.stringify(data))
    const name = filename ?? (file as File).name
    if (!name) throw new TypeError('A Blob needs a `filename`')
    form.append('file', file, name)
    return form
  }
}

/**
 * Client for the REST API of a Mzinga instance. Pass the generated types for typed collections and
 * globals: `createClient<Collections, Globals>({ url, apiKey })`.
 */
export const createClient = <Collections = AnyCollections, Globals = AnyGlobals>(
  options: ClientOptions,
): MzingaClient<Collections, Globals> => new MzingaClient(options)
