import type { Payload } from '../../../packages/mzinga/src'
import type { MzingaRequest } from '../../../packages/mzinga/types'

export const seed = async (payload: Payload): Promise<boolean> => {
  payload.logger.info('Seeding data...')
  const req = {} as MzingaRequest

  try {
    await payload.create({
      collection: 'users',
      data: {
        email: 'demo@mzinga.io',
        password: 'demo',
      },
      req,
    })

    return true
  } catch (err) {
    console.error(err)
    return false
  }
}
