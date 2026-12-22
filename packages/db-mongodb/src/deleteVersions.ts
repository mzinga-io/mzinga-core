import type { DeleteVersions } from 'mzinga/database'
import type { MzingaRequest } from 'mzinga/types'

import type { MongooseAdapter } from '.'

import { withSession } from './withSession'

export const deleteVersions: DeleteVersions = async function deleteVersions(
  this: MongooseAdapter,
  { collection, locale, req = {} as MzingaRequest, where },
) {
  const VersionsModel = this.versions[collection]
  const options = {
    ...(await withSession(this, req)),
    lean: true,
  }

  const query = await VersionsModel.buildQuery({
    locale,
    payload: this.payload,
    where,
  })

  await VersionsModel.deleteMany(query, options)
}
