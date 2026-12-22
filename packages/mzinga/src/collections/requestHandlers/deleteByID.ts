import type { NextFunction, Response } from 'express'

import type { MzingaRequest } from '../../express/types'
import type { Document } from '../../types'

import { NotFound } from '../../errors'
import httpStatus from '../../utilities/httpStatus'
import { sanitizeCollectionID } from '../../utilities/sanitizeCollectionID'
import deleteByID from '../operations/deleteByID'

export type DeleteResult = {
  doc: Document
  message: string
}

export default async function deleteByIDHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<Response<DeleteResult> | void> {
  const id = sanitizeCollectionID({
    id: req.params.id as string,
    collectionSlug: req.collection.config.slug,
    payload: req.payload,
  })

  try {
    const doc = await deleteByID({
      id,
      collection: req.collection,
      depth: parseInt(String(req.query.depth), 10),
      req,
    })

    if (!doc) {
      res.status(httpStatus.NOT_FOUND).json(new NotFound(req.t))
    }

    res.status(httpStatus.OK).send(doc)
  } catch (error) {
    next(error)
  }
}
