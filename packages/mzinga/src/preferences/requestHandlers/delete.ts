import type { NextFunction, Response } from 'express'

import type { MzingaRequest } from '../../express/types'

import formatSuccessResponse from '../../express/responses/formatSuccess'
import httpStatus from '../../utilities/httpStatus'
import deleteOperation from '../operations/delete'

export default async function deleteHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<Response<{ message: string }> | void> {
  try {
    await deleteOperation({
      key: req.params.key as string,
      req,
      user: req.user,
    })

    return res.status(httpStatus.OK).json({
      ...formatSuccessResponse(req.t('deletedSuccessfully'), 'message'),
    })
  } catch (error) {
    return next(error)
  }
}
