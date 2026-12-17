import type { NextFunction, Response } from 'express'

import type { MzingaRequest } from '../../express/types'
import type { Document } from '../../types'
import type { SanitizedGlobalConfig } from '../config/types'

import formatSuccessResponse from '../../express/responses/formatSuccess'
import httpStatus from '../../utilities/httpStatus'
import restoreVersion from '../operations/restoreVersion'

export default function restoreVersionHandler(globalConfig: SanitizedGlobalConfig) {
  return async function handler(
    req: MzingaRequest,
    res: Response,
    next: NextFunction,
  ): Promise<Response<Document> | void> {
    const options = {
      id: req.params.id as string,
      depth: Number(req.query.depth),
      globalConfig,
      req,
    }

    try {
      const doc = await restoreVersion(options)
      return res.status(httpStatus.OK).json({
        ...formatSuccessResponse(req.t('version:restoredSuccessfully'), 'message'),
        doc,
      })
    } catch (error) {
      return next(error)
    }
  }
}
