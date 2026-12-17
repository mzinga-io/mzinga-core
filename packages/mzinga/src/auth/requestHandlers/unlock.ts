import type { NextFunction, Response } from 'express'

import type { MzingaRequest } from '../../express/types'

import httpStatus from '../../utilities/httpStatus'
import unlock from '../operations/unlock'

export default async function unlockHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<any> {
  try {
    await unlock({
      collection: req.collection,
      data: { email: req.body.email },
      req,
    })

    return res.status(httpStatus.OK).json({
      message: 'Success',
    })
  } catch (error) {
    return next(error)
  }
}
