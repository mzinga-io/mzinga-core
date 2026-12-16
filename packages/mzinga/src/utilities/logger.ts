import pino from 'pino'
import prettifier from 'pino-pretty'

export type MzingaLogger = pino.Logger

/** @deprecated Use `MzingaLogger`. The `Payload*` name will be removed in Mzinga 3.0. */
export type PayloadLogger = MzingaLogger

const prettyOptions = {
  colorize: false,
  ignore: 'pid,hostname',
  translateTime: 'SYS:HH:MM:ss',
  singleLine: true,
}

export const defaultLoggerOptions: pino.LoggerOptions = {
  transport: {
    options: prettyOptions,
    target: 'pino-pretty',
  },
}

export const prettySyncLoggerDestination = prettifier({
  ...prettyOptions,
  destination: 1, // stdout
  sync: false,
})

const getLogger = (
  name = 'payload',
  options?: pino.LoggerOptions,
  destination?: pino.DestinationStream,
): MzingaLogger =>
  pino(
    {
      name: options?.name || name,
      enabled: process.env.DISABLE_LOGGING !== 'true',
      ...(options || defaultLoggerOptions),
    },
    destination,
  )

export default getLogger
