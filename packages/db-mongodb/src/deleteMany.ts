import type { DeleteMany } from 'mzinga/database'
import type { MzingaRequest } from 'mzinga/types'

import type { MongooseAdapter } from '.'

import { withSession } from './withSession'

export const deleteMany: DeleteMany = async function deleteMany(
  this: MongooseAdapter,
  { collection, req = {} as MzingaRequest, where },
) {
  const Model = this.collections[collection]
  const options = {
    ...(await withSession(this, req)),
    lean: true,
  }

  const query = await Model.buildQuery({
    payload: this.payload,
    where,
  })

  await Model.deleteMany(query, options)
}
