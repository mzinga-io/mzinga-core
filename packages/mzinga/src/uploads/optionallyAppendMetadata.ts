import type { Sharp, Metadata as SharpMetadata } from 'sharp'

import type { MzingaRequest } from '../types/index.js'

export type WithMetadata =
  | ((options: { metadata: SharpMetadata; req: MzingaRequest }) => Promise<boolean>)
  | boolean

export async function optionallyAppendMetadata({
  req,
  sharpFile,
  withMetadata,
}: {
  req: MzingaRequest
  sharpFile: Sharp
  withMetadata: WithMetadata
}): Promise<Sharp> {
  const metadata = await sharpFile.metadata()
  if (withMetadata === true) {
    return sharpFile.withMetadata()
  } else if (typeof withMetadata === 'function') {
    const useMetadata = await withMetadata({ metadata, req })

    if (useMetadata) return sharpFile.withMetadata()
  }

  return sharpFile
}
