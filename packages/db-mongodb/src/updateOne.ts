import type { UpdateOne } from 'mzinga/database'
import type { MzingaRequest } from 'mzinga/types'

import type { MongooseAdapter } from '.'

import handleError from './utilities/handleError'
import sanitizeInternalFields from './utilities/sanitizeInternalFields'
import { withSession } from './withSession'

export const updateOne: UpdateOne = async function updateOne(
  this: MongooseAdapter,
  { id, collection, data, locale, req = {} as MzingaRequest, where: whereArg },
) {
  const where = id ? { id: { equals: id } } : whereArg
  const Model = this.collections[collection]
  const options = {
    ...(await withSession(this, req)),
    lean: true,
    returnDocument: 'after' as const,
  }

  const query = await Model.buildQuery({
    locale,
    payload: this.payload,
    where,
  })

  let result
  try {
    result = await Model.findOneAndUpdate(query, data, options)
  } catch (error) {
    handleError(error, req)
  }

  result = this.jsonParse ? JSON.parse(JSON.stringify(result)) : result

  return sanitizeInternalFields(result)
}
