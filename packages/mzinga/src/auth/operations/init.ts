import type { MzingaRequest } from '../../express/types'

async function init(args: { collection: string; req: MzingaRequest }): Promise<boolean> {
  const { collection: slug, req } = args

  const doc = await req.payload.db.findOne({
    collection: slug,
    req,
  })

  return !!doc
}

export default init
