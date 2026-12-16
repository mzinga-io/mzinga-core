import type { NextFunction, Response } from 'express'

import httpStatus from 'http-status'

import type { MzingaRequest } from '../../express/types'

import logout from '../operations/logout'

export default async function logoutHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<Response<{ message: string }> | void> {
  try {
    const message = await logout({
      collection: req.collection,
      req,
      res,
    })

    return res.status(httpStatus.OK).json({ message })
  } catch (error) {
    return next(error)
  }
}
