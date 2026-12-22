import type { Endpoint } from 'mzinga/config'
import type { CollectionConfig, FileData, MzingaRequest, TypeWithID } from 'mzinga/types'

import { APIError } from 'mzinga/errors'

import type { GeneratedAdapter, SignedURLOptions, TypeWithPrefix } from '../types'

export const DEFAULT_SIGNED_URL_EXPIRES_IN = 900
export const DEFAULT_SIGNED_URL_MAX_EXPIRES_IN = 3600
// S3 (SigV4), GCS (V4 signing) and Azure user delegation keys all cap at 7 days.
export const SIGNED_URL_HARD_LIMIT = 604800

interface Args {
  adapter: GeneratedAdapter
  collection: CollectionConfig
  options: SignedURLOptions
}

export const resolveSignedURLOptions = (
  signedURLs: boolean | SignedURLOptions | undefined,
): SignedURLOptions | null => {
  if (!signedURLs) return null

  const options = signedURLs === true ? {} : signedURLs
  const maxExpiresIn = Math.min(
    options.maxExpiresIn ?? DEFAULT_SIGNED_URL_MAX_EXPIRES_IN,
    SIGNED_URL_HARD_LIMIT,
  )
  const expiresIn = Math.min(options.expiresIn ?? DEFAULT_SIGNED_URL_EXPIRES_IN, maxExpiresIn)

  if (!(expiresIn > 0) || !(maxExpiresIn > 0)) {
    throw new Error(
      'plugin-cloud-storage: signedURLs.expiresIn and signedURLs.maxExpiresIn must be positive numbers of seconds.',
    )
  }

  return { expiresIn, maxExpiresIn }
}

export const parseExpiresIn = (
  value: unknown,
  { expiresIn, maxExpiresIn }: SignedURLOptions,
): number => {
  if (value === undefined || value === '') return expiresIn

  const parsed = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN

  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maxExpiresIn) {
    throw new APIError(
      `expiresIn must be a whole number of seconds between 1 and ${maxExpiresIn}.`,
      400,
      null,
      true,
    )
  }

  return parsed
}

/**
 * Builds a Content-Disposition value that is safe for any filename:
 * an ASCII fallback plus the RFC 5987 UTF-8 form.
 */
export const buildContentDisposition = (
  disposition: 'attachment' | 'inline',
  filename: string,
): string => {
  const asciiFallback = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_')
  const encoded = encodeURIComponent(filename).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`
}

const getQueryString = (req: MzingaRequest, key: string): string | undefined => {
  const value = req.query?.[key]
  return typeof value === 'string' ? value : undefined
}

const parseDisposition = (value: string | undefined): 'attachment' | 'inline' | undefined => {
  if (value === undefined) return undefined
  if (value === 'attachment' || value === 'inline') return value
  throw new APIError('disposition must be "attachment" or "inline".', 400, null, true)
}

type UploadDoc = FileData & TypeWithID & TypeWithPrefix

export const getSignedURLEndpoint = ({ adapter, collection, options }: Args): Endpoint => ({
  handler: async (req: MzingaRequest, res, next) => {
    try {
      if (!adapter.generateSignedURL) {
        throw new APIError(
          'Signed URLs are not supported by this storage adapter.',
          501,
          null,
          true,
        )
      }

      const expiresIn = parseExpiresIn(getQueryString(req, 'expiresIn'), options)

      const disposition = parseDisposition(getQueryString(req, 'disposition'))

      // Runs the collection's read access control for the current user.
      // Throws NotFound / Forbidden when the caller may not read the document.
      const doc = (await req.payload.findByID({
        id: req.params.id as string,
        collection: collection.slug,
        depth: 0,
        overrideAccess: false,
        req,
        user: req.user,
      })) as unknown as UploadDoc

      const sizeName = getQueryString(req, 'size')
      const filename = sizeName ? doc?.sizes?.[sizeName]?.filename : doc?.filename

      if (!filename) {
        throw new APIError(
          sizeName
            ? `No file found for image size "${sizeName}".`
            : 'This document has no file attached.',
          404,
          null,
          true,
        )
      }

      const url = await adapter.generateSignedURL({
        collection,
        contentDisposition: disposition
          ? buildContentDisposition(disposition, filename)
          : undefined,
        expiresIn,
        filename,
        prefix: doc.prefix,
      })

      const expiresAt = new Date(Date.now() + expiresIn * 1000).toISOString()

      // Signed URLs are bearer credentials: never let proxies or browsers cache them.
      res.set('Cache-Control', 'no-store')

      if (getQueryString(req, 'redirect') === 'true') {
        return res.redirect(302, url)
      }

      return res.status(200).json({ expiresAt, expiresIn, filename, url })
    } catch (err: unknown) {
      return next(err)
    }
  },
  method: 'get',
  path: '/:id/signed-url',
})
