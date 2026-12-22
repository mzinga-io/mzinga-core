import type { NextFunction, Response } from 'express'

import type { MzingaRequest } from '../../express/types'

import httpStatus from '../../utilities/httpStatus'
import verifyEmail from '../operations/verifyEmail'

async function verifyEmailHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<any> {
  try {
    await verifyEmail({
      collection: req.collection,
      req,
      token: req.params.token as string,
    })

    return res.status(httpStatus.OK).json({
      message: 'Email verified successfully.',
    })
  } catch (error) {
    return next(error)
  }
}

export default verifyEmailHandler
