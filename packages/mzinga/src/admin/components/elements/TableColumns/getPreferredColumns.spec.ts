import { getPreferredColumns } from './getPreferredColumns'

const fields = ['key', 'collectionSlug', 'events', 'enabled']
const initial = ['key', 'collectionSlug', 'events']

describe('getPreferredColumns', () => {
  it('keeps saved columns that match the collection', () => {
    const stored = [
      { accessor: '_select', active: true },
      { accessor: 'events', active: true },
      { accessor: 'key', active: false },
    ]
    expect(getPreferredColumns(stored, fields, initial)).toStrictEqual(stored)
  })

  it('uses the initial columns when no saved column is an active field of the collection', () => {
    // Columns of another collection, saved under this one's key.
    const stored = [
      { accessor: '_select', active: true },
      { accessor: 'id', active: false },
      { accessor: 'title', active: false },
      { accessor: 'content', active: false },
    ]
    expect(getPreferredColumns(stored, fields, initial)).toStrictEqual(
      initial.map((accessor) => ({ accessor, active: true })),
    )
  })

  it('uses the initial columns without saved preferences', () => {
    expect(getPreferredColumns(undefined, fields, initial)).toStrictEqual(
      initial.map((accessor) => ({ accessor, active: true })),
    )
  })

  it('reads the old string format', () => {
    expect(getPreferredColumns(['key', 'enabled'], fields, initial)).toStrictEqual([
      { accessor: 'key', active: true },
      { accessor: 'enabled', active: true },
    ])
  })
})
