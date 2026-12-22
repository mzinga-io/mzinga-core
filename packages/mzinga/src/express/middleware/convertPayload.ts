import type { NextFunction, Request, Response } from 'express'

export default (req: Request, _: Response, next: NextFunction): void => {
  // Express 5 (body-parser 2) leaves `req.body` undefined when no body was parsed.
  // Mzinga handlers and hooks expect an object, as with Express 4.
  if (req.body === undefined || req.body === null) req.body = {}

  if (req.body._payload) {
    const payloadJSON = JSON.parse(req.body._payload)

    req.body = {
      ...req.body,
      ...payloadJSON,
    }

    delete req.body._payload
  }

  next()
}
