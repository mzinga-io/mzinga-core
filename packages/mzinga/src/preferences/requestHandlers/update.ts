import type { NextFunction, Response } from 'express'

import type { GeneratedTypes } from '../..'
import type { MzingaRequest } from '../../express/types'

import formatSuccessResponse from '../../express/responses/formatSuccess'
import httpStatus from '../../utilities/httpStatus'
import update from '../operations/update'

export default async function updateHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<Response<GeneratedTypes['collections']['_preference']> | void> {
  try {
    const doc = await update({
      key: req.params.key as string,
      req,
      user: req.user,
      value: req.body.value || req.body,
    })

    return res.status(httpStatus.OK).json({
      ...formatSuccessResponse(req.t('general:updatedSuccessfully'), 'message'),
      doc,
    })
  } catch (error) {
    return next(error)
  }
}
