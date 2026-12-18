import type { NextFunction, Response } from 'express'

import type { MzingaRequest } from '../../express/types'

import httpStatus from '../../utilities/httpStatus'
import resetPassword from '../operations/resetPassword'

async function resetPasswordHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<any> {
  try {
    const result = await resetPassword({
      collection: req.collection,
      data: req.body,
      req,
      res,
    })

    return res.status(httpStatus.OK).json({
      message: 'Password reset successfully.',
      token: result.token,
      user: result.user,
    })
  } catch (error) {
    return next(error)
  }
}

export default resetPasswordHandler
