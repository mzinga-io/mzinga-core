import type { NextFunction, Response } from 'express'

import type { TypedCollections } from '../..'
import type { MzingaRequest } from '../../express/types'

import httpStatus from '../../utilities/httpStatus'
import findOne from '../operations/findOne'

export default async function findOneHandler(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<Response<TypedCollections['payload-preferences']> | void> {
  try {
    const result = await findOne({
      key: req.params.key as string,
      req,
      user: req.user,
    })

    return res
      .status(httpStatus.OK)
      .json(result || { message: req.t('general:notFound'), value: null })
  } catch (error) {
    return next(error)
  }
}
