import type { MzingaRequest } from '../express/types'

type Args = {
  collectionSlug: string
  filename: string
  path: string
  req: MzingaRequest
}

const docWithFilenameExists = async ({ collectionSlug, filename, req }: Args): Promise<boolean> => {
  const doc = await req.payload.db.findOne({
    collection: collectionSlug,
    req,
    where: {
      filename: {
        equals: filename,
      },
    },
  })
  if (doc) return true

  return false
}

export default docWithFilenameExists
