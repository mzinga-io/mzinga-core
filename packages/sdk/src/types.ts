/** Used without generated types: every collection, with documents of any shape. */
export type AnyCollections = { [slug: string]: AnyEntry }

export type AnyGlobals = { [slug: string]: Pick<AnyEntry, 'doc' | 'read' | 'update' | 'versions'> }

/** `errors` lists the documents that failed; the others were changed. */
export type BulkResult<D> = {
  docs: D[]
  errors: { id: ID; message: string }[]
  message: string
}

export type ClientOptions = {
  /** API key of an API client. Keep it on the server: never send it to a browser. */
  apiKey?: string
  /** Collection of the API key. Default: `api-clients`. */
  apiKeyCollection?: string
  /** Path of the REST API. Default: `/api`. */
  apiRoute?: string
  /**
   * `include` sends the login cookie, for browser code on another origin. That origin must be in
   * the `cors` and `csrf` settings of the instance.
   */
  credentials?: RequestCredentials
  /** Replaces the global `fetch`. */
  fetch?: typeof fetch
  headers?: Record<string, string>
  /** Token of a login; see `withToken`. */
  token?: string
  /** Address of the instance, for example `https://tenant.example.com`. */
  url: string
}
/** What the caller can do with a collection. An operation without permission is missing. */
export type CollectionTypes = {
  create?: unknown
  delete?: true
  doc: unknown
  login?: true
  read?: true
  update?: unknown
  upsert?: unknown
  versions?: true
}

export type Doc<Types, Slug extends keyof Types> = Types[Slug] extends { doc: infer D } ? D : never

export type FileOptions = {
  /** File of an upload collection. */
  file?: Blob
  /** Needed for a `Blob`; a `File` has its own name. */
  filename?: string
}
export type FindOptions<D = any> = ReadOptions & {
  /** Documents per page; 0 for all. */
  limit?: number
  page?: number
  /** Field to sort by; `-field` for descending order. */
  sort?: string
  where?: Where<D>
}

/** What the caller can do with a global. */
export type GlobalTypes = {
  doc: unknown
  read?: true
  update?: unknown
  versions?: true
}

export type ID = number | string

export type Input<
  Types,
  Slug extends keyof Types,
  Operation extends 'create' | 'update' | 'upsert',
> = Types[Slug] extends { [key in Operation]: infer I } ? I : never

export type LocaleOptions = {
  /** Locale for fields without a value in `locale`; `none` turns it off. */
  fallbackLocale?: string
  locale?: string
}

export type LoginResult<D> = { exp: number; token: string; user: D }

export type Page<D> = {
  docs: D[]
  hasNextPage: boolean
  hasPrevPage: boolean
  limit: number
  nextPage?: null | number
  page?: number
  pagingCounter: number
  prevPage?: null | number
  totalDocs: number
  totalPages: number
}

export type ReadOptions = LocaleOptions &
  RequestOptions & {
    /** How many levels of related documents to include; with 0 they are IDs. */
    depth?: number
    /** Read the latest draft. */
    draft?: boolean
  }

export type RequestOptions = {
  /** Passed to `fetch`, for example a `signal` or the cache settings of Next.js. */
  init?: Omit<RequestInit, 'body' | 'method'>
}

/** The collections (or globals) that allow an operation. */
export type SlugWith<Types, Operation extends string> = {
  [Slug in keyof Types & string]: Types[Slug] extends { [key in Operation]: unknown } ? Slug : never
}[keyof Types & string]

export type UpsertOptions = RequestOptions & {
  /** `none` publishes no events for the changes. Default: `perRecord`. */
  events?: 'none' | 'perRecord'
  /** A repeated call with the same key and documents gets the first result again. */
  idempotencyKey?: string
}

export type UpsertResult = {
  created: number
  deleted: number
  failed: number
  notFound: number
  results: {
    error?: string
    externalId?: ID
    id?: ID
    index: number
    status: 'created' | 'deleted' | 'failed' | 'notFound' | 'updated'
  }[]
  updated: number
}

export type Version<D> = {
  createdAt: string
  id: string
  parent?: ID
  updatedAt: string
  /** The content of the version. A draft can lack required fields. */
  version: Partial<D>
}

/** Conditions by field; fields inside groups, arrays and relationships as `group.field`. */
export type Where<D = any> =
  IsAny<D> extends true
    ? { [field: string]: any }
    : { [Field in keyof D & string]?: WhereField } & {
        [path: `${string}.${string}`]: WhereField
      } & { and?: Where<D>[]; or?: Where<D>[] }

export type WhereField = {
  all?: Value[]
  contains?: Value
  equals?: Value
  exists?: boolean
  greater_than?: Value
  greater_than_equal?: Value
  in?: Value[]
  intersects?: unknown
  less_than?: Value
  less_than_equal?: Value
  like?: Value
  near?: Value
  not_equals?: Value
  not_in?: Value[]
  within?: unknown
}

export type WriteOptions = LocaleOptions &
  RequestOptions & {
    depth?: number
    /** Save as a draft, without checking required fields. The published content stays as it is. */
    draft?: boolean
  }

type AnyEntry = {
  create: any
  delete: true
  doc: any
  login: true
  read: true
  update: any
  upsert: any
  versions: true
}

type IsAny<T> = 0 extends 1 & T ? true : false

type Value = boolean | Date | null | number | string
