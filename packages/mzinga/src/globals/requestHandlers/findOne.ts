import type { NextFunction, Response } from 'express'

import type { MzingaRequest } from '../../express/types'
import type { Document } from '../../types'
import type { SanitizedGlobalConfig } from '../config/types'

import httpStatus from '../../utilities/httpStatus'
import { isNumber } from '../../utilities/isNumber'
import findOne from '../operations/findOne'

export type FindOneGlobalResult = Response<Document> | void
export type FindOneGlobalResponse = (
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
) => Promise<FindOneGlobalResult>

export default function findOneHandler(globalConfig: SanitizedGlobalConfig): FindOneGlobalResponse {
  return async function handler(
    req: MzingaRequest,
    res: Response,
    next: NextFunction,
  ): Promise<FindOneGlobalResult> {
    try {
      const { slug } = globalConfig

      const result = await findOne({
        depth: isNumber(req.query?.depth) ? Number(req.query.depth) : undefined,
        draft: req.query.draft === 'true',
        globalConfig,
        req,
        slug,
      })

      return res.status(httpStatus.OK).json(result)
    } catch (error) {
      return next(error)
    }
  }
}
