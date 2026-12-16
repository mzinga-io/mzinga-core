import type { PayloadRequest } from '../../../express/types'
import type { Collection } from '../../config/types'

import find from '../../operations/find'
import findResolver from './find'

jest.mock('../../operations/find', () => ({
  __esModule: true,
  default: jest.fn(),
}))
jest.mock('graphql-fields-list', () => ({ fieldsProjection: () => ({}) }))

const findMock = find as unknown as jest.Mock

describe('GraphQL find resolver', () => {
  beforeEach(() => findMock.mockReset())

  it('does not hand one query’s transaction to a parallel query of the same request', async () => {
    const seen: unknown[] = []
    findMock.mockImplementation(async ({ req }: { req: PayloadRequest }) => {
      seen.push(req.transactionID)
      // The operation starts its own transaction, as initTransaction does.
      req.transactionID = `tx-${seen.length}`
      return { docs: [] }
    })

    const resolver = findResolver({ config: { slug: 'posts' } } as unknown as Collection)
    const context = { req: { locale: 'en', query: {} } as unknown as PayloadRequest, res: {} }

    // GraphQL runs the queries of one request against the same context object.
    await resolver(undefined, {} as never, context as never)
    await resolver(undefined, {} as never, context as never)

    expect(seen).toEqual([undefined, undefined])
    expect(context.req.transactionID).toBeUndefined()
  })
})
