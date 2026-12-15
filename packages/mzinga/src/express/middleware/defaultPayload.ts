import type { NextFunction, Response } from 'express'

import type { MzingaRequest } from '../types'

import { setRequestContext } from '../setRequestContext'

function defaultPayload(req: MzingaRequest, res: Response, next: NextFunction) {
  setRequestContext(req)
  next()
}

export default defaultPayload
