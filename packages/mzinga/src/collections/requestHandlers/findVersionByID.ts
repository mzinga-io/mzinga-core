import type { NextFunction, Response } from 'express'

import type { MzingaRequest } from '../../express/types'
import type { Document } from '../../types'

import { sanitizeCollectionID } from '../../utilities/sanitizeCollectionID'
import findVersionByID from '../operations/findVersionByID'

export type FindByIDResult = {
  doc: Document
  message: string
}

export default async function findVersionByIDHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<Response<FindByIDResult> | void> {
  const id = sanitizeCollectionID({
    id: req.params.id as string,
    collectionSlug: req.collection.config.slug,
    payload: req.payload,
  })

  const options = {
    id,
    collection: req.collection,
    depth: parseInt(String(req.query.depth), 10),
    payload: req.payload,
    req,
  }

  try {
    const doc = await findVersionByID(options)
    return res.json(doc)
  } catch (error) {
    return next(error)
  }
}
