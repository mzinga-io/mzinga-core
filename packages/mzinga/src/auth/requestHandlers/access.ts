import type { NextFunction, Response } from 'express'

import type { MzingaRequest } from '../../express/types'
import type { Permissions } from '../types'

import httpStatus from '../../utilities/httpStatus'
import access from '../operations/access'

export default async function accessRequestHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<Response<Permissions> | void> {
  try {
    const accessResults = await access({
      req,
    })

    return res.status(httpStatus.OK).json(accessResults)
  } catch (error) {
    return next(error)
  }
}
