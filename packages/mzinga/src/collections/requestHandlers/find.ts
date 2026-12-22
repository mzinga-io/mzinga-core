import type { NextFunction, Response } from 'express'

import type { PaginatedDocs } from '../../database/types'
import type { MzingaRequest } from '../../express/types'
import type { Select, Where } from '../../types'
import type { TypeWithID } from '../config/types'

import httpStatus from '../../utilities/httpStatus'
import { isNumber } from '../../utilities/isNumber'
import find from '../operations/find'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default async function findHandler<T extends TypeWithID = any>(
  req: MzingaRequest,
  res: Response,
  next: NextFunction,
): Promise<Response<PaginatedDocs<T>> | void> {
  try {
    let page: number | undefined

    if (typeof req.query.page === 'string') {
      const parsedPage = parseInt(req.query.page, 10)

      if (!Number.isNaN(parsedPage)) {
        page = parsedPage
      }
    }
    let select = {} as Select
    if (req.query.select) {
      for (const field of Object.keys(req.query.select)) {
        const selectValue = (req.query.select[field] || '').toString()
        select[field] = selectValue === '1' || selectValue === 'true' ? 1 : 0
      }
    }
    const result = await find({
      collection: req.collection,
      depth: isNumber(req.query.depth) ? Number(req.query.depth) : undefined,
      draft: req.query.draft === 'true',
      limit: isNumber(req.query.limit) ? Number(req.query.limit) : undefined,
      page,
      req,
      sort: req.query.sort as string,
      where: req.query.where as Where, // This is a little shady
      select,
    })

    return res.status(httpStatus.OK).json(result)
  } catch (error) {
    return next(error)
  }
}
