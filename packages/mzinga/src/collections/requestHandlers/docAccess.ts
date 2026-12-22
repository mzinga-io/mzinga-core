import type { NextFunction, Response } from 'express'

import type { CollectionPermission, GlobalPermission } from '../../auth'
import type { MzingaRequest } from '../../express/types'

import httpStatus from '../../utilities/httpStatus'
import { docAccess } from '../operations/docAccess'

export default async function docAccessRequestHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<Response<CollectionPermission | GlobalPermission> | void> {
  try {
    const accessResults = await docAccess({
      id: req.params.id as string,
      req,
    })

    return res.status(httpStatus.OK).json(accessResults)
  } catch (error) {
    return next(error)
  }
}
