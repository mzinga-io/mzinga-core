import qs from 'qs'

import { readFilters, withoutEmptyValues, writeFilters } from './filtersInAddress'

const a = { a: { equals: '1' } }
const b = { b: { equals: '2' } }
const parse = (address: string) => qs.parse(address, { depth: 10 }).where

describe('filters in the address of a list', () => {
  it.each([
    ['one field', a, [{ and: [a] }]],
    ['two fields', { ...a, ...b }, [{ and: [a, b] }]],
    ['and', { and: [a, b] }, [{ and: [a, b] }]],
    ['and, with a field next to it', { and: [a], ...b }, [{ and: [a, b] }]],
    ['or without and', { or: [a, b] }, [{ and: [a] }, { and: [b] }]],
    ['or with two fields', { or: [{ ...a, ...b }] }, [{ and: [a, b] }]],
    ['or with and', { or: [{ and: [a] }, { and: [b] }] }, [{ and: [a] }, { and: [b] }]],
    [
      'two operators of a field',
      { a: { greater_than: '1', less_than: '5' } },
      [{ and: [{ a: { greater_than: '1' } }, { a: { less_than: '5' } }] }],
    ],
  ])('shows %s', (_, where, conditions) => {
    expect(readFilters(where)).toStrictEqual({ conditions })
    expect(writeFilters(readFilters(where))).toStrictEqual({ or: conditions })
  })

  it.each([
    ['or inside and', { and: [{ or: [a, b] }] }],
    ['and inside a group', { or: [{ and: [{ and: [a] }] }] }],
    ['an unknown operator', { a: { nope: '1' } }],
    ['a field next to and in a group', { or: [{ and: [a], ...b }] }],
  ])('keeps %s, which it can’t show, also with a new filter', (_, where) => {
    const { conditions, kept } = readFilters(where)
    expect(conditions).toStrictEqual([])
    expect(writeFilters({ conditions, kept })).toStrictEqual(where)
    const added = writeFilters({ conditions: [{ and: [b] }], kept })
    expect(JSON.stringify(added)).toContain(JSON.stringify(Object.values(where)[0]))
    expect(added.or).toStrictEqual([{ and: [b] }])
  })

  it('keeps what is next to or', () => {
    const where = { and: [a], or: [{ and: [b] }] }
    expect(readFilters(where)).toStrictEqual({ conditions: [{ and: [b] }], kept: { and: [a] } })
    expect(writeFilters(readFilters(where))).toStrictEqual(where)
  })

  it('finds again what it wrote', () => {
    for (const where of [{ and: [{ or: [a, b] }] }, { or: [{ and: [a], ...b }] }]) {
      const written = writeFilters({ ...readFilters(where), conditions: [{ and: [b] }] })
      const read = readFilters(parse(qs.stringify({ where: written })))
      expect(read.conditions).toStrictEqual([{ and: [b] }])
      expect(writeFilters(read)).toStrictEqual(written)
    }
  })

  it('has nothing without filters, and leaves out values that are not there yet', () => {
    expect(readFilters(undefined)).toStrictEqual({ conditions: [] })
    expect(writeFilters({ conditions: [] })).toBeUndefined()
    const where = writeFilters({
      conditions: withoutEmptyValues([{ and: [{ a: { equals: '' } }] }]),
    })
    expect(qs.stringify({ where })).toBe('')
  })
})
