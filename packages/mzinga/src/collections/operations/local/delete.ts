import type { TypedCollections } from '../../..'
import type { MzingaRequest, RequestContext } from '../../../express/types'
import type { Payload } from '../../../mzinga'
import type { Document, Where } from '../../../types'
import type { BulkOperationResult } from '../../config/types'

import { APIError } from '../../../errors'
import { createLocalReq } from '../../../utilities/createLocalReq'
import deleteOperation from '../delete'
import deleteByID from '../deleteByID'

export type BaseOptions<T extends keyof TypedCollections> = {
  collection: T
  /**
   * context, which will then be passed to req.context, which can be read by hooks
   */
  context?: RequestContext
  depth?: number
  fallbackLocale?: string
  locale?: string
  overrideAccess?: boolean
  req?: MzingaRequest
  showHiddenFields?: boolean
  user?: Document
}

export type ByIDOptions<T extends keyof TypedCollections> = {
  id: number | string
  where?: never
} & BaseOptions<T>

export type ManyOptions<T extends keyof TypedCollections> = {
  id?: never
  where: Where
} & BaseOptions<T>

export type Options<TSlug extends keyof TypedCollections> = ByIDOptions<TSlug> | ManyOptions<TSlug>

async function deleteLocal<TSlug extends keyof TypedCollections>(
  payload: Payload,
  options: ByIDOptions<TSlug>,
): Promise<TypedCollections[TSlug]>
async function deleteLocal<TSlug extends keyof TypedCollections>(
  payload: Payload,
  options: ManyOptions<TSlug>,
): Promise<BulkOperationResult<TSlug>>
async function deleteLocal<TSlug extends keyof TypedCollections>(
  payload: Payload,
  options: Options<TSlug>,
): Promise<BulkOperationResult<TSlug> | TypedCollections[TSlug]>
async function deleteLocal<TSlug extends keyof TypedCollections>(
  payload: Payload,
  options: Options<TSlug>,
): Promise<BulkOperationResult<TSlug> | TypedCollections[TSlug]> {
  const {
    id,
    collection: collectionSlug,
    depth,
    overrideAccess = true,
    showHiddenFields,
    where,
  } = options

  const collection = payload.collections[collectionSlug]

  if (!collection) {
    throw new APIError(
      `The collection with slug ${String(collectionSlug)} can't be found. Delete Operation.`,
    )
  }

  const req = createLocalReq(options, payload)

  const args = {
    id,
    collection,
    depth,
    overrideAccess,
    req,
    showHiddenFields,
    where,
  }

  if (options.id) {
    return deleteByID<TSlug>(args)
  }
  return deleteOperation<TSlug>(args)
}

export default deleteLocal
