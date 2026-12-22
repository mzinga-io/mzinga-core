import { getAllAvailableWhere } from './getAllAvailableWhere'

describe('getAllAvailableWhere', () => {
  it('keeps the filter of the list', () => {
    const where = { and: [{}, { or: [{ name: { like: 'gitlab' } }] }] }
    expect(getAllAvailableWhere(where)).toBe(where)
  })

  it('matches every document only when the list has no filter', () => {
    const all = { id: { not_equals: '' } }
    expect(getAllAvailableWhere({})).toStrictEqual(all)
    expect(getAllAvailableWhere({ and: [{}] })).toStrictEqual(all)
  })
})
