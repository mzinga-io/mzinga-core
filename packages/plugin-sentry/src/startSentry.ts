/* eslint-disable no-console */
import type { NextFunction, Request, Response } from 'express'
import type { Payload } from 'mzinga'

import * as Sentry from '@sentry/node'

import type { PluginOptions, RequestHandlerOptions } from './types'

import { captureException } from './captureException'

type NodeOptions = Sentry.NodeOptions
type DataCollection = NonNullable<NodeOptions['dataCollection']>

const REQUEST_PARTS = ['cookies', 'data', 'headers', 'query_string'] as const

/**
 * Maps the Sentry 7 `requestHandler` options to the Sentry 8+ `dataCollection` init option.
 * `ip`, `transaction` and `flushTimeout` have no equivalent and are ignored.
 */
export const requestHandlerToDataCollection = (
  requestHandler?: RequestHandlerOptions,
): DataCollection => {
  const dataCollection: DataCollection = {}
  if (!requestHandler) return dataCollection

  const { request, user } = requestHandler

  if (request === false || Array.isArray(request)) {
    const keep = (part: (typeof REQUEST_PARTS)[number]): boolean =>
      Array.isArray(request) && request.includes(part)
    dataCollection.cookies = keep('cookies')
    dataCollection.httpHeaders = keep('headers')
    dataCollection.httpBodies = keep('data') ? ['incomingRequest'] : []
    dataCollection.urlQueryParams = keep('query_string')
  }

  if (user === false) dataCollection.userInfo = false

  return dataCollection
}

export const startSentry = (pluginOptions: PluginOptions, payload: Payload): void => {
  const { dsn, options } = pluginOptions
  const { express: app } = payload

  if (!dsn || !app) return

  try {
    // Sentry can only instrument modules (express, http, mongodb...) loaded after `Sentry.init()`.
    // Projects that want tracing initialise Sentry before Mzinga starts; reuse that client.
    if (!Sentry.isInitialized()) {
      const init = options?.init || {}
      Sentry.init({
        ...init,
        dataCollection: {
          ...requestHandlerToDataCollection(options?.requestHandler),
          ...init.dataCollection,
        },
        dsn,
      })
    }

    if (options?.requestHandler?.serverName === false) {
      Sentry.getGlobalScope().addEventProcessor((event) => {
        delete event.server_name
        return event
      })
    }

    // Errors from Mzinga's REST, GraphQL and admin routes are captured by the `afterError` hook.
    // This catches errors from routes mounted directly on the Express app.
    app.use(function sentryErrorHandler(
      err: unknown,
      _req: Request,
      _res: Response,
      next: NextFunction,
    ) {
      captureException(err, options?.captureErrors)
      next(err)
    })
  } catch (err: unknown) {
    console.log('There was an error initializing Sentry, please ensure you entered a valid DSN')
  }
}
