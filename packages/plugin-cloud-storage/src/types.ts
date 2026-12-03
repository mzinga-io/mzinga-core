import type { NextFunction, Response } from 'express'
import type {
  CollectionConfig,
  FileData,
  ImageSize,
  PayloadRequest,
  TypeWithID,
} from 'mzinga/types'
import type { Configuration as WebpackConfig } from 'webpack'

export interface File {
  buffer: Buffer
  filename: string
  filesize: number
  mimeType: string
  tempFilePath?: string
}

export type HandleUpload = (args: {
  collection: CollectionConfig
  data: any
  file: File
  req: PayloadRequest
}) => Promise<void> | void

export interface TypeWithPrefix {
  prefix?: string
}

export type HandleDelete = (args: {
  collection: CollectionConfig
  doc: FileData & TypeWithID & TypeWithPrefix
  filename: string
  req: PayloadRequest
}) => Promise<void> | void

export type GenerateURL = (args: {
  collection: CollectionConfig
  filename: string
  prefix?: string
}) => Promise<string> | string

export type GenerateSignedURL = (args: {
  collection: CollectionConfig
  /**
   * Value for the `Content-Disposition` header that the storage service
   * returns when the URL is used, e.g. `attachment; filename="report.pdf"`.
   */
  contentDisposition?: string
  /**
   * Lifetime of the signed URL, in seconds.
   */
  expiresIn: number
  filename: string
  prefix?: string
}) => Promise<string>

export type StaticHandler = (
  req: PayloadRequest,
  res: Response,
  next: NextFunction,
) => Promise<unknown> | unknown

export interface GeneratedAdapter {
  generateSignedURL?: GenerateSignedURL
  generateURL: GenerateURL
  handleDelete: HandleDelete
  handleUpload: HandleUpload
  onInit?: () => void
  staticHandler: StaticHandler
  webpack?: (config: WebpackConfig) => WebpackConfig
}

export type Adapter = (args: { collection: CollectionConfig; prefix?: string }) => GeneratedAdapter

export type GenerateFileURL = (args: {
  collection: CollectionConfig
  filename: string
  prefix?: string
  size?: ImageSize
}) => Promise<string> | string

export interface SignedURLOptions {
  /**
   * Default lifetime of a signed URL, in seconds.
   *
   * Default: 900 (15 minutes)
   */
  expiresIn?: number
  /**
   * Upper limit for the `expiresIn` query parameter, in seconds.
   * S3 and GCS reject values above 604800 (7 days).
   *
   * Default: 3600 (1 hour)
   */
  maxExpiresIn?: number
}

export interface CollectionOptions {
  adapter: Adapter | null
  disableLocalStorage?: boolean
  disablePayloadAccessControl?: true
  generateFileURL?: GenerateFileURL
  prefix?: string
  /**
   * Adds `GET /api/{collection}/:id/signed-url`, which checks the caller's
   * read access to the document and returns a short-lived URL that downloads
   * the file directly from the storage service.
   *
   * Pass `true` for the defaults, or an object to change them.
   */
  signedURLs?: boolean | SignedURLOptions
}

export interface PluginOptions {
  collections: Record<string, CollectionOptions>
  /**
   * Whether or not to enable the plugin
   *
   * Default: true
   */
  enabled?: boolean
}
