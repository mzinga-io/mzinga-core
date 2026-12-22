import type { NextFunction, Response } from 'express'

import type { MzingaRequest } from '../../express/types'
import type { Document, Where } from '../../types'

import formatSuccessResponse from '../../express/responses/formatSuccess'
import { getTranslation } from '../../utilities/getTranslation'
import httpStatus from '../../utilities/httpStatus'
import deleteOperation from '../operations/delete'

export type DeleteResult = {
  doc: Document
  message: string
}

export default async function deleteHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<Response<DeleteResult> | void> {
  try {
    const result = await deleteOperation({
      collection: req.collection,
      depth: parseInt(String(req.query.depth), 10),
      req,
      where: req.query.where as Where,
    })

    if (result.errors.length === 0) {
      const message = req.t('general:deletedCountSuccessfully', {
        count: result.docs.length,
        label: getTranslation(
          req.collection.config.labels[result.docs.length > 1 ? 'plural' : 'singular'],
          req.i18n,
        ),
      })

      res.status(httpStatus.OK).json({
        ...formatSuccessResponse(message, 'message'),
        ...result,
      })
      return
    }

    const total = result.docs.length + result.errors.length
    const message = req.t('error:unableToDeleteCount', {
      count: result.errors.length,
      label: getTranslation(
        req.collection.config.labels[total > 1 ? 'plural' : 'singular'],
        req.i18n,
      ),
      total,
    })

    // Some documents were deleted: not a failed request, and not a full success either
    const status = result.docs.length > 0 ? httpStatus.MULTI_STATUS : httpStatus.BAD_REQUEST

    res.status(status).json({
      message,
      ...result,
    })
  } catch (error) {
    next(error)
  }
}
